// Modèles des engins et des voltigeurs. Chaque sommet porte sa matière (couche), son animation et ses coordonnées de livrée.
import * as THREE from 'three';
import { Geo, col } from './geo.js';
import { sculpt, smin, smax, ell, cone, box, n3 } from './sdf.js';
import { L, TEAM, AT } from './livery.js';

const duo = (a, b) => Object.assign(a, { b });
const both = (k) => duo(col(TEAM[0][k]), col(TEAM[1][k]));
// niveau -1 : silhouette lointaine
const pk = (a, q) => (a[0] < 0.1 ? (q < 0 ? a[0] * 2.3 : q ? a[q] : a[0] * 1.2) : q < 0 ? (a[0] < 1 ? 0.36 : Math.max(4, Math.round(a[0] * 0.5))) : a[q]);
const P = { base: both('base'), deep: both('deep'), cream: both('cream'), gold: both('gold'), hot: duo([0.25, 1.5, 4.2], [4.2, 1.5, 0.3]), white: [1, 1, 1] };
const INK = col('#16181d'), RUB = col('#1d1e22'), STEEL = col('#b9bec6'), DARKST = col('#4a4e57'), BRASS = col('#d6a24a'), BURN = col('#8a6a78'), HIDE = col('#6d3d22'), HIDE2 = col('#3a2216'), CARB = col('#23262d'), WOOD = col('#c07a3c');

class Part extends Geo {
  constructor(det) { super(); this.det = det; this.l = []; this.c2 = []; this.lay = 0; this.an = 0; this.map = null; }
  set(lay, rough, metal, c, an = 0, map = null) { this.lay = lay; this.rm = [rough, metal]; this.color = c; this.an = an; this.map = map; return this; }
  vert(x, y, z, nx, ny, nz, u, v, c = this.color, k = 1) {
    super.vert(x, y, z, nx, ny, nz, u, v, c, k); const q = c.b || c; this.c2.push(q[0] * k, q[1] * k, q[2] * k);
    const i = this.p.length - 3, X = this.p[i], Y = this.p[i + 1], Z = this.p[i + 2], m = this.map ? this.map(X, Y, Z, this.n[i], this.n[i + 1], this.n[i + 2]) : AT.white;
    this.l.push(this.lay, typeof this.an === 'function' ? this.an(X, Y, Z) : this.an, m[0], m[1]);
  }
  pair() { const a = this.build(); a.setAttribute('la', new THREE.Float32BufferAttribute(this.l, 4)); const b = a.clone(); b.setAttribute('color', new THREE.Float32BufferAttribute(this.c2, 3)); return [a, b]; }
}
const mirror = new THREE.Matrix4().makeScale(-1, 1, 1);
const cr = (T, z) => { let i = 1; while (i < T.length - 2 && z > T[i + 1][0]) i++; i = Math.min(i, T.length - 2); const a = T[Math.max(0, i - 1)], b = T[i], c = T[i + 1], d = T[Math.min(T.length - 1, i + 2)]; if (z < T[1][0]) return crs(T[0], T[0], T[1], T[2], z); return crs(a, b, c, d, z); };
const crs = (a, b, c, d, z) => { const t = Math.min(1, Math.max(0, (z - b[0]) / (c[0] - b[0] || 1))), h = c[0] - b[0]; return b.map((_, k) => { const m = (c[k] - a[k]) / (c[0] - a[0] || 1) * h, n = (d[k] - b[k]) / (d[0] - b[0] || 1) * h, t2 = t * t, t3 = t2 * t; return b[k] * (2 * t3 - 3 * t2 + 1) + m * (t3 - 2 * t2 + t) + c[k] * (3 * t2 - 2 * t3) + n * (t3 - t2); }); };
// surface paramétrée lisse : f(u,v) -> point ; livrée facultative
function patch(g, f, nu, nv, flip = false, lu = null, k = null) {
  const e = 1e-3, V = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, p = f(u, v), a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e)), U = a.map((x, q) => x - b[q]), W = c.map((x, q) => x - d[q]); let n = [U[1] * W[2] - U[2] * W[1], U[2] * W[0] - U[0] * W[2], U[0] * W[1] - U[1] * W[0]]; const l = Math.hypot(...n) * (flip ? -1 : 1) || 1; n = n.map((x) => x / l); V.push([p, n, lu ? lu(u, v) : null, k ? k(u, v) : 1]); }
  const m = g.map, inv = flip !== (g.M.determinant() < 0); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; for (const q of inv ? [a, b + 1, b, a, a + 1, b + 1] : [a, b, b + 1, a, b + 1, a + 1]) { const [p, n, w, s] = V[q]; if (w) g.map = () => w; g.vert(...p, ...n, 1000, 0, g.color, s); } } g.map = m;
}

