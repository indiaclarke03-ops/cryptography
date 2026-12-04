// Page controller: navigation, glossary tooltips, the lazy 3D scene loader
// (with static fallbacks), and every 2D demo on the page.
// three.js is only imported (dynamically) by the scenes, so everything
// here keeps working even if the 3D library can't load.

import { el, enc, toHex, sha256, bytesToBits, webglAvailable, reducedMotion, clamp } from './lib/util.js';
import { FALLBACKS } from './fallbacks.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const subtle = globalThis.crypto?.subtle;

const loadJSON = (path) => fetch(path).then((r) => {
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
});
const data = {
  timeline: loadJSON('data/timeline.json'),
  scenarios: loadJSON('data/scenarios.json'),
  glossary: loadJSON('data/glossary.json'),
};

/* ============================================================
   Navigation: progress bar + active section
   ============================================================ */
function setupNav() {
  const bar = $('.progress span');
  const prog = $('.progress');
  const onScroll = () => {
    const h = document.documentElement;
    const p = clamp(h.scrollTop / (h.scrollHeight - h.clientHeight || 1));
    bar.style.width = `${(p * 100).toFixed(1)}%`;
    prog.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  // Show the current chapter's link in the (horizontally scrollable) nav.
  // Scroll only the nav strip itself: scrollIntoView() would also scroll
  // the page, which fought the reader's own scrolling.
  const nav = $('.site-nav nav');
  const cur = $('.site-nav nav a[aria-current="page"]');
  if (nav && cur) nav.scrollLeft = Math.max(0, cur.offsetLeft - nav.clientWidth / 2 + cur.offsetWidth / 2);
}

/* ============================================================
   Glossary: tooltips + full list
   ============================================================ */
async function setupGlossary() {
  const { terms } = await data.glossary;
  const tip = $('#term-tip');
  let current = null;
  const show = (node) => {
    const t = terms[node.dataset.term];
    if (!t) return;
    current = node;
    tip.innerHTML = '';
    tip.append(el('strong', { text: t.term }), document.createTextNode(t.def));
    tip.hidden = false;
    node.setAttribute('aria-describedby', 'term-tip');
    const r = node.getBoundingClientRect();
    const tw = Math.min(300, window.innerWidth - 24);
    const left = clamp(r.left + window.scrollX + r.width / 2 - tw / 2, 12 + window.scrollX, window.scrollX + window.innerWidth - tw - 12);
    tip.style.width = `${tw}px`;
    tip.style.left = `${left}px`;
    const below = r.bottom + window.scrollY + 8;
    tip.style.top = `${below}px`;
    // flip above if it would run off the bottom
    const th = tip.offsetHeight;
    if (r.bottom + th + 16 > window.innerHeight) tip.style.top = `${r.top + window.scrollY - th - 8}px`;
  };
  const hide = () => {
    if (current) current.removeAttribute('aria-describedby');
    current = null;
    tip.hidden = true;
  };
  $$('.term').forEach((node) => {
    if (!terms[node.dataset.term]) console.warn('Missing glossary term', node.dataset.term);
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
    node.setAttribute('aria-label', `${node.textContent} (definition)`);
    node.addEventListener('mouseenter', () => show(node));
    node.addEventListener('mouseleave', hide);
    node.addEventListener('focus', () => show(node));
    node.addEventListener('blur', hide);
    node.addEventListener('click', (e) => {
      e.preventDefault();
      current === node ? hide() : show(node);
    });
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        current === node ? hide() : show(node);
      }
    });
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && hide());
  window.addEventListener('scroll', () => current && hide(), { passive: true });

  const list = $('#glossary-list');
  if (!list) return;
  Object.entries(terms)
    .sort((a, b) => a[1].term.localeCompare(b[1].term))
    .forEach(([id, t]) => list.append(el('dt', { id: `g-${id}`, text: t.term }), el('dd', { text: t.def })));
}

/* ============================================================
   3D scenes: lazy loading, visibility, fallbacks
   ============================================================ */
const SCENE_FILES = { hero: 'hero', enigma: 'enigma', aes: 'aes', dh: 'diffie-hellman', padlock: 'padlock', hash: 'hash', signature: 'signature', lattice: 'lattice', merkle: 'merkle', quantum: 'quantum', timeline: 'timeline' };
const CAN_3D = webglAvailable();
const REDUCED = reducedMotion();
const MAX_LIVE = window.innerWidth < 700 ? 4 : 7; // browsers cap WebGL contexts
const scenes = [];
const ctx = {};

