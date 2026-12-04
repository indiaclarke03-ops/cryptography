// Scene 10 — The timeline as a 3D journey.
// Event cards float along a spiral; the camera flies from card to card,
// driven by page scroll or by the Play / Back / Next controls. Broken
// methods are shown cracked; planned future dates are dashed.

import { THREE, PAL, canvasTexture, glow } from '../lib/stage.js';
import { ease, clamp, roundRect } from '../lib/util.js';

export const options = { camera: [0, 0, 6], target: [0, 0, 0], minDistance: 1, intro: false, dust: false };

function wrap(g, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y + lines * lh);
      line = w;
      lines++;
    } else line = test;
  }
  g.fillText(line, x, y + lines * lh);
}

function cardCanvas(ev, cat) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 480;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1e8';
  roundRect(g, 0, 0, 768, 480, 34);
  g.fill();
  g.fillStyle = cat.color;
  roundRect(g, 0, 0, 768, 22, 0);
  g.fill();
  if (ev.future) {
    g.setLineDash([22, 16]);
    g.strokeStyle = '#7d7564';
    g.lineWidth = 8;
    roundRect(g, 10, 10, 748, 460, 30);
    g.stroke();
    g.setLineDash([]);
  }
  g.fillStyle = cat.color;
  g.font = '800 30px system-ui, sans-serif';
  g.fillText(cat.label.toUpperCase() + (ev.future ? ' · PLANNED' : ''), 44, 72);
  g.fillStyle = '#1a1d2b';
  g.font = '800 76px Georgia, serif';
  g.fillText(ev.year, 44, 158);
  g.font = '700 42px system-ui, sans-serif';
  wrap(g, ev.title, 44, 222, 680, 48);
  g.font = '400 30px system-ui, sans-serif';
  g.fillStyle = '#3d4152';
  wrap(g, ev.desc, 44, 320, 680, 38);
  if (ev.broken) {
    // crack lines + stamp
    g.strokeStyle = '#c21d42';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(560, 0);
    g.lineTo(600, 90);
    g.lineTo(570, 150);
    g.lineTo(640, 250);
    g.lineTo(610, 330);
    g.lineTo(680, 480);
    g.moveTo(600, 90);
    g.lineTo(680, 120);
    g.moveTo(640, 250);
    g.lineTo(740, 240);
    g.stroke();
    g.save();
    g.translate(640, 70);
    g.rotate(-0.18);
    g.strokeStyle = '#c21d42';
    g.lineWidth = 6;
    roundRect(g, -100, -34, 200, 68, 10);
    g.stroke();
    g.fillStyle = '#c21d42';
    g.font = '900 38px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('BROKEN', 0, 14);
    g.restore();
  }
  return c;
}

