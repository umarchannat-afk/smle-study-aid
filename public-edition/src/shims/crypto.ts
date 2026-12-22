/**
 * The part of node:crypto that the shared code uses. The hashes only name saved files and spot repeated requests;
 * nothing here protects a secret (the open edition has no accounts or passwords).
 */
const utf8 = (v: string | Uint8Array) => (typeof v === "string" ? new TextEncoder().encode(v) : v);
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const rotl = (x: number, n: number) => (x << n) | (x >>> (32 - n));
const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** Message with the standard SHA padding, as 32-bit words. */
function words(msg: Uint8Array) {
  const total = Math.ceil((msg.length + 9) / 64) * 64;
  const padded = new Uint8Array(total);
  padded.set(msg);
  padded[msg.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(total - 8, Math.floor(msg.length / 0x20000000));
  view.setUint32(total - 4, (msg.length << 3) >>> 0);
  return view;
}
const output = (h: number[]) => { const out = new DataView(new ArrayBuffer(h.length * 4)); h.forEach((x, i) => out.setUint32(i * 4, x >>> 0)); return new Uint8Array(out.buffer); };

function sha1(msg: Uint8Array) {
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const view = words(msg);
  const w = new Int32Array(80);
  for (let at = 0; at < view.byteLength; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getInt32(at + i * 4);
    for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let [a, b, c, d, e] = h;
    for (let i = 0; i < 80; i++) {
      const [f, k] = i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
      const t = (rotl(a, 5) + f + e + k + w[i]) | 0;
      [e, d, c, b, a] = [d, c, rotl(b, 30), a, t];
    }
    [a, b, c, d, e].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
  }
  return output(h);
}

// SHA-256 constants: fractional parts of the square and cube roots of the first primes
const PRIMES: number[] = [];
for (let n = 2; PRIMES.length < 64; n++) if (PRIMES.every((p) => n % p)) PRIMES.push(n);
const frac = (x: number) => ((x - Math.floor(x)) * 0x100000000) | 0;
const K = PRIMES.map((p) => frac(Math.cbrt(p)));
const H0 = PRIMES.slice(0, 8).map((p) => frac(Math.sqrt(p)));
function sha256(msg: Uint8Array) {
  const h = [...H0];
  const view = words(msg);
  const w = new Int32Array(64);
  for (let at = 0; at < view.byteLength; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getInt32(at + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, x] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (x + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [x, g, f, e, d, c, b, a] = [g, f, e, (d + t1) | 0, c, b, a, (t1 + t2) | 0];
    }
    [a, b, c, d, e, f, g, x].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  return output(h);
}

export function createHash(name: string) {
  const parts: Uint8Array[] = [];
  const self = {
    update(v: string | Uint8Array) { parts.push(utf8(v)); return self; },
    digest(as?: string) {
      const all = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
      let at = 0;
      for (const p of parts) { all.set(p, at); at += p.length; }
      if (name !== "sha1" && name !== "sha256") throw new Error(`${name} is not available in the browser edition`);
      const out = name === "sha1" ? sha1(all) : sha256(all);
      return as === "hex" ? hex(out) : out;
    },
  };
  return self;
}
export function randomBytes(n: number) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Object.assign(b, { toString: (as?: string) => (as === "hex" ? hex(b) : String.fromCharCode(...b)) });
}
export const randomUUID = () => crypto.randomUUID();
/** Accounts, passwords and stored server keys do not exist in this edition. */
const absent = (): never => { throw new Error("Not available in the browser edition"); };
export { absent as scryptSync, absent as timingSafeEqual, absent as createCipheriv, absent as createDecipheriv, absent as createHmac };
export default { createHash, randomBytes, randomUUID, scryptSync: absent, timingSafeEqual: absent, createCipheriv: absent, createDecipheriv: absent, createHmac: absent };
