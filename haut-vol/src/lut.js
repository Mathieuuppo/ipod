// Étalonnage : AgX puis réglage cinéma, calculés une fois et rangés dans une table 3D (LUT) de 33 points.
// À l'image, il ne reste qu'une seule lecture de texture par pixel.
import * as THREE from 'three';

const mul = (m, [r, g, b]) => [m[0] * r + m[3] * g + m[6] * b, m[1] * r + m[4] * g + m[7] * b, m[2] * r + m[5] * g + m[8] * b];   // matrices rangées par colonnes
const TO2020 = [0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956], FROM2020 = [1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187];
const INSET = [0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859];
const OUTSET = [1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405];
const curve = (x) => { const a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + 0.4298 * a + 0.1191 * x - 0.00232; };
const cl = (x) => Math.min(1, Math.max(0, x)), S = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, L = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

export function agx(c, exposure) {
  let v = mul(INSET, mul(TO2020, c.map((x) => x * exposure))).map((x) => curve(cl((Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.5)));
  return mul(FROM2020, mul(OUTSET, v).map((x) => Math.max(0, x) ** 2.2)).map(cl);
}
export function grade(c, night = 0) {
  let l = L(c); c = c.map((x) => Math.max(0, l + (x - l) * 1.27));                       // AgX désature : on rend la couleur
  c = c.map((x) => Math.max(0, 1.2 * x ** 1.36 - 0.003)); l = L(c);                    // contraste, et pied de courbe posé sur le vrai noir
  const w = S(0.03, 0.5, l), lo = night ? [0.86, 0.96, 1.16] : [0.97, 0.97, 1.06], hi = night ? [1.02, 1.0, 0.99] : [1.06, 0.995, 0.92]; c = c.map((x, i) => x * (lo[i] + (hi[i] - lo[i]) * w));   // ombres froides, lumières chaudes
  return c.map((x) => (x > 0.8 ? 0.8 + 0.2 * (1 - Math.exp(-(x - 0.8) / 0.2)) : x));    // épaule douce
}
export const LUT_GLSL = 'vec3 lut3(vec3 c){ vec3 u=clamp((log2(max(c,vec3(1e-5)))+11.)/16.,0.,1.); return texture(lut,u*(32./33.)+.5/33.).rgb; }';

export function buildLUT(exposure = 1.6, N = 33, night = 0) {
  const d = new Uint8Array(N * N * N * 4), ax = Array.from({ length: N }, (_, i) => (i ? 2 ** (i / (N - 1) * 16 - 11) : 0)); let k = 0;
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { for (const x of grade(agx([ax[r], ax[g], ax[b]], exposure), night)) d[k++] = Math.round(255 * cl(x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)); d[k++] = 255; }
  const t = new THREE.Data3DTexture(d, N, N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
