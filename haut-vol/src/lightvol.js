// Éclairage global précalculé : chaque lampe lance ses rayons dans une grille du stade, les murs les arrêtent,
// puis les surfaces éclairées renvoient à leur tour un peu de lumière teintée (un rebond). Le résultat tient dans deux
// textures 3D (couleur, direction dominante) que toutes les matières relisent : décor, public, voltigeurs.
import * as THREE from 'three';
import { AO_SIZE } from './bake.js';

const C = 2, [SX, SZ] = AO_SIZE, SY = 64, NX = SX / C, NY = SY / C, NZ = SZ / C;
const none = () => { const t = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t; };
export const LV = { hvLA: { value: none() }, hvLD: { value: none() }, hvSP: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 90, 0)) }, hvSD: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, -1, 0)) }, hvSC: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) } };

export const LIGHT_GLSL = `
#ifndef HV_GI
#define HV_GI
precision highp sampler3D;
uniform sampler3D hvLA,hvLD; uniform vec3 hvSP[4],hvSD[4],hvSC[4];
vec3 giUV(vec3 w){ return vec3(w.x/${SX}.+.5,w.y/${SY}.,w.z/${SZ}.+.5); }
vec3 spots(vec3 w,vec3 n){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec3 l=hvSP[i]-w; float d=length(l); l/=d; float k=dot(-l,hvSD[i]); c+=hvSC[i]*(smoothstep(.978,.9935,k)+.22*smoothstep(.93,.985,k))*max(dot(n,l)*.85+.15,0.); } return c; }
vec3 gi(vec3 w,vec3 n,out vec3 dir){ vec3 u=giUV(w+n*1.1); dir=n; vec3 b=abs(u-.5); if(max(b.x,max(b.y,b.z))>.5) return vec3(0.); vec4 d=texture(hvLD,u); dir=d.xyz*2.-1.; float f=length(dir); dir/=max(f,1e-3); return texture(hvLA,u).rgb*mix(1.,max(dot(n,dir)*.8+.32,.06)*1.25,f); }
#endif
`;
// à insérer après les lumières de three.js, dans toutes les matières éclairées
export const LIGHT_FRAG = `
{ vec3 gw=cameraPosition-(vViewPosition*mat3(viewMatrix)), gn=inverseTransformDirection(geometryNormal,viewMatrix), gd; vec3 ge=gi(gw,gn,gd), gs=spots(gw,gn); reflectedLight.directDiffuse+=(ge+gs)*material.diffuseColor;
#ifdef STANDARD
  vec3 gv=inverseTransformDirection(geometryViewDir,viewMatrix), gr=reflect(-gv,gn); float gp=1.-material.roughness; reflectedLight.directSpecular+=ge*mix(vec3(.05),material.specularColor,.8)*pow(max(dot(gr,gd),0.),mix(4.,40.,gp*gp))*(.4+2.2*gp);
#endif
}
`;

export function bakeLight(occ, lamps, q) {
  const n = NX * NY * NZ, E = new Float32Array(n * 3), D = new Float32Array(n * 3), vox = occ.vox, VY = 60;
  const solid = (x, y, z) => { const i = Math.floor(x + SX / 2), j = Math.floor(y), k = Math.floor(z + SZ / 2); return i >= 0 && j >= 0 && k >= 0 && i < SX && j < VY && k < SZ && vox[i + j * SX + k * SX * VY] > 0.42; };
  const seen = (ax, ay, az, bx, by, bz, d, skip) => { const s = Math.ceil(d), dx = (bx - ax) / d, dy = (by - ay) / d, dz = (bz - az) / d; for (let t = skip; t < d - 1.6; t += 1) if (solid(ax + dx * t, ay + dy * t, az + dz * t)) return false; return s > 0; };
  // lampe : position, couleur, puissance, portée ; nrm = normale d'une surface qui renvoie la lumière
  const shine = (x, y, z, r, g, b, reach, nrm, out) => {
    const i0 = Math.max(0, Math.floor((x - reach + SX / 2) / C)), i1 = Math.min(NX - 1, Math.floor((x + reach + SX / 2) / C)), j0 = Math.max(0, Math.floor((y - reach) / C)), j1 = Math.min(NY - 1, Math.floor((y + reach) / C)), k0 = Math.max(0, Math.floor((z - reach + SZ / 2) / C)), k1 = Math.min(NZ - 1, Math.floor((z + reach + SZ / 2) / C)), lum = r * 0.3 + g * 0.6 + b * 0.1;
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = (i + 0.5) * C - SX / 2, Y = (j + 0.5) * C, Z = (k + 0.5) * C - SZ / 2, dx = x - X, dy = y - Y, dz = z - Z, d = Math.hypot(dx, dy, dz); if (d >= reach) continue; let w = (1 - (d / reach) ** 2) ** 2 / (d * d + 1.6);
      if (nrm) { const c = -(dx * nrm[0] + dy * nrm[1] + dz * nrm[2]) / (d || 1); if (c <= 0) continue; w *= c; } if (w * lum < 0.0015 || d > 2.4 && !seen(x, y, z, X, Y, Z, d, 1.5)) continue;
      const o = (i + j * NX + k * NX * NY) * 3; out[o] += r * w; out[o + 1] += g * w; out[o + 2] += b * w; const m = lum * w / (d || 1); D[o] += dx * m; D[o + 1] += dy * m; D[o + 2] += dz * m; } };
  for (const [x, y, z, r, g, b, k] of lamps) { const I = 1.7 * k; shine(x, y, z, r * I, g * I, b * I, 9 + 6.5 * Math.sqrt(k), null, E); }
  // rebond : cellules vides, éclairées, posées contre une surface
  const direct = E.slice(), N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; let step = 0; const every = q ? 2 : 5;
  for (let k = 1; k < NZ - 1; k++) for (let j = 0; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) { const o = (i + j * NX + k * NX * NY) * 3, l = direct[o] * 0.3 + direct[o + 1] * 0.6 + direct[o + 2] * 0.1; if (l < 0.22) continue; const x = (i + 0.5) * C - SX / 2, y = (j + 0.5) * C, z = (k + 0.5) * C - SZ / 2; if (solid(x, y, z)) continue;
    for (const v of N6) { if (!(solid(x + v[0] * 2, y + v[1] * 2, z + v[2] * 2) || y + v[1] * 2 < 0)) continue; if (step++ % every) continue; const a = 0.17 * every; shine(x + v[0], Math.max(0.1, y + v[1]), z + v[2], direct[o] * a, direct[o + 1] * a, direct[o + 2] * a, 9, [-v[0], -v[1], -v[2]], E); } }
  const a = new Uint16Array(n * 4), d = new Uint8Array(n * 4), H = THREE.DataUtils.toHalfFloat; for (let i = 0; i < n; i++) { const r = E[i * 3], g = E[i * 3 + 1], b = E[i * 3 + 2], l = r * 0.3 + g * 0.6 + b * 0.1 || 1; a[i * 4] = H(Math.min(9, r)); a[i * 4 + 1] = H(Math.min(9, g)); a[i * 4 + 2] = H(Math.min(9, b)); a[i * 4 + 3] = H(1); for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.max(0, Math.min(255, 127.5 + 127.5 * D[i * 3 + c] / l)); }
  const mk = (arr, type) => { const t = new THREE.Data3DTexture(arr, NX, NY, NZ); t.type = type; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  LV.hvLA.value = mk(a, THREE.HalfFloatType); LV.hvLD.value = mk(d, THREE.UnsignedByteType);
}

