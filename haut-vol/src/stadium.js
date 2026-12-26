// Le stade : gradins de bois sur soubassement de pierre, quatre tours de guet, tour d'entrée, tour du score, buts.
import * as THREE from 'three';
import { Geo, col } from './geo.js';
import { pbr } from './textures.js';
import { T, pathZ, GAO } from './world.js';
import { Occlusion, bakedChunks } from './bake.js';
import { buildCrowd } from './crowd.js';
import { F } from './sim.js';

export const TEAM = [{ name: 'Cobalt', hex: '#1f55d6', deep: '#12327f' }, { name: 'Safran', hex: '#f08a16', deep: '#9c4a08' }];
const COB = col('#233c80'), SAF = col('#c2611a'), CREAM = col('#d9c8a0'), GOLD = col('#c99a3a');

// ---------- Contour de l'ovale, paramétré par longueur d'arc ----------
const PTS = []; let PER = 0;
for (let i = 0; i <= 4000; i++) { const t = i / 4000 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), x = F.A * Math.sign(c) * Math.abs(c) ** (2 / F.N), z = F.B * Math.sign(s) * Math.abs(s) ** (2 / F.N); if (i) PER += Math.hypot(x - PTS[i - 1][0], z - PTS[i - 1][1]); PTS.push([x, z, PER]); }
export function rim(s, d = 0) {
  s = ((s % PER) + PER) % PER; let a = 0, b = 4000; while (b - a > 1) { const m = (a + b) >> 1; if (PTS[m][2] <= s) a = m; else b = m; }
  const p = PTS[a], q = PTS[b], k = (s - p[2]) / (q[2] - p[2] || 1), x = p[0] + (q[0] - p[0]) * k, z = p[1] + (q[1] - p[1]) * k;
  const nx = Math.sign(x) * Math.abs(x / F.A) ** (F.N - 1) / F.A, nz = Math.sign(z) * Math.abs(z / F.B) ** (F.N - 1) / F.B, l = Math.hypot(nx, nz) || 1; return [x + nx / l * d, z + nz / l * d, nx / l, nz / l];
}
export { PER };
const D0 = 2.2, RISE = 0.78, DEPTH = 0.98, BASE = 2.5, TOWERS = [];

function octa(g, r0, r1, y0, y1, o = {}) { g.lathe([[r0, y0], [r1, y1]], 8, { facet: true, a0: Math.PI / 8, ...o }); }

