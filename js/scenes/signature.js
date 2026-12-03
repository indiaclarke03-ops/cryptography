// Scene 7 — Digital signature as a wax seal.
// Alice seals a document (the seal's pattern depends on every word);
// Bob shines Alice's public key through the seal to check it. When Eve
// changes one word, the seal no longer matches: it cracks and glows red.

import { THREE, PAL, glossy, glow, figure, canvasTexture } from '../lib/stage.js';
import { seg, ease, sha256, roundRect } from '../lib/util.js';

export const options = { camera: [2.4, 3.6, 7.6], target: [0, 0.4, 0] };

const ORIGINAL = ['I, Alice, promise', 'to pay Bob', '£10', 'on Friday.'];
const TAMPERED = ['I, Alice, promise', 'to pay Bob', '£1000', 'on Friday.'];

function docCanvas(lines, highlight = -1) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 680;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1e8';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#c9c2b0';
  for (let y = 520; y < 640; y += 22) g.fillRect(50, y, 230 + ((y * 7) % 120), 6);
  g.font = '600 44px Georgia, serif';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => {
    if (i === highlight) {
      g.fillStyle = 'rgba(255,107,132,0.25)';
      roundRect(g, 40, 70 + i * 80, 200, 64, 10);
      g.fill();
      g.fillStyle = '#c21d42';
    } else g.fillStyle = '#1a1d2b';
    g.fillText(l, 50, 102 + i * 80);
  });
  return c;
}

function emblemCanvas(bytes) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#9e1630';
  g.fillRect(0, 0, 256, 256);
  g.translate(128, 128);
  g.strokeStyle = '#ffd0d8';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(0, 0, 38, 0, Math.PI * 2);
  g.stroke();
  // a ring of ticks whose lengths come from the document's fingerprint
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2;
    const len = 14 + (bytes[k] / 255) * 52;
    g.beginPath();
    g.moveTo(Math.cos(a) * 52, Math.sin(a) * 52);
    g.lineTo(Math.cos(a) * (52 + len), Math.sin(a) * (52 + len));
    g.stroke();
  }
  return c;
}

