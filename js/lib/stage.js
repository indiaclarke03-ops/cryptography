// A reusable 3D "exhibit case": renderer, camera, lights, drag-to-rotate,
// crisp HTML labels, cinematic post-processing (bloom), and a render loop
// that only runs while visible.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ease } from './util.js';

export { THREE, CSS2DObject };

// One palette for every scene (dark stage, light text).
export const PAL = {
  bg: 0x0b1022,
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

// Phones and small screens get a lighter pipeline (no bloom, lower DPR).
const LITE = window.matchMedia('(max-width: 720px), (pointer: coarse)').matches;
// Glowing materials are pushed above 1.0 brightness so that bloom picks
// them out (and only them). Without bloom they stay at their true colour.
export const FX = { boost: LITE ? 1 : 2.4, lite: LITE };

function backdropTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(256, 210, 20, 256, 256, 380);
  grd.addColorStop(0, '#1c2550');
  grd.addColorStop(0.55, '#0e1430');
  grd.addColorStop(1, '#05070f');
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Stage {
  constructor(host, opts = {}) {
    const { camera = [0, 0, 9], target = [0, 0, 0], fov = 40, minDistance = 3, maxDistance = 40, env = true, bloom = !LITE, dust = true, intro = true, wide = null } = opts;
    this.host = host;
    this.baseFov = fov;
    this.homes = { base: { pos: new THREE.Vector3(...camera), target: new THREE.Vector3(...target) }, wide: wide ? { pos: new THREE.Vector3(...wide.camera), target: new THREE.Vector3(...wide.target) } : null };
    this.home = { pos: this.homes.base.pos.clone(), target: this.homes.base.target.clone() };
    this.inset = 0;
    this.intro = intro;

    const renderer = new THREE.WebGLRenderer({ antialias: !bloom, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LITE ? 1.75 : bloom ? 1.5 : 2));
    renderer.setClearColor(PAL.bg, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);
    this.renderer = renderer;

    const labels = new CSS2DRenderer();
    labels.domElement.className = 'label-layer';
    host.appendChild(labels.domElement);
    this.labels = labels;

    this.scene = new THREE.Scene();
    this.bgTex = backdropTexture();
    this.scene.background = this.bgTex;
    if (env) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      this.scene.environmentIntensity = 0.5;
      pmrem.dispose();
    }

    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 400);
    this.camera.position.copy(this.home.pos);

    const hemi = new THREE.HemisphereLight(0xdfe6ff, 0x1a1f35, 1.15);
    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(4, 7, 6);
    const rim = new THREE.DirectionalLight(0x8fb4ff, 1.1);
    rim.position.set(-6, 2, -5);
    const warm = new THREE.PointLight(0xffb45a, 14, 30, 2);
    warm.position.set(5, -2, 6);
    this.scene.add(hemi, key, rim, warm);

    if (dust) {
      const n = LITE ? 220 : 520;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const r = 7 + Math.random() * 16;
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(2 * Math.random() - 1);
        pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.6, r * Math.sin(ph) * Math.sin(th)], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9fb2ff, size: 0.045, transparent: true, opacity: 0.55, depthWrite: false }));
      this.scene.add(this.dust);
    }

    if (bloom) {
      this.composer = new EffectComposer(renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.55, 0.92);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }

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

  /** Height (px) of the caption panel floating over the bottom of the stage. */
  setBottomInset(px) {
    const v = Math.max(0, Math.round(px));
    if (Math.abs(v - this.inset) < 2) return;
    this.inset = v;
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.composer?.setSize(w, h);
    this.labels.setSize(w, h);
    // Frame the scene in the open area above the floating caption panel:
    // render a taller virtual image and show its lower part, with the field
    // of view widened so the open area keeps the designed framing.
    const inset = Math.min(this.inset, h * 0.45);
    const ih = h - inset;
    const aspect = w / ih;
    const wide = this.homes.wide && aspect > 1.45;
    const pick = wide ? this.homes.wide : this.homes.base;
    if (!this.customHome) {
      this.home.pos.copy(pick.pos);
      this.home.target.copy(pick.target);
    }
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(this.baseFov / 2)) * (h + inset) / ih);
    this.camera.fov = THREE.MathUtils.radToDeg(half * 2);
    this.camera.aspect = w / (h + inset);
    if (inset > 0) this.camera.setViewOffset(w, h + inset, 0, inset, w, h);
    else this.camera.clearViewOffset();
    // Narrow screens: pull the camera back so the whole scene stays in view.
    this.fitScale = aspect < 1.5 ? Math.min(2.3, 1.5 / aspect) : 1;
    this.applyFit();
    if (!this.userMoved && !this.camTween) this.controls.target.copy(this.home.target);
    this.camera.updateProjectionMatrix();
    if (!this.active) this.renderOnce();
  }

  applyFit() {
    const s = this.fitScale || 1;
    const off = this.home.pos.clone().sub(this.home.target).multiplyScalar(s);
    this.fitPos = this.home.target.clone().add(off);
    if (!this.userMoved && !this.camTween) this.camera.position.copy(this.fitPos);
  }

  /** Set a new resting camera, e.g. when a scene changes mode. */
  setHome(pos, target, animate = true) {
    this.customHome = true;
    this.home.pos.set(...pos);
    this.home.target.set(...target);
    this.applyFit();
    this.resetView(animate);
  }

  /** Go back to the scene's default camera (undoes setHome). */
  clearHome(animate = true) {
    this.customHome = false;
    this.resize();
    this.resetView(animate);
  }

  resetView(animate = true) {
    this.userMoved = false;
    const fromP = this.camera.position.clone();
    const fromT = this.controls.target.clone();
    const toP = this.fitPos.clone();
    const toT = this.home.target.clone();
    if (!animate) {
      this.camTween = null;
      this.camera.position.copy(toP);
      this.controls.target.copy(toT);
      this.controls.update();
      this.renderOnce();
      return;
    }
    this.camTween = { t: 0, dur: 0.9, fromP, fromT, toP, toT };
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
      if (this.intro) {
        // A short, gentle fly-in the first time the scene is seen.
        this.intro = false;
        const toP = this.fitPos.clone();
        const off = toP.clone().sub(this.home.target);
        const fromP = this.home.target.clone().add(off.multiplyScalar(1.45).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.35));
        fromP.y += 1.2;
        this.camera.position.copy(fromP);
        this.camTween = { t: 0, dur: 1.6, fromP, fromT: this.home.target.clone(), toP, toT: this.home.target.clone() };
      }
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
      c.t = Math.min(1, c.t + dt / c.dur);
      const e = ease(c.t);
      this.camera.position.lerpVectors(c.fromP, c.toP, e);
      this.controls.target.lerpVectors(c.fromT, c.toT, e);
      if (c.t >= 1) this.camTween = null;
    }
    if (this.dust) this.dust.rotation.y = this.time * 0.015;
    for (const fn of this.ticks) fn(dt, this.time);
    this.controls.update();
    this.draw();
    requestAnimationFrame(this._loop);
  }

  draw() {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }

  renderOnce() {
    this.controls?.update();
    this.draw();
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
    this.bgTex?.dispose();
    this.composer?.dispose?.();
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

export function glow(color, opacity = 1, boost = FX.boost) {
  const m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });
  m.color.multiplyScalar(boost);
  return m;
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
