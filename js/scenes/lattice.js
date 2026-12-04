// Scene 8a — Lattice: the "nearest point" puzzle behind ML-KEM / ML-DSA.
// A 7x7x7 lattice built from basis arrows; a noisy orange target floats
// between points. Rounding with a good (short, square) basis finds the
// nearest point; with a bad (long, skewed) basis for the SAME lattice it
// lands far away. A dimensions slider shows why high dimensions are hard.

import { THREE, PAL, glow, glossy, FX } from '../lib/stage.js';
import { seg, ease, mulberry32 } from '../lib/util.js';

export const options = { camera: [5.2, 3.6, 7.4], target: [0, 0, 0] };

const S = 0.72;
const G = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0.2, 1, 0), new THREE.Vector3(0, 0.15, 1)].map((v) => v.multiplyScalar(S));
// Bad basis = U * G with U unimodular (det 1): same lattice, ugly arrows.
const U = [[2, 1, 1], [3, 2, 1], [1, 1, 1]];
const B = U.map((row) => G[0].clone().multiplyScalar(row[0]).addScaledVector(G[1], row[1]).addScaledVector(G[2], row[2]));
const DIMS = [2, 3, 10, 50, 500];

function solve3(basis, t) {
  // coordinates c with c0*b0 + c1*b1 + c2*b2 = t (Cramer's rule)
  const [a, b, c] = basis;
  const det = a.dot(new THREE.Vector3().crossVectors(b, c));
  return [t.dot(new THREE.Vector3().crossVectors(b, c)) / det, a.dot(new THREE.Vector3().crossVectors(t, c)) / det, a.dot(new THREE.Vector3().crossVectors(b, t)) / det];
}
const combo = (basis, c) => basis[0].clone().multiplyScalar(c[0]).addScaledVector(basis[1], c[1]).addScaledVector(basis[2], c[2]);

function arrow(color) {
  const g = new THREE.Group();
  const mat = glow(color);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 12), mat);
  shaft.position.y = 0.5;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 16), mat);
  g.add(shaft, head);
  g.set = (v, k = 1) => {
    const len = Math.max(0.001, v.length() * k);
    shaft.scale.y = Math.max(0.001, len - 0.2);
    shaft.position.y = (len - 0.2) / 2;
    head.position.y = len - 0.13;
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
    g.visible = len > 0.01;
  };
  return g;
}