// ---------- Engin ----------
//        z      rx    haut  bas   yc
const SEC = [[-1.9, 0.012, 0.012, 0.012, -0.075], [-1.78, 0.052, 0.045, 0.045, -0.07], [-1.5, 0.125, 0.10, 0.10, -0.05], [-1.1, 0.205, 0.175, 0.165, -0.02], [-0.7, 0.262, 0.245, 0.225, 0], [-0.25, 0.27, 0.235, 0.26, 0], [0.3, 0.255, 0.215, 0.27, 0], [0.85, 0.245, 0.235, 0.24, 0], [1.3, 0.215, 0.215, 0.205, 0], [1.6, 0.19, 0.19, 0.185, 0]];
const hullUV = (x, y, z) => { const v = (Math.atan2(x, -(y)) / 6.2831853 + 1) % 1; return [Math.min(0.999, Math.max(0.001, (z + 1.9) / 3.5)), AT.hull[1] + AT.hull[3] * v]; };
function hull(D, q) {
  const g = new Part(D), M = pk([24, 40, 72, 110], q), R = pk([20, 28, 44, 64], q);
  g.set(L.paint, 0.34, 0, P.white); patch(g, (u, v) => { const z = -1.9 + 3.5 * u, s = cr(SEC, z), a = v * 6.2831853, S = Math.sin(a), C = -Math.cos(a), e = 0.86; return [Math.sign(S) * Math.abs(S) ** e * s[1], s[4] + Math.sign(C) * Math.abs(C) ** e * (C > 0 ? s[2] : s[3]), z]; }, M, R, false, (u, v) => [u, AT.hull[1] + AT.hull[3] * v]);
  // réservoir entre les genoux, capot arrière
  g.map = hullUV; g.ball(0, 0.235, -0.36, 0.165, 0.125, 0.34, 22, 12, { c: P.white }); g.map = null; g.set(L.metal, 0.22, 1, STEEL); g.cyl([0, 0.345, -0.38], [0, 0.366, -0.385], 0.04, 0.036, 16); g.cyl([0, 0.366, -0.385], [0, 0.371, -0.385], 0.028, 0.024, 16, { c: BRASS });
  // nez : sonde, cerclage
  g.cyl([0, -0.075, -1.88], [0, -0.075, -2.12], 0.008, 0.004, 8); { const s = cr(SEC, -1.6); g.color = BRASS; g.push(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, s[4], -1.6)).lathe([[s[1] - 0.004, -0.02], [s[1] + 0.006, -0.012], [s[1] + 0.007, 0.01], [s[1] + 0.006, 0.02]], 28, { sz: s[2] / s[1] }).pop(); }
  // selle de cuir matelassée
  const sf = (x, y, z) => { let d = ell(x, y, z, [0, 0.235, 0.33], [0.165, 0.095, 0.44]); d = smin(d, ell(x, y, z, [0, 0.27, 0.70], [0.145, 0.095, 0.12]), 0.14); const w = Math.abs(((z + 0.02) / 0.085 % 1 + 1) % 1 - 0.5); return d - 0.0045 * Math.min(1, w * 5) + 0.004; };
  g.set(L.leather, 0.48, 0, HIDE); sculpt(g, (x, y, z) => smax(sf(x, y, z), 0.17 - y, 0.02), [-0.2, 0.14, -0.16], [0.2, 0.48, 0.88], pk([0.034, 0.022, 0.013, 0.009], q), (x, y, z) => (Math.abs(x) > 0.118 && y < 0.36 ? HIDE2 : HIDE));
  g.set(L.metal, 0.25, 1, BRASS); if (q >= 0) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) g.ball(s * 0.163, 0.215, -0.03 + i * 0.085, 0.007, 0.007, 0.007, 6, 4);
  // nacelles latérales : entrée d'air, compresseur, sortie
  for (const s of [-1, 1]) { g.push(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * 0.262, -0.085, 0)); const N = 24;
    g.set(L.paint, 0.34, 0, P.base); g.lathe([[0.098, -0.50], [0.112, -0.38], [0.12, -0.1], [0.118, 0.3], [0.10, 0.7], [0.076, 0.95]], N, { sx: 0.92 }); g.set(L.metal, 0.16, 1, STEEL).lathe([[0.076, -0.44], [0.081, -0.52], [0.09, -0.535], [0.098, -0.52], [0.0995, -0.49]], N, { sx: 0.92 });
    g.set(L.metal, 0.5, 0.8, INK).lathe([[0.005, -0.33], [0.074, -0.34], [0.077, -0.46]].reverse(), N, { sx: 0.92 }); g.color = DARKST; g.cyl([0, -0.46, 0], [0, -0.35, 0], 0.004, 0.026, 12); if (q) for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; g.beam([Math.cos(a) * 0.022, -0.40, Math.sin(a) * 0.022], [Math.cos(a) * 0.07, -0.385, Math.sin(a) * 0.072], 0.017, 0.003); }
    g.set(L.metal, 0.3, 1, BURN).lathe([[0.077, 0.94], [0.071, 1.05], [0.062, 1.05], [0.066, 0.9]], N, { sx: 0.92 }); g.set(L.metal, 0.22, 1, BRASS); for (const y of [-0.3, 0.55]) g.lathe([[0.1105, y - 0.012], [y < 0 ? 0.119 : 0.1135, y - 0.008], [y < 0 ? 0.121 : 0.1125, y + 0.012]], N, { sx: 0.92 }); g.pop();
    // cale-pied, tuyauterie, patin
    g.set(L.metal, 0.3, 1, DARKST); g.cyl([s * 0.27, -0.17, 0.42], [s * 0.40, -0.185, 0.45], 0.013, 0.013, 10); g.set(L.rubber, 0.8, 0, RUB).cyl([s * 0.30, -0.174, 0.427], [s * 0.41, -0.187, 0.452], 0.019, 0.019, 12); g.set(L.metal, 0.2, 1, BRASS); const pipe = [[0.12, 0.17, -0.75], [0.2, 0.2, -0.45], [0.225, 0.14, -0.05], [0.222, 0.10, 0.5], [0.20, 0.12, 1.0], [0.13, 0.15, 1.32]]; if (q >= 0) for (let i = 0; i < pipe.length - 1; i++) { const a = pipe[i], b = pipe[i + 1]; g.cyl([s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], 0.011, 0.011, 8, { caps: false }); g.ball(s * b[0], b[1], b[2], 0.015, 0.015, 0.015, 8, 5); }
    g.set(L.carbon, 0.3, 0, CARB); g.beam([s * 0.17, -0.2, -0.42], [s * 0.25, -0.385, -0.5], 0.05, 0.018); g.beam([s * 0.17, -0.2, 0.62], [s * 0.25, -0.385, 0.72], 0.05, 0.018); g.set(L.metal, 0.24, 1, STEEL); const sk = [[-0.98, -0.31], [-0.86, -0.375], [-0.7, -0.39], [0.92, -0.39], [1.06, -0.372]]; for (let i = 0; i < 4; i++) { g.cyl([s * 0.25, sk[i][1], sk[i][0]], [s * 0.25, sk[i + 1][1], sk[i + 1][0]], 0.016, 0.016, 10); g.ball(s * 0.25, sk[i][1], sk[i][0], 0.0165, 0.0165, 0.0165, 8, 5); }
    g.set(L.glow, 0.3, 0, P.hot); g.box(s * 0.243, 0.052, 1.02, 0.006, 0.014, 0.3);
  }
  // guidon, leviers, instruments
  g.set(L.metal, 0.24, 1, DARKST); g.cyl([0, 0.2, -0.62], [0, 0.585, -0.70], 0.03, 0.022, 14); for (const s of [-1, 1]) { g.set(L.metal, 0.24, 1, STEEL); g.cyl([0, 0.59, -0.70], [s * 0.19, 0.6, -0.675], 0.017, 0.016, 12); g.cyl([s * 0.19, 0.6, -0.675], [s * 0.375, 0.6, -0.66], 0.016, 0.016, 12); g.set(L.rubber, 0.75, 0, RUB); if (q >= 0) for (let i = 0; i < 9; i++) g.cyl([s * (0.238 + i * 0.0145), 0.6, -0.662], [s * (0.248 + i * 0.0145), 0.6, -0.661], 0.0225, 0.0225, 14); g.cyl([s * 0.236, 0.6, -0.664], [s * 0.37, 0.6, -0.661], 0.0205, 0.0205, 12);
    g.set(L.metal, 0.2, 1, BRASS); g.cyl([s * 0.368, 0.6, -0.661], [s * 0.383, 0.6, -0.66], 0.024, 0.021, 14); g.color = STEEL; g.cyl([s * 0.215, 0.605, -0.685], [s * 0.255, 0.6, -0.725], 0.008, 0.007, 8); g.cyl([s * 0.255, 0.6, -0.725], [s * 0.37, 0.592, -0.735], 0.007, 0.005, 8); g.ball(s * 0.372, 0.592, -0.735, 0.008, 0.008, 0.008, 8, 5); g.set(L.rubber, 0.6, 0, RUB); g.cyl([s * 0.21, 0.6, -0.69], [s * 0.09, 0.46, -0.76], 0.006, 0.006, 6); g.cyl([s * 0.09, 0.46, -0.76], [s * 0.04, 0.24, -0.72], 0.006, 0.006, 6); }
  g.at(0, 0.575, -0.80, 0, -0.62); g.set(L.leather, 0.5, 0, HIDE2); g.box(0, 0, -0.012, 0.25, 0.115, 0.045); if (q >= 0) for (const [x, y, r] of [[0, 0.004, 0.044], [-0.078, 0, 0.031], [0.078, 0, 0.031]]) { g.push(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, 0.012)); g.set(L.metal, 0.16, 1, BRASS); g.lathe([[r + 0.004, -0.002], [r + 0.005, 0.009], [r, 0.012], [r - 0.002, 0.006]], 24); g.set(L.glow, 0.4, 0, duo([0.05, 0.16, 0.24], [0.2, 0.11, 0.04])); g.cyl([0, 0.003, 0], [0, 0.005, 0], r, r, 24); g.color = [1.5, 1.35, 1.0]; for (let i = 0; i < 9; i++) { const a = -0.6 + i / 8 * 4.34; g.beam([Math.cos(a) * r * 0.74, 0.007, -Math.sin(a) * r * 0.74], [Math.cos(a) * r * 0.93, 0.007, -Math.sin(a) * r * 0.93], 0.0025, 0.002); } g.color = P.hot; g.beam([0, 0.008, 0], [r * 0.6, 0.008, -r * 0.45], 0.003, 0.002); g.pop(); } g.pop();
  // carénage de tête sous le pare-brise
  g.set(L.paint, 0.34, 0, P.base); sculpt(g, (x, y, z) => { const o = ell(x, y, z, [0, 0.17, -0.98], [0.185, 0.24, 0.34]); return smax(o, z + 0.86 - (0.42 - y) * 0.6, 0.012); }, [-0.21, 0.08, -1.36], [0.21, 0.44, -0.6], pk([0.034, 0.022, 0.014, 0.0095], q), (x, y, z) => (Math.abs(x) < 0.03 ? P.cream : Math.abs(x) < 0.04 ? P.gold : P.base), (x, y, z) => { const c = cr(SEC, z); return (x / c[1]) ** 2 + ((y - c[4]) / c[2]) ** 2 < 0.8; });
  g.set(L.glow, 0.2, 0, [3.2, 2.9, 2.3]); for (const s of [-1, 1]) { g.at(s * 0.085, 0.165, -1.285, s * -0.28, 0.35); g.ball(0, 0, 0, 0.036, 0.018, 0.014, 14, 8); g.set(L.metal, 0.2, 1, STEEL).ball(0, 0, 0.008, 0.044, 0.025, 0.014, 14, 8); g.set(L.glow, 0.2, 0, [3.2, 2.9, 2.3]); g.pop(); }
  // dérives : profil d'aile, bord d'attaque clair, filets
  const fin = (a, b, th, c1) => { for (const s of [1, -1]) patch(g, (u, v) => { const y = a[0] + (b[0] - a[0]) * u, z0 = a[1] + (b[1] - a[1]) * u + 0.05 * u * u, c = a[2] + (b[2] - a[2]) * u; return [s * th * (1 - 0.55 * u) * 2.6 * (Math.sqrt(v) - v) * Math.sqrt(Math.max(0, 1 - u ** 12)), y, z0 + v * c]; }, pk([6, 10, 16, 24], q), pk([8, 12, 20, 30], q), (s > 0) !== (b[0] < a[0]), null); };
  g.set(L.paint, 0.34, 0, P.base); fin([0.16, 1.0, 0.62], [0.84, 1.62, 0.26], 0.036); g.color = P.deep; fin([-0.15, 1.12, 0.5], [-0.46, 1.52, 0.24], 0.028);
  for (const [y, c] of [[0.6, P.cream], [0.66, P.gold]]) { g.color = c; const u = (y - 0.16) / 0.68, z0 = 1.0 + 0.62 * u + 0.05 * u * u, l = 0.62 - 0.36 * u; for (const s of [1, -1]) patch(g, (a, v) => { const uu = u + a * (c === P.cream ? 0.07 : 0.022); return [s * (0.036 * (1 - 0.55 * uu) * 2.6 * (Math.sqrt(v) - v) + 0.0009), 0.16 + 0.68 * uu, z0 + (a * 0.055) + v * l]; }, 2, pk([8, 12, 20, 30], q), s < 0); }
  g.set(L.glow, 0.2, 0, P.hot); g.ball(0, 0.845, 1.78, 0.007, 0.012, 0.08, 10, 6);
  // tuyère : volets, turbine, cœur brûlant
  g.push(new THREE.Matrix4().makeRotationX(Math.PI / 2)); g.set(L.metal, 0.24, 1, BRASS).lathe([[0.188, 1.57], [0.2, 1.58], [0.202, 1.615], [0.192, 1.625]], 36); g.set(L.metal, 0.3, 1, BURN).lathe([[0.18, 1.6], [0.176, 1.7], [0.165, 1.82]], 36); g.set(L.metal, 0.5, 0.9, INK).lathe([[0.15, 1.86], [0.15, 1.62], [0.12, 1.45], [0.002, 1.45]].reverse().map(([r, y]) => [r, y]), 30); g.pop();
  const nf = pk([10, 14, 18, 24], q); g.push(new THREE.Matrix4().makeRotationX(Math.PI / 2)); g.set(L.metal, 0.26, 1, STEEL).lathe([[0.188, 1.62], [0.186, 1.70], [0.176, 1.82], [0.160, 1.935], [0.155, 1.937], [0.152, 1.93], [0.150, 1.80], [0.150, 1.66]], 36, { cs: [STEEL, STEEL, BURN, [0.10, 0.09, 0.16], [0.05, 0.045, 0.05], INK, INK, INK] }); g.pop();
  for (let i = 0; i < nf; i++) { const a = i / nf * 6.2831853; g.push(new THREE.Matrix4().makeRotationZ(a)); g.set(L.metal, 0.5, 1, INK); for (const [z, e, R, S] of [[1.64, 1.72, 0.1875, 0.1845], [1.72, 1.83, 0.1845, 0.175], [1.83, 1.937, 0.175, 0.1605]]) if (q >= 0) g.beam([R, 0, z], [S, 0, e], 0.004, 0.0028); g.set(L.metal, 0.2, 1, BRASS); g.ball(0.189, 0.018, 1.655, 0.004, 0.004, 0.004, 6, 4); g.pop(); }
  g.set(L.metal, 0.26, 1, STEEL, 9); for (let i = 0; i < 13; i++) { const a = i / 13 * 6.2831853; g.push(new THREE.Matrix4().makeRotationZ(a)); g.quad([0.03, -0.012, 1.60], [0.145, -0.03, 1.585], [0.145, 0.026, 1.635], [0.03, 0.012, 1.63]); g.quad([0.03, 0.012, 1.63], [0.145, 0.026, 1.635], [0.145, -0.03, 1.585], [0.03, -0.012, 1.60]); g.pop(); } g.push(new THREE.Matrix4().makeRotationX(Math.PI / 2)); g.set(L.metal, 0.2, 1, BRASS, 9).lathe([[0.04, 1.58], [0.034, 1.67], [0.015, 1.74], [0.002, 1.76]], 16); g.set(L.glow, 0.3, 0, P.hot).lathe([[0.146, 1.56], [0.128, 1.545]].reverse(), 30); g.pop();
  return g.pair();
}
function wing(D, q, side) {
  const g = new Part(D), S = 1.62; if (side < 0) g.push(mirror); const nu = pk([12, 20, 34, 52], q), nv = pk([10, 14, 22, 34], q);
  const at = (t, k, up) => { const ch = (1.04 - 0.5 * t ** 1.4) * (1 - 0.42 * Math.max(0, (t - 0.86) / 0.14) ** 2.5), z0 = -0.44 + 0.42 * t * t + 0.16 * Math.max(0, (t - 0.86) / 0.14) ** 2, a = 2.97 * (0.2969 * Math.sqrt(k) - 0.126 * k - 0.3516 * k * k + 0.2843 * k ** 3 - 0.1036 * k ** 4), th = 0.115 * (1 - 0.62 * t) * a * Math.sqrt(Math.max(0, 1 - t ** 26)); return [t * S, (up ? th * 0.72 : -th * 0.42) + 0.1 * t * t + 0.045 * Math.sin(k * Math.PI) * (1 - 0.3 * t), z0 + k * ch]; };
  for (const up of [1, 0]) { const A = up ? (side > 0 ? AT.topR : AT.topL) : side > 0 ? AT.botR : AT.botL; g.set(L.paint, 0.36, 0, P.white); patch(g, (u, v) => at(u, v ** 1.6, up), nu, nv, !!up, (u, v) => [side > 0 ? A[0] + 0.001 + u * (A[2] - 0.002) : A[0] + A[2] - 0.001 - u * (A[2] - 0.002), A[1] + 0.001 + v ** 1.6 * (A[3] - 0.002)]); }
  // bord d'attaque métallique épousant le profil
  g.set(L.metal, 0.2, 1, BRASS); patch(g, (u, v) => { const t = 0.02 + u * 0.93, w = v * 2 - 1, p = at(t, 0.028 * w * w, w > 0 ? 1 : 0); return [p[0], p[1] + 0.0022 * w * (1 - 0.6 * Math.abs(w)), p[2] - 0.003 * (1 - w * w)]; }, nu, 8, true);
  // ailerette de bout, feu de position, vérins, haubans
  g.set(L.paint, 0.34, 0, P.base); for (const s of [1, -1]) patch(g, (u, v) => { const p = at(0.985, 0, 1), y = p[1] - 0.10 + u * 0.44, sw = Math.abs(u - 0.23) * 0.42; return [p[0] + 0.012 + 0.07 * Math.max(0, u - 0.2) + s * 0.034 * (Math.sqrt(v) - v) * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 10)), y, p[2] + 0.02 + sw + v * (0.36 - 0.42 * Math.abs(u - 0.23))]; }, pk([6, 10, 16, 24], q), pk([6, 10, 16, 24], q), s > 0);
  g.set(L.glow, 0.2, 0, side > 0 ? [0.3, 3.2, 0.9] : [3.6, 0.25, 0.2]); { const p = at(0.97, 0, 1); g.ball(p[0], p[1], p[2] - 0.004, 0.026, 0.010, 0.02, 10, 6); }
  g.set(L.metal, 0.22, 1, STEEL); for (const t of [0.3, 0.64]) { const a = at(t, 0.55, 0), b = at(t, 0.83, 0); g.cyl([a[0], a[1] - 0.012, a[2]], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.02, (a[2] + b[2]) / 2], 0.011, 0.011, 10); g.cyl([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.02, (a[2] + b[2]) / 2], [b[0], b[1] - 0.008, b[2]], 0.006, 0.006, 8); g.color = BRASS; g.ball(a[0], a[1] - 0.012, a[2], 0.015, 0.015, 0.015, 10, 6); g.ball(b[0], b[1] - 0.008, b[2], 0.012, 0.012, 0.012, 8, 5); g.color = STEEL; }
  for (const k of [0.2, 0.62]) { const b = at(0.55, k, 0); g.cyl([0.03, -0.16, -0.44 + k * 1.04], [b[0], b[1], b[2]], 0.009, 0.007, 8); g.ball(b[0], b[1], b[2], 0.02, 0.012, 0.02, 10, 6); }
  g.set(L.carbon, 0.3, 0, CARB); g.box(0.0, 0.0, 0.05, 0.07, 0.09, 0.82); g.set(L.metal, 0.25, 1, BRASS); if (q >= 0) for (let i = 0; i < 6; i++) g.ball(0.037, 0.028, -0.28 + i * 0.13, 0.007, 0.007, 0.007, 8, 5);
  return g.pair();
}