export function build(stage, ui) {
  const { scene } = stage;

  // The document
  const texA = canvasTexture(docCanvas(ORIGINAL));
  const texB = canvasTexture(docCanvas(TAMPERED, 2));
  const paperMat = new THREE.MeshStandardMaterial({ map: texA, roughness: 0.85 });
  const doc = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.04, 3.45), [paperMat, paperMat, paperMat, paperMat, paperMat, paperMat]);
  // only the top face should show text; others plain
  const plain = new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 0.85 });
  doc.material = [plain, plain, paperMat, plain, plain, plain];
  scene.add(doc);
  const docGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 3.75), glow(PAL.good, 0.0));
  docGlow.rotation.x = -Math.PI / 2;
  docGlow.position.y = -0.03;
  scene.add(docGlow);

  // The seal: two halves so it can crack
  const SEAL = new THREE.Vector3(0.55, 0.1, 1.05);
  const emblemTex = canvasTexture(emblemCanvas(new Uint8Array(32)));
  const wax = new THREE.MeshPhysicalMaterial({ color: 0xb3203f, roughness: 0.35, clearcoat: 0.7, emissive: PAL.bad, emissiveIntensity: 0 });
  const face = new THREE.MeshPhysicalMaterial({ map: emblemTex, roughness: 0.35, clearcoat: 0.7, emissive: PAL.bad, emissiveIntensity: 0 });
  const halves = [0, Math.PI].map((start) => {
    const geo = new THREE.CylinderGeometry(0.5, 0.56, 0.14, 40, 1, false, start, Math.PI);
    // lumpy wax edge
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      const z = pos.getZ(k);
      const r = Math.hypot(x, z);
      if (r > 0.45) {
        const a = Math.atan2(z, x);
        const f = 1 + 0.06 * Math.sin(a * 7) + 0.04 * Math.sin(a * 13 + 1);
        pos.setX(k, x * f);
        pos.setZ(k, z * f);
      }
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, [wax, face, wax]);
    mesh.position.copy(SEAL);
    scene.add(mesh);
    return mesh;
  });

  // The stamp Alice presses with
  const stamp = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.0, 24), glossy(0x3b2a20, { roughness: 0.5 }));
  handle.position.y = 0.75;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), glossy(0x3b2a20, { roughness: 0.5 }));
  knob.position.y = 1.35;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.18, 32), glossy(PAL.alice, { metalness: 0.6 }));
  head.position.y = 0.18;
  stamp.add(handle, knob, head);
  scene.add(stamp);

  // Verification beam from "Alice's public key" lamp
  const lamp = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 12, 40), glossy(PAL.alice, { emissive: PAL.alice, emissiveIntensity: 0.6 }));
  lamp.rotation.x = Math.PI / 2;
  lamp.position.copy(SEAL).setY(3.4);
  scene.add(lamp);
  const beamMat = new THREE.MeshBasicMaterial({ color: PAL.good, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.5, 3.3, 32, 1, true), beamMat);
  beam.position.copy(SEAL).setY(1.75);
  scene.add(beam);

  const eve = figure('eve', 0.35);
  scene.add(eve);
  const alice = figure('alice', 0.35);
  alice.position.set(-2.4, 0.3, -0.6);
  const bob = figure('bob', 0.35);
  bob.position.set(2.4, 0.3, -0.6);
  scene.add(alice, bob);
  stage.label('Alice', { className: 'who alice', parent: alice, position: [0, -0.7, 0] });
  stage.label('Bob', { className: 'who bob', parent: bob, position: [0, -0.7, 0] });
  stage.label('Eve', { className: 'who eve', parent: eve, position: [0, -0.75, 0] });

  const T = {
    lamp: stage.label('Alice’s public key', { className: 'tag alice', position: SEAL.clone().setY(3.85).toArray() }),
    ok: stage.label('✓ Valid: from Alice, unchanged', { className: 'tag good', position: [0, 0.3, -2.1] }),
    bad: stage.label('✗ Rejected: the seal doesn’t match', { className: 'tag eve', position: [0, 0.3, -2.1] }),
  };

  function setSeal({ visible, crack = 0, red = 0, scale = 1 }) {
    halves.forEach((h, k) => {
      h.visible = visible;
      h.scale.set(scale, 1, scale);
      const dir = k === 0 ? 1 : -1;
      h.position.copy(SEAL).add(new THREE.Vector3(dir * 0.16 * crack, 0, 0));
      h.rotation.z = -dir * 0.2 * crack;
    });
    wax.emissiveIntensity = face.emissiveIntensity = red;
  }

  function apply(i, p) {
    Object.values(T).forEach((t) => (t.visible = false));
    paperMat.map = i >= 3 ? texB : texA;
    paperMat.needsUpdate = true;
    beam.visible = lamp.visible = i === 2 || i === 4;
    T.lamp.visible = lamp.visible;
    docGlow.material.opacity = 0;
    stamp.visible = i <= 1;
    eve.visible = i >= 3;
    eve.position.set(-1.9, 0.3, 1.9);

    if (i === 0) {
      doc.scale.set(1, 1, 1);
      doc.position.y = 0.4 * (1 - ease(seg(p, 0, 0.6)));
      setSeal({ visible: false });
      stamp.position.set(SEAL.x + 1.6, 2.6, SEAL.z);
      return;
    }
    doc.position.y = 0;
    if (i === 1) {
      const down = ease(seg(p, 0, 0.45));
      const up = ease(seg(p, 0.6, 1));
      stamp.position.set(SEAL.x + 1.6 * (1 - down), 2.6 - 2.42 * down + 2.4 * up, SEAL.z);
      setSeal({ visible: p > 0.45, scale: 0.6 + 0.4 * ease(seg(p, 0.45, 0.6)) });
      return;
    }
    if (i === 2) {
      setSeal({ visible: true });
      beamMat.color.set(PAL.good);
      beamMat.opacity = 0.35 * ease(seg(p, 0, 0.4));
      docGlow.material.color.set(PAL.good);
      docGlow.material.opacity = 0.35 * ease(seg(p, 0.4, 0.7));
      T.ok.visible = p > 0.55;
      return;
    }
    if (i === 3) {
      setSeal({ visible: true });
      const k = ease(seg(p, 0, 0.4)) * (1 - ease(seg(p, 0.7, 1)));
      eve.position.set(-1.9 + 1.1 * k, 0.3, 1.9 - 0.9 * k);
      paperMat.map = p > 0.4 ? texB : texA;
      return;
    }
    // i === 4: check again -> crack
    beamMat.color.set(PAL.bad);
    beamMat.opacity = 0.35 * ease(seg(p, 0, 0.35));
    const crack = ease(seg(p, 0.35, 0.65));
    setSeal({ visible: true, crack, red: 0.9 * crack });
    docGlow.material.color.set(PAL.bad);
    docGlow.material.opacity = 0.35 * crack;
    T.bad.visible = p > 0.55;
  }

  const steps = [
    { dur: 1.6, caption: 'Alice writes a promise: “I, Alice, promise to pay Bob £10 on Friday.”' },
    { dur: 2.4, caption: 'She seals it with her private key. The seal’s pattern is worked out from every word of the document.' },
    { dur: 2.6, caption: 'Bob checks the seal using Alice’s public key, which anyone can have. It matches: the document really is from Alice, and unchanged.' },
    { dur: 2.2, caption: 'Eve changes one word: £10 becomes £1000. She can’t make Alice’s seal, so the old one stays.' },
    { dur: 2.6, caption: 'Bob checks again. The seal no longer matches the words: it cracks and glows red. Rejected.' },
  ];

  sha256(ORIGINAL.join(' ')).then((h) => {
    emblemTex.image = emblemCanvas(h);
    emblemTex.needsUpdate = true;
  }).catch(() => {});

  return {
    steps,
    apply,
    tick(dt, t) {
      lamp.rotation.z = t * 0.6;
    },
  };
}