export function build(stage, ui, ctx) {
  const { scene, camera, controls } = stage;
  const { events, categories } = ctx.timeline;
  scene.fog = new THREE.Fog(PAL.bg, 8, 26);
  controls.enableRotate = true;

  const STEP_Z = 3.2;
  const RAD = 2.4;
  const A = 0.9;
  const cardGeo = new THREE.PlaneGeometry(2.4, 1.5);
  const cards = events.map((ev, k) => {
    const a = k * A;
    const pos = new THREE.Vector3(Math.cos(a) * RAD, Math.sin(a) * RAD * 0.55, -k * STEP_Z);
    const mat = new THREE.MeshBasicMaterial({ map: canvasTexture(cardCanvas(ev, categories[ev.category])), transparent: true, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(cardGeo, mat);
    mesh.position.copy(pos);
    // face back toward the axis / approaching camera
    mesh.lookAt(new THREE.Vector3(0, 0, pos.z + 6));
    mesh.userData = { ev, k };
    scene.add(mesh);
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.6), glow(new THREE.Color(categories[ev.category].color), 0.35));
    edge.position.copy(pos);
    edge.quaternion.copy(mesh.quaternion);
    edge.translateZ(-0.01);
    scene.add(edge);
    return { mesh, edge, pos, ev };
  });

  // a ribbon threading through the cards
  const ribbonPts = cards.map((c) => c.pos.clone().multiplyScalar(1).setX(c.pos.x * 0.92).setY(c.pos.y * 0.92));
  const ribbon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribbonPts), events.length * 12, 0.025, 6), glow(PAL.accent, 0.6));
  scene.add(ribbon);
  // drifting specks
  const specks = new THREE.BufferGeometry();
  const sp = new Float32Array(1500 * 3);
  for (let i = 0; i < 1500; i++) {
    sp[i * 3] = (Math.random() - 0.5) * 14;
    sp[i * 3 + 1] = (Math.random() - 0.5) * 9;
    sp[i * 3 + 2] = 6 - Math.random() * (events.length * STEP_Z + 12);
  }
  specks.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  scene.add(new THREE.Points(specks, new THREE.PointsMaterial({ color: 0x8fa2e0, size: 0.04, transparent: true, opacity: 0.7 })));

  const camFor = (f) => {
    const k0 = Math.floor(clamp(f, 0, events.length - 1));
    const k1 = Math.min(k0 + 1, events.length - 1);
    const u = ease(clamp(f - k0));
    const card = cards[k0].pos.clone().lerp(cards[k1].pos, u);
    const camPos = new THREE.Vector3(card.x * 0.35, card.y * 0.35, card.z + 5.4);
    return { camPos, card };
  };

  let filter = 'all';
  let current = 0;
  const openBtn = ui.extra.querySelector('[data-action="open-event"]');

  function apply(i, p) {
    const f = i === 0 ? 0 : i - 1 + p;
    current = i;
    const { camPos, card } = camFor(f);
    camera.position.copy(camPos);
    controls.target.copy(card);
    stage.userMoved = true;
    cards.forEach((c, k) => {
      const match = filter === 'all' || c.ev.category === filter;
      const focus = k === i ? 1 : 0.55;
      // cards the camera is flying past fade out instead of filling the view
      const ahead = camPos.z - c.pos.z;
      const near = clamp((ahead - 3.0) / 2);
      c.mesh.material.opacity = (match ? focus + (1 - focus) * 0.4 : 0.08) * near;
      c.edge.material.opacity = (match ? (k === i ? 0.8 : 0.25) : 0.03) * near;
      c.mesh.visible = c.edge.visible = near > 0.01;
    });
    if (openBtn) openBtn.textContent = `Details: ${events[i].year}, ${events[i].title}`;
  }

  const steps = events.map((ev, k) => ({
    dur: k === 0 ? 0.3 : 2.0,
    caption: `${ev.year} · ${ev.title}${ev.broken ? ' (broken)' : ''}${ev.future ? ' (planned)' : ''}. ${ev.desc}`,
  }));

  let player;
  openBtn?.addEventListener('click', () => ctx.openEvent(events[current]));

  // click a card to open it
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downAt = null;
  const dom = stage.renderer.domElement;
  dom.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]));
  dom.addEventListener('click', (e) => {
    if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const r = dom.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(cards.map((c) => c.mesh))[0];
    if (hit) ctx.openEvent(hit.object.userData.ev);
  });

  // scroll drives the journey while the tall wrapper is on screen
  const wrapper = ui.root.closest('.tl3d-scroll');
  const onScroll = () => {
    if (!wrapper || !stage.active || player.playing) return;
    const r = wrapper.getBoundingClientRect();
    const travel = r.height - window.innerHeight;
    if (travel <= 0) return;
    const prog = clamp(-r.top / travel);
    player.seek(1 + prog * (events.length - 1));
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  const onFilter = (e) => {
    filter = e.detail;
    player.render();
  };
  document.addEventListener('timeline:filter', onFilter);

  return {
    steps,
    apply,
    init(p) {
      player = p;
      p.seek(1);
      onScroll();
    },
    resetView() {
      player.render();
    },
    dispose() {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('timeline:filter', onFilter);
    },
  };
}