export function buildStadium(renderer, scene, tex, q) {
  const wood = new Geo(), oak = new Geo(), stone = new Geo(), copper = new Geo(), cloth = new Geo(), metal = new Geo(), seats = [], fans = [], blobs = [];
  oak.bevel = q ? 0.035 : 0; stone.bevel = q ? 0.07 : 0; stone.grain = false; cloth.rm = [0.85, 0];
  wood.color = [0.86, 0.82, 0.8]; metal.rm = [0.35, 0.9]; metal.color = col('#c79a4b');
  const nb = 104, len = PER / nb;
  const P = (s, d, y) => { const r = rim(s, d); return [r[0], y, r[1]]; };
  const kind = (s) => { const [x, z] = rim(s); const az = Math.abs(z), ax = Math.abs(x); if (az < 8.2 && x < 0) return 0; if (az < 7 && x > 0) return 0; if (Math.abs(az - 32) < 2.6) return 0; if (Math.abs(az - 66) < 4.4 && ax > 30) return 0; if (az > 82 && ax > 12.5 && ax < 18) return 0; return 1; };
  const rows = (s) => { const [, z] = rim(s), az = Math.abs(z); return az < 63 ? Math.round(10 + 7 * Math.cos(az / 63 * Math.PI / 2) ** 1.4) : az > 86 ? 3 : 8; };

  for (let i = 0; i < nb; i++) {
    const s0 = i * len, s1 = s0 + len, sm = s0 + len / 2, on = kind(sm), n = rows(sm), prev = kind(sm - len), next = kind(sm + len);
    const beam = (g, a, b, w, h, o) => g.beam(a, b, w, h, o), z = rim(sm, D0)[1];
    // muret de pierre autour de l'aire, plus bas dans les ouvertures
    const wallH = on ? BASE : 0.9; { const a = P(s0, D0, wallH / 2), b = P(s1, D0, wallH / 2); beam(stone, a, b, 0.5, wallH); beam(oak, [a[0], wallH + 0.08, a[2]], [b[0], wallH + 0.08, b[2]], 0.95, 0.2);
      // palissade : planches brutes, deux lisses, poteaux débordants
      const N = 11, f = D0 - 0.36; for (let k = 0; k < N; k++) { const u = s0 + k * len / N + 0.02, w = u + len / N - 0.04, t = Math.sin(i * 7.1 + k * 3.7), v = 0.92 + 0.16 * Math.abs(Math.sin(i * 2.3 + k * 5.9)); const p = P(u, f + t * 0.02, 0.02), r = P(w, f + t * 0.02, 0.02), y = wallH - 0.05 + t * 0.03; wood.quad(p, r, [r[0], y, r[2]], [p[0], y, p[2]], { col: [v, v * 0.97, v * 0.94], swap: true, u0: (i * 1.37 + k * 0.61) % 5, v0: k * 0.25 }); }
      for (const y of wallH > 1 ? [0.5, wallH - 0.5] : [0.55]) beam(oak, P(s0, D0 - 0.42, y), P(s1, D0 - 0.42, y), 0.12, 0.22); beam(oak, P(s0, D0 - 0.46, 0), P(s0, D0 - 0.46, wallH + 0.55), 0.3, 0.3); }
    if (!on) continue;
    const top = BASE + n * RISE, back = D0 + 0.6 + n * DEPTH, team = z > 0 ? 0 : 1;
    // plinthe arrière en pierre et poteaux
    { const a = P(s0, back + 0.2, 0.7), b = P(s1, back + 0.2, 0.7); beam(stone, a, b, 0.8, 1.4); }
    for (const [s, ok] of [[s0, true], [s1, !next]]) if (ok) {
      const steps = Math.max(2, Math.round(n / 3)); let last = null;
      for (let k = 0; k <= steps; k++) { const d = D0 + 0.9 + (back - D0 - 0.9) * k / steps, h = BASE + (d - D0 - 0.6) / DEPTH * RISE; beam(oak, P(s, d, 0), P(s, d, h), 0.3, 0.3); { const o = P(s, d, 0); blobs.push([o[0], o[2], 1.1, 0.7]); } if (last) { beam(oak, P(s, last[0], last[1]), P(s, d, h), 0.24, 0.3); if (h > 4) { beam(oak, P(s, last[0], 0.5), P(s, d, h - 0.3), 0.16); beam(oak, P(s, d, 0.5), P(s, last[0], last[1] - 0.2), 0.16); } } last = [d, h]; }
      beam(oak, P(s, back, top - 0.4), P(s, back, top + 1.5), 0.24);
      if (!prev && s === s0 || !next && s === s1) { let l = null; for (let r = 0; r <= n; r++) { const d = D0 + 0.5 + r * DEPTH, h = BASE + r * RISE + 1.05; const p = P(s, d, h); beam(oak, P(s, d, h - 1.1), p, 0.12); if (l) { beam(oak, l, p, 0.13); beam(oak, [l[0], l[1] - 0.5, l[2]], [p[0], p[1] - 0.5, p[2]], 0.08); } l = p; } }
    }
    { const a = P(s0, back, top + 1.4), b = P(s1, back, top + 1.4); beam(oak, a, b, 0.16, 0.2); beam(oak, [a[0], top + 0.8, a[2]], [b[0], top + 0.8, b[2]], 0.1); beam(oak, P(s0, back - 0.2, top - 0.5), P(s1, back - 0.2, top - 0.5), 0.3, 0.4); beam(oak, P(s0, back, 3.2), P(s1, back, 3.2), 0.18, 0.3); if (i % 2) beam(oak, P(s0, back, 0.6), P(s1, back, top - 0.6), 0.18); else beam(oak, P(s1, back, 0.6), P(s0, back, top - 0.6), 0.18); }
    const stair = i % 4 === 1;
    for (let r = 0; r < n; r++) {
      const d = D0 + 0.7 + r * DEPTH, y = BASE + r * RISE; beam(wood, P(s0, d + 0.32, y), P(s1, d + 0.32, y), 0.92, 0.1, { c: [0.62, 0.6, 0.6] });
      const seat = (a, b) => { beam(wood, P(a, d + 0.55, y + 0.46), P(b, d + 0.55, y + 0.46), 0.42, 0.09, { c: [1.25, 1.18, 1.08] }); beam(wood, P(a, d + 0.76, y + 0.2), P(b, d + 0.76, y + 0.2), 0.08, 0.5, { c: [0.45, 0.42, 0.4] }); };
      if (stair) { seat(s0, sm - 0.7); seat(sm + 0.7, s1); for (let k = 0; k < 2; k++) beam(wood, P(sm - 0.62, d + 0.2 + k * 0.49, y + 0.2 + k * 0.39), P(sm + 0.62, d + 0.2 + k * 0.49, y + 0.2 + k * 0.39), 0.5, 0.2, { c: [1.5, 1.42, 1.3] }); } else seat(s0, s1);
      for (let k = 0; k < 6; k++) { const u = s0 + (k + 0.5) * len / 6; if (stair && Math.abs(u - sm) < 0.95) continue; const c = rim(u, d + 0.42); seats.push([c[0], y + 0.05, c[1], Math.atan2(-c[2], -c[3]), team]); }
    }
    // rambarde avant et bandes de tissu
    const ry = BASE + 1.0; beam(oak, P(s0, D0 - 0.15, ry), P(s1, D0 - 0.15, ry), 0.16, 0.14); for (let k = 0; k < 3; k++) { const u = s0 + k * len / 3; beam(oak, P(u, D0 - 0.15, BASE), P(u, D0 - 0.15, ry), 0.12); }
    if (i % 4 === 2) for (let k = 0; k < 1; k++) { const a = s0 + (k + 0.1) * len / 2, b = s0 + (k + 0.9) * len / 2, c = (i >> 2) % 2 ? SAF : COB, seg = 5; const at = (u, y, o) => P(u, D0 - 0.64 - o, y);
      for (let j = 0; j < seg; j++) { const u0 = a + (b - a) * j / seg, u1 = a + (b - a) * (j + 1) / seg, o0 = 0, o1 = 0, dr = 2.35; const R4 = 3; for (let v = 0; v < R4; v++) { const a0 = v / R4, a1 = (v + 1) / R4, y0 = ry + 0.06 - (dr + 0.06) * (1 - a0), y1 = ry + 0.06 - (dr + 0.06) * (1 - a1), m0 = -0.5 * (1 - a0), m1 = -0.5 * (1 - a1); cloth.quad(at(u1, y0, o1 * (1 - a0) + 0.05), at(u0, y0, o0 * (1 - a0) + 0.05), at(u0, y1, o0 * (1 - a1) + 0.05), at(u1, y1, o1 * (1 - a1) + 0.05), { col: c, w: [m0, m0, m1, m1], u0: u0 - s0, v0: a0 * dr }); } cloth.quad(at(u1, ry - dr - 0.28, o1 + 0.06), at(u0, ry - dr - 0.28, o0 + 0.06), at(u0, ry - dr, o0 + 0.05), at(u1, ry - dr, o1 + 0.05), { col: GOLD, w: [-0.56, -0.56, -0.5, -0.5], u0: u0 - s0 }); } }
    // auvent des grandes tribunes : charpente de chêne, couverture de cuivre
    const roof = Math.abs(z) < 58 && n > 9; if (roof) {
      const dF = back - 8.6, yB = top + 4.6, yF = top + 6.1, a = P(s0, back + 0.9, yB), b = P(s1, back + 0.9, yB), c = P(s1, dF, yF), d = P(s0, dF, yF);
      copper.quad(b, a, d, c); wood.quad([a[0], a[1] - 0.12, a[2]], [b[0], b[1] - 0.12, b[2]], [c[0], c[1] - 0.12, c[2]], [d[0], d[1] - 0.12, d[2]], { col: [0.6, 0.55, 0.5] }); beam(oak, P(s0, dF, yF - 0.2), P(s1, dF, yF - 0.2), 0.22, 0.42); beam(oak, P(s0, back - 3.6, yB + 0.55), P(s1, back - 3.6, yB + 0.55), 0.18, 0.26);
      for (const s of !next ? [s0, s1] : [s0]) { beam(oak, P(s, back, top - 0.4), P(s, back, yB), 0.3); beam(oak, P(s, back + 0.8, yB - 0.2), P(s, dF, yF - 0.25), 0.24, 0.34); beam(oak, P(s, back, top + 1.4), P(s, back - 3.4, yB + 0.4), 0.2); beam(oak, P(s, back, top + 0.2), P(s, back - 6, yB + 0.8), 0.14); }
      for (let k = 0; k < 6; k++) { const u = s0 + k * len / 6, w = s0 + (k + 1) * len / 6, p = P(u, dF - 0.12, yF - 0.35), r = P(w, dF - 0.12, yF - 0.35), t = P((u + w) / 2, dF - 0.12, yF - 1.25); cloth.quad(p, t, r, r, { col: (k + i) % 2 ? SAF : COB, w: [0, 0.5, 0, 0] }); }
    }
    if (i % 3 === 0 && n > 5) { const ft = roof ? 8.6 : 5, m = P(sm, back, top + ft); beam(oak, P(sm, back, top + (roof ? 4.6 : 1)), m, 0.12); flag(cloth, m, team ? SAF : COB); }
  }

  // ---------- Quatre tours de guet ----------
  const socks = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    let best = 0, bd = 1e9; for (let s = 0; s < PER; s += 0.5) { const [x, z] = rim(s); if (Math.sign(x) !== sx || Math.sign(z) !== sz) continue; const d = Math.abs(Math.abs(z) - 66); if (Math.abs(x) > 26 && d < bd) { bd = d; best = s; } }
    const [x, z, nx, nz] = rim(best, D0 + 7.2), face = Math.atan2(-nx, -nz); TOWERS.push([x, z]);
    const gs = [wood, oak, stone, copper, cloth, metal]; gs.forEach((g) => g.at(x, 0, z, face));
    octa(stone, 4.5, 4.2, -0.5, 0.7); octa(stone, 3.9, 3.6, 0.7, 5.2); octa(stone, 4.05, 4.05, 5.2, 5.7, { c: [1.15, 1.12, 1.06] }); octa(stone, 0.01, 4.05, 5.72, 5.7);
    stone.box(0, 1.6, 3.62, 1.5, 3, 0.5, { c: [0.12, 0.1, 0.09] });
    const G = 19.4, V = (r, i, y) => { const a = Math.PI / 8 + i * Math.PI / 4; return [Math.cos(a) * r, y, Math.sin(a) * r]; }, lv = [5.7, 10.1, 14.6, G - 0.3], rr = (y) => 3.0 - (y - 5.7) * 0.045;
    for (let i = 0; i < 8; i++) {
      oak.beam(V(rr(5.7), i, 5.6), V(rr(G), i, G), 0.36);
      for (let k = 0; k < 3; k++) { const a = lv[k], b = lv[k + 1]; oak.beam(V(rr(a), i, a + 0.15), V(rr(b), i + 1, b), 0.2); oak.beam(V(rr(a), i + 1, a + 0.15), V(rr(b), i, b), 0.2); oak.beam(V(rr(b), i, b), V(rr(b), i + 1, b), 0.26); }
      oak.beam(V(rr(G) - 0.1, i, G - 1.6), V(4.7, i, G - 0.1), 0.22);             // consoles du balcon
      oak.beam(V(4.75, i, G), V(4.75, i, G + 3.4), 0.24); oak.beam(V(4.75, i, G + 1.05), V(4.75, i + 1, G + 1.05), 0.16); oak.beam(V(4.75, i, G + 0.55), V(4.75, i + 1, G + 0.55), 0.08); oak.beam(V(4.75, i, G + 3.3), V(4.75, i + 1, G + 3.3), 0.26);
      const a = V(4.92, i + 0.12, 0), b = V(4.92, i + 0.88, 0); cloth.quad([b[0], G - 0.75, b[2]], [a[0], G - 0.75, a[2]], [a[0], G + 1.0, a[2]], [b[0], G + 1.0, b[2]], { col: i % 2 ? SAF : COB, w: [0.35, 0.35, 0, 0] }); cloth.quad([a[0], G - 0.75, a[2]], [b[0], G - 0.75, b[2]], [b[0], G + 1.0, b[2]], [a[0], G + 1.0, a[2]], { col: i % 2 ? SAF : COB, k: [0.6, 0.6, 0.6, 0.6], w: [-0.35, -0.35, 0, 0] });
      const f = V(4.1, i + 0.5, 0); fans.push([x + f[0] * Math.cos(face) + f[2] * Math.sin(face), G + 0.08, z - f[0] * Math.sin(face) + f[2] * Math.cos(face), Math.atan2(f[0] * Math.cos(face) + f[2] * Math.sin(face), -f[0] * Math.sin(face) + f[2] * Math.cos(face)), sz > 0 ? 0 : 1]);
    }
    octa(wood, 5.0, 5.0, G - 0.22, G + 0.02); octa(wood, 0.01, 5.0, G + 0.03, G + 0.02); octa(wood, 5.0, 0.01, G - 0.22, G - 0.22, { c: [0.4, 0.38, 0.36] });
    // escalier extérieur qui s'enroule jusqu'à la galerie
    const ns = 74; let l = null; for (let i = 0; i < ns; i++) { const t = i / (ns - 1), a = 1.2 + t * Math.PI * 2 * 1.9, y = 0.2 + t * (G - 0.3), r = y < 6 ? 5.0 : 4.15; wood.at(Math.cos(a) * r, y, Math.sin(a) * r, -a).box(0, 0, 0, 1.25, 0.1, 0.52, { c: [1.3, 1.2, 1.1] }).pop(); const p = [Math.cos(a) * (r + 0.62), y + 1, Math.sin(a) * (r + 0.62)]; if (i % 3 === 0) { oak.beam([p[0], y - 0.25, p[2]], p, 0.09); if (l) { oak.beam(l, p, 0.09); oak.beam([l[0], l[1] - 1.2, l[2]], [p[0], p[1] - 1.2, p[2]], 0.12, 0.24); } l = p; } }
    // toit de cuivre patiné débordant
    // toit de toile peinte, tendu sur huit arêtes, bordé d'un lambrequin
    const tc = sz > 0 ? (sx > 0 ? CREAM : COB) : sx > 0 ? SAF : col('#7d2f25'), prof = [[6.2, 3.1], [5.1, 3.75], [4.0, 4.65], [3.0, 5.8], [2.1, 7.1], [1.3, 8.4], [0.7, 9.4], [0.2, 10]]; cloth.rm = [0.85, 0];
    for (let i = 0; i < 8; i++) { for (let j = 0; j < 7; j++) for (let m = 0; m < 4; m++) { const q = (r, y, t) => { const a = V(r, i, G + y), b = V(r, i + 1, G + y), sag = 0.32 * Math.sin(t * Math.PI) * Math.sin((r / 6.2) * Math.PI) * 0.6; return [a[0] + (b[0] - a[0]) * t, a[1] - sag, a[2] + (b[2] - a[2]) * t]; }, [r0, y0] = prof[j], [r1, y1] = prof[j + 1], e = m === 0 || m === 3 ? 0.86 : 1.04; cloth.quad(q(r0, y0, (m + 1) / 4), q(r0, y0, m / 4), q(r1, y1, m / 4), q(r1, y1, (m + 1) / 4), { col: tc.map((x) => x * e), w: [0, 0, 0, 0], u0: m * 0.7, v0: y0 }); }
      oak.beam(V(6.15, i, G + 3.12), V(4.0, i, G + 4.72), 0.09); oak.beam(V(4.0, i, G + 4.72), V(2.1, i, G + 7.16), 0.08); oak.beam(V(2.1, i, G + 7.16), V(0.3, i, G + 9.9), 0.07);
      for (let m = 0; m < 5; m++) { const a = V(6.24, i + m / 5, G + 3.14), b = V(6.24, i + (m + 1) / 5, G + 3.14), c = V(6.24, i + (m + 0.5) / 5, G + 2.2), al = V(6.24, i + m / 5, G + 2.62), bl = V(6.24, i + (m + 1) / 5, G + 2.62); cloth.quad(b, a, al, bl, { col: m % 2 ? CREAM : tc, w: [0, 0, 0.12, 0.12] }); cloth.quad(bl, al, c, c, { col: m % 2 ? CREAM : tc, w: [0.12, 0.12, 0.2, 0.2] }); } }
    hang(cloth, -1.25, 4.62, G - 0.9, 2.5, 9.5, sz > 0 ? COB : SAF); octa(wood, 6.2, 3, G + 3.02, G + 3.3, { c: [0.5, 0.48, 0.46] }); wood.lathe([[0.01, G + 3.3], [6.2, G + 3.0]], 8, { facet: true, a0: Math.PI / 8, c: [0.42, 0.4, 0.38] });
    metal.ball(0, G + 10.1, 0, 0.42, 0.42, 0.42, 10, 6); metal.cyl([0, G + 9.6, 0], [0, G + 14.2, 0], 0.09, 0.06, 6); socks.push([x, G + 13.9, z]); gs.forEach((g) => g.pop());
  }

  // ---------- Tour d'entrée (ouest) ----------
  { const K = 1.2, x = -F.A - D0 - 6.6 * K, gs = [wood, oak, stone, copper, cloth, metal]; gs.forEach((g) => g.at(x, 0, 0, Math.PI / 2).push(new THREE.Matrix4().makeScale(K, K, K))); // face +z local -> +x monde (terrain)
    const W = 13, D = 10.5, H = 10.5, aw = 3.1, ah = 3.9, N = 14, cy = 4.2;
    for (const s of [-1, 1]) { stone.box(s * (W / 2 + aw) / 2, cy / 2, 0, W / 2 - aw, cy, D, { shade: 0.8 }); stone.box(s * (W / 2 - 0.2), 2.4, 0, 1.6, 4.8, D + 1.2, { shade: 0.75 }); }
    for (let i = 0; i < N; i++) { const a = Math.PI * i / N, b = Math.PI * (i + 1) / N, A = [Math.cos(a) * aw, cy + Math.sin(a) * ah], B = [Math.cos(b) * aw, cy + Math.sin(b) * ah], out = (t) => { const c = Math.cos(t), s = Math.sin(t), k = Math.min(W / 2 / Math.abs(c || 1e-6), (H - cy) / (s || 1e-6)); return [c * k, cy + s * k]; }, O = out(a), Q = out(b);
      for (const s of [1, -1]) { const zf = s * D / 2, q4 = [[A[0], A[1], zf], [O[0], O[1], zf], [Q[0], Q[1], zf], [B[0], B[1], zf]]; if (s < 0) q4.reverse(); stone.quad(...q4); if (Math.abs(O[1] - H) > 1e-3 !== Math.abs(Q[1] - H) > 1e-3) { const cX = Math.sign(O[0] + Q[0]) * W / 2, t = [[O[0], O[1], zf], [cX, H, zf], [Q[0], Q[1], zf]]; if (s < 0) t.reverse(); stone.quad(t[0], t[1], t[2], t[2]); }
        const r = 1.16, z2 = zf + s * 0.22, v = [[A[0], A[1], z2], [A[0] * r, cy + (A[1] - cy) * r, z2], [B[0] * r, cy + (B[1] - cy) * r, z2], [B[0], B[1], z2]]; if (s < 0) v.reverse(); stone.quad(...v, { col: i % 2 ? [1.3, 1.25, 1.15] : [1.05, 1, 0.94] }); }
      stone.quad([A[0], A[1], -D / 2 - 0.2], [A[0], A[1], D / 2 + 0.2], [B[0], B[1], D / 2 + 0.2], [B[0], B[1], -D / 2 - 0.2], { col: [0.62, 0.58, 0.54] }); }
    for (const s of [-1, 1]) stone.quad(...(s > 0 ? [[W / 2, cy, D / 2], [W / 2, cy, -D / 2], [W / 2, H, -D / 2], [W / 2, H, D / 2]] : [[-W / 2, cy, -D / 2], [-W / 2, cy, D / 2], [-W / 2, H, D / 2], [-W / 2, H, -D / 2]]));
    stone.box(0, H + 0.2, 0, W + 0.9, 0.5, D + 0.9, { c: [1.2, 1.16, 1.08] });
    // cabine des commentateurs, grandes fenêtres vers le terrain
    const y0 = H + 0.45, h = 4.4; wood.box(0, y0 + 0.1, 0, W - 0.6, 0.2, D - 0.4); for (const sx of [-1, 1]) for (const sz of [-1, 1]) oak.beam([sx * 5.9, y0, sz * 4.8], [sx * 5.9, y0 + h + 9, sz * 4.8], 0.5);
    for (const u of [-2, 2]) oak.beam([u, y0, 4.8], [u, y0 + h, 4.8], 0.3); wood.box(0, y0 + 0.6, 4.75, 11.6, 1.1, 0.22, { c: [1.2, 1.1, 1] }); oak.box(0, y0 + 1.2, 4.95, 12, 0.14, 0.6); wood.box(0, y0 + h - 0.35, 4.75, 11.6, 0.8, 0.22, { c: [1.2, 1.1, 1] });
    wood.box(0, y0 + h / 2, -4.7, 11.6, h, 0.2, { c: [1.3, 1.05, 0.8] }); for (const s of [-1, 1]) { wood.box(s * 5.8, y0 + 0.6, 0, 0.2, 1.2, 9.2); wood.box(s * 5.8, y0 + h - 0.3, 0, 0.2, 0.8, 9.2); oak.beam([s * 5.8, y0, 0], [s * 5.8, y0 + h, 0], 0.3); }
    oak.box(0, y0 + 0.95, 3.6, 8.5, 0.12, 1.3, { c: [1.4, 1.3, 1.1] }); for (const u of [-2.4, 0, 2.4]) { fans.push([x + 2.7 * K, (y0 + 0.2) * K, -u * K, Math.PI / 2, 2]); metal.cyl([u, y0 + 1, 4], [u, y0 + 1.5, 3.7], 0.05, 0.09, 6); }
    metal.rm = [0.6, 0]; metal.color = col('#ffcf87'); for (const u of [-3, 3]) metal.ball(u, y0 + 3.2, 1, 0.28); metal.rm = [0.35, 0.9]; metal.color = col('#c79a4b');
    wood.box(0, y0 + h + 0.1, 0, W + 0.2, 0.3, D + 0.2); const y1 = y0 + h + 0.2;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, w = k % 2 ? 4.8 : 5.9, d = k % 2 ? 5.9 : 4.8; for (const g of [oak, wood, cloth]) g.at(0, 0, 0, a); wood.box(0, y1 + 1.7, d - 0.25, w * 2, 3.4, 0.2, { c: [1.05, 0.95, 0.85] }); oak.beam([-w, y1 + 3.4, d], [w, y1 + 3.4, d], 0.34); oak.beam([-w, y1 + 0.2, d], [w, y1 + 3.3, d], 0.2); oak.beam([w, y1 + 0.2, d], [-w, y1 + 3.3, d], 0.2); for (let i = 0; i < 5; i++) oak.beam([-w + i * w / 2, y1 + 3.4, d], [-w + i * w / 2, y1 + 5.4, d], 0.22); oak.beam([-w, y1 + 4.4, d], [w, y1 + 4.4, d], 0.14); for (const u of [-1, 1]) cloth.quad([u * w * 0.5 - 1.1, y1 - 3.2 + (k % 2 ? 0 : 4), d + 0.4], [u * w * 0.5 + 1.1, y1 - 3.2 + (k % 2 ? 0 : 4), d + 0.4], [u * w * 0.5 + 1.1, y1 + 3.3, d + 0.24], [u * w * 0.5 - 1.1, y1 + 3.3, d + 0.24], { col: u > 0 ? SAF : COB, w: [0.6, 0.6, 0, 0] }); for (const g of [oak, wood, cloth]) g.pop(); }
    copper.at(0, 0, 0, Math.PI / 4).lathe([[9.9, y1 + 5.2], [9.7, y1 + 5.4], [6, y1 + 7.6], [3, y1 + 11], [0.4, y1 + 15]], 4, { facet: true, a0: 0, sx: 1, sz: 1 }).pop(); wood.at(0, 0, 0, Math.PI / 4).lathe([[0.01, y1 + 5.6], [9.7, y1 + 5.2]], 4, { facet: true, c: [0.42, 0.4, 0.38] }).pop(); metal.ball(0, y1 + 15.4, 0, 0.5); metal.cyl([0, y1 + 15, 0], [0, y1 + 20, 0], 0.1, 0.06, 6); flag(cloth, [0, y1 + 20, 0], CREAM, 1.8); gs.forEach((g) => g.pop().pop());
    for (const [px, pz, a] of [[-58, 1, 1.5], [-60, -1.2, 1.7], [-64, 0.4, -1.5], [-53, 1.4, 1.4], [-49.5, -1.3, 1.6], [-71, 1.2, 1.4], [-77, -0.6, -1.6], [-84, 0.8, 1.5], [-92, 1.2, 1.3]]) fans.push([px - 14, 0.02, pz + pathZ(px - 14), a, 2]);
  }

  // ---------- Tour du score (est) ----------
  const KS = 1.25, SX = F.A + D0 + 6.2 * KS, panels = []; let bell;
  { const gs = [wood, oak, stone, copper, cloth, metal]; gs.forEach((g) => g.at(SX, 0, 0, -Math.PI / 2).push(new THREE.Matrix4().makeScale(KS, KS, KS))); const W = 9.4, D = 6.6; // face +z local -> -x monde
    stone.box(0, 3, 0, W + 1.4, 6, D + 1.4, { shade: 0.75 }); stone.box(0, 6.1, 0, W + 2, 0.5, D + 2, { c: [1.2, 1.16, 1.08] }); stone.box(0, 9, 0, W - 0.4, 6, D - 0.4); stone.box(0, 1.6, (D + 1.4) / 2, 1.7, 3.2, 0.2, { c: [0.12, 0.1, 0.09] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) oak.beam([sx * W / 2, 6, sz * D / 2], [sx * W / 2, 35, sz * D / 2], 0.6);
    wood.box(0, 20.5, 0, W - 0.5, 17.4, D - 0.5, { c: [0.8, 0.75, 0.7] });
    for (const y of [12, 20.4, 28.9]) { oak.box(0, y, 0, W + 0.9, 0.5, D + 0.9); } for (const s of [-1, 1]) for (const y of [12.2, 20.6]) { oak.beam([s * W / 2, y, -D / 2], [s * W / 2, y + 8, D / 2], 0.24); oak.beam([s * W / 2, y, D / 2], [s * W / 2, y + 8, -D / 2], 0.24); }
    for (const [i, y] of [[0, 24.7], [1, 16.3]]) { cloth.box(0, y, D / 2 + 0.12, W - 0.1, 7.9, 0.12, { c: i ? SAF : COB }); oak.box(0, y, D / 2 + 0.2, W - 1.1, 7.0, 0.1, { c: [0.3, 0.28, 0.26] }); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, w = k % 2 ? D / 2 : W / 2, d = k % 2 ? W / 2 : D / 2; oak.at(0, 0, 0, a); oak.beam([-w, 30.4, d], [w, 30.4, d], 0.18); oak.beam([-w, 34.8, d], [w, 34.8, d], 0.4); oak.beam([-w, 33, d], [-w + 1.8, 34.8, d], 0.2); oak.beam([w, 33, d], [w - 1.8, 34.8, d], 0.2); oak.pop(); }
    oak.beam([-W / 2, 34.4, 0], [W / 2, 34.4, 0], 0.4); copper.push(new THREE.Matrix4().makeScale(1.12, 1, 0.86)).at(0, 0, 0, Math.PI / 4).lathe([[7.6, 34.9], [7.4, 35.1], [4.2, 37.4], [1.9, 41], [0.25, 46.5]], 4, { facet: true }).pop().pop(); wood.at(0, 0, 0, Math.PI / 4).lathe([[0.01, 35.2], [6.2, 34.95]], 4, { facet: true, c: [0.42, 0.4, 0.38] }).pop(); metal.ball(0, 46.8, 0, 0.45); metal.cyl([0, 46.4, 0], [0, 50, 0], 0.09, 0.05, 6); gs.forEach((g) => g.pop().pop());
    const bg = new Geo(); bg.rm = [0.3, 0.95]; bg.color = col('#d59a3c'); bg.lathe([[1.42, -2.5], [1.5, -2.4], [1.22, -1.9], [0.98, -1.1], [0.82, -0.5], [0.45, -0.15], [0.01, -0.05]], 20); bg.lathe([[0.01, -0.4], [0.75, -0.6], [0.9, -1.2], [1.3, -2.4]].reverse().map(([r, y]) => [r, y]), 16, { c: col('#5a3a16') }); bg.ball(0, -2.3, 0, 0.26); bg.cyl([0, -2.3, 0], [0, -0.3, 0], 0.05, 0.05, 6);
    bell = new THREE.Mesh(bg.build(), pbr(null, { vertexRM: true, side: THREE.DoubleSide })); bell.position.set(SX, 34.1 * KS, 0); bell.scale.setScalar(KS); bell.castShadow = true; scene.add(bell);
    for (const [i, y] of [[0, 24.7], [1, 16.3]]) panels.push(flapPanel(scene, i, SX - (D / 2 + 0.42) * KS, y * KS, KS));
  }

  // ---------- Buts ----------
  const nets = [];
  for (const s of [-1, 1]) { const z = s * F.GOAL_Z, c = s < 0 ? SAF : COB, W = F.GOAL_W + 0.25, lo = F.GOAL_LO - 0.25, hi = F.GOAL_HI + 0.25; metal.rm = [0.45, 0.1]; metal.color = CREAM;
    for (const x of [-W, W]) { metal.cyl([x, lo, z], [x, hi, z], 0.27, 0.27, 12); for (let k = 0; k < 8; k++) metal.cyl([x, lo + 1 + k * 2, z], [x, lo + 1.7 + k * 2, z], 0.3, 0.3, 12, { c }); oak.beam([x * 1.05, 0, z + s * 0.5], [x * 1.05, hi + 1.6, z + s * 0.5], 0.4); oak.beam([x * 1.05, hi - 4, z + s * 0.5], [x * 1.05, 0, z + s * 6], 0.24); metal.rm = [0.3, 0.9]; metal.ball(x * 1.05, hi + 1.9, z + s * 0.5, 0.34, 0.34, 0.34, 10, 6, { c: col('#d9a441') }); metal.rm = [0.45, 0.1]; }
    for (const y of [lo, hi]) metal.cyl([-W, y, z], [W, y, z], 0.27, 0.27, 12); oak.beam([-W * 1.05, hi + 1, z + s * 0.5], [W * 1.05, hi + 1, z + s * 0.5], 0.26); oak.beam([-W * 1.05, 2.2, z + s * 0.5], [W * 1.05, 2.2, z + s * 0.5], 0.26);
    for (const x of [-W * 1.05, W * 1.05]) blobs.push([x, z + s * 0.5, 1.9, 0.85], [x, z + s * 6, 1.4, 0.7]);
    nets.push(net(scene, s)); }
  metal.rm = [0.35, 0.9];

  // ---------- Occlusion précalculée, secteurs et matières ----------
  const occ = new Occlusion([wood, oak, stone, copper]); for (const [x, z] of TOWERS) blobs.push([x, z, 7.5, 0.45]); GAO.value = occ.ground(blobs);
  const mats = { wood: pbr(tex.plank, { baked: true, weather: 'wood' }), oak: pbr(tex.oak, { baked: true, weather: 'wood', key: 'o' }), stone: pbr(tex.stone, { baked: true, weather: 'stone', normalScale: new THREE.Vector2(1.3, 1.3) }), copper: pbr(tex.copper, { baked: true, weather: 'roof', side: THREE.DoubleSide }), metal: pbr(null, { baked: true, vertexRM: true }), cloth: pbr(tex.cloth, { baked: true, side: THREE.DoubleSide, normalScale: new THREE.Vector2(1.5, 1.5), key: 'wind', ...WIND }) };
  let tris = 0; for (const [n, g] of Object.entries({ wood, oak, stone, copper, cloth, metal })) { tris += g.tris; for (const b of bakedChunks(g, occ, n === 'wood' || n === 'oak' || n === 'stone')) { const m = new THREE.Mesh(b, mats[n]); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); } g.p = g.n = g.u = g.c = g.m = null; }

  const windsocks = socks.map((p) => sock(scene, p, tex)), crowd = buildCrowd(renderer, scene, seats, fans, q, TEAM, occ);
  let swing = 0;
  return { tris, nets, panels, crowd,
    setScore(a, b, animate = true) { panels[0].set(a, animate); panels[1].set(b, animate); if (animate) swing = 1; },
    ripple(side, x, y) { const u = nets[side].material.uniforms; u.hit.value.set(x, y, 1); },
    update(dt) { const t = T.value; swing = Math.max(0, swing - dt / 6); bell.rotation.z = Math.sin(t * 4.4) * 0.62 * swing; panels.forEach((p) => p.update(dt)); nets.forEach((n) => { n.material.uniforms.hit.value.z *= Math.exp(-dt * 1.6); }); windsocks.forEach((s) => s(t)); crowd.update(dt); } };
}

