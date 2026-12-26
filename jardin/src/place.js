// Repère : 1 unité = 1 m, filet en z = 0, sol du court en y = 0.
// La position de l'appareil photo vient des lignes du court visibles sur l'image de référence (403 x 715 px, écart moyen 3 px).
export const CAM = { x: -14.527, y: 6.983, z: 26.517, yaw: 0.5117, pitch: -0.1975, roll: -0.0212, f: 558.5, w: 403, h: 715 };
const { yaw: Y, pitch: P, roll: Q } = CAM, F = [Math.sin(Y) * Math.cos(P), Math.sin(P), -Math.cos(Y) * Math.cos(P)], R0 = [Math.cos(Y), 0, Math.sin(Y)], U0 = [R0[1] * F[2] - R0[2] * F[1], R0[2] * F[0] - R0[0] * F[2], R0[0] * F[1] - R0[1] * F[0]];
const R = R0.map((v, i) => v * Math.cos(Q) + U0[i] * Math.sin(Q)), U = U0.map((v, i) => v * Math.cos(Q) - R0[i] * Math.sin(Q));
export const AXES = { F, R, U };
export const ray = (u, v) => { const a = (u - 201.5) / CAM.f, b = (357.5 - v) / CAM.f; return [0, 1, 2].map((i) => F[i] + R[i] * a + U[i] * b); };
// point vu au pixel (u, v), à d mètres (mesurés le long de l'axe de visée)
export const px = (u, v, d) => { const r = ray(u, v); return [CAM.x + r[0] * d, CAM.y + r[1] * d, CAM.z + r[2] * d]; };
export const hit = (u, v, up = 0) => { const r = ray(u, v); let t = 1.4; for (let i = 0; i < 6000; i++) { const x = CAM.x + r[0] * t, y = CAM.y + r[1] * t, z = CAM.z + r[2] * t; if (z < TERR - 0.25 && y <= H(x, z) + up) return [x, H(x, z), z, t]; t += 0.004 + t * 0.002; } return [0, 0, 0, 0]; };

// point au pixel (u, v), à « off » mètres derrière la clôture de droite
export const behind = (u, v, off) => { const r = ray(u, v); let t = 10; while (t < 90 && CAM.x + r[0] * t < fence(CAM.z + r[2] * t) + off) t += 0.05; return t; };
const S = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const smooth = S;
export const fence = (z) => 6.9 + (z + 18.2) * 0.164;          // clôture de droite
export const foot = (x) => 16.2 + 0.105 * (x + 13);            // pied du massif
export const TERR = 25.55, TOP = 5.2, STAIR = [-22.6, -20.4];
export function H(x, z) {
  let h = 0; if (z > foot(x) - 0.5) h = 3.05 * S(foot(x) - 0.3, foot(x) + 8.2, z); if (z > TERR) h = TOP;
  if (x > STAIR[0] && x < STAIR[1] && z > 15.5 && z <= TERR) h = TOP * Math.min(1, Math.max(0, (z - 15.8) / (TERR - 15.8)));
  const d = x - fence(z) - 2.2; let k = 9 * S(0, 26, d) * (1 - S(10, 24, z) * 0.6); k += 6 * S(26, 58, -z) * S(-14, 12, x); return Math.max(h, Math.min(11, k));
}
export const bump = (x, z) => Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 0.9 - x * 0.4);
// zones où l'on peut marcher
export function walk(x, z) {
  if (z > TERR) return z < 33 && x > -27 && x < 4; if (x > STAIR[0] + 0.2 && x < STAIR[1] - 0.2 && z > 14) return true;
  if (z > foot(x) - 0.35) return false; if (x > fence(z) - 1.75 || z < -19.2 || x < -24) return false;
  if (x < -8.8 && x > -9.3 && z < 5.4) return false; if (Math.abs(z) < 0.25 && Math.abs(x) < 6.6) return false;
  if (Math.hypot((x + 11.8) / 2.9, (z - 4.6) / 4.7) < 1) return false; return true;
}