function setupScenes() {
  $$('figure.scene').forEach((fig) => {
    const name = fig.dataset.scene;
    const stageEl = el('div', { class: 'scene-stage', role: 'img', tabindex: '0', 'aria-label': `${fig.dataset.label || ''} Press Space to play or pause, and the arrow keys to step.` });
    const ui = el('div', { class: 'scene-ui' });
    const caption = el('p', { class: 'scene-caption', 'aria-live': 'polite' });
    const prevBtn = el('button', { class: 'btn', type: 'button', text: 'Back', 'aria-label': 'Previous step' });
    const playBtn = el('button', { class: 'btn primary', type: 'button', text: 'Play' });
    const nextBtn = el('button', { class: 'btn', type: 'button', text: 'Next', 'aria-label': 'Next step' });
    const scrub = el('input', { type: 'range', min: '0', max: '1000', value: '0', 'aria-label': 'Scrub through the animation' });
    const stepLabel = el('span', { class: 'step-label' });
    const resetBtn = el('button', { class: 'btn ghost', type: 'button', text: 'Reset view' });
    const dots = el('div', { class: 'step-dots', role: 'group', 'aria-label': 'Jump to a step' });
    const fsBtn = document.fullscreenEnabled ? el('button', { class: 'btn ghost fs-btn', type: 'button', text: 'Full screen', 'aria-pressed': 'false' }) : null;
    const controls = el('div', { class: 'scene-controls', role: 'group', 'aria-label': 'Animation controls' }, prevBtn, playBtn, nextBtn, dots, stepLabel, scrub, resetBtn, fsBtn);
    fsBtn?.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : fig.requestFullscreen?.()));
    document.addEventListener('fullscreenchange', () => {
      const on = document.fullscreenElement === fig;
      fig.classList.toggle('is-fullscreen', on);
      if (fsBtn) {
        fsBtn.textContent = on ? 'Exit full screen' : 'Full screen';
        fsBtn.setAttribute('aria-pressed', String(on));
      }
    });
    const extra = fig.querySelector('.scene-extra') || el('div', { class: 'scene-extra' });
    ui.append(caption, controls, extra);
    fig.prepend(stageEl);
    fig.append(ui);
    const s = { fig, name, stageEl, ui: { root: fig, caption, prevBtn, playBtn, nextBtn, scrub, stepLabel, resetBtn, extra, controls, dots }, stage: null, visible: false, lastSeen: 0, loading: false };
    scenes.push(s);
    // Keyboard: Space plays/pauses, arrows step, while the 3D view has focus.
    stageEl.addEventListener('keydown', (e) => {
      if (!s.player) return;
      if (e.key === ' ' || e.key === 'k') s.player.toggle();
      else if (e.key === 'ArrowRight') s.player.next();
      else if (e.key === 'ArrowLeft') s.player.prev();
      else return;
      e.preventDefault();
    });

    if (!CAN_3D || REDUCED) renderFallback(s, !CAN_3D ? 'nowebgl' : 'reduced');
    else stageEl.append(el('div', { class: 'scene-loading', text: 'Loading 3D scene…' }));
  });

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        const s = scenes.find((x) => x.fig === e.target);
        s.visible = e.isIntersecting;
        if (e.isIntersecting) s.lastSeen = performance.now();
        if (s.fallback) return;
        if (e.isIntersecting) {
          if (s.stage) s.stage.setActive(true);
          else loadScene(s);
        } else if (s.stage) {
          s.stage.setActive(false);
          s.lastSeen = performance.now();
        }
      });
    },
    { rootMargin: '150px 0px' }
  );
  // Build scenes about a screen ahead of time, while the browser is idle,
  // so the one-off setup cost doesn't land mid-scroll.
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
  const pre = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const s = scenes.find((x) => x.fig === e.target);
        pre.unobserve(e.target);
        if (!s.fallback && !s.stage) idle(() => loadScene(s), { timeout: 1500 });
      });
    },
    { rootMargin: '120% 0px' }
  );
  scenes.forEach((s) => {
    io.observe(s.fig);
    pre.observe(s.fig);
  });
}

async function loadScene(s) {
  if (s.loading || s.stage || s.fallback) return;
  s.loading = true;
  try {
    if (s.name === 'timeline') ctx.timeline = await data.timeline;
    const [mod, { Stage }, { Player }] = await Promise.all([import(`./scenes/${SCENE_FILES[s.name]}.js`), import('./lib/stage.js'), import('./lib/player.js')]);
    if (s.fallback) return;
    enforceBudget(s);
    s.stageEl.replaceChildren();
    const stage = new Stage(s.stageEl, mod.options || {});
    s.stageEl.append(el('div', { class: 'scene-hint', 'aria-hidden': 'true', text: matchMedia('(pointer: fine)').matches ? 'Drag to rotate · Space to play · ← → to step' : 'Swipe sideways to rotate' }));
    // Keep the subject framed above the floating caption panel.
    const fitPanel = () => stage.setBottomInset(getComputedStyle(s.ui.root.querySelector('.scene-ui')).position === 'absolute' ? s.ui.root.querySelector('.scene-ui').offsetHeight - 40 : 0);
    s.panelRO = new ResizeObserver(fitPanel);
    s.panelRO.observe(s.ui.root.querySelector('.scene-ui'));
    fitPanel();
    const api = await mod.build(stage, s.ui, ctx);
    const player = new Player({ ui: s.ui, steps: api.steps, apply: api.apply, loop: api.loop, onLoop: api.onLoop });
    api.init?.(player);
    stage.onTick((dt, t) => {
      api.tick?.(dt, t);
      player.tick(dt);
    });
    s.ui.resetBtn.onclick = () => (api.resetView ? api.resetView() : stage.resetView());
    Object.assign(s, { stage, api, player });
    stage.setActive(s.visible);
    if (api.autoplay) player.play();
  } catch (err) {
    console.warn(`3D scene "${s.name}" could not load; showing the 2D version.`, err);
    renderFallback(s, 'error');
  } finally {
    s.loading = false;
  }
}

/** Keep the number of live WebGL contexts under the browser's limit. */
function enforceBudget(except) {
  const live = scenes.filter((x) => x.stage && x !== except);
  if (live.length < MAX_LIVE) return;
  const victim = live.filter((x) => !x.visible).sort((a, b) => a.lastSeen - b.lastSeen)[0];
  if (victim) unloadScene(victim);
}

function unloadScene(s) {
  s.api?.dispose?.();
  s.panelRO?.disconnect();
  s.stage.dispose();
  s.stage = s.api = s.player = null;
  // Fresh copies of the scene's own controls drop old event listeners.
  const fresh = s.ui.extra.cloneNode(true);
  s.ui.extra.replaceWith(fresh);
  s.ui.extra = fresh;
  s.stageEl.replaceChildren(el('div', { class: 'scene-loading', text: 'Loading 3D scene…' }));
}

