// Sculpture en volume : les formes organiques sont décrites par des distances signées fondues entre elles,
// puis transformées en maillage lisse (« surface nets »). Aucun raccord visible entre les membres.
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = Math.hypot(a, b, d), k1 = Math.hypot(a / r[0], b / r[1], d / r[2]); return k1 ? k0 * (k0 - 1) / k1 : -Math.min(...r); };
export const cone = (x, y, z, a, b, ra, rb) => { const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * X + (y - a[1]) * Y + (z - a[2]) * Z) / (X * X + Y * Y + Z * Z))); return Math.hypot(x - a[0] - X * t, y - a[1] - Y * t, z - a[2] - Z * t) - ra - (rb - ra) * t; };
export const box = (x, y, z, c, h, r) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; };
const h3 = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
export const n3 = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h), L = (a, b, t) => a + (b - a) * t; return L(L(L(h3(i, j, k), h3(i + 1, j, k), u), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w); };

// f(x,y,z) -> distance ; paint(x,y,z,n) -> couleur ; écrit des triangles dans g (Geo)
export function sculpt(g, f, lo, hi, cell, paint = null, hid = null) {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1, D = new Float32Array(nx * ny * nz), B = 4, far = cell * B * 1.1, XY = nx * ny;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {       // blocs loin de la surface : une seule évaluation
    const c = f(lo[0] + (i + 1.5) * cell, lo[1] + (j + 1.5) * cell, lo[2] + (k + 1.5) * cell), skip = Math.abs(c) > far * 1.6;
    for (let c2 = k; c2 < Math.min(nz, k + B); c2++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) D[a + b * nx + c2 * XY] = skip ? c : f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c2 * cell); }
  const id = new Int32Array(D.length).fill(-1), H = [], P = [], N = [], C = [], e = cell * 0.35, w = [1, 1, 1];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * nx + k * XY; let m = 0, X = 0, Y = 0, Z = 0, n = 0; const v = [D[o], D[o + 1], D[o + nx], D[o + nx + 1], D[o + XY], D[o + XY + 1], D[o + XY + nx], D[o + XY + nx + 1]]; for (let q = 0; q < 8; q++) if (v[q] < 0) m |= 1 << q; if (m === 0 || m === 255) continue;
    for (let q = 0; q < 8; q++) for (let b = 1; b < 8; b <<= 1) if (!(q & b) && (v[q] < 0) !== (v[q | b] < 0)) { const t = v[q] / (v[q] - v[q | b]); X += (q & 1) + (b === 1 ? t : 0); Y += (q >> 1 & 1) + (b === 2 ? t : 0); Z += (q >> 2) + (b === 4 ? t : 0); n++; }
    let x = lo[0] + (i + X / n) * cell, y = lo[1] + (j + Y / n) * cell, z = lo[2] + (k + Z / n) * cell, a, b, c, l; for (let s = 0; s < 2; s++) { a = f(x + e, y, z) - f(x - e, y, z); b = f(x, y + e, z) - f(x, y - e, z); c = f(x, y, z + e) - f(x, y, z - e); l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; const d = Math.max(-cell, Math.min(cell, f(x, y, z))); if (s) break; x -= a * d * 0.7; y -= b * d * 0.7; z -= c * d * 0.7; }
    id[o] = P.length; P.push([x, y, z]); N.push([a, b, c]); H.push(hid ? hid(x, y, z) : false); C.push(paint ? paint(x, y, z, a, b, c) : g.color); }
  const put = (q) => { const p = P[q], n = N[q]; g.vert(p[0], p[1], p[2], n[0], n[1], n[2], 1000, 0, C[q] || w); }, flip = g.M.determinant() < 0;
  const quad = (a, b, c, d, r) => { if (a < 0 || b < 0 || c < 0 || d < 0 || (H[a] && H[b] && H[c] && H[d])) return;   /* faces enfouies : retirées */ for (const q of r !== flip ? [a, d, c, a, c, b] : [a, b, c, a, c, d]) put(q); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = i + j * nx + k * XY, s = D[o] < 0;
    if (s !== D[o + 1] < 0) quad(id[o - nx - XY], id[o - XY], id[o], id[o - nx], !s); if (s !== D[o + nx] < 0) quad(id[o - 1 - XY], id[o - 1], id[o], id[o - XY], !s); if (s !== D[o + XY] < 0) quad(id[o - 1 - nx], id[o - nx], id[o], id[o - 1], !s); }
}
