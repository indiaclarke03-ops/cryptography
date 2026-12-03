// A reusable 3D "exhibit case": renderer, camera, lights, drag-to-rotate,
// crisp HTML labels and a render loop that only runs while visible.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ease } from './util.js';

export { THREE, CSS2DObject };

// One palette for every scene (dark stage, light text).
export const PAL = {
  bg: 0x0e1326,
  ink: 0xe8ecf7,
  dim: 0x5d6890,
  faint: 0x2a3456,
  accent: 0xf5b13d,
  alice: 0x5cc4f2,
  bob: 0x6fdc9a,
  eve: 0xff6b84,
  good: 0x6fdc9a,
  bad: 0xff6b84,
};

export class Stage {
  constructor(host, { camera = [0, 0, 9], target = [0, 0, 0], fov = 40, minDistance = 3, maxDistance = 40, env = true } = {}) {
    this.host = host;
    this.home = { pos: new THREE.Vector3(...camera), target: new THREE.Vector3(...target) };

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(PAL.bg, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);
    this.renderer = renderer;

    const labels = new CSS2DRenderer();
    labels.domElement.className = 'label-layer';
    host.appendChild(labels.domElement);
    this.labels = labels;

    this.scene = new THREE.Scene();
    if (env) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      this.scene.environmentIntensity = 0.45;
      pmrem.dispose();
    }

    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 400);
    this.camera.position.copy(this.home.pos);

    const hemi = new THREE.HemisphereLight(0xdfe6ff, 0x1a1f35, 1.2);
    const key = new THREE.DirectionalLight(0xffffff, 1.8);
    key.position.set(4, 7, 6);
    const rim = new THREE.DirectionalLight(0x8fb4ff, 0.8);
    rim.position.set(-6, 2, -5);
    this.scene.add(hemi, key, rim);

    const controls = new OrbitControls(this.camera, renderer.domElement);
    controls.target.copy(this.home.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.enableZoom = false; // keep the mouse wheel for scrolling the page
    controls.minDistance = minDistance;
    controls.maxDistance = maxDistance;
    controls.rotateSpeed = 0.7;
    // Vertical swipes scroll the page on phones; horizontal drags rotate.
    renderer.domElement.style.touchAction = 'pan-y';
    controls.addEventListener('start', () => {
      host.classList.add('is-dragging');
      this.userMoved = true;
      this.camTween = null;
    });
    controls.addEventListener('end', () => host.classList.remove('is-dragging'));
    this.controls = controls;

    this.clock = new THREE.Clock();
    this.time = 0;
    this.active = false;
    this.ticks = [];
    this.camTween = null;
    this._loop = this._loop.bind(this);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }

  onTick(fn) {
    this.ticks.push(fn);
  }

  resize() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    // Narrow screens: pull the camera back so the whole scene stays in view.
    const aspect = w / h;
    this.fitScale = aspect < 1.5 ? Math.min(2.3, 1.5 / aspect) : 1;
    this.applyFit();
    this.camera.updateProjectionMatrix();
    if (!this.active) this.renderOnce();
  }

  applyFit() {
    const s = this.fitScale || 1;
    const off = this.home.pos.clone().sub(this.home.target).multiplyScalar(s);
    this.fitPos = this.home.target.clone().add(off);
    if (!this.userMoved) this.camera.position.copy(this.fitPos);
  }

  /** Set a new resting camera, e.g. when a scene changes mode. */
  setHome(pos, target, animate = true) {
    this.home.pos.set(...pos);
    this.home.target.set(...target);
    this.applyFit();
    this.resetView(animate);
  }

  resetView(animate = true) {
    this.userMoved = false;
    const fromP = this.camera.position.clone();
    const fromT = this.controls.target.clone();
    const toP = this.fitPos.clone();
    const toT = this.home.target.clone();
    if (!animate) {
      this.camera.position.copy(toP);
      this.controls.target.copy(toT);
      this.controls.update();
      this.renderOnce();
      return;
    }
    this.camTween = { t: 0, fromP, fromT, toP, toT };
  }

  label(text, { className = '', parent = null, position = [0, 0, 0], html = false } = {}) {
    const div = document.createElement('div');
    div.className = `s-label ${className}`;
    if (html) div.innerHTML = text;
    else div.textContent = text;
    const obj = new CSS2DObject(div);
    obj.position.set(...position);
    (parent || this.scene).add(obj);
    return obj;
  }

  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    if (on) {
      this.clock.getDelta();
      requestAnimationFrame(this._loop);
    }
  }

  _loop() {
    if (!this.active) return;
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    this.time += dt;
    if (this.camTween) {
      const c = this.camTween;
      c.t = Math.min(1, c.t + dt / 0.9);
      const e = ease(c.t);
      this.camera.position.lerpVectors(c.fromP, c.toP, e);
      this.controls.target.lerpVectors(c.fromT, c.toT, e);
      if (c.t >= 1) this.camTween = null;
    }
    for (const fn of this.ticks) fn(dt, this.time);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
    requestAnimationFrame(this._loop);
  }

  renderOnce() {
    this.controls?.update();
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }

  dispose() {
    this.active = false;
    this.ro.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      o.geometry?.dispose?.();
      const m = o.material;
      (Array.isArray(m) ? m : m ? [m] : []).forEach((mm) => {
        mm.map?.dispose?.();
        mm.dispose?.();
      });
    });
    this.envTex?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.labels.domElement.remove();
  }
}