// tissus qui ondulent, pilotés par le canal rm
export const WIND = { patch: (s) => { s.uniforms.uT = T; s.vertexShader = 'attribute vec2 rm; uniform float uT;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
    vec3 cw; { float w=rm.y*(step(rm.y,.5)*.75+.25), ph=(position.x+position.z)*1.25+position.y*.6, gu=.45+.9*texture2D(hvNoise,position.xz*.01-uT*vec2(.05,.03)).b, a=(abs(rm.y)<.58?.24:.42)*w*gu; vec3 t=normalize(vec3(-normal.z,0.,normal.x)+1e-4); float k=dot(t.xz,vec2(1.25));
      float p1=uT*3.4-ph, p2=uT*6.1-ph*2.3+position.y*1.7; cw=normal*a*(sin(p1)+.38*sin(p2)+(abs(rm.y)<.58?1.45:.2)); objectNormal=normalize(objectNormal+t*a*k*(cos(p1)+.87*cos(p2))); }`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=cw;'); } };

// longue bannière à pointe, liseré doré, face à +z
export function hang(g, x, z, y, w, h, c) {
  const n = 9, b = 0.2, row = (t) => y - h * 0.86 * t; for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, W = [0.45 * t1, 0.45 * t1, 0.45 * t0, 0.45 * t0]; for (const [a, d, k] of [[0, b, GOLD], [b, w / 2, c], [w / 2, w - b, c], [w - b, w, GOLD]]) g.quad([x + a, row(t1), z], [x + d, row(t1), z], [x + d, row(t0), z], [x + a, row(t0), z], { col: k, w: W, u0: a, v0: t0 * h }); }
  const m = [x + w / 2, y - h, z], e = row(1), q = [0.45, 0.45, 0.45, 0.45]; g.quad([x + b, e, z], m, [x + w - b, e, z], [x + b, e, z], { col: c, w: q }); g.quad([x, e, z], [m[0], m[1] - 0.25, z], m, [x + b, e, z], { col: GOLD, w: q }); g.quad(m, [m[0], m[1] - 0.25, z], [x + w, e, z], [x + w - b, e, z], { col: GOLD, w: q });
}

export function flag(g, p, c, k = 1) { const n = 7, w = 0.62 * k, h = 1.15 * k; for (let i = 0; i < n; i++) { const f = (j) => [p[0] + j * w * 0.57, p[1] - 0.1 - j * 0.06, p[2] + j * w * 0.39 + Math.sin(j * 1.4) * 0.12], a = f(i), b = f(i + 1), t0 = h * (1 - i / n * 0.7), t1 = h * (1 - (i + 1) / n * 0.7); g.quad([a[0], a[1] - t0, a[2]], [b[0], b[1] - t1, b[2]], b, a, { col: c, w: [i / n, (i + 1) / n, (i + 1) / n, i / n], u0: i * w }); } }

function sock(scene, p, tex) {       // manche à air articulée, tendue par le vent
  const g = new Geo(); for (let i = 0; i < 6; i++) g.cyl([i * 0.95, 0, 0], [(i + 1) * 0.95, 0, 0], 0.62 - i * 0.07, 0.55 - i * 0.07, 10, { caps: false, c: i % 2 ? CREAM : SAF });
  const m = new THREE.Mesh(g.build(), pbr(tex.cloth, { side: THREE.DoubleSide, key: 'sock', patch: (s) => { s.uniforms.uT = T; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat sx=position.x; transformed.y+=sin(uT*3.6-sx*1.1)*.09*sx-.028*sx*sx; transformed.z+=sin(uT*2.7-sx*.9)*.12*sx;'); } }));
  m.position.set(...p); m.castShadow = true; scene.add(m); return (t) => { m.rotation.y = -0.6 + Math.sin(t * 0.23 + p[0]) * 0.14; };
}

export function net(scene, s) {             // filet : cordage dessiné par le shader, gonflé par l'impact
  const W = F.GOAL_W, L = F.GOAL_LO, H = F.GOAL_HI, D = F.NET, pos = [], uv = [], idx = [], quad = (o, a, b, la, lb, na, nb) => { const k = pos.length / 3; for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) { pos.push(o[0] + a[0] * i / na + b[0] * j / nb, o[1] + a[1] * i / na + b[1] * j / nb, o[2] + a[2] * i / na + b[2] * j / nb); uv.push(la * i / na, lb * j / nb); } for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const q = k + j * (na + 1) + i; idx.push(q, q + 1, q + na + 1, q + 1, q + na + 2, q + na + 1); } };
  const z = s * F.GOAL_Z, d = s * D; quad([-W, L, z + d], [W * 2, 0, 0], [0, H - L, 0], 12, 16, 16, 20); quad([-W, L, z], [0, 0, d], [0, H - L, 0], 3.2, 16, 2, 6); quad([W, L, z], [0, 0, d], [0, H - L, 0], 3.2, 16, 2, 6); quad([-W, H, z], [W * 2, 0, 0], [0, 0, d], 12, 3.2, 6, 2); quad([-W, L, z], [W * 2, 0, 0], [0, 0, d], 12, 3.2, 6, 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { hit: { value: new THREE.Vector3() }, uT: T, op: { value: 1 } },
    vertexShader: `uniform vec3 hit; uniform float uT; varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; float b=step(${(F.GOAL_Z + 0.1).toFixed(1)},abs(p.z)); float d=distance(p.xy,hit.xy); p.z+=${s.toFixed(1)}*b*(hit.z*(2.2*exp(-d*d*.06)+.5*sin(d*1.6-uT*13.)*exp(-d*.2))+.06*sin(uT*1.6+p.x+p.y)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform float op; varying vec2 vUv; void main(){ vec2 q=vUv/.5; vec2 w=fwidth(q); vec2 f=abs(fract(q-.5)-.5); vec2 l=1.-smoothstep(vec2(.035),vec2(.035)+w*1.2,f); l=mix(l,vec2(.13),clamp(w*1.4-.25,0.,1.)); float a=max(l.x,l.y); gl_FragColor=vec4(vec3(.96,.9,.78),a*.62*op); }` }));
  m.renderOrder = 2; scene.add(m); return m;
}

// ---------- Panneaux du score : volets qui pivotent en cascade ----------
export function flapPanel(scene, team, x, y, k = 1) {
  const N = 14, W = 7.9, H = 6.7, paint = (n) => { const c = document.createElement('canvas'); c.width = 512; c.height = 434; const g = c.getContext('2d'); g.fillStyle = '#15181c'; g.fillRect(0, 0, 512, 434); for (let i = 0; i < N; i++) { const k = 434 / N, l = g.createLinearGradient(0, i * k, 0, (i + 1) * k); l.addColorStop(0, 'rgba(255,255,255,.12)'); l.addColorStop(0.2, 'rgba(255,255,255,.03)'); l.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = l; g.fillRect(0, i * k, 512, k); } g.fillStyle = TEAM[team].hex; g.fillRect(0, 0, 512, 434 / N * 1); g.fillRect(0, 434 - 434 / N, 512, 434 / N); g.fillStyle = '#fbf7ea'; g.font = '800 400px "Barlow Condensed","Arial Narrow",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 256, 232, 480); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const p = [], u = [], c = [], sd = []; for (let i = 0; i < N; i++) { const h = H / N, y0 = H / 2 - (i + 1) * h, y1 = y0 + h * 0.96, cy = y0 + h / 2; for (const b of [0, 1]) for (const [a, e] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const px = (a - 0.5) * W, py = e ? y1 : y0; p.push(px, b ? 2 * cy - py : py, b ? -0.03 : 0.03); u.push(a, 1 - (i + 1 - e) / N); c.push(cy, i / N); sd.push(b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('ci', new THREE.Float32BufferAttribute(c, 2)); g.setAttribute('sd', new THREE.Float32BufferAttribute(sd, 1));
  const U = { A: { value: paint(0) }, B: { value: null }, k: { value: 0 } }; U.B.value = U.A.value;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: `attribute vec2 ci; attribute float sd; uniform float k; varying vec2 vUv; varying float vS,vL; void main(){ vUv=uv; vS=sd; float a=3.14159265*smoothstep(0.,1.,clamp(k*1.9-ci.y*.9,0.,1.)); vec3 p=position; float y=p.y-ci.x; p.y=ci.x+y*cos(a)-p.z*sin(a); p.z=y*sin(a)+p.z*cos(a); vL=.55+.45*abs(cos(a)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`, fragmentShader: `uniform sampler2D A,B; varying vec2 vUv; varying float vS,vL; void main(){ vec3 c=(vS>.5?texture2D(B,vUv):texture2D(A,vUv)).rgb; gl_FragColor=vec4(c*1.35*vL,1.); }` }));
  m.position.set(x, y, 0); m.rotation.y = -Math.PI / 2; m.scale.setScalar(k); scene.add(m); let cur = 0, run = false;
  return { update(dt) { if (!run) return; U.k.value = Math.min(1, U.k.value + dt / 1.5); if (U.k.value >= 1) { if (U.A.value !== U.B.value) U.A.value.dispose(); U.A.value = U.B.value; U.k.value = 0; run = false; } },
    set(n, anim) { if (n === cur && !run) return; cur = n; const t = paint(n); if (run && U.A.value !== U.B.value) U.A.value.dispose(); if (run) U.A.value = U.B.value; if (anim) { U.B.value = t; U.k.value = 0; run = true; } else { U.A.value = U.B.value = t; U.k.value = 0; run = false; } } };
}
