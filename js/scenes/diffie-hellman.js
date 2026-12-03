// Scene 4 — Diffie–Hellman as paint mixing.
// A public colour + each person's secret colour -> mixtures -> swap ->
// each adds their own secret -> both get the identical final colour.
// Eve collects the public colour and both mixtures, but not the secrets.
// Colour mixing is multiplicative (like paint): order doesn't matter,
// which is exactly why both sides land on the same colour.

import { THREE, PAL, figure, glow } from '../lib/stage.js';
import { seg, ease } from '../lib/util.js';

export const options = { camera: [0, 2.6, 10.5], target: [0, 0.1, -0.6] };

const mixColors = (...cs) => {
  const out = new THREE.Color(1, 1, 1);
  cs.forEach((c) => out.multiply(c));
  return new THREE.Color(Math.cbrt(out.r) ** (3 / cs.length), Math.cbrt(out.g) ** (3 / cs.length), Math.cbrt(out.b) ** (3 / cs.length));
};

export function build(stage, ui) {
  const { scene } = stage;
  const PUBLIC = new THREE.Color('#f4d24a');
  let secA = new THREE.Color('#e5405e');
  let secB = new THREE.Color('#3b7de8');

  const geo = new THREE.SphereGeometry(0.42, 48, 32);
  const paint = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.4 });
  const ball = (name) => {
    const m = new THREE.Mesh(geo, paint(0xffffff));
    m.name = name;
    scene.add(m);
    return m;
  };
  const B = {};
  'P0 PA PB PE SA SB dA dB MA MB MAe MBe dA2 dB2 FA FB'.split(' ').forEach((n) => (B[n] = ball(n)));

  // Figures and the open channel down the middle.
  const fa = figure('alice', 0.4);
  fa.position.set(-3.6, -1.6, 0.6);
  const fb = figure('bob', 0.4);
  fb.position.set(3.6, -1.6, 0.6);
  const fe = figure('eve', 0.4);
  fe.position.set(0, -1.6, -2.6);
  scene.add(fa, fb, fe);
  const channel = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 5.2), new THREE.MeshBasicMaterial({ color: 0x8fa2e0, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
  channel.rotation.y = Math.PI / 2;
  channel.position.set(0, 0.6, 0);
  scene.add(channel);
  const shelf = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.06, 48), new THREE.MeshStandardMaterial({ color: 0x2a2140, roughness: 0.6 }));
  shelf.position.set(0, -0.25, -2.6);
  scene.add(shelf);

  stage.label('Alice', { className: 'who alice', position: [-3.6, -2.45, 0.6] });
  stage.label('Bob', { className: 'who bob', position: [3.6, -2.45, 0.6] });
  stage.label('Eve', { className: 'who eve', position: [0, -2.45, -2.6] });
  stage.label('Open channel: anyone can watch', { className: 'tag dim', position: [0, 3.4, 0] });
  const L = {
    pub: stage.label('Public colour', { className: 'tag', position: [0, 3.0, 0] }),
    sa: stage.label('Alice’s secret', { className: 'tag alice', position: [-4.6, 1.35, 0] }),
    sb: stage.label('Bob’s secret', { className: 'tag bob', position: [4.6, 1.35, 0] }),
    eve: stage.label('Eve’s collection', { className: 'tag eve', position: [0, 0.75, -2.6] }),
    same: stage.label('Identical colour, never sent', { className: 'tag good', position: [0, 2.75, 0.6] }),
  };

  const slot = {
    pubA: new THREE.Vector3(-2.5, 0.6, 0.6),
    pubB: new THREE.Vector3(2.5, 0.6, 0.6),
    secA: new THREE.Vector3(-4.6, 0.6, 0.6),
    secB: new THREE.Vector3(4.6, 0.6, 0.6),
    eve: [new THREE.Vector3(-0.85, 0.25, -2.6), new THREE.Vector3(0, 0.25, -2.6), new THREE.Vector3(0.85, 0.25, -2.6)],
    center: new THREE.Vector3(0, 2.2, 0),
    finA: new THREE.Vector3(-1.6, 1.9, 0.6),
    finB: new THREE.Vector3(1.6, 1.9, 0.6),
  };
  const v = new THREE.Vector3();
  const arc = (a, b, k, h = 1.2) => v.copy(a).lerp(b, k).setY(a.y + (b.y - a.y) * k + Math.sin(Math.PI * k) * h).clone();

  function colours() {
    const mA = mixColors(PUBLIC, secA);
    const mB = mixColors(PUBLIC, secB);
    const f = mixColors(PUBLIC, secA, secB);
    const set = (n, c) => B[n].material.color.copy(c);
    ['P0', 'PA', 'PB', 'PE'].forEach((n) => set(n, PUBLIC));
    ['SA', 'dA', 'dA2'].forEach((n) => set(n, secA));
    ['SB', 'dB', 'dB2'].forEach((n) => set(n, secB));
    ['MA', 'MAe'].forEach((n) => set(n, mA));
    ['MB', 'MBe'].forEach((n) => set(n, mB));
    set('FA', f);
    set('FB', f);
  }
  colours();

  const show = (n, pos, s = 1) => {
    const b = B[n];
    b.visible = s > 0.01;
    b.position.copy(pos);
    b.scale.setScalar(Math.max(0.001, s));
    b.userData.base = s;
  };

  function apply(i, p) {
    Object.values(B).forEach((b) => (b.visible = false));
    Object.values(L).forEach((l) => (l.visible = false));
    L.pub.visible = i === 0;
    L.eve.visible = true;

    // Step 0: the public colour appears and copies go to everyone.
    if (i === 0) {
      show('P0', slot.center, ease(seg(p, 0, 0.3)) * (1 - seg(p, 0.85, 1)));
      const k = ease(seg(p, 0.35, 0.9));
      if (k > 0) {
        show('PA', arc(slot.center, slot.pubA, k, 0.6), 0.85);
        show('PB', arc(slot.center, slot.pubB, k, 0.6), 0.85);
        show('PE', arc(slot.center, slot.eve[0], k, 0.4), 0.55);
      }
      return;
    }
    show('PE', slot.eve[0], 0.55);

    // Step 1: secrets appear.
    const sIn = i === 1 ? ease(seg(p, 0.1, 0.7)) : 1;
    show('SA', slot.secA, 0.85 * sIn);
    show('SB', slot.secB, 0.85 * sIn);
    L.sa.visible = L.sb.visible = true;
    if (i === 1) {
      show('PA', slot.pubA, 0.85);
      show('PB', slot.pubB, 0.85);
      return;
    }

    // Step 2: a drop of each secret is mixed into the public colour.
    if (i === 2) {
      const travel = ease(seg(p, 0, 0.45));
      const merge = ease(seg(p, 0.45, 0.9));
      show('dA', slot.secA.clone().lerp(slot.pubA, travel), 0.45 * (1 - merge));
      show('dB', slot.secB.clone().lerp(slot.pubB, travel), 0.45 * (1 - merge));
      show('PA', slot.pubA, 0.85 * (1 - merge));
      show('PB', slot.pubB, 0.85 * (1 - merge));
      show('MA', slot.pubA, merge * (1 + 0.15 * Math.sin(Math.PI * merge)));
      show('MB', slot.pubB, merge * (1 + 0.15 * Math.sin(Math.PI * merge)));
      return;
    }

    // Step 3: swap the mixtures over the open channel; Eve copies both.
    if (i === 3) {
      const k = ease(seg(p, 0.05, 0.85));
      const mid = new THREE.Vector3(0, 1.5, 0.6);
      show('MA', arc(slot.pubA, slot.pubB, k, 1.3), 1);
      show('MB', arc(slot.pubB, slot.pubA, k, 0.7), 1);
      const ke = ease(seg(p, 0.45, 1));
      if (ke > 0) {
        show('MAe', arc(mid, slot.eve[1], ke, 0.2), 0.55);
        show('MBe', arc(mid, slot.eve[2], ke, 0.2), 0.55);
      }
      return;
    }
    show('MAe', slot.eve[1], 0.55);
    show('MBe', slot.eve[2], 0.55);

    // Step 4: add your own secret to what you received.
    const travel = ease(seg(p, 0, 0.35));
    const merge = ease(seg(p, 0.35, 0.65));
    const rise = ease(seg(p, 0.65, 0.95));
    show('dA2', slot.secA.clone().lerp(slot.pubA, travel), 0.45 * (1 - merge));
    show('dB2', slot.secB.clone().lerp(slot.pubB, travel), 0.45 * (1 - merge));
    show('MB', slot.pubA, 1 - merge);
    show('MA', slot.pubB, 1 - merge);
    show('FA', slot.pubA.clone().lerp(slot.finA, rise), merge * (1 + 0.35 * rise));
    show('FB', slot.pubB.clone().lerp(slot.finB, rise), merge * (1 + 0.35 * rise));
    L.same.visible = rise > 0.6;
  }

  const steps = [
    { dur: 2.6, caption: 'Alice and Bob agree on a starting colour, out in the open. Eve gets a copy too.' },
    { dur: 1.6, caption: 'Each secretly picks their own colour. These never leave home.' },
    { dur: 2.4, caption: 'Each mixes a drop of their secret into the shared colour.' },
    { dur: 2.6, caption: 'They swap mixtures across the open channel. Eve copies both as they pass.' },
    { dur: 3.0, caption: 'Each adds their own secret to the mixture they received, and both get exactly the same colour. Eve only has the mixtures, and un-mixing paint is practically impossible.' },
  ];

  ui.extra.querySelector('[data-action="new-secrets"]')?.addEventListener('click', () => {
    secA = new THREE.Color().setHSL(Math.random(), 0.75, 0.5);
    secB = new THREE.Color().setHSL(Math.random(), 0.75, 0.5);
    colours();
    player?.restart({ play: true });
  });
  let player;

  return {
    steps,
    apply,
    init(p) {
      player = p;
    },
    tick(dt, t) {
      // gentle liquid wobble
      Object.values(B).forEach((b, k) => {
        if (!b.visible) return;
        const s = b.userData.base ?? 1;
        b.scale.set(s * (1 + 0.025 * Math.sin(t * 3 + k)), s * (1 - 0.025 * Math.sin(t * 3 + k)), s);
      });
    },
  };
}
