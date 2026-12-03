// Scene 8b — Hash-based signatures as a Merkle tree.
// 8 one-time keys (leaves) are hashed in pairs up to one root: the public
// key. Signing uses up one leaf and reveals its authentication path.

import { THREE, PAL, glow, glossy, roundedBox } from '../lib/stage.js';
import { seg, ease } from '../lib/util.js';

export const options = { camera: [0, 0.6, 10.5], target: [0, 0, 0] };

export function build(stage, ui) {
  const { scene } = stage;
  const LEVELS = [8, 4, 2, 1];
  const Y = [-2.3, -0.8, 0.7, 2.2];
  const nodes = []; // nodes[level][index]
  const boxGeo = roundedBox(0.62, 0.62, 0.3, 0.1);
  LEVELS.forEach((n, L) => {
    nodes[L] = [];
    const spacing = 8.4 / 8 * 2 ** L;
    for (let i = 0; i < n; i++) {
      const mat = glossy(L === 0 ? 0x8fb4ff : L === 3 ? PAL.accent : 0x5d6ab0, { emissive: 0x000000 });
      const m = new THREE.Mesh(L === 3 ? new THREE.SphereGeometry(0.45, 32, 20) : boxGeo, mat);
      m.position.set((i - (n - 1) / 2) * spacing, Y[L], 0);
      m.userData = { L, i };
      scene.add(m);
      nodes[L].push(m);
    }
  });
  // edges
  const edges = [];
  for (let L = 0; L < 3; L++) {
    nodes[L].forEach((m, i) => {
      const parent = nodes[L + 1][i >> 1];
      const geo = new THREE.BufferGeometry().setFromPoints([m.position, parent.position]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: PAL.dim, transparent: true, opacity: 1 }));
      line.userData = { L, i };
      scene.add(line);
      edges.push(line);
    });
  }
  const rootTag = stage.label('Root = public key', { className: 'tag key', position: [0, 3.0, 0] });
  const leafTags = nodes[0].map((m, i) => stage.label(`key ${i + 1}`, { className: 'tag dim', position: [m.position.x, -3.0, 0] }));
  const sigTag = stage.label('', { className: 'tag good', position: [0, -3.6, 0] });

  const spent = new Set();
  let sel = 0;

  // Authentication path: the sibling at each level on the way to the root.
  function path(leaf) {
    const up = [];
    const sib = [];
    let i = leaf;
    for (let L = 0; L < 3; L++) {
      up.push([L, i]);
      sib.push([L, i ^ 1]);
      i >>= 1;
    }
    up.push([3, 0]);
    return { up, sib };
  }

  const cBase = [new THREE.Color(0x8fb4ff), new THREE.Color(0x5d6ab0), new THREE.Color(0x5d6ab0), new THREE.Color(PAL.accent)];
  const cSpent = new THREE.Color(0x3a3f55);

  function apply(i, p) {
    const { up, sib } = path(sel);
    const isUp = (L, k) => up.some(([a, b]) => a === L && b === k);
    const isSib = (L, k) => sib.some(([a, b]) => a === L && b === k);
    const committing = i === 4 && p > 0.7;
    nodes.forEach((row, L) =>
      row.forEach((m, k) => {
        // build-up: leaves in step 0, upper levels in step 1, root in step 2
        let s = 1;
        if (i === 0) s = L === 0 ? ease(seg(p, k * 0.08, k * 0.08 + 0.4)) : 0;
        else if (i === 1) s = L === 0 ? 1 : L === 3 ? 0 : ease(seg(p, (L - 1) * 0.45, (L - 1) * 0.45 + 0.45));
        else if (i === 2 && L === 3) s = ease(seg(p, 0, 0.5)) * (1 + 0.15 * Math.sin(Math.PI * seg(p, 0.5, 1)));
        m.scale.setScalar(Math.max(0.001, s));
        m.visible = s > 0.01;
        const mat = m.material;
        mat.color.copy(cBase[L]);
        mat.emissive.set(0x000000);
        m.position.z = 0;
        const used = L === 0 && (spent.has(k) || (committing && k === sel));
        if (used) {
          mat.color.copy(cSpent);
          m.position.z = -0.4;
        }
        if (i >= 3) {
          if (L === 0 && k === sel) mat.emissive.set(0xffffff).multiplyScalar(0.25 + 0.2 * Math.sin(stage.time * 6));
          if (isSib(L, k)) {
            mat.color.set(PAL.good);
            mat.emissive.set(PAL.good).multiplyScalar(0.3);
          }
          if (i === 4 && isUp(L, k) && L > 0) {
            const lit = seg(p, (L - 1) * 0.2, (L - 1) * 0.2 + 0.25);
            if (lit > 0) mat.emissive.set(PAL.accent).multiplyScalar(0.6 * lit);
          }
        }
      })
    );
    edges.forEach((e) => {
      const { L, i: k } = e.userData;
      let vis = i >= 2 || (i === 1 && seg(p, L * 0.45, L * 0.45 + 0.45) > 0);
      e.visible = vis;
      const on = i >= 3 && isUp(L, k);
      e.material.color.set(on ? PAL.accent : PAL.dim);
    });
    rootTag.visible = i >= 2;
    leafTags.forEach((t, k) => {
      const label = spent.has(k) || (committing && k === sel) ? `key ${k + 1} · spent` : `key ${k + 1}`;
      if (t.element.textContent !== label) t.element.textContent = label;
    });
    sigTag.visible = i >= 3;
    const sigText = i === 3 ? `Signature = key ${sel + 1} + its ${sib.length} green neighbours` : '✓ Re-hashing up the path reaches the root';
    if (sigTag.element.textContent !== sigText) sigTag.element.textContent = sigText;
    renderButtons();
  }

  const steps = [
    { dur: 2.0, caption: 'Make a stack of one-time signing keys: the leaves at the bottom. Each one gets a fingerprint (a hash).' },
    { dur: 2.2, caption: 'Hash the fingerprints together in pairs, level by level…' },
    { dur: 1.6, caption: '…until one fingerprint is left: the root. The root is the public key. It’s all you need to publish.' },
    { dur: 2.4, caption: () => `To sign, use one leaf (key ${sel + 1}) and attach its neighbours on the way up, shown in green. That bundle is the authentication path.` },
    { dur: 2.6, caption: () => `Anyone can re-hash up the path and check they reach the published root. Key ${sel + 1} is now spent: a one-time key must never be reused.` },
  ];

  // Accessible leaf buttons
  const btnWrap = ui.extra.querySelector('.leaf-buttons');
  const btns = [];
  if (btnWrap) {
    btnWrap.replaceChildren();
    for (let k = 0; k < 8; k++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = `Sign with key ${k + 1}`;
      b.addEventListener('click', () => signWith(k));
      btnWrap.append(b);
      btns.push(b);
    }
  }
  function renderButtons() {
    btns.forEach((b, k) => {
      const used = spent.has(k);
      const label = used ? `Key ${k + 1} spent` : `Sign with key ${k + 1}`;
      if (b.disabled !== used) b.disabled = used;
      if (b.textContent !== label) b.textContent = label;
    });
  }
  const status = ui.extra.querySelector('[data-out="merkle-status"]');

  let player;
  function commit() {
    if (player && player.t >= 4.7) spent.add(sel);
  }
  function signWith(k) {
    commit();
    if (spent.has(k)) return;
    sel = k;
    if (status) status.textContent = `Signing with key ${k + 1}. ${7 - spent.size} unused keys left after this.`;
    player.t = 3;
    player.playing = true;
    player.stopAt = 5;
    player.render();
  }
  ui.extra.querySelector('[data-action="reset-tree"]')?.addEventListener('click', () => {
    spent.clear();
    sel = 0;
    if (status) status.textContent = 'All 8 keys unused.';
    player.restart({ play: false });
  });

  // click a leaf in 3D
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  stage.renderer.domElement.addEventListener('click', (e) => {
    const r = stage.renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    const hit = ray.intersectObjects(nodes[0])[0];
    if (hit) signWith(hit.object.userData.i);
  });

  return {
    steps,
    apply,
    loop: true,
    onLoop() {
      commit();
      const next = [...Array(8).keys()].find((k) => !spent.has(k));
      if (next == null) {
        spent.clear();
        sel = 0;
      } else sel = next;
      player.t = spent.size ? 3 : 0;
    },
    init(p) {
      player = p;
    },
    tick() {
      if (player.index >= 3) player.render();
    },
  };
}