// Quatre projecteurs mobiles : faisceaux visibles dans l'air, et vraie tache de lumière sur tout ce qu'ils touchent
export class Beams {
  constructor(scene, heads, T, noise) {
    this.t = heads.map(() => new THREE.Vector3()); this.k = 0; this.team = 0; const L = 1, g = new THREE.CylinderGeometry(0.012, 0.115, L, 28, 10, true); g.translate(0, -L / 2, 0); g.rotateX(-Math.PI / 2);   // axe +z, longueur 1
    this.m = heads.map((h, i) => { LV.hvSP.value[i].set(...h); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: T, hvNoise: noise, c: { value: LV.hvSC.value[i] } },
      vertexShader: 'varying float l; varying vec3 n,e,w; void main(){ l=position.z; vec4 q=modelViewMatrix*vec4(position,1.); w=(modelMatrix*vec4(position,1.)).xyz; n=normalMatrix*vec3(normal.xy,0.); e=q.xyz; gl_Position=projectionMatrix*q; }',
      fragmentShader: 'uniform sampler2D hvNoise; uniform float uT; uniform vec3 c; varying float l; varying vec3 n,e,w; void main(){ float f=abs(dot(normalize(n),normalize(e))); f=f*f*f; float s=texture2D(hvNoise,w.xz*.02+vec2(uT*.01,w.y*.03)).g*.6+texture2D(hvNoise,vec2(w.x+w.y,w.z-w.y)*.045-uT*.012).b*.4; float a=f*(.35+.9*s)*exp(-l*2.1)*smoothstep(1.,.72,l)*smoothstep(1.,5.,-e.z); gl_FragColor=vec4(c*a*.085,1.); }' })); m.position.set(...h); m.frustumCulled = false; m.renderOrder = 4; scene.add(m); return m; });
  }
  party(team) { this.team = team; this.k = 1; }
  update(dt, t) {
    this.k = Math.max(0, this.k - dt / 6); const p = Math.min(1, this.k * 2.5);
    this.m.forEach((m, i) => { const h = LV.hvSP.value[i], sx = Math.sign(h.x), sz = Math.sign(h.z), a = t * (0.16 + p * 0.03) + i * 1.7, b = t * 1.9 + i * 2.1, v = this.t[i]; const x = -sx * 8 + Math.cos(a) * 15, z = sz * 30 + Math.sin(a * 1.3) * 17, X = Math.cos(b) * 34, Z = Math.sin(b * 0.8) * 58; v.x += (x + (X - x) * p - v.x) * Math.min(1, dt * 3 || 1); v.z += (z + (Z - z) * p - v.z) * Math.min(1, dt * 3 || 1); v.y = 0;
      const d = LV.hvSD.value[i].copy(v).sub(h), len = d.length(); d.divideScalar(len); m.lookAt(v); m.scale.set(len * 1.08, len * 1.08, len * 1.08);
      const w = sz > 0 ? [1.5, 1.75, 2.3] : [2.3, 1.8, 1.25], c = this.team ? [4.6, 1.5, 0.3] : [0.5, 1.5, 4.8]; LV.hvSC.value[i].set(...w.map((q, j) => (q + (c[j] - q) * p) * 0.75)); });
  }
}
