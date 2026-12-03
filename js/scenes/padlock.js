// Scene 5 — Public key as an open padlock.
// Anyone can snap Bob's padlock shut (public key); only Bob's private key
// opens it. Optional view: "adding" points on an elliptic curve, the
// maths behind many modern public keys.

import { THREE, PAL, glossy, glow, figure, roundedBox, canvasTexture } from '../lib/stage.js';
import { seg, ease, textCanvas } from '../lib/util.js';

export const options = { camera: [1.6, 1.6, 8.4], target: [0, 0.3, 0] };

function makeKey(color) {
  const g = new THREE.Group();
  const mat = glossy(color, { metalness: 0.75, roughness: 0.25 });
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 12, 32), mat);
  bow.position.z = 0.95;
  bow.rotation.y = Math.PI / 2;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 12), mat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.45;
  g.add(bow, shaft);
  [0.12, 0.3].forEach((z, i) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12 + i * 0.05, 0.08), mat);
    t.position.set(0, -0.09 - i * 0.02, z);
    g.add(t);
  });
  return g;
}

export function build(stage, ui) {
  const { scene } = stage;
  const lockGroup = new THREE.Group();
  scene.add(lockGroup);

  // The box Alice locks her message in.
  const wood = new THREE.MeshPhysicalMaterial({ color: 0x5b3a8a, roughness: 0.45, clearcoat: 0.5 });
  const box = new THREE.Mesh(roundedBox(2.4, 1.2, 1.5, 0.08), wood);
  box.position.set(0, -0.6, -0.4);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0, -1.15);
  const lid = new THREE.Mesh(roundedBox(2.44, 0.22, 1.54, 0.07), wood);
  lid.position.set(0, 0.1, 0.75);
  lidPivot.add(lid);
  const hasp = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 24), glossy(0xb9c0d8, { metalness: 0.8 }));
  hasp.position.set(0, -0.05, 0.38);
  lidPivot.add(hasp);
  lockGroup.add(box, lidPivot);

  const card = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(textCanvas(['Message for Bob:', 'MEET AT 9'], { width: 512, height: 220, font: '700 52px ui-monospace, monospace', color: '#0e1326', bg: '#f4f1e8', radius: 22 })), toneMapped: false }));
  card.scale.set(1.5, 0.64, 1);
  lockGroup.add(card);

  // The padlock: body + shackle on a pivot at its right leg.
  const lock = new THREE.Group();
  const metal = glossy(0xd9a63a, { metalness: 0.85, roughness: 0.22 });
  const body = new THREE.Mesh(roundedBox(1.0, 0.85, 0.42, 0.12), metal);
  lock.add(body);
  const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 16), new THREE.MeshBasicMaterial({ color: 0x0a0a14 }));
  keyhole.rotation.x = Math.PI / 2;
  keyhole.position.set(0, 0.05, 0.215);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.05), keyhole.material);
  slot.position.set(0, -0.06, 0.215);
  const badge = new THREE.Mesh(roundedBox(0.2, 0.2, 0.06, 0.04), glossy(PAL.bob));
  badge.position.set(0.3, -0.25, 0.22);
  lock.add(keyhole, slot, badge);
  const shackle = new THREE.Group();
  const steel = glossy(0xc9d0e6, { metalness: 0.95, roughness: 0.18 });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.075, 16, 40, Math.PI), steel);
  arc.position.set(-0.3, 0.55, 0);
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 16), steel);
  legL.position.set(-0.6, 0.3, 0);
  const legR = legL.clone();
  legR.position.set(0, 0.3, 0);
  shackle.add(arc, legL, legR);
  const pivot = new THREE.Group();
  pivot.position.set(0.3, 0, 0);
  pivot.add(shackle);
  lock.add(pivot);
  lockGroup.add(lock);
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.03, 8, 64), glow(PAL.bad));
  glowRing.position.z = 0.25;
  lock.add(glowRing);

  const eveKey = makeKey(0xe0566e);
  const bobKey = makeKey(PAL.bob);
  lockGroup.add(eveKey, bobKey);

  const fBob = figure('bob', 0.4);
  fBob.position.set(3.6, -0.9, 0);
  const fAlice = figure('alice', 0.4);
  fAlice.position.set(-3.9, -0.9, -0.6);
  const fEve = figure('eve', 0.4);
  fEve.position.set(-1.9, -1.25, 2.7);
  lockGroup.add(fBob, fAlice, fEve);
  const T = {
    pub: stage.label('Bob’s public padlock: free copies for anyone', { className: 'tag bob', position: [0, 1.8, 0] }),
    shut: stage.label('Click: locked. No key needed.', { className: 'tag', position: [0, 1.8, 0] }),
    eve: stage.label('Eve’s key doesn’t fit', { className: 'tag eve', position: [0, 1.8, 0] }),
    bob: stage.label('Bob’s private key: the only one that opens it', { className: 'tag good', position: [0, 1.8, 0] }),
  };
  stage.label('Alice', { className: 'who alice', parent: fAlice, position: [0, -0.75, 0] });
  stage.label('Bob', { className: 'who bob', parent: fBob, position: [0, -0.75, 0] });
  stage.label('Eve', { className: 'who eve', parent: fEve, position: [0, -0.85, 0] });

  const LOCK_ON_BOX = new THREE.Vector3(0, -0.55, 0.78);
  const BOB_POS = new THREE.Vector3(3.6, 0.6, 0);

  function setShackle(open) {
    // open: 0 closed .. 1 fully open (raised and swung)
    shackle.position.y = 0.35 * Math.min(1, open * 2);
    pivot.rotation.y = -Math.PI * 0.6 * ease(seg(open, 0.5, 1));
  }
  function setLid(open) {
    lidPivot.rotation.x = -1.1 * open;
  }

  function apply(i, p) {
    Object.values(T).forEach((t) => (t.visible = false));
    if (ecMode) return;
    eveKey.visible = bobKey.visible = false;
    glowRing.visible = false;
    lock.rotation.set(0, 0, 0);
    card.visible = true;

    if (i === 0) {
      T.pub.visible = true;
      const k = ease(seg(p, 0.1, 0.8));
      lock.position.copy(BOB_POS).lerp(LOCK_ON_BOX, k);
      lock.position.y += Math.sin(Math.PI * k) * 0.8;
      setShackle(1);
      setLid(1);
      card.position.set(-2.2, 0.9, 0.2);
      return;
    }
    lock.position.copy(LOCK_ON_BOX);
    if (i === 1) {
      T.shut.visible = p > 0.75;
      const into = ease(seg(p, 0, 0.35));
      card.position.set(-2.2 + 2.2 * into, 0.9 - 0.9 * ease(seg(p, 0.25, 0.5)), 0.2 - 0.6 * into);
      card.visible = p < 0.48;
      setLid(1 - ease(seg(p, 0.45, 0.7)));
      setShackle(1 - ease(seg(p, 0.7, 0.95)));
      if (p > 0.93) lock.position.y -= 0.03 * Math.sin((p - 0.93) * 90);
      return;
    }
    card.visible = false;
    setLid(0);
    if (i === 2) {
      setShackle(0);
      T.eve.visible = p > 0.35;
      eveKey.visible = true;
      const inK = ease(seg(p, 0, 0.3)) * (1 - ease(seg(p, 0.8, 1)));
      eveKey.position.copy(LOCK_ON_BOX).add(new THREE.Vector3(0, 0.03, 0.2 + 2.4 * (1 - inK)));
      eveKey.rotation.z = p > 0.3 && p < 0.8 ? 0.12 * Math.sin(p * 70) : 0;
      glowRing.visible = p > 0.35 && p < 0.85;
      return;
    }
    // i === 3
    bobKey.visible = true;
    const inK = ease(seg(p, 0, 0.3));
    bobKey.position.copy(LOCK_ON_BOX).add(new THREE.Vector3(0, 0.03, 0.2 + 2.4 * (1 - inK)));
    bobKey.rotation.z = (Math.PI / 2) * ease(seg(p, 0.3, 0.5));
    setShackle(ease(seg(p, 0.5, 0.75)));
    setLid(ease(seg(p, 0.7, 0.9)));
    T.bob.visible = p > 0.3;
    card.visible = p > 0.82;
    card.position.set(0, 0.1 + 1.0 * ease(seg(p, 0.82, 1)), -0.4);
  }

  const steps = [
    { dur: 2.2, caption: 'Bob makes a padlock and hands out open copies to anyone who asks. That open padlock is his public key.' },
    { dur: 2.6, caption: 'Alice puts her message in a box and snaps Bob’s padlock shut. Anyone can lock it; no key needed.' },
    { dur: 2.4, caption: 'Eve grabs the box. She has a copy of the open padlock too, but no key that opens it.' },
    { dur: 2.6, caption: 'Only Bob’s private key fits. It turns, the lock springs open, and Bob reads the message.' },
  ];

  let ecMode = false;
  // ---------- Elliptic-curve view ----------
  // Curve y^2 = x^3 - x + 1. "Adding" P repeatedly: draw a line through
  // the current point and P, find where it hits the curve again, flip it.
  const ec = new THREE.Group();
  ec.visible = false;
  scene.add(ec);
  const SX = 0.62;
  const SY = 0.2;
  const P2 = (x, y) => new THREE.Vector3(x * SX - 1.4, y * SY, 0);
  const curvePts = (sign) => {
    const arr = [];
    for (let x = -1.3247; x <= 5.45; x += 0.01) {
      const y2 = x * x * x - x + 1;
      arr.push(P2(x, sign * Math.sqrt(Math.max(0, y2))));
    }
    return arr;
  };
  const curve = new THREE.CatmullRomCurve3([...curvePts(1).reverse(), ...curvePts(-1)]);
  ec.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 600, 0.035, 8, false), glow(0x8fb4ff)));
  const axes = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints([P2(-2, 0), P2(5.8, 0), P2(0, -13), P2(0, 13)]),
    new THREE.LineBasicMaterial({ color: PAL.faint })
  );
  ec.add(axes);
  // multiples of P = (1,1): P, 2P, 3P, 4P, 5P and the "third points" before flipping
  const mult = [[1, 1], [-1, 1], [0, -1], [3, -5], [5, 11]];
  const third = [null, [-1, -1], [0, 1], [3, 5], [5, -11]];
  const dotMat = glow(PAL.accent);
  mult.forEach(([x, y], k) => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), dotMat);
    d.position.copy(P2(x, y));
    ec.add(d);
    stage.label(k === 0 ? 'P' : `${k + 1}P`, { className: 'tag', parent: ec, position: P2(x, y).add(new THREE.Vector3(0.25, 0.2, 0)).toArray() });
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), glow(0xffffff));
  ec.add(ball);
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: PAL.accent }));
  const dropGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const drop = new THREE.Line(dropGeo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.1, gapSize: 0.08 }));
  ec.add(line, drop);
  let ecT = 0;
  const ecNote = ui.extra.querySelector('[data-out="ec-note"]');

  function ecTick(dt) {
    ecT = (ecT + dt / 2.6) % 4;
    const k = Math.floor(ecT) + 1; // computing (k+1)P from kP
    const f = ecT - Math.floor(ecT);
    const from = P2(...mult[k - 1]);
    const p = P2(...mult[0]);
    const t3 = P2(...third[k]);
    const to = P2(...mult[k]);
    const a = ease(seg(f, 0, 0.55));
    const b = ease(seg(f, 0.6, 0.9));
    // line extends a little beyond its end points
    const dirv = t3.clone().sub(from).normalize();
    const along = [from, p, t3].map((q) => q.clone().sub(from).dot(dirv));
    const lo = Math.min(...along) - 0.6;
    const hi = Math.max(...along) + 0.6;
    lineGeo.setFromPoints([from.clone().addScaledVector(dirv, lo), from.clone().addScaledVector(dirv, hi)]);
    dropGeo.setFromPoints([t3, to]);
    drop.computeLineDistances();
    drop.visible = f > 0.58;
    if (f < 0.58) ball.position.copy(from).lerp(t3, a);
    else ball.position.copy(t3).lerp(to, b);
    if (ecNote) ecNote.textContent = k === 1 ? 'P + P: the tangent line at P hits the curve once more; flip it over the axis to get 2P.' : `${k}P + P: draw the line through ${k}P and P, find the third crossing, flip it: ${k + 1}P.`;
  }

  const ecBtn = ui.extra.querySelector('[data-action="ec"]');
  ecBtn?.addEventListener('click', () => {
    ecMode = !ecMode;
    ecBtn.setAttribute('aria-pressed', String(ecMode));
    ecBtn.textContent = ecMode ? 'Back to the padlock' : 'Show the maths: an elliptic curve';
    ec.visible = ecMode;
    lockGroup.visible = !ecMode;
    player.render();
    ui.root.classList.toggle('is-ec', ecMode);
    if (ecNote) ecNote.hidden = !ecMode;
    if (ecMode) stage.setHome([0.4, 0.2, 9.5], [0.3, 0, 0]);
    else stage.setHome(options.camera, options.target);
  });

  // Click the padlock to snap it shut.
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let player;
  stage.renderer.domElement.addEventListener('click', (e) => {
    if (ecMode) return;
    const r = stage.renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    if (ray.intersectObject(lock, true).length) player.playStep(1);
  });
  const act = (a, i) => ui.extra.querySelector(`[data-action="${a}"]`)?.addEventListener('click', () => player.playStep(i));
  act('snap', 1);
  act('eve-key', 2);
  act('bob-key', 3);

  return {
    steps,
    apply,
    init(p) {
      player = p;
    },
    tick(dt) {
      if (ecMode) ecTick(dt);
    },
  };
}