function renderFallback(s, reason) {
  s.fallback = true;
  s.fig.classList.add('is-fallback');
  const fb = FALLBACKS[s.name];
  s.stageEl.removeAttribute('role');
  s.stageEl.removeAttribute('tabindex'); // a still image has nothing to control
  s.stageEl.innerHTML = fb.svg();
  s.ui.controls.hidden = true;
  s.ui.caption.hidden = true;
  s.ui.extra.hidden = true;
  const list = el('ol', { class: 'fallback-steps' }, fb.captions.map((c) => el('li', { text: c })));
  const note = el('div', { class: 'fallback-note' });
  if (reason === 'reduced' && CAN_3D) {
    note.append(
      el('span', { text: 'Showing a still version because your device asks for reduced motion.' }),
      el('button', {
        class: 'btn',
        type: 'button',
        text: 'Show the 3D version anyway',
        onclick: () => {
          s.fallback = false;
          s.fig.classList.remove('is-fallback');
          list.remove();
          note.remove();
          s.ui.controls.hidden = s.ui.caption.hidden = s.ui.extra.hidden = false;
          s.stageEl.setAttribute('role', 'img');
          s.stageEl.tabIndex = 0;
          s.stageEl.replaceChildren(el('div', { class: 'scene-loading', text: 'Loading 3D scene…' }));
          if (s.name === 'timeline') setTimelineView('3d');
          loadScene(s);
        },
      })
    );
  } else if (reason === 'nowebgl') note.append(el('span', { text: 'Showing a still version: 3D graphics (WebGL) aren’t available in this browser.' }));
  else note.append(el('span', { text: 'Showing a still version: the 3D scene couldn’t load.' }));
  s.ui.caption.after(list, note);
  if (s.name === 'timeline') setTimelineView('list');
}

/* ============================================================
   2a. Caesar cipher wheel + crack it
   ============================================================ */
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const shiftText = (txt, k) =>
  txt.replace(/[a-z]/gi, (ch) => {
    const up = ch === ch.toUpperCase();
    const i = ABC.indexOf(ch.toUpperCase());
    const o = ABC[(i + k + 26) % 26];
    return up ? o : o.toLowerCase();
  });
// English letter frequencies (%), for scoring guesses.
const FREQ = [8.2, 1.5, 2.8, 4.3, 12.7, 2.2, 2.0, 6.1, 7.0, 0.15, 0.77, 4.0, 2.4, 6.7, 7.5, 1.9, 0.095, 6.0, 6.3, 9.1, 2.8, 0.98, 2.4, 0.15, 2.0, 0.074];
const englishScore = (txt) => [...txt.toUpperCase()].reduce((s, c) => s + (FREQ[ABC.indexOf(c)] || 0), 0);

function setupCaesar() {
  if (!$('#caesar-wheel')) return;
  const svg = $('#caesar-wheel');
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    return n;
  };
  svg.append(mk('circle', { cx: 150, cy: 150, r: 146, fill: 'var(--surface)', stroke: 'var(--line)', 'stroke-width': 2 }));
  svg.append(mk('circle', { cx: 150, cy: 150, r: 112, fill: 'var(--accent-soft)', stroke: 'var(--accent)', 'stroke-width': 2 }));
  const outer = mk('g', {});
  const inner = mk('g', { id: 'caesar-inner' });
  for (let i = 0; i < 26; i++) {
    const a = ((i * 360) / 26 - 90) * (Math.PI / 180);
    const t1 = mk('text', { x: 150 + 129 * Math.cos(a), y: 150 + 129 * Math.sin(a), 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 15, 'font-weight': 700, fill: 'var(--ink)', 'font-family': 'ui-monospace, monospace' });
    t1.textContent = ABC[i];
    outer.append(t1);
    const t2 = mk('text', { x: 150 + 94 * Math.cos(a), y: 150 + 94 * Math.sin(a), 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 14, 'font-weight': 700, fill: 'var(--accent-ink)', 'font-family': 'ui-monospace, monospace' });
    t2.textContent = ABC[i];
    inner.append(t2);
  }
  svg.append(mk('path', { d: 'M137 2 h26 l-13 16 z', fill: 'var(--accent)' }));
  svg.append(outer, inner);
  const hub = mk('text', { x: 150, y: 150, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 13, fill: 'var(--muted)', 'font-family': 'system-ui, sans-serif' });
  svg.append(hub);

  const input = $('#caesar-in');
  const range = $('#caesar-shift');
  const out = $('#caesar-out');
  const rOut = $('#caesar-shift-out');
  const update = () => {
    const k = Number(range.value);
    rOut.textContent = k;
    inner.style.transform = `rotate(${(-k * 360) / 26}deg)`;
    hub.textContent = `A → ${ABC[k]}`;
    out.textContent = shiftText(input.value, k);
    $('#crack-results').hidden = true;
  };
  input.addEventListener('input', update);
  range.addEventListener('input', update);
  update();

  $('#crack-btn').addEventListener('click', () => {
    const ct = out.textContent;
    const t0 = performance.now();
    const tries = [];
    for (let k = 1; k <= 25; k++) {
      const guess = shiftText(ct, -k);
      tries.push({ k, guess, score: englishScore(guess) });
    }
    const ms = performance.now() - t0;
    const best = tries.reduce((a, b) => (b.score > a.score ? b : a));
    $('#crack-ms').textContent = ms < 1 ? 'under a millisecond' : `${ms.toFixed(1)} milliseconds`;
    const list = $('#crack-list');
    list.replaceChildren(...tries.map((t) => el('li', { class: t === best ? 'best' : '', value: String(t.k), text: t.guess })));
    $('#crack-results').hidden = false;
  });
}

/* ============================================================
   2b. Real AES-GCM via Web Crypto
   ============================================================ */
