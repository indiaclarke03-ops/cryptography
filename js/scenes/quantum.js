// Scene 9 — Quantum threat.
// A classical bit (a switch) vs a qubit (an arrow on a Bloch sphere), then
// a shelf of algorithm tokens. "Large quantum computer arrives": RSA and
// ECC shatter (Shor), AES-128 is dented (Grover), the rest stand.

import { THREE, PAL, glow, glossy, roundedBox, canvasTexture, FX } from '../lib/stage.js';
import { seg, ease, mulberry32, textCanvas } from '../lib/util.js';

export const options = { camera: [0, 1.4, 12.5], target: [0, 0.4, 0] };

const TOKENS = [
  { name: 'RSA', fate: 'broken' },
  { name: 'ECC', fate: 'broken' },
  { name: 'AES-128', fate: 'dented' },
  { name: 'AES-256', fate: 'ok' },
  { name: 'SHA-256', fate: 'ok' },
  { name: 'ML-KEM', fate: 'ok', pq: true },
  { name: 'ML-DSA', fate: 'ok', pq: true },
  { name: 'SLH-DSA', fate: 'ok', pq: true },
];

export function build(stage, ui) {
  const { scene } = stage;

  // --- classical bit: a lever switch ---
  const bit = new THREE.Group();
  bit.position.set(-3.2, 2.4, 0);
  const plate = new THREE.Mesh(roundedBox(1.2, 1.7, 0.3, 0.1), glossy(0x2b3460));
  const lever = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 16), glossy(0xdfe4f5, { metalness: 0.6 }));
  stick.position.y = 0.4;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), glossy(PAL.accent));
  knob.position.y = 0.8;
  lever.add(stick, knob);
  lever.position.z = 0.15;
  bit.add(plate, lever);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 14), glow(PAL.accent));
  bulb.position.set(0, -1.15, 0.1);
  bit.add(bulb);
  scene.add(bit);
  const bitTag = stage.label('', { className: 'tag', parent: bit, position: [0, 1.25, 0] });
  stage.label('Ordinary bit', { className: 'tag dim', parent: bit, position: [0, -1.6, 0] });

  // --- qubit: Bloch sphere ---
  const bloch = new THREE.Group();
  bloch.position.set(1.2, 2.4, 0);
  const R = 1.1;
  bloch.add(new THREE.Mesh(new THREE.SphereGeometry(R, 32, 20), new THREE.MeshPhysicalMaterial({ color: 0x6f86d6, transparent: true, opacity: 0.14, roughness: 0.1, depthWrite: false })));
  bloch.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(R, 16, 10)), new THREE.LineBasicMaterial({ color: 0x3b4a88, transparent: true, opacity: 0.45 })));
  const eq = new THREE.Mesh(new THREE.TorusGeometry(R, 0.012, 6, 80), glow(0x8fb4ff));
  eq.rotation.x = Math.PI / 2;
  bloch.add(eq);
  const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, R * 2.4, 6), glow(PAL.dim));
  bloch.add(axis);
  const arrowG = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, R - 0.2, 12), glow(PAL.accent));
  shaft.position.y = (R - 0.2) / 2;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 16), glow(PAL.accent));
  head.position.y = R - 0.1;
  arrowG.add(shaft, head);
  bloch.add(arrowG);
  scene.add(bloch);
  stage.label('0', { className: 'tag', parent: bloch, position: [0, R + 0.35, 0] });
  stage.label('1', { className: 'tag', parent: bloch, position: [0, -R - 0.35, 0] });
  stage.label('Qubit', { className: 'tag dim', parent: bloch, position: [0, -1.75, 0] });
  const qTag = stage.label('', { className: 'tag', parent: bloch, position: [1.9, 0.6, 0] });

  // --- the shelf ---
  const shelf = new THREE.Mesh(roundedBox(10.4, 0.18, 1.4, 0.06), glossy(0x3a2f55, { roughness: 0.5 }));
  shelf.position.set(0, -1.3, 0);
  scene.add(shelf);
  const rand = mulberry32(3);
  const tokens = TOKENS.map((t, k) => {
    const g = new THREE.Group();
    g.position.set((k - 3.5) * 1.28, -0.72, 0);
    const tex = canvasTexture(textCanvas(t.name, { width: 256, height: 256, font: `800 ${t.name.length > 5 ? 50 : 70}px system-ui, sans-serif`, color: '#0e1326', bg: t.pq ? '#a8e6c3' : '#e9e4d6', radius: 30 }));
    const side = glossy(t.pq ? 0x6fdc9a : 0xcfc8b4);
    const front = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.3, clearcoat: 0.6 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 0.5), [side, side, side, side, front, side]);
    g.add(mesh);
    const shards = [];
    if (t.fate === 'broken') {
      for (let s = 0; s < 22; s++) {
        const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(0.12 + rand() * 0.14), side);
        const p0 = new THREE.Vector3(rand() - 0.5, rand() - 0.5, (rand() - 0.5) * 0.5);
        const v = p0.clone().normalize().multiplyScalar(1.5 + rand() * 2.5).add(new THREE.Vector3(0, 2.2, 1.2 * rand()));
        sh.userData = { p0, v, spin: new THREE.Vector3(rand() * 9, rand() * 9, rand() * 9) };
        sh.visible = false;
        g.add(sh);
        shards.push(sh);
      }
    }
    const fateTag = stage.label('', { className: 'tag', parent: g, position: [0, k % 2 ? -1.45 : -1.0, 0] });
    scene.add(g);
    return { ...t, g, mesh, shards, fateTag, side };
  });
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.2), new THREE.MeshBasicMaterial({ color: 0xb58bff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  wave.rotation.y = Math.PI / 2;
  scene.add(wave);
  const qcTag = stage.label('Large quantum computer', { className: 'tag eve', position: [0, -3.0, 0] });

  const setArrow = (th, ph) => {
    const dir = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
    arrowG.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const p0 = Math.cos(th / 2) ** 2;
    qTag.element.textContent = `${Math.round(p0 * 100)}% chance of 0 · ${Math.round((1 - p0) * 100)}% chance of 1`;
  };

  let measured = 0;
  function apply(i, p, t) {
    // bit: flips between 0 and 1
    const on = i === 0 ? Math.floor(p * 4) % 2 === 1 : true;
    lever.rotation.z = on ? -0.5 : 0.5;
    bulb.material.color.set(on ? PAL.accent : 0x3a3f55).multiplyScalar(on ? FX.boost : 1);
    bitTag.element.textContent = on ? 'ON = 1' : 'OFF = 0';

    if (i === 0) setArrow(0, 0);
    else if (i === 1) setArrow(0.25 + 2.2 * (0.5 - 0.5 * Math.cos(p * Math.PI * 2)), p * Math.PI * 4);
    else if (i === 2) {
      const th0 = 1.3;
      setArrow(th0 * (1 - ease(seg(p, 0.3, 0.6))), Math.PI * 4);
      if (p > 0.6) qTag.element.textContent = 'Measured: 0';
    } else setArrow(0, 0);

    // shelf
    const rise = i === 3 ? ease(seg(p, 0, 0.8)) : i > 3 ? 1 : 0;
    const qc = i === 4 ? p : 0;
    wave.visible = i === 4 && qc < 0.55;
    wave.position.set(-6 + 12 * seg(qc, 0, 0.5), -0.3, 0);
    wave.material.opacity = 0.5 * Math.sin(Math.PI * seg(qc, 0, 0.5));
    qcTag.visible = i === 4;
    tokens.forEach((tk, k) => {
      tk.g.visible = rise > 0.01;
      tk.g.position.y = -0.72 - 1.2 * (1 - rise);
      tk.g.scale.setScalar(Math.max(0.001, rise));
      const hitAt = (tk.g.position.x + 6) / 12 * 0.5; // when the wave passes
      const h = seg(qc, hitAt, hitAt + 0.35);
      tk.mesh.visible = true;
      tk.mesh.scale.set(1, 1, 1);
      tk.mesh.rotation.set(0, 0, 0);
      tk.mesh.position.set(0, 0, 0);
      tk.fateTag.visible = h > 0.3;
      if (tk.fate === 'broken') {
        tk.mesh.visible = h <= 0;
        tk.shards.forEach((sh) => {
          sh.visible = h > 0 && h < 1;
          const tt = h * 1.3;
          const { p0, v, spin } = sh.userData;
          sh.position.set(p0.x + v.x * tt, p0.y + v.y * tt - 4.9 * tt * tt, p0.z + v.z * tt);
          sh.rotation.set(spin.x * tt, spin.y * tt, spin.z * tt);
        });
        tk.fateTag.element.textContent = 'Broken';
        tk.fateTag.element.className = 's-label tag eve';
      } else if (tk.fate === 'dented') {
        const d = ease(seg(h, 0, 0.3));
        tk.mesh.scale.set(1 + 0.08 * d, 1 - 0.28 * d, 1);
        tk.mesh.position.y = -0.14 * d;
        tk.mesh.rotation.z = 0.12 * d;
        tk.fateTag.element.textContent = 'Weakened';
        tk.fateTag.element.className = 's-label tag key';
      } else {
        tk.fateTag.element.textContent = 'Standing';
        tk.fateTag.element.className = 's-label tag good';
        if (h > 0 && h < 1) tk.mesh.position.y = 0.05 * Math.sin(h * 30) * (1 - h);
      }
    });
  }

  const steps = [
    { dur: 2.2, caption: 'An ordinary bit is a switch: off (0) or on (1). Nothing in between.' },
    { dur: 3.0, caption: 'A qubit is more like an arrow that can point anywhere on a sphere: a blend of 0 and 1, until you look.' },
    { dur: 2.0, caption: 'Measure it and it snaps to a plain 0 or 1. Quantum algorithms choreograph many qubits so wrong answers cancel out and right ones remain.' },
    { dur: 1.8, caption: 'Now, today’s cryptography on a shelf. The green tokens are the new post-quantum standards.' },
    { dur: 3.6, caption: 'A large quantum computer arrives. Shor’s algorithm shatters RSA and elliptic curves (ECC). Grover’s algorithm dents AES-128. AES-256, SHA-256 and the post-quantum standards stand.' },
  ];

  let player;
  ui.extra.querySelector('[data-action="quantum"]')?.addEventListener('click', () => player.playStep(4));
  ui.extra.querySelector('[data-action="reset-shelf"]')?.addEventListener('click', () => {
    player.pause();
    player.seek(4);
  });

  return {
    steps,
    apply,
    init(p) {
      player = p;
    },
    tick(dt, t) {
      eq.rotation.z = t * 0.2;
    },
  };
}
