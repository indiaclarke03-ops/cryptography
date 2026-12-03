// AES-128 *teaching* model, used only to drive the visual of one AES round.
// It is never used to protect anything: the page's real encryption demos
// call the browser's Web Crypto API. On load the page checks this model's
// output against Web Crypto (see verifyAgainstWebCrypto) and says so.
//
// State layout follows the AES standard (FIPS 197): byte index = row + 4*col.

const SBOX = (() => {
  const sbox = new Uint8Array(256);
  let p = 1;
  let q = 1;
  // Walk the multiplicative group using generator 3 to build inverses.
  do {
    p = p ^ ((p << 1) & 0xff) ^ (p & 0x80 ? 0x1b : 0);
    q ^= q << 1;
    q ^= q << 2;
    q ^= q << 4;
    q &= 0xff;
    if (q & 0x80) q ^= 0x09;
    const rot = (x, s) => ((x << s) | (x >> (8 - s))) & 0xff;
    sbox[p] = (q ^ rot(q, 1) ^ rot(q, 2) ^ rot(q, 3) ^ rot(q, 4) ^ 0x63) & 0xff;
  } while (p !== 1);
  sbox[0] = 0x63;
  return sbox;
})();

const xtime = (b) => ((b << 1) ^ (b & 0x80 ? 0x1b : 0)) & 0xff;

export function subBytes(s) {
  return s.map((b) => SBOX[b]);
}

export function shiftRows(s) {
  const o = new Uint8Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[r + 4 * c] = s[r + 4 * ((c + r) % 4)];
  return o;
}

export function mixColumns(s) {
  const o = new Uint8Array(16);
  for (let c = 0; c < 4; c++) {
    const a = s.slice(4 * c, 4 * c + 4);
    const b = a.map(xtime);
    o[4 * c + 0] = b[0] ^ a[1] ^ b[1] ^ a[2] ^ a[3];
    o[4 * c + 1] = a[0] ^ b[1] ^ a[2] ^ b[2] ^ a[3];
    o[4 * c + 2] = a[0] ^ a[1] ^ b[2] ^ a[3] ^ b[3];
    o[4 * c + 3] = a[0] ^ b[0] ^ a[1] ^ a[2] ^ b[3];
  }
  return o;
}

export const addRoundKey = (s, k) => s.map((b, i) => b ^ k[i]);

export function expandKey(key) {
  const w = new Uint8Array(176);
  w.set(key);
  let rcon = 1;
  for (let i = 16; i < 176; i += 4) {
    let t = w.slice(i - 4, i);
    if (i % 16 === 0) {
      t = new Uint8Array([SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]);
      rcon = xtime(rcon);
    }
    for (let j = 0; j < 4; j++) w[i + j] = w[i - 16 + j] ^ t[j];
  }
  return Array.from({ length: 11 }, (_, r) => w.slice(16 * r, 16 * r + 16));
}

/**
 * Every intermediate state. rounds[r] (r = 1..10) is
 * [start, afterSubBytes, afterShiftRows, afterMixColumns, afterAddRoundKey].
 */
export function trace(plain, key) {
  const keys = expandKey(key);
  const rounds = [];
  let s = addRoundKey(plain, keys[0]);
  rounds[0] = [plain, s];
  for (let r = 1; r <= 10; r++) {
    const a = s;
    const b = subBytes(a);
    const c = shiftRows(b);
    const d = r < 10 ? mixColumns(c) : c;
    const e = addRoundKey(d, keys[r]);
    rounds[r] = [a, b, c, d, e];
    s = e;
  }
  return { rounds, keys, output: s };
}

/** AES-CBC with a zero IV on one block equals raw AES on that block. */
export async function verifyAgainstWebCrypto(plain, key) {
  const k = await crypto.subtle.importKey('raw', key, 'AES-CBC', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, k, plain));
  const mine = trace(plain, key).output;
  return mine.every((b, i) => b === ct[i]);
}