function setupAesDemo() {
  if (!$('#aes-msg')) return;
  const msg = $('#aes-msg');
  const keyOut = $('#aes-key');
  const ctOut = $('#aes-ct');
  const res = $('#aes-result');
  const btns = { enc: $('#aes-enc'), dec: $('#aes-dec'), wrong: $('#aes-wrong'), tamper: $('#aes-tamper') };
  if (!subtle) {
    res.textContent = 'This browser doesn’t offer the Web Crypto API here (it needs a secure https:// page).';
    btns.enc.disabled = true;
    return;
  }
  let st = null;
  const short = (hex) => (hex.length > 120 ? `${hex.slice(0, 120)}…` : hex);
  const setRes = (text, ok) => {
    res.className = ok ? 'result-ok' : 'result-bad';
    res.textContent = text;
  };
  btns.enc.addEventListener('click', async () => {
    const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const raw = new Uint8Array(await subtle.exportKey('raw', key));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(msg.value)));
    st = { key, iv, ct };
    keyOut.textContent = toHex(raw);
    ctOut.textContent = short(toHex(ct));
    res.className = '';
    res.textContent = `Encrypted ${enc.encode(msg.value).length} bytes. Without the key, this is just noise.`;
    Object.values(btns).forEach((b) => (b.disabled = false));
  });
  const tryDecrypt = async (key, ct, okMsg, failMsg) => {
    try {
      const pt = await subtle.decrypt({ name: 'AES-GCM', iv: st.iv }, key, ct);
      setRes(`${okMsg} “${new TextDecoder().decode(pt)}”`, true);
    } catch {
      setRes(failMsg, false);
    }
  };
  btns.dec.addEventListener('click', () => tryDecrypt(st.key, st.ct, '✓ Decrypted:', '✗ Failed.'));
  btns.wrong.addEventListener('click', async () => {
    const other = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    tryDecrypt(other, st.ct, 'Unexpected:', '✗ Decryption failed: wrong key. Without the right key, the ciphertext is useless.');
  });
  btns.tamper.addEventListener('click', () => {
    const bad = st.ct.slice();
    bad[0] ^= 1;
    ctOut.textContent = short(toHex(bad));
    tryDecrypt(st.key, bad, 'Unexpected:', '✗ Rejected: one bit was changed, and AES-GCM detected the tampering.');
  });
}

/* ============================================================
   2e. Live SHA-256
   ============================================================ */
function setupHashDemo() {
  if (!$('#hash-input')) return;
  const input = $('#hash-input');
  const hexOut = $('#hash-hex');
  const stats = $('#hash-stats');
  const grid = $('#bitgrid');
  const cells = Array.from({ length: 256 }, () => el('span'));
  grid.append(...cells);
  let prevHex = null;
  let prevBits = null;
  let timer = null;
  if (!subtle) {
    hexOut.textContent = 'Web Crypto isn’t available here (it needs a secure https:// page).';
    return;
  }
  const run = async () => {
    const bytes = await sha256(input.value);
    const hex = toHex(bytes);
    const bits = bytesToBits(bytes);
    hexOut.replaceChildren(...[...hex].map((c, i) => (prevHex && prevHex[i] !== c ? el('span', { class: 'chg', text: c }) : document.createTextNode(c))));
    let flipped = 0;
    bits.forEach((b, i) => {
      const f = prevBits && prevBits[i] !== b;
      if (f) flipped++;
      cells[i].className = `${b ? 'on' : ''}${f ? ' flip' : ''}`;
    });
    stats.textContent = prevBits ? `${flipped} of 256 bits flipped (${Math.round((flipped / 256) * 100)}%) compared with the previous version.` : 'Now change one letter.';
    if (prevBits) document.dispatchEvent(new CustomEvent('hash:update', { detail: { text: input.value, bits, prevBits } }));
    prevHex = hex;
    prevBits = bits;
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(run, 220);
  });
  $('#hash-nudge').addEventListener('click', () => {
    const v = input.value || 'a';
    const idx = [...v].map((c, i) => (/[a-z]/i.test(c) ? i : -1)).filter((i) => i >= 0);
    const i = idx.length ? idx[Math.floor(Math.random() * idx.length)] : 0;
    const c = v[i] || 'a';
    let n = c;
    while (n.toLowerCase() === c.toLowerCase()) n = 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)];
    if (c === c.toUpperCase() && /[a-z]/i.test(c)) n = n.toUpperCase();
    input.value = v.slice(0, i) + n + v.slice(i + 1);
    run();
  });
  run();
}

/* ============================================================
   2f. Real ECDSA signatures
   ============================================================ */
function setupSigDemo() {
  if (!$('#sig-msg')) return;
  const msg = $('#sig-msg');
  const sigOut = $('#sig-value');
  const res = $('#sig-result');
  const signBtn = $('#sig-sign');
  const verBtn = $('#sig-verify');
  if (!subtle) {
    res.textContent = 'Web Crypto isn’t available here (it needs a secure https:// page).';
    signBtn.disabled = true;
    return;
  }
  const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
  const SIGN = { name: 'ECDSA', hash: 'SHA-256' };
  let st = null;
  signBtn.addEventListener('click', async () => {
    const pair = await subtle.generateKey(ALG, false, ['sign', 'verify']);
    const sig = new Uint8Array(await subtle.sign(SIGN, pair.privateKey, enc.encode(msg.value)));
    st = { pair, sig, signed: msg.value };
    sigOut.textContent = toHex(sig);
    res.className = '';
    res.textContent = 'Signed with Alice’s private key. Now Bob can verify, or Eve can edit the text first.';
    verBtn.disabled = false;
  });
  verBtn.addEventListener('click', async () => {
    const ok = await subtle.verify(SIGN, st.pair.publicKey, st.sig, enc.encode(msg.value));
    res.className = ok ? 'result-ok' : 'result-bad';
    res.textContent = ok
      ? '✓ Valid. Checked with Alice’s public key: she signed exactly this text.'
      : `✗ Invalid. The text no longer matches what Alice signed (“${st.signed.slice(0, 60)}${st.signed.length > 60 ? '…' : ''}”).`;
  });
}