// ---------- Voltigeur ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// occlusion des creux, inscrite dans la couleur des sommets
const cav = (f, d, lo = 0.42) => (x, y, z, a, b, c) => lo + (1 - lo) * Math.max(0, Math.min(1, f(x + a * d, y + b * d, z + c * d) / d)) ** 1.3;
const tone = (c, k) => { const o = c.map((v) => v * k); if (c.b) o.b = c.b.map((v) => v * k); return o; };
const HIP = [0.095, 0.445, 0.33], KNEE = [0.262, 0.215, -0.13], ANK = [0.318, -0.075, 0.40], UP = [0, 0.64, -0.768];
function bodyF(X, y, z) {
  const x = Math.abs(X); let d = ell(x, y, z, [0, 0.475, 0.355], [0.165, 0.13, 0.165]); d = smin(d, cone(x, y, z, [0, 0.55, 0.29], [0, 0.74, 0.08], 0.135, 0.148), 0.09); d = smin(d, ell(x, y, z, [0.045, 0.835, -0.045], [0.142, 0.145, 0.165]), 0.09);
  d = smin(d, ell(x, y, z, [0.155, 0.955, -0.19], [0.082, 0.078, 0.085]), 0.07); d = smin(d, cone(x, y, z, [0.12, 0.985, -0.19], [0.03, 1.045, -0.25], 0.05, 0.058), 0.05); d = smin(d, ell(x, y, z, [0.075, 0.845, -0.175], [0.085, 0.062, 0.06]), 0.05);
  let l = cone(x, y, z, HIP, KNEE, 0.108, 0.069); l = smin(l, ell(x, y, z, [0.165, 0.35, 0.12], [0.08, 0.085, 0.13]), 0.05); d = smin(d, l, 0.06); let c = cone(x, y, z, KNEE, ANK, 0.066, 0.044); c = smin(c, ell(x, y, z, [0.284, 0.095, 0.075], [0.055, 0.062, 0.12]), 0.04); return smin(d, c, 0.028);
}
const foot = (X, y, z) => { const x = Math.abs(X); let d = cone(x, y, z, [0.318, -0.06, 0.38], [0.325, -0.115, 0.475], 0.05, 0.046); d = smin(d, ell(x, y, z, [0.328, -0.155, 0.40], [0.044, 0.036, 0.115]), 0.035); return smin(d, ell(x, y, z, [0.329, -0.166, 0.30], [0.043, 0.027, 0.06]), 0.04); };
function suitMap(X, y, z) {
  const x = Math.abs(X), p = [x, y, z], leg = cone(x, y, z, HIP, KNEE, 0.108, 0.069), calf = cone(x, y, z, KNEE, ANK, 0.066, 0.044), s = dot(sub(p, [0, 0.89, -0.11]), UP);
  if (Math.min(leg, calf) < 0.004 && s < -0.22) { const [a, b] = leg < calf ? [HIP, KNEE] : [KNEE, ANK], ab = sub(b, a), l = Math.hypot(...ab), ax = ab.map((v) => v / l), t = dot(sub(p, a), ax), w = sub(sub(p, a), ax.map((v) => v * t)), o = [1 - ax[0] * ax[0], -ax[0] * ax[1], -ax[0] * ax[2]], m = Math.hypot(...o), n = [(ax[1] * o[2] - ax[2] * o[1]) / m, (ax[2] * o[0] - ax[0] * o[2]) / m, (ax[0] * o[1] - ax[1] * o[0]) / m]; return [leg < calf ? Math.max(-0.04, Math.min(w[0] > 0 ? 0.017 - Math.abs(dot(w, n)) : -0.04, t - 0.05, l * 0.55 - t)) : -0.04, leg < calf ? Math.max(-0.04, Math.min(0.03, t - l * 0.66)) : 0.03]; }
  return [Math.max(-0.1, s - 0.10 + x * 0.35), Math.max(Math.min(x - 0.118 - Math.max(0, s) * 0.5, (s + 0.3) * 0.7), -0.04)];
}
function body(D, q) {
  const g = new Part(D), h = pk([0.034, 0.022, 0.0145, 0.0095], q), lo = [-0.42, -0.14, -0.34], hi = [0.42, 1.12, 0.56];
  const folds = q > 1 ? (x, y, z) => { const k = Math.exp(-(((y - 0.42) / 0.09) ** 2)) + 0.8 * Math.exp(-(((Math.abs(x) - 0.25) / 0.06) ** 2) - (((z + 0.05) / 0.12) ** 2)) + 0.45; return 0.0065 * k * (Math.abs(n3(x * 9 + 40, y * 26 + 7, z * 17 + 40) * 2 - 1) - 0.4); } : () => 0;
  const dimB = cav(bodyF, 0.05, 0.4); g.set(L.suit, 0.72, 0, P.white, 1, suitMap); sculpt(g, (x, y, z) => smax(bodyF(x, y, z) + folds(x, y, z), -0.05 - y, 0.01), lo, hi, h, (x, y, z, a, b, c) => tone(P.white, dimB(x, y, z, a, b, c))); g.map = null;
  // cuir et sangles : coques posées sur le corps
  const wrap = (t, cut, lay, r, m, c, a = lo, b = hi, e = 0.004) => { if (q < 0 && lay !== L.paint) return; g.set(lay, r, m, c); sculpt(g, (x, y, z) => { const f = bodyF(x, y, z); return f > 0.12 ? f - t : smax(smax(f - t, -(f + 0.02), 0.002), cut(x, y, z), e); }, a, b, Math.min(h, 0.022) * (q > 1 ? 0.6 : 0.8), null, (x, y, z) => bodyF(x, y, z) < 0.002); };
  const S = (x, y, z) => dot([x, y - 0.89, z + 0.11], UP);
  wrap(0.013, (x, y, z) => Math.abs(S(x, y, z) + 0.335) - 0.025, L.leather, 0.42, 0, HIDE, [-0.24, 0.42, 0.06], [0.24, 0.8, 0.42]);                                                      // ceinture
  wrap(0.012, (x, y, z) => Math.max(Math.abs(Math.abs(x) - 0.085 - 0.10 * Math.max(0, -S(x, y, z)) * 0.6) - 0.017, -0.32 - S(x, y, z), S(x, y, z) - 0.115 + Math.abs(x) * 0.2), L.leather, 0.45, 0, HIDE2, [-0.22, 0.5, -0.3], [0.22, 1.1, 0.42]);        // bretelles
  wrap(0.0125, (x, y, z) => Math.abs(S(x, y, z) + 0.05) - 0.016, L.leather, 0.45, 0, HIDE2, [-0.26, 0.6, -0.34], [0.26, 1.05, 0.2]);                                                      // sangle de poitrine
  const near = (x, y, z, c, r) => Math.hypot(Math.abs(x) - c[0], y - c[1], z - c[2]) - r;
  wrap(0.019, (x, y, z) => near(x, y, z, [0.272, 0.24, -0.19], 0.085), L.carbon, 0.3, 0, CARB, [-0.4, 0.1, -0.3], [0.4, 0.36, 0], 0.012); wrap(0.024, (x, y, z) => near(x, y, z, [0.272, 0.245, -0.205], 0.05), L.paint, 0.34, 0, P.base, [-0.38, 0.15, -0.3], [0.38, 0.34, -0.06], 0.012);   // genouillères
  wrap(0.017, (x, y, z) => near(x, y, z, [0.205, 1.0, -0.185], 0.082), L.paint, 0.34, 0, P.base, [-0.36, 0.86, -0.34], [0.36, 1.1, -0.04], 0.012);                                       // épaulières
  const sh = (x, y, z) => { const t = dot(sub([Math.abs(x), y, z], KNEE), sub(ANK, KNEE)) / dot(sub(ANK, KNEE), sub(ANK, KNEE)); return 0.44 - t; };                                       // bottes montantes
  const boot = (x, y, z) => smin(Math.max(bodyF(x, y, z) - 0.012, sh(x, y, z) * 0.6), foot(x, y, z), 0.025);
  g.set(L.leather, 0.38, 0, HIDE); sculpt(g, boot, [-0.42, -0.215, 0.02], [0.42, 0.14, 0.56], h * 0.85, (x, y, z) => (y < -0.171 ? INK : Math.abs(sh(x, y, z) + 0.06) < 0.045 || z > 0.47 ? HIDE2 : HIDE)); g.set(L.rubber, 0.85, 0, RUB); sculpt(g, (x, y, z) => smax(Math.max(foot(x, y, z) - 0.006, -(y + 0.19)), y + 0.172, 0.004), [-0.42, -0.22, 0.2], [0.42, -0.14, 0.56], h * 0.7);
  g.set(L.metal, 0.22, 1, BRASS); for (const s of [-1, 1]) { if (q >= 0) for (let i = 0; i < 3; i++) { const t = 0.55 + i * 0.16, p = [s * (KNEE[0] + (ANK[0] - KNEE[0]) * t + 0.062 - i * 0.004), KNEE[1] + (ANK[1] - KNEE[1]) * t, KNEE[2] + (ANK[2] - KNEE[2]) * t]; g.box(...p, 0.008, 0.026, 0.03); } g.ball(s * 0.135, 1.012, -0.292, 0.024, 0.024, 0.012, 14, 8); }
  // boucles, mousqueton, dorsale, col
  g.box(0, 0.505, 0.135, 0.07, 0.045, 0.012); g.at(0, 0.80, 0.115, 0, -0.88); g.set(L.carbon, 0.32, 0, CARB); for (let i = 0; i < 5; i++) g.box(0, -0.13 + i * 0.062, 0.03, 0.105 - Math.abs(i - 2.4) * 0.012, 0.05, 0.022); g.pop();
  g.push(new THREE.Matrix4().makeRotationX(-0.62).setPosition(0, 1.012, -0.232)); g.set(L.leather, 0.5, 0, P.deep).lathe([[0.098, -0.02], [0.092, 0.02], [0.082, 0.052], [0.074, 0.054], [0.078, 0.0]], 22, { sz: 0.95 }); g.set(L.metal, 0.3, 1, BRASS).lathe([[0.084, 0.05], [0.081, 0.058], [0.074, 0.055]], 22, { sz: 0.95 }); g.pop();
  return g.pair();
}
function upper(D, q) {           // bras, longueur LU vers -z ; symétrique
  const g = new Part(D), h = pk([0.026, 0.018, 0.0115, 0.0075], q), f = (x, y, z) => { let d = cone(x, y, z, [0, 0, 0], [0, 0, -LU], 0.066, 0.046); d = smin(d, ell(x, y, z, [0, 0.012, -0.15], [0.057, 0.056, 0.10]), 0.03); return smin(d, ell(x, y, z, [0, 0, -LU], [0.046, 0.046, 0.05]), 0.02); };
  g.set(L.suit, 0.72, 0, P.white, 1, (x, y, z) => [Math.max(-0.05, 0.02 - Math.abs(z + 0.12)), -z - 0.235]); sculpt(g, (x, y, z) => f(x, y, z) + (q > 1 ? 0.006 * (Math.abs(n3(x * 14 + 9, y * 14 + 9, z * 36 + 60) * 2 - 1) - 0.4) : 0), [-0.09, -0.09, -LU - 0.07], [0.09, 0.09, 0.08], h); g.map = null;
  g.set(L.carbon, 0.32, 0, CARB); sculpt(g, (x, y, z) => { const d = f(x, y, z); return smax(smax(d - 0.012, -(d + 0.02), 0.002), Math.hypot(x, y + 0.05, z + LU) - 0.055, 0.01); }, [-0.08, -0.09, -LU - 0.07], [0.08, 0.03, -LU + 0.07], h * 0.62, null, (x, y, z) => f(x, y, z) < 0.001); return g.pair();
}
export const LU = 0.345, LF = 0.36;
function fore(D, q, side) {      // avant-bras et gant fermé ; origine au coude, poing en -LF
  const g = new Part(D), h = pk([0.015, 0.0115, 0.0078, 0.0052], q); if (side < 0) g.push(mirror);
  g.set(L.suit, 0.72, 0, P.white, 1, (x, y, z) => [Math.max(-0.05, 0.008 - Math.abs(Math.abs(z + 0.10) - 0.03)), -0.05]); const f = (x, y, z) => smin(cone(x, y, z, [0, 0, 0], [0, 0, -0.27], 0.045, 0.031), ell(x, y, z, [0, 0, -0.08], [0.049, 0.045, 0.085]), 0.03); sculpt(g, (x, y, z) => Math.max(f(x, y, z), -0.21 - z), [-0.06, -0.06, -0.23], [0.06, 0.06, 0.06], h * 1.3); g.map = null;
  const Z = -LF; g.set(L.leather, 0.44, 0, HIDE); sculpt(g, (x, y, z) => { let d = Math.max(cone(x, y, z, [0, 0, -0.16], [0, 0, -0.29], 0.05, 0.036), -0.165 - z > 0 ? -9 : z + 0.165); d = smin(d, box(x, y, z, [0, 0.012, Z + 0.035], [0.041, 0.019, 0.042], 0.017), 0.022);
    for (let i = 0; i < 4; i++) { const X = -0.031 + i * 0.0205, r = 0.0118 - Math.abs(i - 1.4) * 0.0006, k = i === 3 ? 0.006 : 0; let e = cone(x, y, z, [X, 0.025, Z + 0.002], [X, 0.017, Z - 0.031 + k], r, r); e = smin(e, cone(x, y, z, [X, 0.017, Z - 0.031 + k], [X, -0.018, Z - 0.029 + k], r, r * 0.95), 0.004); e = smin(e, cone(x, y, z, [X, -0.018, Z - 0.029 + k], [X, -0.026, Z - 0.002], r * 0.95, r * 0.85), 0.004); d = smin(d, e, 0.005); }
    let t = cone(x, y, z, [-0.036, 0.004, Z + 0.05], [-0.05, -0.012, Z + 0.02], 0.016, 0.0135); t = smin(t, cone(x, y, z, [-0.05, -0.012, Z + 0.02], [-0.036, -0.028, Z - 0.008], 0.0135, 0.0115), 0.006); return smin(d, t, 0.012); }, [-0.075, -0.055, Z - 0.055], [0.06, 0.06, -0.14], h, (x, y, z) => (z > -0.185 || (Math.abs(z + 0.262) < 0.011) ? HIDE2 : HIDE));
  g.set(L.carbon, 0.3, 0, CARB); sculpt(g, (x, y, z) => box(x, y, z, [0, 0.036, Z + 0.02], [0.036, 0.008, 0.026], 0.008), [-0.05, 0.02, Z - 0.02], [0.05, 0.055, Z + 0.06], h); g.set(L.metal, 0.22, 1, BRASS); g.box(0.034, 0.012, -0.262, 0.008, 0.02, 0.02); for (let i = 0; i < 4; i++) g.ball(-0.03 + i * 0.0205, 0.034, Z - 0.012, 0.0068, 0.0055, 0.0068, 8, 5); return g.pair();
}

