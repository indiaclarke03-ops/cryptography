// Scene 6 — Hash avalanche.
// 256 bars = the 256 bits of a real SHA-256 fingerprint (Web Crypto).
// Change one character: about half the bars flip. A funnel shows the
// one-way nature: text goes in, and the way back up is blocked.
// Listens for 'hash:update' events from the page's hash demo.

import { THREE, PAL, glow, canvasTexture } from '../lib/stage.js';
import { seg, ease, sha256, bytesToBits, textCanvas } from '../lib/util.js';

export const options = { camera: [0.6, 5.2, 8.6], target: [0.4, 0.2, 0] };

const SP = 0.25;
const GX = 1.1;

export function build(stage, ui) {
  const { scene } = stage;
  const N = 256;
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.19, 1, 0.19), new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.6 }), N);
  bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(bars);
  const base = new THREE.Mesh(new THREE.BoxGeometry(16 * SP + 0.3, 0.08, 16 * SP + 0.3), new THREE.MeshStandardMaterial({ color: 0x1a2142, roughness: 0.8 }));
  base.position.set(GX, -0.04, 0);
  scene.add(base);

  // funnel
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.16, 1.6, 48, 1, true), new THREE.MeshPhysicalMaterial({ color: 0x8fa2e0, roughness: 0.15, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 }));
  funnel.position.set(-3.6, 1.6, 0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.03, 8, 64), glow(0x8fa2e0));
  rim.rotation.x = Math.PI / 2;
  rim.position.set(-3.6, 2.4, 0);
  scene.add(funnel, rim);
  stage.label('SHA-256', { className: 'tag', position: [-3.6, 1.2, 0] });
  const counter = stage.label('', { className: 'tag key', position: [GX, 2.3, -2.2] });

  // stream from funnel to grid
  const pipePts = [new THREE.Vector3(-3.6, 0.8, 0), new THREE.Vector3(-3.2, 0.05, 0), new THREE.Vector3(GX - 2.2, 0.05, 0)];
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pipePts), 40, 0.05, 8), glow(PAL.accent, 0.5));
  scene.add(pipe);

  // the text token
  let tokenText = '';
  const tokenTex = canvasTexture(document.createElement('canvas'));
  const token = new THREE.Sprite(new THREE.SpriteMaterial({ map: tokenTex, toneMapped: false, transparent: true }));
  scene.add(token);
  const setToken = (txt) => {
    tokenText = txt.length > 20 ? txt.slice(0, 19) + '…' : txt;
    tokenTex.image = textCanvas(tokenText || ' ', { width: 640, height: 140, font: '700 52px ui-monospace, monospace', color: '#0e1326', bg: '#f4f1e8', radius: 24 });
    tokenTex.needsUpdate = true;
  };

  // the blocked return path
  const back = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(GX - 2.2, 0.6, 0.8), new THREE.Vector3(-2.2, 1.6, 1.2), new THREE.Vector3(-3.2, 2.9, 0.6)]), 40, 0.05, 8), glow(PAL.bad));
  scene.add(back);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 1.2), new THREE.MeshPhysicalMaterial({ color: PAL.bad, transparent: true, opacity: 0.5, emissive: PAL.bad, emissiveIntensity: 0.4 }));
  wall.position.set(-1.7, 1.75, 1.0);
  wall.rotation.y = 0.4;
  scene.add(wall);
  const noWay = stage.label('No way back', { className: 'tag eve', position: [-1.7, 2.6, 1.0] });

  let baseBits = new Uint8Array(N);
  let fromBits = new Uint8Array(N);
  let toBits = new Uint8Array(N);
  let changed = 0;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sVec = new THREE.Vector3();
  const pVec = new THREE.Vector3();
  const col = new THREE.Color();
  const ON = new THREE.Color(PAL.accent);
  const OFF = new THREE.Color(0x3a4777);
  const FLASH = new THREE.Color(0xffffff);
  const e = new THREE.Euler();

  function setBar(j, h, flip, flash, color) {
    const x = j % 16;
    const z = Math.floor(j / 16);
    sVec.set(1, Math.max(0.02, h), 1);
    pVec.set(GX + (x - 7.5) * SP, Math.max(0.02, h) / 2, (z - 7.5) * SP);
    q.setFromEuler(e.set(flip, 0, 0));
    m.compose(pVec, q, sVec);
    bars.setMatrixAt(j, m);
    col.copy(color);
    if (flash > 0) col.lerp(FLASH, flash);
    bars.setColorAt(j, col);
  }
  const H = (b) => (b ? 1.1 : 0.14);

  function apply(i, p) {
    token.visible = i === 0;
    back.visible = wall.visible = i === 3;
    noWay.visible = i === 3 && p > 0.45;
    pipe.material.opacity = i === 1 ? 0.25 + 0.6 * Math.sin(Math.PI * p) : 0.15;
    counter.visible = i >= 2;
    if (i === 0) {
      const k = ease(p);
      token.position.set(-3.6 + 0.0 * k, 3.6 - 2.2 * k, 0);
      const s = 1 - 0.85 * seg(p, 0.6, 1);
      token.scale.set(2.6 * s, 0.57 * s, 1);
      for (let j = 0; j < N; j++) setBar(j, 0.02, 0, 0, OFF);
    } else if (i === 1) {
      for (let j = 0; j < N; j++) {
        const k = ease(seg(p, (j / N) * 0.6, (j / N) * 0.6 + 0.35));
        setBar(j, H(baseBits[j]) * k, 0, 0, baseBits[j] ? ON : OFF);
      }
    } else if (i === 2) {
      for (let j = 0; j < N; j++) {
        const diff = fromBits[j] !== toBits[j];
        const k = ease(seg(p, 0.1 + (j % 16) * 0.025, 0.55 + (j % 16) * 0.025));
        const h = diff ? H(fromBits[j]) + (H(toBits[j]) - H(fromBits[j])) * k : H(toBits[j]);
        setBar(j, h, diff ? Math.PI * 2 * k : 0, diff ? Math.sin(Math.PI * k) * 0.9 : 0, (k > 0.5 ? toBits[j] : fromBits[j]) ? ON : OFF);
      }
      counter.element.textContent = `${changed} of 256 switches flipped (${Math.round((changed / 256) * 100)}%)`;
    } else {
      for (let j = 0; j < N; j++) setBar(j, H(toBits[j]), 0, 0, toBits[j] ? ON : OFF);
      const k = seg(p, 0, 0.5);
      back.geometry.setDrawRange(0, Math.floor(back.geometry.index.count * k / 6) * 6);
      wall.scale.setScalar(1 + 0.15 * Math.sin(Math.PI * seg(p, 0.45, 0.65)));
    }
    bars.instanceMatrix.needsUpdate = true;
    if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
  }

  const steps = [
    { dur: 2.0, caption: () => `Your text (“${tokenText}”) drops into the hash function.` },
    { dur: 2.2, caption: 'Out comes a fixed-size fingerprint: 256 tiny switches, each on (tall) or off (short). Same text, same fingerprint, every time.' },
    { dur: 2.6, caption: () => `Change just one character and ${changed} of the 256 switches flip. Close to half, with no pattern to follow.` },
    { dur: 2.2, caption: 'And there’s no way back. You can’t run the funnel in reverse to recover the text from its fingerprint.' },
  ];

  let player;
  const diffCount = (a, b) => a.reduce((n, v, j) => n + (v !== b[j]), 0);

  // Initial demo: the page's default text, then the same with one letter changed.
  const inputEl = document.getElementById('hash-input');
  const startText = inputEl?.value || 'Meet me at 9';
  const altText = startText.replace(/[a-z]/i, (c) => (c === 'M' ? 'N' : c === 'm' ? 'n' : String.fromCharCode(c.charCodeAt(0) + 1)));
  Promise.all([sha256(startText), sha256(altText)]).then(([a, b]) => {
    baseBits = bytesToBits(a);
    fromBits = baseBits;
    toBits = bytesToBits(b);
    changed = diffCount(fromBits, toBits);
    setToken(startText);
    player?.render();
  }).catch(() => setToken(startText));

  const onUpdate = (ev) => {
    const { text, bits, prevBits } = ev.detail;
    setToken(text);
    fromBits = prevBits || toBits;
    toBits = bits;
    baseBits = fromBits;
    changed = diffCount(fromBits, toBits);
    if (stage.active) player?.playStep(2);
    else player?.seek(3);
  };
  document.addEventListener('hash:update', onUpdate);

  return {
    steps,
    apply,
    init(p) {
      player = p;
    },
    dispose() {
      document.removeEventListener('hash:update', onUpdate);
    },
  };
}
