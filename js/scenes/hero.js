// Scene 1 — Message in transit.
// A network of nodes; a message packet flies from Alice to Bob past Eve.
// With encryption on, the readable card turns into a shimmering cube of
// noise for the journey, and Eve only ever sees noise.

import { THREE, PAL, glossy, glow, figure, canvasTexture, PolylineCurve, revealTube } from '../lib/stage.js';
import { seg, ease, textCanvas, noiseString } from '../lib/util.js';

// On wide screens the globe sits right of centre, leaving room for the title.
export const options = { camera: [0, 1.2, 9.2], target: [0, 0.4, 0], wide: { camera: [-2.4, 1.0, 10.6], target: [-2.4, 0.3, 0] } };

const MESSAGE = 'MEET AT 9';
const R = 2.6;

export function build(stage, ui) {
  const { scene } = stage;
  let encrypted = false;

  // --- the network: a sphere of glowing nodes joined to their neighbours ---
  const N = 110;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = Math.PI * (3 - Math.sqrt(5)) * i;
    pts.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).multiplyScalar(R));
  }
  const nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 8), glow(0x7f93d6), N);
  const m4 = new THREE.Matrix4();
  pts.forEach((p, i) => nodes.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
  scene.add(nodes);

  const linePos = [];
  pts.forEach((p, i) => {
    const near = pts
      .map((q, j) => [q.distanceTo(p), j])
      .filter(([, j]) => j > i)
      .sort((a, b) => a[0] - b[0])
      .slice(0, 3);
    near.forEach(([, j]) => linePos.push(p.x, p.y, p.z, pts[j].x, pts[j].y, pts[j].z));
  });
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  scene.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: PAL.faint, transparent: true, opacity: 0.8 })));

  // Ambient traffic: little pulses of light racing along the links.
  const edges = [];
  for (let k = 0; k < linePos.length; k += 6) edges.push([new THREE.Vector3(linePos[k], linePos[k + 1], linePos[k + 2]), new THREE.Vector3(linePos[k + 3], linePos[k + 4], linePos[k + 5])]);
  const PULSES = 26;
  const pulseMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), glow(0x8fd0ff), PULSES);
  const pulses = Array.from({ length: PULSES }, () => ({ e: edges[Math.floor(Math.random() * edges.length)], t: Math.random(), v: 0.6 + Math.random() * 0.9 }));
  scene.add(pulseMesh);
  const pv = new THREE.Vector3();
  const pm = new THREE.Matrix4();
  const tickPulses = (dt) => {
    pulses.forEach((pl, k) => {
      pl.t += dt * pl.v;
      if (pl.t > 1) {
        pl.t = 0;
        pl.e = edges[Math.floor(Math.random() * edges.length)];
      }
      pv.lerpVectors(pl.e[0], pl.e[1], pl.t);
      const s = Math.sin(Math.PI * pl.t);
      pulseMesh.setMatrixAt(k, pm.makeScale(s, s, s).setPosition(pv));
    });
    pulseMesh.instanceMatrix.needsUpdate = true;
  };

  const core = new THREE.Mesh(new THREE.SphereGeometry(R * 0.97, 48, 32), new THREE.MeshStandardMaterial({ color: 0x141b36, roughness: 0.9, transparent: true, opacity: 0.55 }));
  scene.add(core);

  // --- the cast ---
  const dir = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
  const A = dir(-0.85, -0.15, 0.6);
  const B = dir(0.85, -0.15, 0.6);
  const E = dir(0, 0.62, 0.8);
  const place = (who, d) => {
    const f = figure(who, 0.28);
    f.position.copy(d.clone().multiplyScalar(R + 0.32));
    f.lookAt(d.clone().multiplyScalar(10));
    f.rotateX(Math.PI / 2);
    scene.add(f);
    return f;
  };
  place('alice', A);
  place('bob', B);
  const eve = place('eve', E);

  const aliceLbl = stage.label('', { className: 'who alice', position: A.clone().multiplyScalar(R + 1.05).toArray() });
  const bobLbl = stage.label('', { className: 'who bob', position: B.clone().multiplyScalar(R + 1.05).toArray() });
  const eveLbl = stage.label('', { className: 'who eve', position: E.clone().multiplyScalar(R + 1.1).add(new THREE.Vector3(2.0, -0.15, 0)).toArray() });

  // --- the route: arcs over the surface, passing right by Eve ---
  const route = [];
  const arc = (from, to, n) => {
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const v = new THREE.Vector3().copy(from).lerp(to, t).normalize();
      const lift = 1 + 0.14 * Math.sin(Math.PI * t);
      route.push(v.multiplyScalar((R + 0.32) * lift));
    }
  };
  arc(A, E, 60);
  route.pop();
  arc(E, B, 60);
  const curve = new PolylineCurve(route);
  const trail = new THREE.Mesh(new THREE.TubeGeometry(curve, 240, 0.012, 6, false), glow(PAL.dim, 0.7));
  scene.add(trail);
  // the part of the route already travelled glows behind the packet
  const lit = revealTube(route.map((p) => p.clone().multiplyScalar(1.0)), { radius: 0.022, color: 0xffc36b, segs: 480 });
  scene.add(lit);

  // --- the packet: a readable card, and a scrambled cube ---
  const packet = new THREE.Group();
  scene.add(packet);
  const cardTex = canvasTexture(textCanvas(MESSAGE, { width: 512, height: 160, font: '700 70px ui-monospace, Menlo, monospace', color: '#0e1326', bg: '#f4f1e8', radius: 26 }));
  const card = new THREE.Sprite(new THREE.SpriteMaterial({ map: cardTex, toneMapped: false }));
  card.scale.set(1.5, 0.47, 1);
  packet.add(card);

  const noiseCanvas = document.createElement('canvas');
  noiseCanvas.width = noiseCanvas.height = 128;
  const noiseTex = canvasTexture(noiseCanvas);
  const drawNoise = () => {
    const g = noiseCanvas.getContext('2d');
    g.fillStyle = '#1b1430';
    g.fillRect(0, 0, 128, 128);
    g.font = '700 22px ui-monospace, monospace';
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        g.fillStyle = `hsl(${30 + Math.random() * 30}, 95%, ${55 + Math.random() * 25}%)`;
        g.fillText(noiseString(1), 8 + x * 24, 24 + y * 24);
      }
    }
    noiseTex.needsUpdate = true;
  };
  drawNoise();
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.55),
    new THREE.MeshPhysicalMaterial({ map: noiseTex, emissive: PAL.accent, emissiveMap: noiseTex, emissiveIntensity: 0.9, roughness: 0.2, clearcoat: 1 })
  );
  packet.add(cube);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), glow(PAL.accent, 0.12));
  packet.add(halo);

  // Eve's tap: a beam from Eve to the packet as it passes.
  const beamGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const beam = new THREE.Line(beamGeo, new THREE.LineDashedMaterial({ color: PAL.eve, dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0.9 }));
  scene.add(beam);

  let evePanel = '';
  let noiseTimer = 0;

  // Packet position along the route and how "encrypted" it looks (0..1).
  function setPacket(u, scrambled, appear = 1) {
    curve.getPoint(Math.min(u, 1), packet.position);
    packet.position.y += 0.35;
    const s = scrambled;
    card.scale.set(1.5 * (1 - s) * appear + 1e-3, 0.47 * (1 - s) * appear + 1e-3, 1);
    card.material.opacity = 1 - s;
    cube.scale.setScalar(Math.max(1e-3, s * appear));
    halo.visible = appear > 0.01;
    halo.material.opacity = 0.12 + 0.25 * s;
  }

  const steps = [
    { dur: 1.6, caption: () => (encrypted ? 'Alice types a message for Bob. Encryption is on.' : 'Alice types a message for Bob.') },
    { dur: 2.6, caption: () => (encrypted ? 'Before it leaves, her device scrambles it with a key. On the wire it is just noise.' : 'It crosses the internet, passing through many machines on the way.') },
    { dur: 2.4, caption: () => (encrypted ? 'Eve still copies it as it passes. All she gets is gibberish.' : 'Eve, sitting in the middle, quietly copies it. She can read every word.') },
    { dur: 2.4, caption: () => (encrypted ? "Only Bob's device has the key to unscramble it. Bob reads: MEET AT 9." : 'Bob receives it, never knowing someone else read it.') },
  ];

  let eveSaw = false;
  function apply(i, p) {
    aliceLbl.element.textContent = `Alice writes: ${MESSAGE}`;
    beam.visible = false;
    let u = 0;
    let s = 0;
    let appear = 1;
    eveSaw = false;
    if (i === 0) {
      appear = ease(seg(p, 0, 0.7));
    } else if (i === 1) {
      u = 0.5 * ease(p);
      s = encrypted ? ease(seg(p, 0.05, 0.35)) : 0;
    } else if (i === 2) {
      u = 0.5 + 0.03 * p;
      s = encrypted ? 1 : 0;
      eveSaw = p > 0.25;
      beam.visible = p > 0.05;
    } else {
      u = 0.53 + 0.47 * ease(p);
      s = encrypted ? 1 - ease(seg(p, 0.7, 0.97)) : 0;
      eveSaw = true;
    }
    setPacket(u, s, appear);
    lit.reveal(u);
    lit.material.color.set(encrypted ? 0xffc36b : 0xff8aa0).multiplyScalar(1.6);
    if (beam.visible) {
      const a = eve.position.clone();
      beamGeo.setFromPoints([a, packet.position.clone()]);
      beam.computeLineDistances();
    }
    if (!eveSaw) eveLbl.element.textContent = 'Eve: waiting…';
    else if (!encrypted) eveLbl.element.textContent = `Eve copied: ${MESSAGE}`;
    else eveLbl.element.textContent = `Eve copied: ${evePanel || noiseString(9)}`;
    bobLbl.element.textContent = i === 3 && p > 0.95 ? `Bob reads: ${MESSAGE}` : 'Bob: waiting…';
    eveLbl.element.classList.toggle('is-alert', eveSaw && !encrypted);
  }

  // Encryption toggle (button lives in the page, inside this figure).
  const toggle = ui.extra.querySelector('[data-action="encrypt"]');
  let player;
  toggle?.addEventListener('click', () => {
    encrypted = !encrypted;
    toggle.setAttribute('aria-pressed', String(encrypted));
    toggle.textContent = encrypted ? 'Turn off encryption' : 'Turn on encryption';
    ui.root.classList.toggle('is-encrypted', encrypted);
    player?.restart({ play: true });
  });

  return {
    steps,
    apply,
    loop: true,
    autoplay: true,
    init(p) {
      player = p;
    },
    tick(dt, t) {
      tickPulses(dt);
      cube.rotation.x += dt * 0.9;
      cube.rotation.y += dt * 1.3;
      halo.scale.setScalar(1 + 0.08 * Math.sin(t * 4));
      noiseTimer += dt;
      if (noiseTimer > 0.12) {
        noiseTimer = 0;
        if (cube.scale.x > 0.02) drawNoise();
        if (encrypted && eveSaw) {
          evePanel = noiseString(9);
          eveLbl.element.textContent = `Eve copied: ${evePanel}`;
        }
      }
    },
  };
}