export function build(stage, ui) {
  const { scene } = stage;
  scene.fog = new THREE.FogExp2(0x0e1326, 0);
  let good = true;
  let dimIdx = 1;

  const pts = [];
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) pts.push({ c: [i, j, k], p: combo(G, [i, j, k]) });
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 12, 8), glossy(0x8d9fe0, { emissive: 0x1c2858, emissiveIntensity: 0.5, envMapIntensity: 0.5 }), pts.length);
  scene.add(dots);
  const m4 = new THREE.Matrix4();

  const arrows = [arrow(0x6fd3ff), arrow(0x6fdc9a), arrow(0xc89bff)];
  arrows.forEach((a) => scene.add(a));

  // target, guess, nearest
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16), glow(0xff9a3c));
  target.material.fog = false;
  const targetHalo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), glow(0xff9a3c, 0.18));
  targetHalo.material.fog = false;
  target.add(targetHalo);
  scene.add(target);
  const ring = (color) => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 32), glow(color));
    scene.add(r);
    return r;
  };
  const guessRing = ring(PAL.good);
  const nearRing = ring(0xffffff);
  const guessLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const guessLine = new THREE.Line(guessLineGeo, new THREE.LineBasicMaterial({ color: PAL.good }));
  scene.add(guessLine);
  const tTag = stage.label('target', { className: 'tag key' });
  const gTag = stage.label('', { className: 'tag' });

  // fog cloud for high dimensions
  const cloudN = 5000;
  const cloudGeo = new THREE.BufferGeometry();
  const cp = new Float32Array(cloudN * 3);
  const rr = mulberry32(5);
  for (let i = 0; i < cloudN * 3; i++) cp[i] = (rr() - 0.5) * 9;
  cloudGeo.setAttribute('position', new THREE.BufferAttribute(cp, 3));
  const cloud = new THREE.Points(cloudGeo, new THREE.PointsMaterial({ color: 0x9fb0ff, size: 0.05, transparent: true, opacity: 0, depthWrite: false }));
  scene.add(cloud);

  let tPos = new THREE.Vector3();
  let nearest = null;
  const rand = mulberry32(42);
  function newTarget(seeded = false) {
    const r = seeded ? rand : Math.random;
    for (let tries = 0; tries < 60; tries++) {
      const base = combo(G, [Math.floor(r() * 3) - 1, Math.floor(r() * 3) - 1, Math.floor(r() * 3) - 1]);
      const noise = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.55 * S);
      tPos = base.add(noise);
      if (!seeded) break;
      const g = combo(B, solve3(B, tPos).map(Math.round));
      if (g.distanceTo(nearestPoint()) > 0.5) break; // a clear first example
    }
    nearest = nearestPoint();
  }
  function nearestPoint() {
    let best = null;
    let bd = Infinity;
    const two = DIMS[dimIdx] === 2;
    for (const q of pts) {
      if (two && q.c[2] !== 0) continue;
      const d = q.p.distanceToSquared(tPos);
      if (d < bd) {
        bd = d;
        best = q.p;
      }
    }
    return best.clone();
  }
  newTarget(true);

  function guess() {
    const basis = good ? G : B;
    if (DIMS[dimIdx] === 2) {
      // 2D: solve within the plane of the first two arrows
      const t2 = tPos.clone().setZ(0);
      const c = solve3([basis[0], basis[1], new THREE.Vector3(0, 0, 1)], t2).map(Math.round);
      return combo([basis[0], basis[1], new THREE.Vector3()], c);
    }
    return combo(basis, solve3(basis, tPos).map(Math.round));
  }

  const dimOut = ui.extra.querySelector('[data-out="dim"]');
  const countOut = ui.extra.querySelector('[data-out="count"]');

  function apply(i, p) {
    const dim = DIMS[dimIdx];
    const two = dim === 2;
    if (two) tPos.z = 0;
    // points appear by distance from the centre
    const appear = i === 0 ? ease(seg(p, 0.25, 1)) : 1;
    pts.forEach((q, n) => {
      const show = (!two || q.c[2] === 0) && q.p.length() / 4 <= appear * 1.05;
      const s = show ? 1 : 0.0001;
      m4.makeScale(s, s, s).setPosition(q.p);
      dots.setMatrixAt(n, m4);
    });
    dots.instanceMatrix.needsUpdate = true;

    const basis = good ? G : B;
    const grow = i === 0 ? ease(seg(p, 0, 0.35)) : 1;
    arrows.forEach((a, k) => {
      a.set(basis[k], grow);
      a.visible = grow > 0.01 && !(two && k === 2);
    });

    target.visible = i >= 1;
    tTag.visible = i >= 1;
    const pop = i === 1 ? ease(seg(p, 0, 0.6)) : 1;
    target.scale.setScalar(Math.max(0.001, pop));
    target.position.copy(tPos);
    tTag.position.copy(tPos).add(new THREE.Vector3(0, 0.38, 0));

    const showGuess = i >= 2;
    const g = guess();
    const ok = g.distanceTo(nearest) < 1e-6;
    const k = i === 2 ? ease(seg(p, 0.2, 0.8)) : 1;
    guessRing.visible = guessLine.visible = gTag.visible = showGuess;
    nearRing.visible = showGuess && !ok && (i > 2 || p > 0.8);
    const color = ok ? PAL.good : PAL.bad;
    guessRing.material.color.set(color).multiplyScalar(FX.boost);
    guessLine.material.color.set(color);
    guessRing.position.copy(g);
    guessRing.lookAt(stage.camera.position);
    nearRing.position.copy(nearest);
    nearRing.lookAt(stage.camera.position);
    guessLineGeo.setFromPoints([tPos, tPos.clone().lerp(g, k)]);
    gTag.position.copy(g).add(new THREE.Vector3(0, -0.35, 0));
    gTag.element.textContent = ok ? 'rounding: correct' : 'rounding: wrong point';
    gTag.element.className = `s-label tag ${ok ? 'good' : 'eve'}`;

    // dimensions
    const fogAmt = dim <= 3 ? 0 : dim === 10 ? 0.05 : dim === 50 ? 0.08 : 0.11;
    scene.fog.density = fogAmt;
    cloud.material.opacity = dim <= 3 ? 0 : 0.35 + fogAmt * 4;
    cloud.material.size = 0.05 + fogAmt * 0.6;
    if (dim > 3) guessRing.visible = guessLine.visible = gTag.visible = nearRing.visible = false;
    if (dimOut) dimOut.textContent = `${dim}`;
    if (countOut) {
      const exp = Math.floor(dim * Math.log10(7));
      countOut.textContent = dim <= 3 ? `${7 ** dim} points in view: you can just look.` : `Candidate points, even with only 7 choices per direction: about 1 followed by ${exp} zeros.`;
    }
  }

  const steps = [
    { dur: 2.4, caption: 'A lattice: every point you can reach by taking whole steps along the arrows, forwards or backwards.' },
    { dur: 1.8, caption: 'Pick a lattice point in secret, then nudge it off by a little random noise. That’s the orange target.' },
    {
      dur: 2.4,
      caption: () =>
        good
          ? 'Puzzle: which lattice point is nearest the target? With short, square arrows, “round to the nearest whole step” finds it. This is the private key’s advantage.'
          : 'Same points, but described with long, skewed arrows. Now rounding lands on the wrong point. Everyone else only gets arrows like these.',
    },
    {
      dur: 2.4,
      caption: () =>
        DIMS[dimIdx] <= 3
          ? 'In 2 or 3 dimensions you can see the answer. Try the dimensions slider: real schemes use hundreds.'
          : `In ${DIMS[dimIdx]} dimensions there is no picture to look at, and the number of candidate points is astronomically large. No known method, quantum or classical, solves it quickly.`,
    },
  ];

  let player;
  const basisBtn = ui.extra.querySelector('[data-action="basis"]');
  basisBtn?.addEventListener('click', () => {
    good = !good;
    basisBtn.setAttribute('aria-pressed', String(!good));
    basisBtn.textContent = good ? 'Switch to bad arrows' : 'Switch to good arrows';
    player.playStep(2);
  });
  ui.extra.querySelector('[data-action="target"]')?.addEventListener('click', () => {
    newTarget(false);
    player.playStep(2);
  });
  const slider = ui.extra.querySelector('[data-action="dims"]');
  slider?.addEventListener('input', () => {
    dimIdx = Number(slider.value);
    slider.setAttribute('aria-valuetext', `${DIMS[dimIdx]} dimensions`);
    nearest = nearestPoint();
    if (DIMS[dimIdx] === 2) stage.setHome([0.4, 0.6, 8.6], [0, 0, 0]);
    else stage.clearHome();
    player.seek(4);
  });

  return {
    steps,
    apply,
    init(p) {
      player = p;
    },
    tick(dt, t) {
      targetHalo.scale.setScalar(1 + 0.15 * Math.sin(t * 3));
      cloud.rotation.y = t * 0.05;
    },
  };
}
