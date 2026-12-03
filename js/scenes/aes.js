// Scene 3 — AES as a transforming cube.
// The 16-byte AES state is a 4x4 grid of blocks; colour = byte value.
// Each round: SubBytes (blocks flip to a new colour via a lookup table),
// ShiftRows (rows slide left by 0/1/2/3), MixColumns (columns twist and
// blend), AddRoundKey (a translucent key layer descends and merges).
// Values come from a teaching model that is checked against Web Crypto.

import { THREE, PAL, glow, roundedBox } from '../lib/stage.js';
import { seg, ease, enc, toHex } from '../lib/util.js';
import { trace, verifyAgainstWebCrypto } from '../lib/aes-teaching.js';

export const options = { camera: [2.6, 1.8, 11], target: [0, 0.3, 0] };

const GAP = 1.12;
const PLAIN = 'Meet me at 9pm!!';
const KEY = 'a secret key 123';
const posOf = (j) => {
  const r = j % 4;
  const c = Math.floor(j / 4);
  return new THREE.Vector3((c - 1.5) * GAP, (1.5 - r) * GAP, 0);
};
// colour = byte value: hue walks the full wheel, lightness varies a little
const byteColor = (b, out = new THREE.Color()) => out.setHSL(b / 256, 0.78, 0.3 + (b % 5) * 0.035);

