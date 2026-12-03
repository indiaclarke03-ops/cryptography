// Scene 2 — A generic three-rotor machine (teaching model).
// Wiring is generated from a fixed seed: it is NOT the wiring of any
// historical machine. No plugboard; rotors step like an odometer.
// Press a key: the right rotor steps, current flows right-to-left through
// the rotors, bounces off the reflector, returns by another route, and
// lights a lamp. The same key gives a different letter next time.

import { THREE, PAL, glossy, glow, canvasTexture, revealTube } from '../lib/stage.js';
import { seg, ease, mulberry32, el } from '../lib/util.js';

export const options = { camera: [3.4, 2.6, 7.6], target: [0, 0, 0] };

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const RX = [-1.5, 0, 1.5]; // slow (left) .. fast (right)
const HALF = 0.36;
const RC = 0.8; // radius of the wiring contacts
const theta = (c) => (2 * Math.PI * (((c % 26) + 26) % 26 + 0.5)) / 26;
const at = (x, c, r = RC) => new THREE.Vector3(x, r * Math.sin(theta(c)), r * Math.cos(theta(c)));

function makeWiring(seed) {
  const rand = mulberry32(seed);
  const rotors = [0, 1, 2].map(() => {
    const a = [...Array(26).keys()];
    for (let i = 25; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    const inv = [];
    a.forEach((v, i) => (inv[v] = i));
    return { fwd: a, inv };
  });
  const order = [...Array(26).keys()];
  for (let i = 25; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const refl = [];
  for (let i = 0; i < 26; i += 2) {
    refl[order[i]] = order[i + 1];
    refl[order[i + 1]] = order[i];
  }
  return { rotors, refl };
}

function rimTexture() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#20284a';
  g.fillRect(0, 0, c.width, c.height);
  const w = c.width / 26;
  for (let k = 0; k < 26; k++) {
    g.fillStyle = k % 2 ? '#262f55' : '#2b355f';
    g.fillRect(k * w, 0, w, c.height);
    g.save();
    g.translate(k * w + w / 2, c.height / 2);
    g.rotate(Math.PI / 2);
    g.fillStyle = '#f4f1e8';
    g.font = '700 54px ui-monospace, Menlo, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(ABC[k], 0, 2);
    g.restore();
  }
  return canvasTexture(c);
}

export function build(stage, ui) {
  const { scene } = stage;
  const wiring = makeWiring(1932);
  const pos = [0, 0, 0];

  // --- rotors ---
  const rimTex = rimTexture();
  const rotorGroups = RX.map((x) => {
    const g = new THREE.Group();
    g.position.x = x;
    const geo = new THREE.CylinderGeometry(1, 1, HALF * 2, 78, 1, false);
    geo.rotateZ(Math.PI / 2);
    const side = new THREE.MeshPhysicalMaterial({ map: rimTex, roughness: 0.35, clearcoat: 0.6, transparent: true, opacity: 0.82, depthWrite: false });
    const cap = new THREE.MeshPhysicalMaterial({ color: 0x2c3866, roughness: 0.25, transparent: true, opacity: 0.35, depthWrite: false, clearcoat: 1 });
    const mesh = new THREE.Mesh(geo, [side, cap, cap]);
    mesh.renderOrder = 2;
    g.add(mesh);
    // thumb-wheel ridges
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.035, 8, 78), glossy(0x9aa6cc, { metalness: 0.6 }));
    ring.rotation.y = Math.PI / 2;
    ring.position.x = HALF;
    g.add(ring);
    const ring2 = ring.clone();
    ring2.position.x = -HALF;
    g.add(ring2);
    // contacts on both faces
    const contacts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), glossy(0xd9c58f, { metalness: 0.8, roughness: 0.3 }), 52);
    const m = new THREE.Matrix4();
    for (let c = 0; c < 26; c++) {
      contacts.setMatrixAt(c, m.makeTranslation(at(HALF, c)));
      contacts.setMatrixAt(26 + c, m.makeTranslation(at(-HALF, c)));
    }
    g.add(contacts);
    // axle
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, HALF * 2 + 0.6, 16), glossy(0x5d6890, { metalness: 0.7 }));
    axle.rotation.z = Math.PI / 2;
    g.add(axle);
    scene.add(g);
    return g;
  });

  // reflector (left) and entry plate (right)
  const reflector = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.22, 64), glossy(0x7b86b0, { metalness: 0.55, roughness: 0.3 }));
  reflector.rotation.z = Math.PI / 2;
  reflector.position.x = -2.75;
  scene.add(reflector);
  const entry = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.12, 64), glossy(0x39446f, { transparent: true, opacity: 0.6 }));
  entry.rotation.z = Math.PI / 2;
  entry.position.x = 2.75;
  scene.add(entry);
  stage.label('Reflector', { className: 'tag', position: [-2.75, -1.35, 0] });
  stage.label('Keys in, lamps out', { className: 'tag', position: [2.75, -1.35, 0] });
  ['Slow rotor', 'Middle rotor', 'Fast rotor'].forEach((t, i) => stage.label(t, { className: 'tag', position: [RX[i], -1.35, 0] }));
  // a marker for the "window" at the top of each rotor
  RX.forEach((x) => {
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 3), glow(PAL.accent));
    tri.position.set(x, 1.28, 0);
    tri.rotation.z = Math.PI;
    scene.add(tri);
  });

  const inLbl = stage.label('', { className: 'tag key' });
  const outLbl = stage.label('', { className: 'tag lamp' });

  // --- the signal path for one key press ---
  function trace(c0) {
    const fwd = [at(3.2, c0, RC), at(2.75, c0)];
    let c = c0;
    for (let r = 2; r >= 0; r--) {
      const x = RX[r];
      fwd.push(at(x + HALF, c));
      const { fwd: W } = wiring.rotors[r];
      const out = (W[(c + pos[r]) % 26] - pos[r] + 26) % 26;
      inside(fwd, x + HALF, x - HALF, c, out);
      c = out;
    }
    fwd.push(at(-2.64, c));
    const cRefl = wiring.refl[c];
    // across the reflector face
    const back = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const a = lerpAngle(theta(c), theta(cRefl), t);
      const r = RC - 0.45 * Math.sin(Math.PI * t);
      back.push(new THREE.Vector3(-2.64 - 0.05 * Math.sin(Math.PI * t), r * Math.sin(a), r * Math.cos(a)));
    }
    c = cRefl;
    for (let r = 0; r <= 2; r++) {
      const x = RX[r];
      back.push(at(x - HALF, c));
      const { inv } = wiring.rotors[r];
      const out = (inv[(c + pos[r]) % 26] - pos[r] + 26) % 26;
      inside(back, x - HALF, x + HALF, c, out);
      c = out;
    }
    back.push(at(2.75, c), at(3.2, c, RC));
    return { fwd, back, out: c, cRefl };
  }
  function inside(arr, x0, x1, c0, c1) {
    const a0 = theta(c0);
    const a1 = theta(c1);
    for (let i = 1; i <= 14; i++) {
      const t = i / 14;
      const a = lerpAngle(a0, a1, t);
      const r = RC - 0.28 * Math.sin(Math.PI * t);
      arr.push(new THREE.Vector3(x0 + (x1 - x0) * t, r * Math.sin(a), r * Math.cos(a)));
    }
  }

  let rec = null;
  let fwdTube = null;
  let backTube = null;
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), glow(0xffffff));
  scene.add(spark);
  const typed = [];
  const outs = [];

  function press(letter, log = true) {
    const c0 = ABC.indexOf(letter);
    if (c0 < 0) return;
    const before = pos.slice();
    pos[2] = (pos[2] + 1) % 26;
    if (pos[2] === 0) {
      pos[1] = (pos[1] + 1) % 26;
      if (pos[1] === 0) pos[0] = (pos[0] + 1) % 26;
    }
    const tr = trace(c0);
    [fwdTube, backTube].forEach((t) => {
      if (t) {
        scene.remove(t);
        t.geometry.dispose();
      }
    });
    fwdTube = revealTube(tr.fwd, { color: 0x6fd3ff, radius: 0.03 });
    backTube = revealTube(tr.back, { color: PAL.accent, radius: 0.03 });
    scene.add(fwdTube, backTube);
    rec = { letter, c0, before, after: pos.slice(), out: ABC[tr.out], outC: tr.out };
    if (log) {
      typed.push(letter);
      outs.push(rec.out);
    }
    if (typed.length > 18) {
      typed.shift();
      outs.shift();
    }
    inLbl.position.copy(at(3.35, c0, 1.05));
    outLbl.position.copy(at(3.35, tr.out, 1.05));
  }

  // --- page UI inside the figure ---
  const extra = ui.extra;
  const lampboard = extra.querySelector('.lampboard');
  const lamps = {};
  if (lampboard) {
    lampboard.replaceChildren();
    for (const L of ABC) lampboard.append((lamps[L] = el('span', { class: 'lamp', text: L, 'aria-hidden': 'true' })));
  }
  const windowOut = extra.querySelector('[data-out="windows"]');
  const logIn = extra.querySelector('[data-out="typed"]');
  const logOut = extra.querySelector('[data-out="cipher"]');
  const input = extra.querySelector('[data-action="type"]');
  const queue = [];
  let player;

  const showWindows = (p) => {
    if (windowOut) windowOut.textContent = p.map((v) => ABC[(v + 6) % 26]).join(' ');
  };

  function apply(i, p) {
    if (!rec) return;
    const { before, after } = rec;
    // step 0: the fast rotor (and maybe others) click forward
    const k = i === 0 ? ease(seg(p, 0.1, 0.8)) : 1;
    rotorGroups.forEach((g, r) => {
      let from = before[r];
      let to = after[r];
      if (to < from) to += 26;
      g.rotation.x = (2 * Math.PI * (from + (to - from) * k)) / 26;
    });
    showWindows(k >= 1 ? after : before);
    fwdTube.reveal(i === 1 ? ease(p) : i > 1 ? 1 : 0);
    backTube.reveal(i === 2 ? ease(p) : i > 2 ? 1 : 0);
    spark.visible = i === 1 || i === 2;
    if (i === 1) fwdTube.curve.getPoint(ease(p), spark.position);
    if (i === 2) backTube.curve.getPoint(ease(p), spark.position);
    const lit = i === 3;
    inLbl.element.textContent = `Key ${rec.letter}`;
    outLbl.element.textContent = `Lamp ${rec.out}`;
    outLbl.visible = lit;
    Object.values(lamps).forEach((l) => l.classList.remove('on', 'key'));
    lamps[rec.letter]?.classList.add('key');
    if (lit) lamps[rec.out]?.classList.add('on');
    if (logIn) logIn.textContent = typed.join('');
    if (logOut) logOut.textContent = (lit || typed.length === 0 ? outs : outs.slice(0, -1)).join('');
  }

  const steps = [
    { dur: 1.1, caption: () => `You press ${rec?.letter ?? 'a key'}. First, the fast rotor clicks forward one place, so the wiring is now in a new position.` },
    { dur: 2.0, caption: 'Electric current flows right to left through all three rotors. Each one swaps the letter for another.' },
    { dur: 2.0, caption: 'The reflector bounces it back through the rotors by a completely different route.' },
    { dur: 1.8, caption: () => `A lamp lights: ${rec?.letter} became ${rec?.out}. Press ${rec?.letter} again and you'll get a different letter, because the rotors have moved.` },
  ];

  input?.addEventListener('input', () => {
    const letters = input.value.toUpperCase().replace(/[^A-Z]/g, '');
    input.value = '';
    for (const L of letters) queue.push(L);
    if (!player) return;
    player.loop = false;
    if (!player.playing) {
      press(queue.shift());
      player.restart({ play: true });
    }
  });
  extra.querySelector('[data-action="aaaa"]')?.addEventListener('click', () => {
    queue.push(...'AAAAA');
    player.loop = false;
    if (!player.playing) {
      press(queue.shift());
      player.restart({ play: true });
    }
  });
  extra.querySelector('[data-action="reset-rotors"]')?.addEventListener('click', () => {
    pos.fill(0);
    typed.length = outs.length = 0;
    queue.length = 0;
    press('A', false);
    player.restart({ play: false });
  });

  press('A', false);

  return {
    steps,
    apply,
    loop: true,
    onLoop() {
      press(queue.length ? queue.shift() : 'A');
    },
    init(p) {
      player = p;
      ui.playBtn.addEventListener('click', () => {
        if (!queue.length) player.loop = true;
      });
    },
    tick(dt, t) {
      spark.scale.setScalar(1 + 0.3 * Math.sin(t * 20));
      if (player && !player.playing && player.t >= player.n - 1e-6 && queue.length) {
        press(queue.shift());
        player.restart({ play: true });
      }
      if (player) player.speed = 1 + Math.min(queue.length, 4) * 0.75;
    },
  };
}

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
}