// ---------- Tête ----------
const EY = 0.142, EZ = -0.079, EX = 0.0345, ER = 0.0135, HC = [0, 0.168, 0.012], HR = [0.108, 0.122, 0.132];
function headF(X, y, z) {
  const x = Math.abs(X); let d = ell(x, y, z, [0, 0.178, 0.008], [0.076, 0.088, 0.098]); d = smin(d, ell(x, y, z, [0, 0.1, -0.03], [0.057, 0.074, 0.06]), 0.045); d = smin(d, cone(x, y, z, [0.052, 0.07, 0.0], [0.014, 0.036, -0.07], 0.016, 0.0165), 0.034); d = smin(d, ell(x, y, z, [0, 0.036, -0.079], [0.02, 0.0155, 0.0165]), 0.02);
  d = smin(d, ell(x, y, z, [0.046, 0.115, -0.058], [0.021, 0.014, 0.025]), 0.026); d = smin(d, ell(x, y, z, [0.034, 0.083, -0.056], [0.023, 0.026, 0.026]), 0.026); d = smin(d, cone(x, y, z, [0.010, 0.1605, -0.0935], [0.05, 0.1635, -0.068], 0.0085, 0.0075), 0.018);
  d = smax(d, -ell(x, y, z, [EX, EY - 0.001, -0.105], [0.0205, 0.0125, 0.021]), 0.016);
  d = smin(d, cone(x, y, z, [0, 0.158, -0.093], [0, 0.115, -0.1165], 0.0066, 0.0088), 0.012); d = smin(d, ell(x, y, z, [0, 0.1085, -0.1185], [0.0098, 0.0088, 0.0102]), 0.008); d = smin(d, ell(x, y, z, [0.0122, 0.105, -0.1065], [0.0068, 0.0066, 0.0105]), 0.006); d = smax(d, -ell(x, y, z, [0.0064, 0.0985, -0.114], [0.0034, 0.0042, 0.0065]), 0.003);
  d = smin(d, cone(x, y, z, [0.0045, 0.0728, -0.1015], [0.0245, 0.0672, -0.0865], 0.0052, 0.0022), 0.007); d = smin(d, cone(x, y, z, [0, 0.0605, -0.0995], [0.021, 0.0638, -0.0872], 0.0062, 0.0028), 0.007); d = smax(d, -ell(x, y, z, [0, 0.0668 - x * x * 1.2, -0.107], [0.0225, 0.0011, 0.0095]), 0.0016);
  let e = Math.hypot(x - EX, y - EY, z - EZ) - ER - 0.0017; const u = (x - EX) / 0.0142, up = y > EY; e = smax(e, (up ? 0.0056 : 0.0043) * Math.max(0, 1 - u * u) ** 0.8 - Math.abs(y - EY - 0.0006) + (z > EZ ? 0.02 : 0), 0.0012); d = smin(d, Math.max(e, EZ + 0.001 < z ? 0.01 : -1), 0.005);
  return smin(d, cone(x, y, z, [0, 0.07, 0.02], [0, -0.07, 0.05], 0.05, 0.056), 0.03);
}
const shell = (x, y, z) => { let o = ell(x, y, z, HC, HR); o = smin(o, ell(x, y, z, [0, 0.268, 0.03], [0.017, 0.03, 0.105]), 0.035); return o; };
const open = (x, y, z) => smax(z + 0.044 - (y - 0.1) * 0.14, y - 0.187 - x * x * 2, 0.055);
const under = (x, y, z) => 0.048 + z * 0.10 - y;
const helmUV = (x, y, z) => { const a = Math.atan2(x, Math.max(0.001, y - 0.10)) / 3.6 + 0.5; return [0.002 + 0.496 * Math.min(1, Math.max(0, a)), AT.helm[1] + 0.004 + 0.21 * Math.min(1, Math.max(0, (z + 0.13) / 0.29))]; };
function head(D, q) {
  const g = new Part(D), h = pk([0.0095, 0.0066, 0.0044, 0.0029], q);
  g.set(L.skin, 0.5, 0, P.white, (x, y, z) => Math.exp(-(((Math.abs(x) - 0.044) / 0.02) ** 2) - (((y - 0.08) / 0.03) ** 2)) * (z < 0 ? 1 : 0), (x, y, z) => [Math.exp(-(((Math.abs(x) - 0.024) / 0.009) ** 2) - (((y - 0.066) / 0.012) ** 2)) * (z < -0.05 ? 1 : 0), Math.exp(-(((y - 0.163) / 0.010) ** 2)) * (z < -0.05 ? 1 : 0)]);
  const dim = cav(headF, 0.013, 0.5), skin = (x, y, z, na, nb, nc) => { const a = Math.abs(x), G = (u, v, r) => Math.exp(-((a - u) ** 2 + (y - v) ** 2) / (r * r)) * (z < -0.03 ? 1 : 0), lip = z < -0.082 ? Math.max(0, 1 - (a / 0.0245) ** 4) * Math.max(0, 1 - Math.abs((y - 0.0665 + a * a * 2) / 0.0105) ** 3) : 0, red = 0.55 * G(0.044, 0.095, 0.022) + 0.7 * G(0, 0.107, 0.013) + 0.35 * G(0, 0.036, 0.018), eye = 0.5 * G(EX, EY, 0.017), slit = dim(x, y, z, na, nb, nc); return [(1 + 0.12 * red - 0.02 * lip) * (1 - 0.35 * eye) * slit, (1 - 0.2 * red - 0.42 * lip) * (1 - 0.48 * eye) * slit, (1 - 0.18 * red - 0.34 * lip) * (1 - 0.42 * eye) * slit]; }, hidden = (x, y, z) => open(x, y, z) > 0.012 && y > 0.075; sculpt(g, headF, [-0.075, 0.012, -0.145], [0.075, 0.19, -0.038], h * (q < 1 ? 0.85 : 0.6), skin, hidden); sculpt(g, headF, [-0.1, -0.06, -0.12], [0.1, 0.2, 0.06], h * 1.25, skin, (x, y, z) => hidden(x, y, z) || (z < -0.044 && y > 0.018));
  // yeux : globe, iris, pupille, paupière mobile
  for (const s of [-1, 1]) { const IR = [[0.10, 0.22, 0.34], [0.16, 0.075, 0.03]][0]; g.at(s * EX, EY, EZ, 0, -Math.PI / 2 + 0.03); g.set(L.glow + 1, 0.05, 0, [0.62, 0.58, 0.54]); const pr = [], cs = []; for (let i = 0; i <= 26; i++) { const a = i / 26 * 1.9; pr.push([Math.max(1e-4, Math.sin(a) * ER), Math.cos(a) * ER]); const m = a / 0.46; cs.push(m < 0.34 ? [0.004, 0.004, 0.005] : m < 0.92 ? IR.map((v) => v * (0.55 + 0.9 * (m - 0.34))) : m < 1.02 ? [0.02, 0.025, 0.03] : a > 1 ? [0.5, 0.36, 0.32] : [0.66, 0.61, 0.57]); } g.lathe(pr.reverse(), 24, { cs: cs.reverse() }); g.pop();
    g.at(s * EX, EY, EZ); g.set(L.skin, 0.5, 0, [0.78, 0.6, 0.56], -1); patch(g, (u, v) => { const a = (u - 0.5) * 2.7, b = v * 1.5; return [Math.sin(a) * Math.cos(b) * (ER + 0.0011), Math.sin(b) * (ER + 0.0011), -Math.cos(a) * Math.cos(b) * (ER + 0.0011)]; }, 14, 8, true); g.pop(); }
  // casque : coque laquée, joint, coussins, écouteurs, jugulaire
  const hh = pk([0.013, 0.0095, 0.0066, 0.0046], q), lo = [-0.135, 0.02, -0.15], hi = [0.135, 0.32, 0.22]; g.set(L.paint, 0.3, 0, P.white, 0, helmUV); sculpt(g, (x, y, z) => { const o = shell(x, y, z); return smax(smax(smax(o, -(o + (q < 1 ? 0.05 : 0.016)), 0.004), -open(x, y, z), 0.006), under(x, y, z), 0.006); }, lo, hi, hh, null, (x, y, z) => shell(x, y, z) < -0.004); g.map = null; if (q >= 0) {
  g.set(L.rubber, 0.6, 0, RUB); sculpt(g, (x, y, z) => { const o = shell(x, y, z) + 0.006, w = Math.max(-open(x, y, z), under(x, y, z)); return Math.hypot(o, w) - 0.0088; }, lo, hi, hh * (q > 0 ? 0.55 : 0.8)); g.set(L.leather, 0.6, 0, HIDE2); sculpt(g, (x, y, z) => { const o = shell(x, y, z); return smax(smax(Math.abs(o + 0.022) - 0.008, -open(x, y, z) - 0.004, 0.006), under(x, y, z) - 0.006, 0.006); }, lo, hi, hh, null, (x, y, z) => shell(x, y, z) > -0.02 || (open(x, y, z) > 0.012 && y > 0.1)); }
  g.set(L.leather, 0.45, 0, HIDE); sculpt(g, (x, y, z) => { const f = headF(x, y, z); return smax(smax(f - 0.0045, -(f + 0.002), 0.001), Math.abs(z + 0.030 - (y - 0.02) * 0.32) - 0.009, 0.002); }, [-0.1, 0.0, -0.08], [0.1, 0.12, 0.03], Math.min(hh, 0.0075) * 0.62, null, (x, y, z) => headF(x, y, z) < 0.001);
  for (const s of [-1, 1]) { g.push(new THREE.Matrix4().makeRotationZ(-s * Math.PI / 2).setPosition(s * 0.098, 0.122, 0.012)); g.set(L.carbon, 0.3, 0, CARB).lathe([[0.045, -0.012], [0.044, 0.008], [0.036, 0.0165], [0.002, 0.019]], 26); g.set(L.metal, 0.2, 1, BRASS).lathe([[0.0465, -0.004], [0.047, 0.003], [0.0445, 0.008]], 26); g.lathe([[0.017, 0.018], [0.016, 0.022], [0.002, 0.0235]], 18); if (q >= 0) for (let i = 0; i < 6; i++) { const a = i * 1.047; g.ball(Math.cos(a) * 0.031, 0.018, Math.sin(a) * 0.031, 0.0028, 0.0028, 0.0028, 6, 4); } g.pop(); }
  // lunettes de vol : monture, mousse, sangle autour du casque
  const rr = (x, y) => { const a = Math.abs(x), dx = a - 0.066 + 0.024, dy = Math.abs(y - EY + 0.0) - 0.031 + 0.024; const r = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - 0.024; return smax(r, 0.0165 - Math.hypot(x, (y - 0.106) * 0.9), 0.008); };
  g.set(L.metal, 0.22, 1, BRASS); const gh = pk([0.0075, 0.0052, 0.0029, 0.0021], q), gz = (x) => -0.1215 + 5.2 * x * x + 260 * x ** 4; sculpt(g, (x, y, z) => { const r = rr(x, y), w = (z - gz(x)) * 0.8; return Math.max(Math.abs(r) - 0.0042, Math.abs(w) - 0.0052) * 0.9; }, [-0.085, 0.095, -0.135], [0.085, 0.185, -0.055], gh);
  if (q > 0) g.set(L.rubber, 0.85, 0, HIDE2), sculpt(g, (x, y, z) => { const r = rr(x, y), w = z - gz(x) - 0.012; return Math.max(Math.abs(r + 0.0005) - 0.0052, Math.abs(w) - 0.010) * 0.85; }, [-0.088, 0.09, -0.13], [0.088, 0.19, -0.035], gh * 1.1);
  g.set(L.leather, 0.5, 0, HIDE2); sculpt(g, (x, y, z) => { const o = shell(x, y, z); return smax(smax(o - 0.0065, -(o + 0.012), 0.001), Math.max(Math.abs(y - EY - 0.012 - z * 0.12) - 0.0135, -(z + 0.075)), 0.002); }, [-0.13, 0.1, -0.09], [0.13, 0.22, 0.17], hh * 0.7, null, (x, y, z) => shell(x, y, z) < 0.001);
  return g.pair();
}
// styles : 1 queue-de-cheval, 2 barbe, 3 moustache, 4 nuque courte et mèches, 5 cheveux longs
function hair(D, q) {
  const g = new Part(D), h = pk([0.009, 0.0068, 0.0045, 0.003], q); let s = 9; const R = (a, b) => { s = (s * 16807) % 2147483647; return a + s / 2147483647 * (b - a); };
  const coat = (t, cut, tag, a, b, c = P.white, m = 1) => { g.set(L.hair, 0.55, tag, c); sculpt(g, (x, y, z) => { const f = headF(x, y, z); return smax(smax(f - t(x, y, z), -(f + 0.004), 0.001), cut(Math.abs(x), y, z), 0.004); }, a, b, h * m, null, (x, y, z) => headF(x, y, z) < 0.0004); };
  coat(() => 0.0028, (x, y, z) => Math.max(Math.abs(y - 0.1605 - 0.10 * (x - 0.01) + 4.5 * (x - 0.034) ** 2) - 0.0042 + Math.max(0, x - 0.03) * 0.09, 0.009 - x, x - 0.053, z + 0.045), 0, [-0.06, 0.14, -0.115], [0.06, 0.18, -0.04], P.white, 0.55);
  const tuft = (x, y, z) => 0.0055 + 0.004 * n3(x * 160 + 50, y * 60 + 50, z * 160 + 50); coat(tuft, (x, y, z) => Math.max(0.022 + Math.max(0, z + 0.075) * 0.52 - y, y - 0.082 - Math.max(0, x - 0.03) * 1.1, 0.012 - Math.hypot(x * 0.55, (y - 0.066) * 1.0), z - 0.0, Math.abs(y - 0.076) < 0.006 && x < 0.006 ? 0.004 : -1), 2, [-0.09, 0.0, -0.12], [0.09, 0.13, 0.02]); coat(() => 0.0055, (x, y, z) => Math.max(Math.abs(y - 0.0805 + x * 0.5) - 0.0062 + x * 0.08, x - 0.031, z + 0.07), 3, [-0.04, 0.05, -0.125], [0.04, 0.1, -0.06], P.white, 0.6);
  const strand = (a, dir, len, r, tag, n) => { let p = a; const wv = len * 0.035, wp = a[0] * 38 + R(0, 0.7), th = (f) => r * (0.62 + 0.38 * Math.sin(Math.min(1, f * 2.4) * 1.57)) * Math.sqrt(Math.max(0, 1 - f ** 1.6)) + 0.0002; for (let i = 0; i < n; i++) { const f = i / n, f2 = (i + 1) / n, b = [a[0] + dir[0] * len * f2 + wv * Math.sin(f2 * 7 + wp) * f2, a[1] + dir[1] * len * f2 - 0.03 * f2 * f2 + wv * Math.cos(f2 * 6 + wp) * f2, a[2] + dir[2] * len * f2], z0 = a[2]; g.set(L.hair, 0.5, tag, P.white, (x, y, z) => Math.min(1, Math.max(0, (z - z0) / (dir[2] * len)))); g.cyl(p, b, th(f), th(f2), 7 / g.det, { caps: false, ka: 0.7 + 0.3 * f, kb: 0.7 + 0.3 * f2 }); p = b; } };
  const N = pk([9, 18, 44, 84], q), K = pk([4, 5, 9, 14], q), w = Math.sqrt(44 / N); for (let i = 0; i < N; i++) { const a = R(0, 6.28), r = Math.sqrt(R(0, 1)) * 0.016; strand([Math.cos(a) * r, 0.052 + Math.sin(a) * r, 0.105], [Math.cos(a) * r * 3.2 + R(-0.02, 0.02), Math.sin(a) * r * 3.2 - 0.02 + R(-0.02, 0.02), 1], 0.35 - r * 6 + R(-0.03, 0.03), 0.0078 * w, 1, K); }
  g.set(L.leather, 0.4, 1, HIDE2); g.lay = L.hair; g.cyl([0, 0.052, 0.10], [0, 0.052, 0.118], 0.021, 0.021, 12, { ka: 0.2, kb: 0.2 });
  for (let i = 0; i < N * 1.3; i++) { const a = R(-1.15, 1.15), c = Math.cos(a); strand([Math.sin(a) * 0.08, R(0.035, 0.055), 0.035 + c * 0.062], [-Math.sin(a) * 0.16 + R(-0.03, 0.03), R(-0.06, 0.02), 1], 0.25 - Math.abs(a) * 0.05 + R(-0.03, 0.03), 0.0092 * w, 5, K); } for (let i = 0; i < N * 0.8; i++) { const a = R(-1.1, 1.1), c = Math.cos(a); strand([Math.sin(a) * 0.08, R(0.03, 0.055), 0.03 + c * 0.06], [-Math.sin(a) * 0.12 + R(-0.05, 0.05), R(-0.62, -0.5), 0.8], R(0.04, 0.056), 0.0082 * w, 4, 3); }
  return g.pair();
}
function glass(q) {
  const h = new Part(1), k = new Part(1), n = pk([10, 14, 22, 32], q); patch(h, (u, v) => { const a = (u - 0.5) * 2.5, r = 0.205 - 0.055 * v * v - Math.max(0, Math.abs(u - 0.5) - 0.35) * 0.1; return [Math.sin(a) * r, 0.33 + v * 0.36 * (1 - 1.3 * (u - 0.5) ** 2), -0.86 - Math.cos(a) * r * 1.0 + v * 0.17]; }, n, n);
  const pts = (u, v) => { const a = u * 6.2831853, c = Math.cos(a), s = Math.sin(a), e = 0.5, x = Math.sign(c) * Math.abs(c) ** e * 0.064 * v; let y = EY + Math.sign(s) * Math.abs(s) ** e * 0.029 * v; if (s < 0) y += 0.016 * Math.exp(-((x / 0.013) ** 2)) * v; return [x, y, -0.1235 + 5.2 * x * x + 260 * x ** 4 - 0.004 * (1 - v)]; }; patch(k, pts, n * 2, 5); return [h.build(), k.build()];
}
const cache = {};
export function buildParts(q) { return cache[q] || (cache[q] = make(q)); }   // gardé d'un stade à l'autre
function make(q) {
  const D = pk([0.6, 0.9, 1.5, 2.2], q); return { hull: hull(D, q), wingR: wing(D, q, 1), wingL: wing(D, q, -1), body: body(D, q), head: head(D, q), upper: upper(D, q), foreR: fore(D, q, 1), foreL: fore(D, q, -1), hair: hair(D, q), glass: glass(q) };
}
