// Small helpers shared by scenes and page demos. No three.js imports here,
// so the page can use these even when 3D is unavailable.

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
/** Progress of a sub-interval [a,b] inside p (0..1). */
export const seg = (p, a, b) => clamp((p - a) / (b - a));

/** Deterministic pseudo-random numbers for visuals only (never for crypto). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const enc = new TextEncoder();
export const dec = new TextDecoder();

export function bytesToBits(bytes) {
  const bits = new Uint8Array(bytes.length * 8);
  bytes.forEach((b, i) => {
    for (let j = 0; j < 8; j++) bits[i * 8 + j] = (b >> (7 - j)) & 1;
  });
  return bits;
}

export async function sha256(text) {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto needs a secure (https or localhost) page');
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return new Uint8Array(buf);
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null) node.append(c);
  return node;
}

/** Draw text onto a canvas, for use as a texture. */
export function textCanvas(lines, { width = 512, height = 256, font = '600 64px system-ui, sans-serif', color = '#e8ecf7', bg = null, align = 'center', lineHeight = 1.2, radius = 0, border = null } = {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    roundRect(g, 0, 0, width, height, radius);
    g.fill();
  }
  if (border) {
    g.strokeStyle = border;
    g.lineWidth = 6;
    roundRect(g, 3, 3, width - 6, height - 6, radius);
    g.stroke();
  }
  g.fillStyle = color;
  g.font = font;
  g.textAlign = align;
  g.textBaseline = 'middle';
  const arr = Array.isArray(lines) ? lines : [lines];
  const size = parseInt(/(\d+)px/.exec(font)?.[1] || 48, 10);
  const total = arr.length * size * lineHeight;
  arr.forEach((line, i) => {
    const y = height / 2 - total / 2 + size * lineHeight * (i + 0.5);
    const x = align === 'center' ? width / 2 : align === 'left' ? width * 0.07 : width * 0.93;
    g.fillText(line, x, y);
  });
  return c;
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Visual-only scramble text (not encryption) for showing "noise". */
export function noiseString(len, rand = Math.random) {
  const chars = '#%&@$*+=?!/\\<>[]{}~^0123456789ABCDEFXQZJKW';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(rand() * chars.length)];
  return s;
}
