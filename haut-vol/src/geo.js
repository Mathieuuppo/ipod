// Petit constructeur de géométrie : tout le décor et les voltigeurs sont assemblés ici, puis fusionnés.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();
export const col = (hex) => { _c.set(hex); return [_c.r, _c.g, _c.b]; };   // sRGB -> linéaire

export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = []; this.M = new THREE.Matrix4(); this.N = new THREE.Matrix3(); this.stack = []; this.color = [1, 1, 1]; this.rm = [0.7, 0]; this.bevel = 0; this.grain = true; this.det = 1; }
  push(m) { this.stack.push(this.M.clone()); this.M.multiply(m); this.N.getNormalMatrix(this.M); return this; }
  at(x, y, z, ry = 0, rx = 0, rz = 0) { return this.push(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z)); }
  pop() { this.M = this.stack.pop(); this.N.getNormalMatrix(this.M); return this; }
  vert(x, y, z, nx, ny, nz, u, v, c = this.color, k = 1) {
    _v.set(x, y, z).applyMatrix4(this.M); _n.set(nx, ny, nz).applyMatrix3(this.N).normalize();
    this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.u.push(u, v); this.c.push(c[0] * k, c[1] * k, c[2] * k); this.m.push(this.rm[0], this.rm[1]);
  }
  // quadrilatère a,b,c,d (sens direct), uv en mètres ; k = assombrissement par sommet
  quad(a, b, c, d, { col = this.color, k = [1, 1, 1, 1], u0 = 0, v0 = 0, swap = false, w = null, ns = null } = {}) {
    const r1 = this.rm[1];
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const U = Math.hypot(...e), W = Math.hypot(...f), t = [[0, 0], [U, 0], [U, W], [0, W]], q = [a, b, c, d];
    for (const i of this.M.determinant() < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { if (w) this.rm[1] = w[i]; this.vert(...q[i], ...(ns ? ns[i] : [nx, ny, nz]), u0 + t[i][swap ? 1 : 0], v0 + t[i][swap ? 0 : 1], col, k[i]); } this.rm[1] = r1;
  }
  box(x, y, z, w, h, d, { c = this.color, skip = '', shade = 1, u = null, v = 0 } = {}) {
    if (this.bevel && !skip && Math.min(w, h, d) >= 0.2) return this.prism(x, y, z, w, h, d, c, u ?? (x * 7.13 + y * 3.7 + z * 5.31) % 7, v);
    const X = w / 2, Y = h / 2, Z = d / 2, r = u ?? (x * 7.13 + y * 3.7 + z * 5.31) % 7, P = (a, b, e) => [x + a * X, y + b * Y, z + e * Z];
    const lx = w >= d, o = { col: c, u0: r, v0: r * 1.7 }, lo = [shade, shade, 1, 1], vert = this.grain && h > w && h > d;
    const f = (s, a, b, e, g, k, swap) => { if (!skip.includes(s)) this.quad(a, b, e, g, { ...o, k, swap }); };
    f('t', P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), undefined, !lx);
    f('b', P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), [0.45, 0.45, 0.45, 0.45], !lx);
    f('s', P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), lo, vert);
    f('n', P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), lo, vert);
    f('e', P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), lo, vert);
    f('w', P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), lo, vert);
    return this;
  }
  // pièce chanfreinée : quatre faces, quatre arêtes adoucies et usées
  prism(x, y, z, w, h, d, col, u0, v0) {
    const S = [w, h, d], X = d >= w && d >= h ? 2 : w >= h ? 0 : 1, A = (X + 1) % 3, B = (X + 2) % 3, a = S[A] / 2, b = S[B] / 2, l = S[X] / 2, c = Math.min(this.bevel, 0.2 * Math.min(a, b) * 2), C = [x, y, z];
    const R = [[a, c - b], [a, b - c], [a - c, b], [c - a, b], [-a, b - c], [-a, c - b], [c - a, -b], [a - c, -b]], N = [[1, 0], [0, 1], [-1, 0], [0, -1]], turn = !this.grain && X === 1, flip = this.M.determinant() < 0, id = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]; let per = v0;
    const put = (p, e, n, s, t, k) => { const q = [0, 0, 0], m = [0, 0, 0]; q[X] = e * l; q[A] = p[0]; q[B] = p[1]; if (n) { m[A] = n[0]; m[B] = n[1]; } else m[X] = e; this.vert(C[0] + q[0], C[1] + q[1], C[2] + q[2], ...m, turn ? t : s, turn ? s : t, col, k); };
    for (let i = 0; i < 8; i++) { const p = R[i], q = R[(i + 1) % 8], w1 = Math.hypot(q[0] - p[0], q[1] - p[1]), ch = i & 1, n0 = N[i >> 1], n1 = ch ? N[((i >> 1) + 1) % 4] : n0, k = ch ? 1.28 : 1, T = [[p, -1, n0, u0, per], [q, -1, n1, u0, per + w1], [q, 1, n1, u0 + 2 * l, per + w1], [p, 1, n0, u0 + 2 * l, per]]; for (const j of id) put(...T[j], k); per += w1; }
    for (const e of [-1, 1]) for (let i = 1; i < 7; i++) { const t = (e > 0) !== flip ? [R[0], R[i], R[i + 1]] : [R[0], R[i + 1], R[i]]; for (const p of t) put(p, e, null, u0 + p[0], v0 + p[1], 1); } return this;
  }
  // poutre entre deux points
  beam(a, b, w = 0.2, h = w, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), z = B.clone().sub(A).normalize(), up = Math.abs(z.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(up, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
    this.push(new THREE.Matrix4().makeBasis(x, y, z).setPosition(A.add(B).multiplyScalar(0.5))); const s = Math.abs(Math.sin(a[0] * 12.9 + a[1] * 78.2 + a[2] * 37.7 + b[1] * 11.3) * 43758.5) % 1; this.box(0, 0, 0, w, h, L, { u: this.grain ? s * 7 : (a[0] + a[2]) * 0.7 % 9, v: this.grain ? s * 3.7 : 0, ...o }); return this.pop();
  }
  // tronc de cône lissé entre deux points
  cyl(a, b, ra, rb, n = 8, { c = this.color, cb = c, caps = true, ka = 1, kb = 1, flat = 1 } = {}) {
    n = Math.round(n * this.det);
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), y = B.clone().sub(A).normalize(), t = Math.abs(y.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(t, y).normalize(), z = new THREE.Vector3().crossVectors(x, y), s = (ra - rb) / (L || 1);
    this.push(new THREE.Matrix4().makeBasis(x, y, z.negate().multiplyScalar(-1)).setPosition(A));
    const R = (i) => [Math.cos(i / n * Math.PI * 2), Math.sin(i / n * Math.PI * 2) * flat], per = Math.PI * 2 * Math.max(ra, rb);
    const det = this.M.determinant() < 0;
    for (let i = 0; i < n; i++) {
      const p = R(i), q = R(i + 1), U = i / n * per, W = (i + 1) / n * per;
      const T = [[p, ra, 0, U, c, ka], [p, rb, L, U, cb, kb], [q, rb, L, W, cb, kb], [q, ra, 0, W, c, ka]], id = det ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (const j of id) { const [e, r, h, u, cc, k] = T[j]; this.vert(e[0] * r, h, e[1] * r, e[0], s, e[1], h, u, cc, k); }
      if (caps) for (const [r, h, d, cc, k] of [[ra, 0, -1, c, ka], [rb, L, 1, cb, kb]]) if (r > 0.01) {
        const o = (d > 0) !== det ? [q, p] : [p, q];
        this.vert(0, h, 0, 0, d, 0, 0, 0, cc, k); for (const e of o) this.vert(e[0] * r, h, e[1] * r, 0, d, 0, e[0] * r, e[1] * r, cc, k);
      }
    }
    return this.pop();
  }
  // surface de révolution autour de y : profil [[r,y],...] du bas vers le haut
  lathe(prof, n = 12, { c = this.color, cs = null, facet = false, a0 = 0, sx = 1, sz = 1 } = {}) {
    if (!facet) n = Math.round(n * this.det);   // det : finesse des formes rondes
    const N = prof.map((_, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
    const mir = this.M.determinant() < 0; let len = 0; const S = prof.map((p, i) => (len += i ? Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) : 0));
    for (let i = 0; i < n; i++) for (let j = 0; j < prof.length - 1; j++) {
      const A = a0 + i / n * Math.PI * 2, B = a0 + (i + 1) / n * Math.PI * 2, m = (A + B) / 2;
      const V = (ang, k) => { const q = facet ? m : ang, cc = cs ? cs[k] : c; this.vert(Math.cos(ang) * prof[k][0] * sx, prof[k][1], Math.sin(ang) * prof[k][0] * sz, Math.cos(q) * N[k][0] / sx, N[k][1], Math.sin(q) * N[k][0] / sz, (ang - a0) * Math.max(prof[k][0], 0.3), S[k], cc); };
      if (mir) { V(A, j); V(B, j + 1); V(A, j + 1); V(A, j); V(B, j); V(B, j + 1); } else { V(A, j); V(A, j + 1); V(B, j + 1); V(A, j); V(B, j + 1); V(B, j); }
    }
    return this;
  }
  ball(x, y, z, rx, ry = rx, rz = rx, n = 12, m = 8, o = {}) {
    m = Math.round(m * this.det);
    this.at(x, y, z); const p = []; for (let i = 0; i <= m; i++) { const a = -Math.PI / 2 + i / m * Math.PI; p.push([Math.cos(a), Math.sin(a) * ry]); }
    this.lathe(p.map(([r, h]) => [Math.max(r, 0.001), h]), n, { ...o, sx: rx, sz: rz }); return this.pop();
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('rm', f(this.m, 2));
    g.computeBoundingSphere(); return g;
  }
  get tris() { return this.p.length / 9; }
}