/* ============================================================
   2g. TLS step-through
   ============================================================ */
const TLS_STEPS = [
  { chips: ['kex'], text: '1 · Hello. Your browser says hello and sends its half of a key exchange: a “paint mixture”.', msgs: [['→', 'hello + my mixture', 'kex']] },
  { chips: ['kex', 'sig'], text: '2 · The website replies with its own mixture, plus its certificate: an ID card signed by an authority your browser already trusts.', msgs: [['←', 'my mixture + certificate', 'kex']] },
  { chips: ['sig', 'hash'], text: '3 · The website signs a fingerprint of the conversation so far with its private key. Your browser checks it. Now it knows this is the real site, not Eve.', msgs: [['←', 'signature over the handshake', 'sig']] },
  { chips: ['kex', 'hash'], text: '4 · Both sides combine the mixtures into the same secret, and hash it into fresh encryption keys. Eve saw every message, but has neither secret.', msgs: [] },
  { chips: ['sym', 'hash'], text: '5 · From now on every byte is encrypted with fast symmetric encryption (AES or ChaCha20), and each piece is tamper-checked. The padlock appears.', msgs: [['⇄', 'encrypted data', 'sym']] },
];
function setupTls() {
  if (!$('#tls-svg')) return;
  const svg = $('#tls-svg');
  const text = $('#tls-step-text');
  const count = $('#tls-count');
  let i = 0;
  const draw = () => {
    const shown = TLS_STEPS.slice(0, i + 1).flatMap((s, k) => s.msgs.map((m) => [...m, k === i]));
    let rows = '';
    shown.forEach(([dir, label, kind, cur], r) => {
      const y = 60 + r * 46;
      const col = cur ? 'var(--accent-ink)' : 'var(--muted)';
      const [x1, x2] = dir === '←' ? [600, 200] : [200, 600];
      rows += `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${col}" stroke-width="${cur ? 3 : 2}" marker-end="url(#tlsah)" ${dir === '⇄' ? 'marker-start="url(#tlsah)"' : ''}/>`;
      rows += `<text x="400" y="${y - 9}" text-anchor="middle" font-size="15" fill="${col}" font-weight="${cur ? 700 : 500}" font-family="system-ui, sans-serif">${label}</text>`;
    });
    const key = i >= 3 ? `<g><rect x="80" y="210" width="80" height="26" rx="13" fill="var(--accent)"/><text x="120" y="228" text-anchor="middle" font-size="13" font-weight="700" fill="#1b1404" font-family="system-ui">same key</text><rect x="640" y="210" width="80" height="26" rx="13" fill="var(--accent)"/><text x="680" y="228" text-anchor="middle" font-size="13" font-weight="700" fill="#1b1404" font-family="system-ui">same key</text></g>` : '';
    const lock = i >= 4 ? `<g transform="translate(372 196)"><path d="M10 22v-8a18 18 0 0 1 36 0v8" fill="none" stroke="var(--good)" stroke-width="6"/><rect x="0" y="22" width="56" height="40" rx="8" fill="var(--good)"/></g>` : '';
    svg.innerHTML = `<defs><marker id="tlsah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--muted)"/></marker></defs>
      <circle cx="120" cy="150" r="34" fill="var(--alice)"/><text x="120" y="200" text-anchor="middle" font-size="15" font-weight="700" fill="var(--ink)" font-family="system-ui">Your browser</text>
      <rect x="646" y="116" width="68" height="68" rx="10" fill="var(--bob)"/><text x="680" y="200" text-anchor="middle" font-size="15" font-weight="700" fill="var(--ink)" font-family="system-ui">The website</text>
      <path d="M400 252 l18 32 h-36 z" fill="var(--eve)"/><text x="430" y="278" font-size="13" fill="var(--eve)" font-family="system-ui">Eve watches everything</text>
      ${rows}${key}${lock}`;
    text.textContent = TLS_STEPS[i].text;
    count.textContent = `Step ${i + 1} of ${TLS_STEPS.length}`;
    $$('#tls-stepper .block-chip').forEach((c) => c.classList.toggle('on', TLS_STEPS[i].chips.includes(c.dataset.chip)));
    $('#tls-back').disabled = i === 0;
    $('#tls-next').disabled = i === TLS_STEPS.length - 1;
  };
  $('#tls-back').addEventListener('click', () => {
    i = Math.max(0, i - 1);
    draw();
  });
  $('#tls-next').addEventListener('click', () => {
    i = Math.min(TLS_STEPS.length - 1, i + 1);
    draw();
  });
  draw();
}

/* ============================================================
   3. Timeline: filters, list, dialog, 2D/3D toggle
   ============================================================ */
let timelineView = '3d';
function setTimelineView(v) {
  timelineView = v;
  $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  const wrap = $('#tl3d-wrap');
  wrap.hidden = v !== '3d';
  $('#tl-list').hidden = v === '3d';
  const s = scenes.find((x) => x.name === 'timeline');
  if (v === '3d' && s && !s.stage && !s.fallback) loadScene(s);
}