// ---------- shared building blocks ----------

export function glossy(color, opts = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.25, ...opts });
}

export function glow(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });
}

/**
 * The recurring cast, as simple geometric figures:
 * Alice = sphere (blue), Bob = rounded cube (green), Eve = cone (red).
 */
export function figure(who, size = 0.5) {
  const g = new THREE.Group();
  let mesh;
  if (who === 'alice') mesh = new THREE.Mesh(new THREE.SphereGeometry(size * 0.75, 40, 24), glossy(PAL.alice));
  else if (who === 'bob') mesh = new THREE.Mesh(roundedBox(size * 1.25, size * 1.25, size * 1.25, size * 0.18), glossy(PAL.bob));
  else mesh = new THREE.Mesh(new THREE.ConeGeometry(size * 0.75, size * 1.5, 32), glossy(PAL.eve));
  g.add(mesh);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(size * 1.05, 0.02, 8, 64), glow(who === 'alice' ? PAL.alice : who === 'bob' ? PAL.bob : PAL.eve, 0.5));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -size * 0.8;
  g.add(ring);
  g.userData.body = mesh;
  return g;
}

export function roundedBox(w, h, d, r = 0.1, seg = 3) {
  const shape = new THREE.Shape();
  const x = -w / 2 + r;
  const y = -h / 2 + r;
  const iw = w - 2 * r;
  const ih = h - 2 * r;
  shape.moveTo(x, y - r);
  shape.lineTo(x + iw, y - r);
  shape.quadraticCurveTo(x + iw + r, y - r, x + iw + r, y);
  shape.lineTo(x + iw + r, y + ih);
  shape.quadraticCurveTo(x + iw + r, y + ih + r, x + iw, y + ih + r);
  shape.lineTo(x, y + ih + r);
  shape.quadraticCurveTo(x - r, y + ih + r, x - r, y + ih);
  shape.lineTo(x - r, y);
  shape.quadraticCurveTo(x - r, y - r, x, y - r);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d - 2 * r, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: seg, curveSegments: seg * 2 });
  geo.translate(0, 0, -(d - 2 * r) / 2);
  geo.computeVertexNormals();
  return geo;
}

export function canvasTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A polyline as a THREE.Curve, so it can be swept into a tube. */
export class PolylineCurve extends THREE.Curve {
  constructor(points) {
    super();
    this.points = points;
    this.lengths = [0];
    for (let i = 1; i < points.length; i++) this.lengths.push(this.lengths[i - 1] + points[i].distanceTo(points[i - 1]));
    this.total = this.lengths[this.lengths.length - 1] || 1;
  }
  getPoint(t, out = new THREE.Vector3()) {
    const d = t * this.total;
    let i = 1;
    while (i < this.lengths.length - 1 && this.lengths[i] < d) i++;
    const a = this.lengths[i - 1];
    const b = this.lengths[i];
    const f = b > a ? (d - a) / (b - a) : 0;
    return out.lerpVectors(this.points[i - 1], this.points[i], f);
  }
}

/** A tube along a path that can be revealed progressively with reveal(p). */
export function revealTube(points, { radius = 0.035, color = PAL.accent, segs = 400 } = {}) {
  const curve = new PolylineCurve(points);
  const radial = 8;
  const geo = new THREE.TubeGeometry(curve, segs, radius, radial, false);
  const mesh = new THREE.Mesh(geo, glow(color));
  const total = geo.index.count;
  mesh.reveal = (p) => {
    geo.setDrawRange(0, Math.floor(total * p / (radial * 6)) * radial * 6);
    mesh.visible = p > 0;
  };
  mesh.curve = curve;
  mesh.reveal(0);
  return mesh;
}
