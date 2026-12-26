// Occlusion ambiante précalculée : le stade est échantillonné dans une grille de 1 m, floutée à deux échelles,
// puis relue à chaque sommet, sous chaque spectateur et au sol. Rien de tout cela ne coûte pendant le jeu.
import * as THREE from 'three';
import { F } from './sim.js';

const X = 2 * (F.A + 32), Y = 60, Z = 2 * (F.B + 30), XY = X * Y;
export const AO_SIZE = [X, Z];
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

function blur(src, r) {
  const out = src.slice(), line = new Float32Array(Math.max(X, Y, Z)), w = 1 / (2 * r + 1);
  const pass = (n, step, a, sa, b, sb) => { for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const o = i * sa + j * sb; let s = 0; for (let k = 0; k < n; k++) line[k] = out[o + k * step]; for (let k = -r; k <= r; k++) s += line[cl(k, 0, n - 1)]; for (let k = 0; k < n; k++) { out[o + k * step] = s * w; s += line[Math.min(n - 1, k + r + 1)] - line[Math.max(0, k - r)]; } } };
  for (let k = 0; k < 2; k++) { pass(X, 1, Y, X, Z, XY); pass(Y, X, X, 1, Z, XY); pass(Z, XY, X, 1, Y, X); } return out;
}

export class Occlusion {
  constructor(geos) {
    const g = new Float32Array(XY * Z);
    for (const { p } of geos) for (let i = 0; i < p.length; i += 9) {
      const ax = p[i], ay = p[i + 1], az = p[i + 2], bx = p[i + 3] - ax, by = p[i + 4] - ay, bz = p[i + 5] - az, cx = p[i + 6] - ax, cy = p[i + 7] - ay, cz = p[i + 8] - az;
      const area = Math.hypot(by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx) / 2, e = Math.sqrt(Math.max(bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz)); if (area < 0.004) continue;
      const n = Math.max(Math.ceil(e / 0.7), Math.ceil(area / 0.35)), a = area / n;
      for (let k = 0; k < n; k++) { let u = (0.5 + k * 0.7548777) % 1, v = (0.5 + k * 0.5698403) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } const x = Math.floor(ax + bx * u + cx * v + X / 2), y = Math.floor(ay + by * u + cy * v), z = Math.floor(az + bz * u + cz * v + Z / 2); if (x >= 0 && x < X && y >= 0 && y < Y && z >= 0 && z < Z) g[x + y * X + z * XY] += a; }
    }
    for (let i = 0; i < g.length; i++) if (g[i]) g[i] = 1 - Math.exp(-g[i] * 0.55);
    this.vox = g; const sky = new Float32Array(g.length).fill(1); for (let y = Y - 2; y >= 0; y--) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) { const i = x + y * X + z * XY; sky[i] = sky[i + X] * (1 - g[i + X] * 0.8); }
    this.near = blur(g, 1); this.wide = blur(g, 3); this.sky = blur(sky, 2);
  }
  read(a, x, y, z) {
    x = cl(x + X / 2 - 0.5, 0, X - 1.001); y = cl(y - 0.5, 0, Y - 1.001); z = cl(z + Z / 2 - 0.5, 0, Z - 1.001); const i = x | 0, j = y | 0, k = z | 0, u = x - i, v = y - j, w = z - k, o = i + j * X + k * XY, f = (q) => (a[q] * (1 - u) + a[q + 1] * u) * (1 - v) + (a[q + X] * (1 - u) + a[q + X + 1] * u) * v;
    return f(o) * (1 - w) + f(o + XY) * w;
  }
  at(x, y, z, nx = 0, ny = 1, nz = 0) {
    const o = this.read(this.near, x + nx * 1.1, y + ny * 1.1, z + nz * 1.1), w = this.read(this.wide, x + nx * 2.4, y + ny * 2.4, z + nz * 2.4), s = this.read(this.sky, x + nx * 0.8, y + ny * 0.8 + 0.3, z + nz * 0.8);
    return cl((1 - cl(o * 0.95 - 0.1, 0, 0.6)) * (1 - cl(w * 0.9 - 0.08, 0, 0.45)) * (0.42 + 0.58 * s) * (ny < -0.5 ? 0.8 : 1), 0.1, 1);
  }
  ground(blobs) {                 // carte au sol, 50 cm par point : pied des tribunes et ombres rondes sous les poteaux
    const w = X * 2, h = Z * 2, d = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[i + j * w] = 255 * this.at((i + 0.5) / 2 - X / 2, 0, (j + 0.5) / 2 - Z / 2);
    for (const [x, z, r, a] of blobs) { const R = Math.ceil(r * 2), cx = Math.round((x + X / 2) * 2), cz = Math.round((z + Z / 2) * 2); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const px = cx + i, pz = cz + j; if (px < 0 || pz < 0 || px >= w || pz >= h) continue; const t = cl(1 - Math.hypot((px + 0.5) / 2 - X / 2 - x, (pz + 0.5) / 2 - Z / 2 - z) / r); d[px + pz * w] *= 1 - a * t * t * (3 - 2 * t); } }
    const t = new THREE.DataTexture(d, w, h, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  }
}

// Découpe un maillage en secteurs pour ne dessiner que ce qui est visible, et compacte ses attributs (28 octets par sommet).
// La couleur est stockée à moitié ; son canal alpha porte l'occlusion.
export function bakedChunks(g, occ, split) {
  const { p, n, u, c, m } = g, nv = p.length / 3, bins = new Map();
  for (let t = 0; t < nv; t += 3) { const i = t * 3, x = (p[i] + p[i + 3] + p[i + 6]) / 3, z = (p[i + 2] + p[i + 5] + p[i + 8]) / 3, k = split ? (x > 0 ? 4 : 0) + Math.min(3, Math.max(0, Math.floor((z + 100) / 50))) : 0; let b = bins.get(k); if (!b) bins.set(k, b = []); b.push(t); }
  const cache = new Map(), ao = (i) => { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = n[i * 3], b = n[i * 3 + 1], d = n[i * 3 + 2], k = ((Math.round(x * 4) + 512) * 1048576 + (Math.round(z * 4) + 1024) * 512 + Math.round(y * 4)) * 27 + (Math.round(a) + 1) * 9 + (Math.round(b) + 1) * 3 + Math.round(d) + 1; let v = cache.get(k); if (v === undefined) cache.set(k, v = Math.round(255 * occ.at(x, y, z, a, b, d))); return v; };
  return [...bins.values()].map((b) => {
    const N = b.length * 3, P = new Float32Array(N * 3), Q = new Int8Array(N * 4), U = new Float32Array(N * 2), C = new Uint8Array(N * 4), M = new Int8Array(N * 2); let k = 0;
    for (const t of b) for (let i = t; i < t + 3; i++, k++) { for (let a = 0; a < 3; a++) { P[k * 3 + a] = p[i * 3 + a]; Q[k * 4 + a] = Math.round(n[i * 3 + a] * 127); C[k * 4 + a] = Math.min(255, Math.round(c[i * 3 + a] * 127.5)); } C[k * 4 + 3] = ao(i); U[k * 2] = u[i * 2]; U[k * 2 + 1] = u[i * 2 + 1]; M[k * 2] = m[i * 2] * 127; M[k * 2 + 1] = Math.min(1, m[i * 2 + 1]) * 127; }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(Q, 4, true)); o.setAttribute('uv', new THREE.BufferAttribute(U, 2)); o.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); if (!split) o.setAttribute('rm', new THREE.BufferAttribute(M, 2, true)); o.computeBoundingSphere(); return o;
  });
}