async function setupTimeline() {
  if (!$('#tl-list')) return;
  const { events, categories } = await data.timeline;
  const dlg = $('#tl-dialog');
  ctx.openEvent = (ev) => {
    const cat = categories[ev.category];
    $('#tl-dialog-meta').textContent = `${ev.year} · ${cat.label}${ev.broken ? ' · Broken' : ''}${ev.future ? ' · Planned' : ''}`;
    $('#tl-dialog-title').textContent = ev.title;
    $('#tl-dialog-desc').textContent = ev.desc;
    $('#tl-dialog-details').textContent = ev.details;
    $('#tl-dialog-why').textContent = `Why it mattered: ${ev.why}`;
    $('#tl-dialog-verify').textContent = `Date note: ${ev.verify}`;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  };

  const list = $('#tl-list');
  events.forEach((ev) => {
    const cat = categories[ev.category];
    list.append(
      el(
        'li',
        { class: `tl-item${ev.future ? ' future' : ''}`, style: `--cat:${cat.color}`, 'data-cat': ev.category },
        el('span', { class: 'cat', text: cat.label + (ev.future ? ' · planned' : '') }),
        el('div', {}, el('span', { class: 'yr', text: ev.year }), ev.broken ? el('span', { class: 'broken', text: '✗ BROKEN' }) : null),
        el('h3', { text: ev.title }),
        el('p', { text: ev.desc }),
        el('p', { class: 'why', text: `Why it mattered: ${ev.why}` }),
        el('button', { class: 'btn ghost', type: 'button', text: 'Details', 'aria-label': `Details: ${ev.title}`, onclick: () => ctx.openEvent(ev) })
      )
    );
  });

  const filters = $('#tl-filters');
  const chips = [['all', 'All eras', null], ...Object.entries(categories).map(([k, c]) => [k, c.label, c.color])].map(([k, label, color]) => {
    const b = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(k === 'all'), 'data-cat': k }, color ? el('span', { class: 'sw', style: `background:${color}`, 'aria-hidden': 'true' }) : null, label);
    b.addEventListener('click', () => {
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
      $$('.tl-item', list).forEach((li) => (li.hidden = k !== 'all' && li.dataset.cat !== k));
      document.dispatchEvent(new CustomEvent('timeline:filter', { detail: k }));
    });
    filters.append(b);
    return b;
  });

  $$('[data-view]').forEach((b) => b.addEventListener('click', () => setTimelineView(b.dataset.view)));
  const s = scenes.find((x) => x.name === 'timeline');
  if (window.innerWidth < 700 || s?.fallback) setTimelineView('list');
}

/* ============================================================
   4. Which lock for which door?
   ============================================================ */
const ICONS = {
  globe: '<circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M4 16h24M16 4c5 4 5 20 0 24M16 4c-5 4-5 20 0 24" fill="none" stroke="currentColor" stroke-width="2"/>',
  bubble: '<path d="M5 7h22v14H14l-6 5v-5H5z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>',
  key: '<circle cx="10" cy="16" r="6" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M16 16h12M24 16v5M28 16v4" stroke="currentColor" stroke-width="2.5"/>',
  box: '<rect x="5" y="9" width="22" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M5 14h22" stroke="currentColor" stroke-width="2.5"/>',
  seal: '<circle cx="16" cy="14" r="8" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M11 21l-3 8 5-2 3 3 2-8M21 21l3 8-5-2" fill="none" stroke="currentColor" stroke-width="2"/>',
  hourglass: '<path d="M8 4h16M8 28h16M10 4c0 8 12 8 12 12s-12 4-12 12M22 4c0 8-12 8-12 12s12 4 12 12" fill="none" stroke="currentColor" stroke-width="2.5"/>',
  chip: '<rect x="9" y="9" width="14" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M13 5v4M19 5v4M13 23v4M19 23v4M5 13h4M5 19h4M23 13h4M23 19h4" stroke="currentColor" stroke-width="2"/>',
  glovebox: '<rect x="4" y="8" width="24" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="11" cy="17" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="21" cy="17" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/>',
  eye: '<path d="M3 16c4-7 22-7 26 0-4 7-22 7-26 0z" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="16" cy="16" r="4" fill="currentColor"/><path d="M5 27L27 5" stroke="currentColor" stroke-width="2.5"/>',
};
const qClass = (q) => (q === 'Yes' ? 'q-yes' : q === 'Partly' ? 'q-partly' : 'q-no');