export function build(stage, ui) {
  const { scene } = stage;
  const plain = enc.encode(PLAIN);
  const key = enc.encode(KEY);
  const { rounds, keys, output } = trace(plain, key);
  let round = 1;
  let auto = false;
  let showBytes = false;

  const geo = roundedBox(0.92, 0.92, 0.92, 0.12);
  const blocks = [];
  const labels = [];
  for (let j = 0; j < 16; j++) {
    const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.5 }));
    m.position.copy(posOf(j));
    scene.add(m);
    blocks.push(m);
    const l = stage.label('', { className: 'byte', parent: m, position: [0, 0, 0.5] });
    l.visible = false;
    labels.push(l);
  }

  // The key layer: thin translucent plates in this round's key colours.
  const keyLayer = new THREE.Group();
  const plates = [];
  for (let j = 0; j < 16; j++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.96, 0.08), new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.55, roughness: 0.1, transmission: 0, emissive: PAL.accent, emissiveIntensity: 0.15 }));
    p.position.copy(posOf(j));
    keyLayer.add(p);
    plates.push(p);
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(4.6, 4.6, 0.04), new THREE.MeshBasicMaterial({ color: PAL.accent, wireframe: true, transparent: true, opacity: 0.6 }));
  keyLayer.add(frame);
  scene.add(keyLayer);
  const keyTag = stage.label('Round key', { className: 'tag key', parent: keyLayer, position: [0, 2.6, 0] });

  const rowTags = [0, 1, 2, 3].map((r) => stage.label('', { className: 'tag dim', position: [-2.75, (1.5 - r) * GAP, 0] }));
  const roundOut = ui.extra.querySelector('[data-out="round"]');
  const ioOut = ui.extra.querySelector('[data-out="aes-io"]');
  const checkOut = ui.extra.querySelector('[data-out="aes-check"]');
  if (ioOut) ioOut.innerHTML = `Message <code>${PLAIN}</code> + key <code>${KEY}</code> → after 10 rounds <code>${toHex(output)}</code>`;
  (crypto.subtle ? verifyAgainstWebCrypto(plain, key) : Promise.reject(new Error('no Web Crypto')))
    .then((ok) => checkOut && (checkOut.textContent = ok ? "✓ These are real AES values: they match your browser's built-in AES." : '⚠ Teaching model did not match Web Crypto.'))
    .catch(() => checkOut && (checkOut.textContent = ''));

  const ca = new THREE.Color();
  const cb = new THREE.Color();
  function setBlock(j, { pos, color, rotY = 0, rotX = 0, scale = 1, bytes }) {
    const m = blocks[j];
    m.position.copy(pos);
    m.material.color.copy(color);
    m.rotation.set(rotX, rotY, 0);
    m.scale.setScalar(scale);
    labels[j].visible = showBytes;
    if (showBytes) labels[j].element.textContent = bytes.toString(16).padStart(2, '0');
  }

  function apply(i, p) {
    const S = rounds[round];
    const from = S[i];
    const to = S[i + 1];
    keyLayer.visible = false;
    if (roundOut) roundOut.textContent = `Round ${round} of 10`;
    rowTags.forEach((t, r) => {
      t.visible = i === 1;
      t.element.textContent = r === 0 ? 'stays' : `← ${r}`;
    });

    for (let j = 0; j < 16; j++) {
      const r = j % 4;
      const c = Math.floor(j / 4);
      const home = posOf(j);
      if (i === 0) {
        // SubBytes: each block flips over and comes back a new colour.
        const k = ease(seg(p, j * 0.035, j * 0.035 + 0.45));
        const show = k < 0.5 ? from[j] : to[j];
        setBlock(j, { pos: home.clone().setZ(Math.sin(Math.PI * k) * 0.5), color: byteColor(show, ca), rotY: Math.PI * k, bytes: show });
      } else if (i === 1) {
        // ShiftRows: block at column c moves to column c - r (wrapping).
        const k = ease(seg(p, 0.1 + r * 0.08, 0.75 + r * 0.06));
        const nc = (c - r + 4) % 4;
        const dest = posOf(r + 4 * nc);
        const pos = home.clone().lerp(dest, k);
        if (c - r < 0) pos.z = Math.sin(Math.PI * k) * 1.6; // wrap around in front
        setBlock(j, { pos, color: byteColor(from[j], ca), bytes: from[j] });
      } else if (i === 2) {
        // MixColumns: columns twist and their colours blend.
        const k = ease(seg(p, c * 0.12 + r * 0.04, c * 0.12 + r * 0.04 + 0.5));
        const same = round === 10;
        byteColor(from[j], ca);
        byteColor(to[j], cb);
        const col = same ? ca : ca.clone().lerp(cb, seg(k, 0.3, 0.8));
        setBlock(j, {
          pos: home.clone().setZ(same ? 0 : Math.sin(Math.PI * k) * 0.45),
          color: col,
          rotY: same ? 0 : 2 * Math.PI * k,
          bytes: k < 0.55 ? from[j] : to[j],
        });
      } else {
        // AddRoundKey: key plates descend, press in, and merge.
        const merge = seg(p, 0.55, 0.85);
        const show = merge < 0.5 ? from[j] : to[j];
        setBlock(j, { pos: home, color: byteColor(show, ca), scale: 1 + 0.08 * Math.sin(Math.PI * merge), bytes: show });
      }
    }

    if (i === 3) {
      keyLayer.visible = p < 0.92;
      const down = ease(seg(p, 0, 0.5));
      keyLayer.position.set(0, (1 - down) * 5.5, 0.62 - 0.5 * ease(seg(p, 0.5, 0.8)));
      const fade = 1 - seg(p, 0.6, 0.92);
      plates.forEach((pl, j) => {
        byteColor(keys[round][j], pl.material.color);
        pl.material.opacity = 0.6 * fade;
      });
      frame.material.opacity = 0.6 * fade;
      keyTag.visible = p < 0.6;
    } else keyTag.visible = false;
  }

  const steps = [
    { dur: 2.2, caption: () => `Round ${round} · Swap. Every block is replaced using a fixed lookup table, so its colour changes in a way that's hard to predict.` },
    { dur: 2.2, caption: () => `Round ${round} · Shift. The second row slides one place left, the third two, the fourth three. Each column now holds blocks from every column.` },
    { dur: 2.2, caption: () => (round === 10 ? 'Round 10 · The last round skips the mixing step. (This makes decryption tidier, and costs no security.)' : `Round ${round} · Mix. Each column is stirred so every block affects all four blocks in its column.`) },
    { dur: 2.4, caption: () => `Round ${round} · Add the key. A layer made from this round's key is merged in. Without the key, none of the steps can be undone.` },
  ];

  let player;
  const setRound = (r) => {
    round = Math.max(1, Math.min(10, r));
    if (player) player.loop = round < 10 || auto;
  };
  const btn = (a) => ui.extra.querySelector(`[data-action="${a}"]`);
  btn('round-prev')?.addEventListener('click', () => {
    auto = false;
    player.speed = 1;
    setRound(round - 1);
    player.restart({ play: false });
  });
  btn('round-next')?.addEventListener('click', () => {
    auto = false;
    player.speed = 1;
    setRound(round + 1);
    player.restart({ play: false });
  });
  btn('round-ff')?.addEventListener('click', () => {
    auto = true;
    player.speed = 5;
    setRound(round >= 10 ? 1 : round);
    player.loop = true;
    player.restart({ play: true });
  });
  const bytesBtn = btn('bytes');
  bytesBtn?.addEventListener('click', () => {
    showBytes = !showBytes;
    bytesBtn.setAttribute('aria-pressed', String(showBytes));
    player.render();
  });

  return {
    steps,
    apply,
    loop: true,
    onLoop() {
      if (round < 10) setRound(round + 1);
      else {
        setRound(1);
      }
      if (round === 10) player.loop = false;
      if (auto && round === 10) {
        auto = false;
        player.speed = 2;
      }
    },
    init(p) {
      player = p;
    },
  };
}
