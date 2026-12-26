// Constructeur de maillages : position, normale, uv, couleur (linéaire), m = [matière, rugosité, translucidité, souplesse au vent]
import * as THREE from 'three';
export const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const L = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const hex = (h) => [L((h >> 16 & 255) / 255), L((h >> 8 & 255) / 255), L((h & 255) / 255)];
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]);
export const nor = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const N = 15;
export class Geo {
  constructor() { this.a = new Float32Array(N * 4096); this.i = new Uint32Array(8192); this.n = this.k = 0; this.c = [1, 1, 1]; this.m = [0, 0.8, 0, 0]; }
  set(layer, rough = 0.8, trans = 0, flex = 0, c = this.c) { this.m = [layer, rough, trans, flex]; this.c = c; return this; }
  v(p, n, u, v, c = this.c, flex = this.m[3]) {
    if ((this.n + 1) * N > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } const o = this.n * N, a = this.a;
    a[o] = p[0]; a[o + 1] = p[1]; a[o + 2] = p[2]; a[o + 3] = n[0]; a[o + 4] = n[1]; a[o + 5] = n[2]; a[o + 6] = u; a[o + 7] = v; a[o + 8] = c[0]; a[o + 9] = c[1]; a[o + 10] = c[2]; a[o + 11] = this.m[0]; a[o + 12] = this.m[1]; a[o + 13] = this.m[2]; a[o + 14] = flex; return this.n++;
  }
  t(a, b, c) { if (this.k + 3 > this.i.length) { const d = new Uint32Array(this.i.length * 2); d.set(this.i); this.i = d; } this.i[this.k++] = a; this.i[this.k++] = b; this.i[this.k++] = c; }
  q(a, b, c, d) { this.t(a, b, c); this.t(a, c, d); }
  // rectangle : coin, deux côtés, uv en mètres
  quad(p, e, f, s = 1, uv = null) { const n = nor(cross(e, f)), w = len(e) * s, h = len(f) * s, [u0, v0, u1, v1] = uv || [0, 0, w, h]; this.q(this.v(p, n, u0, v0), this.v(add(p, e), n, u1, v0), this.v(add(add(p, e), f), n, u1, v1), this.v(add(p, f), n, u0, v1)); }
  box(x0, y0, z0, x1, y1, z1, s = 1) { const X = [x1 - x0, 0, 0], Y = [0, y1 - y0, 0], Z = [0, 0, z1 - z0], m = (a) => a.map((v) => -v); this.quad([x0, y0, z1], X, Y, s); this.quad([x1, y0, z0], m(X), Y, s); this.quad([x1, y0, z1], m(Z), Y, s); this.quad([x0, y0, z0], Z, Y, s); this.quad([x0, y1, z1], X, m(Z), s); this.quad([x0, y0, z0], X, Z, s); }
  // tube le long de points, rayon par point
  tube(P, R, seg = 8, s = 1, cap = false) {
    let u = null, prev = null, y = 0; for (let i = 0; i < P.length; i++) {
      const d = nor(sub(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)])); if (!u) u = nor(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); u = nor(sub(u, d.map((v) => v * dot(u, d)))); const w = cross(d, u), r = R[i] ?? R, ring = []; if (i) y += len(sub(P[i], P[i - 1]));
      const fl = typeof this.m[3] === 'number' ? this.m[3] : 0; for (let k = 0; k <= seg; k++) { const a = k / seg * 6.28318, n = add(u.map((v) => v * Math.cos(a)), w, Math.sin(a)); ring.push(this.v(add(P[i], n, r), n, k / seg * Math.max(1, Math.round(6.28 * r * s)), y * s, this.c, fl)); }
      if (prev) for (let k = 0; k < seg; k++) this.q(prev[k], prev[k + 1], ring[k + 1], ring[k]); prev = ring; if (cap && i === P.length - 1) { const c = this.v(P[i], d, 0.5, 0.5); const e = []; for (let k = 0; k <= seg; k++) { const a = k / seg * 6.28318; e.push(this.v(add(P[i], add(u.map((v) => v * Math.cos(a)), w, Math.sin(a)), r), d, 0, 0)); } for (let k = 0; k < seg; k++) this.t(c, e[k], e[k + 1]); }
    }
  }
  lathe(p, prof, seg = 20) { let prev = null; prof.forEach(([r, y], i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1, ring = []; for (let k = 0; k <= seg; k++) { const t = k / seg * 6.28318, c = Math.cos(t), s = Math.sin(t); ring.push(this.v([p[0] + c * r, p[1] + y, p[2] + s * r], [c * dy / l, -dr / l, s * dy / l], k / seg * 3, y)); } if (prev) for (let k = 0; k < seg; k++) this.q(prev[k + 1], prev[k], ring[k], ring[k + 1]); prev = ring; }); }
  get tris() { return this.k / 3; }
  build() {
    const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(this.a.slice(0, this.n * N), N), A = (n, s, o) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, s, o)); A('position', 3, 0); A('normal', 3, 3); A('uv', 2, 6); A('col', 3, 8); A('mat', 4, 11);
    g.setIndex(new THREE.BufferAttribute(this.n < 65536 ? new Uint16Array(this.i.subarray(0, this.k)) : this.i.slice(0, this.k), 1)); return g;
  }
}