async function setupWhichLock() {
  if (!$('#wl-grid')) return;
  const { scenarios } = await data.scenarios;
  const grid = $('#wl-grid');
  const panel = $('#wl-panel');
  const tbody = $('#wl-tbody');
  const cards = scenarios.map((s, i) => {
    const b = el('button', { class: 'wl-card', type: 'button', 'aria-pressed': String(i === 0), 'aria-controls': 'wl-panel', role: 'listitem' });
    b.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true">${ICONS[s.shape] || ICONS.box}</svg><span>${s.title}</span>`;
    b.addEventListener('click', () => select(i, true));
    grid.append(b);
    return b;
  });
  function select(i, focus) {
    const s = scenarios[i];
    cards.forEach((c, k) => c.setAttribute('aria-pressed', String(k === i)));
    panel.innerHTML = '';
    panel.append(
      el('h3', { text: s.title }),
      el(
        'dl',
        {},
        el('dt', { text: 'Use' }),
        el('dd', {}, el('strong', { text: s.use })),
        el('dt', { text: 'Why, in plain English' }),
        el('dd', { text: s.why }),
        el('dt', { text: 'Analogy' }),
        el('dd', { text: s.analogy }),
        el('dt', { text: 'Avoid' }),
        el('dd', { class: 'avoid', text: s.avoid }),
        el('dt', { text: 'Quantum-safe?' }),
        el('dd', {}, el('span', { class: `q-badge ${qClass(s.quantum)}`, text: s.quantum }), ' ', s.quantumNote)
      )
    );
    if (focus && window.innerWidth < 820) panel.focus({ preventScroll: false });
  }
  select(0, false);
  scenarios.forEach((s) => {
    tbody.append(
      el(
        'tr',
        {},
        el('th', { scope: 'row', 'data-label': 'Scenario', text: s.title }),
        el('td', { 'data-label': 'Use', text: s.use }),
        el('td', { 'data-label': 'Avoid', text: s.avoid }),
        el('td', { 'data-label': 'Quantum-safe?' }, el('span', { class: `q-badge ${qClass(s.quantum)}`, text: s.quantum }))
      )
    );
  });
  $$('[data-wl-view]').forEach((b) =>
    b.addEventListener('click', () => {
      const table = b.dataset.wlView === 'table';
      $$('[data-wl-view]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('#wl-cards').hidden = table;
      $('#wl-table-wrap').hidden = !table;
    })
  );
}

/* ============================================================
   5. Risks: chain + quiz
   ============================================================ */
const CHAIN = ['Old algorithms', 'Bugs', 'Randomness', 'Human error', 'Side channels', 'The maths', 'Backdoors', 'Supply chain', 'Homemade crypto', 'Harvest now', 'Slow migration'];
function setupRisks() {
  if (!$('#chain')) return;
  const svg = $('#chain');
  const cards = $$('#risk-grid .risk');
  let html = '';
  CHAIN.forEach((name, i) => {
    const x = 48 + i * 90.4;
    const maths = name === 'The maths';
    const weak = name === 'Human error';
    const order = [0, 1, 2, 3, 4, -1, 5, 6, 7, 8, 9];
    const idx = order[i];
    const stroke = maths ? 'var(--good)' : weak ? 'var(--bad)' : 'var(--muted)';
    const w = maths ? 12 : 6;
    const shape = i % 2 === 0 ? `<ellipse cx="${x}" cy="70" rx="50" ry="30" fill="none" stroke="${stroke}" stroke-width="${w}"/>` : `<rect x="${x - 50}" y="62" width="100" height="16" rx="8" fill="none" stroke="${stroke}" stroke-width="${w}"/>`;
    const crack = weak ? `<path d="M${x + 38} 48 l-8 12 l8 6 l-8 12" stroke="var(--bg)" stroke-width="6" fill="none"/>` : '';
    html += `<g class="link" tabindex="0" data-idx="${idx}" role="img" aria-label="${name}${maths ? ': strong' : weak ? ': cracked, the weakest link' : ''}">${shape}${crack}<text x="${x}" y="${i % 2 === 0 ? 125 : 112}" text-anchor="middle" font-size="13" font-weight="${maths ? 800 : 600}" fill="${maths ? 'var(--good)' : weak ? 'var(--bad)' : 'var(--ink)'}" font-family="system-ui">${name}</text>${maths ? `<text x="${x}" y="145" text-anchor="middle" font-size="11" fill="var(--good)" font-family="system-ui">rarely the problem</text>` : ''}${weak ? `<text x="${x}" y="145" text-anchor="middle" font-size="11" fill="var(--bad)" font-family="system-ui">often the weakest</text>` : ''}</g>`;
  });
  svg.innerHTML = html;
  const hl = (idx, on) => {
    cards.forEach((c, k) => c.classList.toggle('hl', on && k === idx));
    $$('.link', svg).forEach((l) => l.classList.toggle('hl', on && Number(l.dataset.idx) === idx));
  };
  $$('.link', svg).forEach((l) => {
    const idx = Number(l.dataset.idx);
    ['mouseenter', 'focus'].forEach((ev) => l.addEventListener(ev, () => hl(idx, true)));
    ['mouseleave', 'blur'].forEach((ev) => l.addEventListener(ev, () => hl(idx, false)));
  });
  cards.forEach((c, k) => {
    c.addEventListener('mouseenter', () => hl(k, true));
    c.addEventListener('mouseleave', () => hl(k, false));
  });

  // Quiz
  const QUIZ = [
    { q: 'A shopping website stores customers’ passwords hashed with plain MD5.', a: 'risky', exp: 'MD5 is fast and broken. Stolen MD5 hashes can be cracked by trying billions of guesses a second. Use a slow, salted hash such as Argon2id or bcrypt.' },
    { q: 'Your laptop has full-disk encryption turned on, using AES-256, with a strong password.', a: 'safe', exp: 'AES-256 is the modern standard and is expected to resist even quantum computers. A strong password protects the key.' },
    { q: 'A start-up invents its own clever cipher for the payments in its app, and keeps the design secret.', a: 'risky', exp: 'Homemade, secret designs almost always fail once someone examines them. Use public, well-reviewed standards and libraries.' },
    { q: 'You use an end-to-end encrypted messenger and check your friend’s safety number in person.', a: 'safe', exp: 'End-to-end encryption keeps the provider out, and checking safety numbers makes sure nobody is impersonating your friend.' },
    { q: 'A hospital protects patient records that must stay private for 25 years, using only RSA to set up its keys.', a: 'risky', exp: '“Harvest now, decrypt later”: data recorded today could be decrypted by a future quantum computer. Long-lived secrets need post-quantum (hybrid) key exchange now.' },
  ];
  const list = $('#quiz-list');
  const score = $('#quiz-score');
  let answered = 0;
  let correct = 0;
  QUIZ.forEach((item) => {
    const exp = el('p', { class: 'exp', 'aria-live': 'polite' });
    const btns = ['safe', 'risky'].map((choice) =>
      el('button', {
        class: 'btn',
        type: 'button',
        text: choice === 'safe' ? 'Safe' : 'Risky',
        onclick: () => {
          btns.forEach((b) => (b.disabled = true));
          const ok = choice === item.a;
          answered++;
          if (ok) correct++;
          exp.replaceChildren(el('strong', { class: ok ? 'result-ok' : 'result-bad', text: ok ? '✓ Right. ' : '✗ Not quite. ' }), `It’s ${item.a}. ${item.exp}`);
          if (answered === QUIZ.length) score.textContent = `You got ${correct} of ${QUIZ.length}. ${correct === QUIZ.length ? 'A natural security engineer.' : 'Every one of these mistakes happens in the real world.'}`;
        },
      })
    );
    list.append(el('li', {}, el('p', { class: 'q', text: item.q }), el('div', { class: 'row' }, btns), exp));
  });
}

/* ============================================================
   6. History pattern stepper
   ============================================================ */
const WAVES = [
  { name: 'Telegraph (1840s)', stages: ['Messages race along wires in minutes.', 'Telegraph clerks read every message they send.', 'Commercial codebooks hide business messages, and save money on per-word fees.', 'Codebooks become a standard business tool.'] },
  { name: 'Radio (early 1900s)', stages: ['Armies and ships talk by radio.', 'Anyone with a receiver can listen in.', 'Militaries adopt machine ciphers such as Enigma.', 'Codebreaking becomes industrial (Bletchley Park); cipher machines become standard military kit.'] },
  { name: 'Computers (1950s–70s)', stages: ['Banks and governments store data on computers.', 'Data can be copied silently and in bulk.', 'Standard digital ciphers (DES) and public-key cryptography are invented.', 'DES becomes a US standard in 1977.'] },
  { name: 'The internet (1990s)', stages: ['The web connects millions of strangers.', 'Traffic crosses networks nobody controls.', 'SSL/TLS and PGP bring strong encryption to everyone.', 'TLS becomes the web’s standard, after the “Crypto Wars” over government access and export controls.'] },
  { name: 'Smartphones & messaging (2010s)', stages: ['Billions carry a networked computer in their pocket.', 'Providers and intruders can read messages stored on servers.', 'End-to-end encryption (the Signal protocol).', 'End-to-end encryption becomes the default in major messaging apps.'] },
  { name: 'Cloud computing', stages: ['Organisations rent other people’s computers.', 'The cloud provider, or an intruder there, can see the data.', 'Encryption at rest, confidential computing, homomorphic encryption research.', 'Encryption at rest becomes a default; computing on encrypted data is maturing.'] },
  { name: 'Blockchain', stages: ['Digital money without a central bank.', 'Anyone could forge or double-spend digital coins.', 'Hashes and signatures make the ledger tamper-evident.', 'Cryptography becomes the foundation of digital money.'] },
  { name: 'Quantum computing (now)', stages: ['Quantum computers are being built.', 'A big one could break RSA and elliptic curves; data can be harvested today.', 'Post-quantum cryptography: ML-KEM, ML-DSA, SLH-DSA.', 'Standards published in 2024; a global migration is under way, with 2030 and 2035 deadlines.'] },
];
function setupPattern() {
  if (!$('#pattern-track')) return;
  const items = $$('#pattern-track li');
  const grid = $('#wave-grid');
  let w = 0;
  let s = 0;
  const chips = WAVES.map((wave, k) => {
    const b = el('button', { class: 'chip', type: 'button', text: wave.name, 'aria-pressed': String(k === 0) });
    b.addEventListener('click', () => {
      w = k;
      s = 3;
      draw();
    });
    grid.append(b);
    return b;
  });
  function draw() {
    const wave = WAVES[w];
    items.forEach((li, k) => {
      li.classList.toggle('done', k <= s);
      li.classList.toggle('current', k === s);
      $('.stage-text', li).textContent = k <= s ? wave.stages[k] : '';
    });
    chips.forEach((c, k) => c.setAttribute('aria-pressed', String(k === w)));
    $('#pattern-count').textContent = `${wave.name} · step ${s + 1} of 4`;
    $('#pattern-back').disabled = w === 0 && s === 0;
    $('#pattern-next').textContent = s === 3 ? (w < WAVES.length - 1 ? 'Next wave' : 'Start over') : 'Next';
  }
  $('#pattern-next').addEventListener('click', () => {
    if (s < 3) s++;
    else {
      w = (w + 1) % WAVES.length;
      s = 0;
    }
    draw();
  });
  $('#pattern-back').addEventListener('click', () => {
    if (s > 0) s--;
    else if (w > 0) {
      w--;
      s = 3;
    }
    draw();
  });
  draw();
}

/* ============================================================
   7. Checklist
   ============================================================ */
function setupChecklist() {
  if (!$('#checklist')) return;
  const boxes = $$('#checklist input');
  const out = $('#checklist-score');
  const update = () => {
    const n = boxes.filter((b) => b.checked).length;
    out.textContent = n === 0 ? 'Tick the ones your organisation already does.' : n === boxes.length ? 'All six: you’re ready for the next migration.' : `${n} of ${boxes.length} done.`;
  };
  boxes.forEach((b) => b.addEventListener('change', update));
  update();
}

/* ============================================================
   Boot
   ============================================================ */
function safe(fn, name) {
  try {
    const r = fn();
    if (r && r.catch) r.catch((e) => console.warn(`${name} failed`, e));
  } catch (e) {
    console.warn(`${name} failed`, e);
  }
}
setupNav();
setupScenes();
safe(setupGlossary, 'glossary');
safe(setupCaesar, 'caesar');
safe(setupAesDemo, 'aes demo');
safe(setupHashDemo, 'hash demo');
safe(setupSigDemo, 'signature demo');
safe(setupTls, 'tls');
safe(setupTimeline, 'timeline');
safe(setupWhichLock, 'which lock');
safe(setupRisks, 'risks');
safe(setupPattern, 'pattern');
safe(setupChecklist, 'checklist');
