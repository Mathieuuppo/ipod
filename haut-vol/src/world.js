// Ciel, plaine, forêt, chemin, ruisseau et pont.
import * as THREE from 'three';
import { Geo, col } from './geo.js';
import { A, SUN, SUN_COLOR, sunGLSL, glv, T } from './arena.js';
import { F } from './sim.js';
import { AO_SIZE } from './bake.js';
import { LV } from './lightvol.js';
import { SH } from './shadows.js';
import { NOISE, NOISE_U, coverageTexture, fullscreen, quadMat, pbr, foliageTexture } from './textures.js';

export { SUN, SUN_COLOR, sunGLSL, T };

// taches de la pelouse, partagées par le sol et les brins : x teinte, y bande de tonte, z zone sèche, w terre usée
export const TURF = `vec4 turf(vec2 p){ vec4 n=texture2D(hvNoise,p/61.), m=texture2D(hvNoise,p/211.+.37); float st=smoothstep(-.3,.3,sin((p.y+(n.b-.5)*1.5+(m.g-.5)*2.4)*.3927)); st=mix(.5,st,.62+.38*smoothstep(.2,.7,m.b));
  float dry=smoothstep(.55,.86,m.b*.55+n.g*.45); float gz=abs(p.y)-${(F.GOAL_Z - 1).toFixed(1)}; float w=exp(-p.x*p.x/46.-gz*gz/13.)+.55*exp(-dot(p,p)/5.)+.32*exp(-p.x*p.x/160.-gz*gz/60.); return vec4(n.g*.55+m.g*.45,st,dry,smoothstep(.34,.82,w*(.5+n.a*.75+n.b*.35))); }`;
export const GAO = { value: null };

const SKY0 = /* glsl */`
vec3 skyBase(vec3 d){ float y=max(d.y,0.), s=max(dot(d,SUN),0.);
  vec3 c=mix(vec3(.98,.47,.25),vec3(.44,.26,.31),smoothstep(0.,.20,y)); c=mix(c,vec3(.15,.17,.31),smoothstep(.12,.85,y));
  c+=vec3(1.,.42,.14)*.36*pow(s,7.)+vec3(1.,.62,.3)*.8*pow(s,30.); if(d.y<0.) c=mix(c,vec3(.17,.14,.06),smoothstep(0.,-.12,d.y)); return c; }
float cloudD(vec2 p){ float b=fb(p/64.,vec2(64),6); float e=fb(p/64.+.37,vec2(256),4); return b*.8+e*.2; }
vec3 sky(vec3 d){ vec3 c=skyBase(d); if(d.y>.012){ vec2 p=d.xz/(d.y+.13)*vec2(.78,1.25)+vec2(20.3,11.7); p.x+=p.y*.35; float cov=.455+.05*smoothstep(.5,1.,d.y); float n=cloudD(p); float a=smoothstep(cov,cov+.16,n);
  if(a>0.){ vec2 l=normalize(SUN.xz)*.085; float sh=0.; for(int i=1;i<=5;i++) sh+=smoothstep(cov,cov+.2,cloudD(p+l*float(i)))*.2; float s=max(dot(d,SUN),0.); float lit=exp(-sh*2.1)*(1.-.35*smoothstep(cov+.1,cov+.3,n));
    vec3 k=mix(vec3(.19,.15,.23),vec3(1.12,.48,.32),lit); k+=vec3(1.,.55,.25)*pow(s,10.)*(1.-a*.7)*1.2; c=mix(c,k,a*smoothstep(.012,.12,d.y)*.96); } } return c; }`;

export function buildSky(renderer, scene, q, SKY = SKY0, body = '', pars = '') {
  const dir = SUN, head = `precision highp float; in vec2 vUv; out vec4 o; const vec3 SUN=${glv(dir)}; ${NOISE} ${SKY}`;
  const W = [2048, 3072, 3072, 6144][q], H = [640, 1024, 1024, 2048][q];
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
  // hémisphère visible : v = sinus de l'élévation, étiré près de l'horizon
  let m = quadMat(`${head} void main(){ float a=vUv.x*6.2831853; float y=vUv.y*vUv.y*1.06-.06; y=min(y,1.); float r=sqrt(max(0.,1.-y*y)); o=vec4(sky(vec3(cos(a)*r,y,sin(a)*r)),1.); }`);
  fullscreen(renderer, rt, m); m.dispose();
  const eq = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false });
  m = quadMat(`${head} void main(){ float a=(vUv.x-.5)*6.2831853, e=(vUv.y-.5)*3.14159265; o=vec4(sky(vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e))),1.); }`);
  fullscreen(renderer, eq, m); m.dispose(); eq.texture.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(eq.texture).texture; pm.dispose();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sky: { value: rt.texture }, uT: T, hvNoise: NOISE_U },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform sampler2D sky,hvNoise; uniform float uT; varying vec3 d; ${pars} void main(){ vec3 n=normalize(d); float u=atan(n.z,n.x)/6.2831853; vec2 g=vec2(u,sqrt(clamp((n.y+.06)/1.06,0.,1.))); vec3 c=textureLod(sky,g,0.).rgb; float s=dot(n,${glv(dir)}); ${body || 'c+=vec3(1.,.70,.42)*(smoothstep(.99935,.9996,s)*38.+pow(max(s,0.),900.)*4.);'} gl_FragColor=vec4(c,1.); }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome); scene.fog = new THREE.FogExp2(new THREE.Color(...A.fog), A.density);
  return dome;
}

// ---------- Relief ----------
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 5, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 9) * 0.17;
export const streamX = (z) => -152 + 13 * Math.sin(z * 0.018) + 5 * Math.sin(z * 0.043 + 1);
export const pathZ = (x) => 24 * Math.sin((x + 76) * 0.0165) * S(0, 60, -(x + 76));
const ell = (x, z) => Math.hypot(x, z * 0.84);
const edge = (x, z) => 212 + (fbm(x * 0.013 + 40, z * 0.013) - 0.5) * 90;
const WATER = -0.85;
export function height(x, z) {
  const e = ell(x, z), sd = Math.abs(x - streamX(z)), hill = S(290, 950, e) * (46 + fbm(x * 0.0032, z * 0.0032 + 7) * 120) * S(12, 170, sd);
  const roll = S(122, 205, e) * (fbm(x * 0.021, z * 0.021) - 0.42) * 7 * S(9, 34, sd) * (1 - 0.8 * Math.exp(-(((z - pathZ(x)) / 14) ** 2)) * (x < 0 ? 1 : 0));
  return hill + roll - 2.3 * Math.exp(-((sd / 5.2) ** 4)) * S(0, 6, 500 - Math.abs(z));
}

const HALF = 512;                  // emprise de la carte du sol (m)
function groundMap(trees, res) {   // R chemin, G sous-bois, B ombres portées des arbres, dessinés une seule fois
  const c = document.createElement('canvas'); c.width = c.height = res; const g = c.getContext('2d'), k = res / (HALF * 2);
  g.fillStyle = '#000'; g.fillRect(0, 0, res, res); g.globalCompositeOperation = 'lighter'; g.setTransform(k, 0, 0, k, res / 2, res / 2);
  const line = (w, a) => { g.strokeStyle = `rgba(255,0,0,${a})`; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); for (let x = -500; x <= -60; x += 4) g.lineTo(x, pathZ(x)); g.stroke(); };
  line(6.5, 0.25); line(5, 0.35); line(3.6, 0.6);
  const ang = Math.atan2(-SUN.z, -SUN.x), len = Math.hypot(SUN.x, SUN.z) / SUN.y;
  const blob = (x, z, rx, ry, rot, r, gg, b, a) => { g.save(); g.translate(x, z); g.rotate(rot); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${r},${gg},${b},${a})`); q.addColorStop(0.55, `rgba(${r},${gg},${b},${a * 0.75})`); q.addColorStop(1, `rgba(${r},${gg},${b},0)`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  for (const t of trees) if (Math.abs(t.x) < HALF && Math.abs(t.z) < HALF) {
    const h = 11 * t.s, o = h * 0.62 * len; blob(t.x + Math.cos(ang) * o, t.z + Math.sin(ang) * o, 6.4 * t.s * 1.35, 4.9 * t.s, ang, 0, 0, 255, 0.85);
    if (!t.solo) blob(t.x, t.z, 10, 10, 0, 0, 255, 0, 0.6); else blob(t.x, t.z, 3.4, 3.4, 0, 0, 90, 120, 0.6);
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; return t;
}

function placeTrees(q) {
  const near = [], far = [], solo = []; let s = 12345; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const step = 8.6;
  for (let ring = 0; ring < 2; ring++) { const st = ring ? 17 : step, lo = ring ? 470 : 0, hi = ring ? (q ? 1050 : 820) : 470;
    for (let x = -hi; x < hi; x += st) for (let z = -hi / 0.84; z < hi / 0.84; z += st) {
      const px = x + R() * st * 0.95, pz = z + R() * st * 0.95, e = ell(px, pz), r = R(), a = R() * 6.28, h = R(), kind = R(), tone = R(); if (e < lo || e >= hi) continue;
      const ed = edge(px, pz); if (e < ed || Math.abs(px - streamX(pz)) < 9 || (px < 0 && Math.abs(pz - pathZ(px)) < 6.5)) continue;
      const deep = e - ed, sc = (0.78 + h * 0.62) * (deep < 14 ? 0.82 : 1) * (ring ? 1.45 : 1);
      const t = { x: px, z: pz, y: height(px, pz) - 0.25, s: sc, a, tone, k: kind < 0.32 + 0.35 * S(0.4, 0.62, fbm(px * 0.008, pz * 0.008)) ? 1 : 0, r }; if (!t.k && (r * 7.3) % 1 < 0.24) { t.k = 2; t.s *= 0.95 + ((r * 31.7) % 1) * 0.3; }
      const introPath = px < 0 && px > -430 && Math.abs(pz - 10) < 42;
      (deep < [22, 40, 40, 74][q] || (introPath && q > 0 && !ring) ? near : far).push(t);
    } }
  for (const [x, z, sc] of [[-118, 62, 1.3], [-104, 74, 1], [-126, -58, 1.45], [-178, 48, 1.2], [118, -70, 1.4], [136, -52, 1.1], [150, 60, 1.35], [106, 96, 1.2], [36, -152, 1.3], [-48, -160, 1.15], [-30, 164, 1.4], [62, 158, 1.1], [170, 8, 1.3], [-182, -18, 1.1], [-88, 128, 1.2]]) solo.push({ x, z, y: height(x, z) - 0.2, s: sc, a: R() * 6, tone: R() * 0.6, k: 0, solo: 1 });
  near.push(...solo); return { near, far, all: [...near, ...far] };
}

// ---------- Arbres ----------
function treeGeo(kind, q = 0) {           // tronc, puis touffes orientées dont les normales suivent le volume du houppier
  const hi = q > 2, wood = new Geo(), leaf = new Geo(); wood.det = hi ? 2.2 : 1; let s = [41, 77, 59][kind]; const R = (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + s / 2147483647 * (b - a); };
  const card = (c, w, h, ry, rx, rz, cy, rad) => {
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(...c), P = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => new THREE.Vector3(x, y, 0).applyMatrix4(e)), uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const i of [0, 1, 2, 0, 2, 3]) { const p = P[i], n = new THREE.Vector3(p.x, (p.y - cy) * 0.9 + rad * 0.25, p.z).normalize(), d = Math.min(1, Math.hypot(p.x, (p.y - cy) * 0.8, p.z) / rad), k = (0.34 + 0.66 * d * d) * (0.72 + 0.28 * Math.min(1, Math.max(0, (p.y - cy) / rad + 0.7))); leaf.vert(p.x, p.y, p.z, n.x, n.y, n.z, ...uv[i], [1, 1, 1], k); }
  };
  if (kind === 2) {              // bouleau élancé, écorce claire
    const B = [2.1, 2.0, 1.85]; wood.cyl([0, 0, 0], [0.1, 6, 0], 0.27, 0.17, 7, { c: B, caps: false, ka: 0.6 }); wood.cyl([0.1, 6, 0], [0, 12, 0.1], 0.17, 0.04, 5, { c: B, caps: false, kb: 0.5 });
    for (let t = 0; t < 11; t++) { const f = t / 10, y = 3.4 + f * 8.6, r = 2.0 * Math.sin(Math.min(1, f * 1.15 + 0.16) * Math.PI) ** 0.7 + 0.45; for (let i = 0; i < (hi ? 13 : 5); i++) { const a = i * (hi ? 2.4 : 1.2566) + t * 0.8 + R(-0.3, 0.3), w = R(0.85, 1.25) * (hi ? 0.74 : 1), rk = hi ? R(0.35, 0.86) : 0.62; card([Math.cos(a) * r * rk, y + R(-0.4, 0.4), Math.sin(a) * r * rk], w, w, a + 1.57 + R(-0.5, 0.5), R(-0.5, 0.7), R(0, 6.28), 7.6, 4.4); } }
  } else if (!kind) {
    wood.cyl([0, 0, 0], [0.15, 2.4, 0], 0.5, 0.33, 7, { caps: false, ka: 0.7 }); wood.cyl([0.15, 2.4, 0], [0, 7.5, 0.2], 0.33, 0.12, 6, { caps: false, kb: 0.4 });
    for (let i = 0; i < 6; i++) { const a = i * 1.05, y = R(2.6, 4.4); wood.cyl([0.1, y, 0], [Math.cos(a) * 3.1, y + R(1.6, 3), Math.sin(a) * 3.1], 0.17, 0.05, 5, { caps: false, kb: 0.4 }); }
    const lobes = [[0, 7.4, 0, 3.3], [2.2, 6.3, 0.8, 2.5], [-2, 6.0, 1.2, 2.6], [0.4, 5.9, -2.3, 2.5], [-1.2, 8.6, -0.8, 2.1], [1.2, 9.0, 0.6, 1.9]];
    if (hi) for (let i = 0; i < 26; i++) { const a = R(0, 6.28), y = R(3, 7.6), l = R(1.4, 3), m = [Math.cos(a) * l * 0.5, y + l * 0.25, Math.sin(a) * l * 0.5]; wood.cyl([0.05, y - 0.5, 0.05], m, 0.075, 0.045, 5, { caps: false, kb: 0.6 }); wood.cyl(m, [Math.cos(a + 0.2) * l, y + l * 0.7, Math.sin(a + 0.2) * l], 0.045, 0.015, 4, { caps: false, ka: 0.6, kb: 0.4 }); } if (hi) for (let i = 0; i < 7; i++) { const a = i * 0.9; wood.cyl([Math.cos(a) * 0.3, 0.5, Math.sin(a) * 0.3], [Math.cos(a) * 1.05, -0.12, Math.sin(a) * 1.05], 0.2, 0.05, 6, { caps: false }); }
    for (const [x, y, z, r] of lobes) for (let i = 0; i < (hi ? 30 : 9); i++) { const u = R(-0.75, 1), a = R(0, 6.28), q = Math.sqrt(1 - u * u) * r * 0.72; const w = R(1.2, 1.75) * (hi ? 0.66 : 1); card([x + Math.cos(a) * q, y + u * r * 0.7, z + Math.sin(a) * q], w, w, a + 1.57 + R(-0.6, 0.6), R(-0.7, 0.7), R(0, 6.28), 6.6, 4.6); }
  } else {
    wood.cyl([0, 0, 0], [0, 11.7, 0], 0.34, 0.03, 6, { caps: false, ka: 0.7, kb: 0.5 });
    for (let t = 0; t < (hi ? 16 : 9); t++) { const f = t / (hi ? 15 : 8), y = 1.9 + f * 10.6, r = 3.1 * (1 - f) ** 0.85 + 0.35, n = (f > 0.75 ? 4 : 6) * (hi ? 2 : 1); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + t * 0.7 + R(-0.15, 0.15), h = r * 0.62; card([Math.sin(a) * r * 0.5, y - r * 0.12, Math.cos(a) * r * 0.5], r * 0.5, h, a, 1.95 + f * 0.35, 0, y - 1.5, r * 1.3); } }
  }
  return [wood.build(), leaf.build()];
}
const SWAY = `vec3 ip=vec3(instanceMatrix[3]); float sw=sin(uT*1.3+ip.x*.07+ip.z*.05)+.5*sin(uT*2.9+position.x+ip.z); transformed.xz+=vec2(.6,.35)*sw*.012*max(position.y-1.5,0.);`;

function buildTrees(renderer, scene, trees, q, tex) {
  const maps = [foliageTexture('leaf', q > 2 ? 1536 : 512), foliageTexture('needle', q > 2 ? 1024 : 512)], imp = [], m4 = new THREE.Matrix4(), e = new THREE.Euler(), v = new THREE.Vector3(), qn = new THREE.Quaternion(), c = new THREE.Color();
  const FALL = [[1.02, 0.36, 0.07], [0.80, 0.21, 0.05], [1.05, 0.56, 0.10], [0.92, 0.29, 0.05], [0.60, 0.44, 0.10], [0.36, 0.38, 0.10], [1.10, 0.47, 0.09]];   // orange, rouille, or, olive
  const tint = (t) => { if (t.k === 1) return c.setRGB(0.74 + t.tone * 0.35, 0.62 + t.tone * 0.2, 0.50); const h = ((t.r ?? t.a * 0.13) * 91.7 + t.tone * 3.1) % 1, f = t.k === 2 ? [1.12, 0.66 + h * 0.12, 0.12] : FALL[Math.floor(h * 7)], v = 0.85 + t.tone * 0.45; return c.setRGB(f[0] * v, f[1] * v, f[2] * v); };
  const uT = (s) => { s.uniforms.uT = T; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY); };
  for (let k = 0; k < 3; k++) {
    const [wood, leaf] = treeGeo(k, q), list = trees.near.filter((t) => t.k === k);
    const lm = new THREE.MeshLambertMaterial({ map: maps[k === 1 ? 1 : 0], vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide });
    lm.onBeforeCompile = (s) => { uT(s);  // normales du volume, et lumière qui traverse le feuillage
      s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a=clamp((diffuseColor.a-.42)/max(fwidth(diffuseColor.a),1e-3)+.5,0.,1.); if(diffuseColor.a<=.02) discard;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <opaque_fragment>', `float bk=pow(max(dot(normalize(vViewPosition),-(viewMatrix*vec4(${glv(SUN)},0.)).xyz),0.),3.); outgoingLight+=diffuseColor.rgb*vec3(1.35,.95,.35)*bk*1.4+diffuseColor.rgb*mix(vec3(.17,.12,.06),vec3(.36,.33,.38),normal.y*.5+.5);\n#include <opaque_fragment>`); };
    const wm = pbr(tex.bark, { patch: uT, key: 'sway' });
    for (const [geo, mat, isLeaf] of [[wood, wm, 0], [leaf, lm, 1]]) {
      const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((t, i) => { im.setMatrixAt(i, m4.compose(v.set(t.x, t.y, t.z), qn.setFromEuler(e.set(0, t.a, 0)), new THREE.Vector3(t.s, t.s * (0.92 + t.tone * 0.2), t.s))); if (isLeaf) im.setColorAt(i, tint(t)); });
      im.frustumCulled = false; scene.add(im);
    }
    // silhouette simplifiée des arbres lointains, photographiée une fois depuis le modèle détaillé
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-7, 7, 13.6, -0.4, -20, 20), rs = [256, 256, 512, 1024][q], rt = new THREE.WebGLRenderTarget(rs * 2, rs, { colorSpace: THREE.SRGBColorSpace });
    const bw = new THREE.Mesh(wood, new THREE.MeshBasicMaterial({ map: tex.bark.map, vertexColors: true })), bl = new THREE.Mesh(leaf, new THREE.MeshBasicMaterial({ map: maps[k === 1 ? 1 : 0], vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }));
    sc.add(bw, bl); const old = renderer.getClearAlpha(); renderer.setClearColor(k ? 0x1c2612 : 0x2c3614, 0); const ac = renderer.autoClear; renderer.setRenderTarget(rt); renderer.clear(); renderer.autoClear = false; rt.scissorTest = true;
    for (let v = 0; v < 2; v++) { bw.rotation.y = bl.rotation.y = v * 1.9; rt.viewport.set(v * rs, 0, rs, rs); rt.scissor.copy(rt.viewport); renderer.setRenderTarget(rt); renderer.render(sc, cam); }   // deux profils par espèce
    const px = new Uint8Array(rs * rs * 8); renderer.readRenderTargetPixels(rt, 0, 0, rs * 2, rs, px); renderer.setRenderTarget(null); renderer.autoClear = ac; renderer.setClearAlpha(old); rt.dispose(); imp.push(coverageTexture(px, rs * 2, 0.4, true, 7, rs));
  }
  for (let k = 0; k < 3; k++) {
    const list = trees.far.filter((t) => t.k === k), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-7, -0.4, 0, 7, -0.4, 0, 7, 13.6, 0, -7, 13.6, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const P = new Float32Array(list.length * 4), C = new Float32Array(list.length * 3); list.forEach((t, i) => { P.set([t.x, t.y, t.z, t.s * (t.r < 0.5 ? -1 : 1)], i * 4); tint(t); C.set([c.r, c.g, c.b], i * 3); }); g.setAttribute('ip', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('ic', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = list.length;
    const mat = new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: imp[k] }, uT: T, hvNoise: NOISE_U },
      vertexShader: `attribute vec4 ip; attribute vec3 ic; varying vec2 vUv; varying vec3 vC,vR,vF; varying float vK,vX; uniform float uT; #include <common> #include <fog_pars_vertex>
        void main(){ vUv=vec2((uv.x+step(.5,fract(ip.x*.37+ip.z*.61)))*.5,uv.y); vC=ic*(.82+.36*fract(ip.x*.71+ip.z*.29)); vX=uv.x; vK=cloudShade(ip.xyz,uT); float s=abs(ip.w); vec3 f=cameraPosition-ip.xyz; f.y=0.; f=normalize(f); vec3 r=vec3(f.z,0.,-f.x); vR=r*sign(ip.w); vF=f; vec3 w=ip.xyz+r*position.x*s*sign(ip.w)+vec3(0.,position.y*s,0.); vec4 mvPosition=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mvPosition; #include <fog_vertex>
        }`.replace(/(#include <[a-z_]+>)/g, '\n$1\n'),
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vC,vR,vF; varying float vK,vX; #include <fog_pars_fragment>
        void main(){ vec4 t=texture2D(map,vUv); float al=(t.a-.4)/max(fwidth(t.a),1e-3)+.5; if(al<=.02) discard; vec2 q=vec2((vX-.5)*2.6,(vUv.y-.42)*2.); vec3 n=normalize(vR*q.x+vec3(0.,q.y+.35,0.)+vF*sqrt(max(.05,1.-dot(q,q))));
          float l=max(dot(n,${glv(SUN)}),0.); vec3 c=t.rgb*vC*(vec3(1.0,.68,.40)*4.6*l*.36*vK+mix(vec3(.12,.09,.07),vec3(.36,.33,.42),n.y*.5+.5)*.9); float bk=pow(max(dot(-vF,${glv(SUN)}),0.),3.); c+=t.rgb*vC*vec3(1.3,.85,.3)*bk*.5*vK*smoothstep(.2,.9,vUv.y);
          gl_FragColor=vec4(c,clamp(al,0.,1.)); #include <fog_fragment>
        }`.replace(/(#include <[a-z_]+>)/g, '\n$1\n') });
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; scene.add(mesh);
  }
}

// feuilles mortes emportées par le vent, autour de la caméra
function leaves(scene, n) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.6, 0, 1, -0.6, 0, 1, 0.6, 0, -1, 0.6, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const R = new Float32Array(n * 4); for (let i = 0; i < R.length; i++) R[i] = Math.random(); g.setAttribute('r', new THREE.InstancedBufferAttribute(R, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: T, hvNoise: NOISE_U }, vertexShader: `attribute vec4 r; uniform float uT; varying vec2 q; varying vec3 c; varying float l;
#include <common>
mat2 R2(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
void main(){ q=position.xy; vec3 D=vec3(64.,24.,64.), v=vec3(3.2+2.*r.w,-.55-.6*r.x,1.9+r.y); vec3 w=r.xyz*D+v*uT+vec3(sin(uT*1.3+r.w*40.),.4*sin(uT*2.1+r.z*30.),cos(uT*1.1+r.x*40.))*.8; vec3 o=vec3(cameraPosition.x,12.,cameraPosition.z); w=mod(w-o+D*.5,D)-D*.5+o;
 vec3 p=position*(.045+.04*r.y); vec3 n=vec3(0.,0.,1.); float a=uT*(1.5+3.*r.z)+r.x*20., b=uT*(1.+2.*r.w)+r.y*20.; p.z+=.35*abs(p.x); p.yz=R2(a)*p.yz; n.yz=R2(a)*n.yz; p.xz=R2(b)*p.xz; n.xz=R2(b)*n.xz; float f=smoothstep(32.,24.,length(w.xz-cameraPosition.xz))*smoothstep(.6,2.4,length(w-cameraPosition)); l=(.35+1.5*abs(dot(n,HV_SUN))*cloudShade(w,uT));
 c=mix(mix(vec3(.62,.15,.02),vec3(.78,.36,.04),r.x),vec3(.36,.10,.03),step(.7,r.w)); gl_Position=projectionMatrix*viewMatrix*vec4(w+p*f,1.); }`, fragmentShader: 'varying vec2 q; varying vec3 c; varying float l; void main(){ float x=q.x*.5+.5; float w=.6*sin(3.1416*pow(x,.8))*(1.-.28*abs(sin(x*15.))); if(abs(q.y)>w) discard; float v=smoothstep(.05,.0,abs(q.y))+.6*smoothstep(.08,0.,abs(fract((x-abs(q.y)*.5)*6.)-.5)); gl_FragColor=vec4(c*l*(1.+.35*v),1.); }' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; scene.add(o);
}

// ---------- Terrain ----------
function terrain(scene, tex, gmap, q) {
  const axis = (dense) => { const a = []; let x = 0; while (x < 1500) { a.push(x); x += x < 300 ? 8 : 8 + (x - 300) * 0.09; } const full = [...a.slice(1).map((v) => -v).reverse(), ...a]; if (dense) { const o = full.filter((v) => v < -186 || v > -118); for (let v = -186; v <= -118; v += 1.5) o.push(v); o.sort((p, q) => p - q); return o; } return full; };
  const xs = axis(true), zs = axis(false), pos = [], idx = [], nor = [];
  for (const z of zs) for (const x of xs) { const h = height(x, z), e = 1.2; pos.push(x, h, z); const n = new THREE.Vector3(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); nor.push(n.x, n.y, n.z); }
  const w = xs.length; for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { gA: { value: tex.grass.map }, gN: { value: tex.grass.normalMap }, dA: { value: tex.dirt.map }, gM: { value: gmap }, gO: GAO });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform sampler2D gA,gN,dA,gM,gO; float gShade,gA0; ${NOISE}
      ${TURF}
      // hex-tiling (Mikkelsen 2022, d'après Heitz et Neyret) : chaque hexagone lit la texture ailleurs, la répétition disparaît
      vec4 hexT(sampler2D t, vec2 uv){ vec2 dx=dFdx(uv), dy=dFdy(uv); vec2 s=mat2(1.,0.,-.57735027,1.15470054)*uv*2.4; vec2 b=floor(s); vec3 k=vec3(fract(s),0.); k.z=1.-k.x-k.y; float g=step(0.,-k.z), h=2.*g-1.;
        vec3 w=vec3(-k.z*h,g-k.y*h,g-k.x*h); vec4 A=textureGrad(t,uv+h2(b+g+31.),dx,dy), B=textureGrad(t,uv+h2(b+vec2(g,1.-g)+31.),dx,dy), C=textureGrad(t,uv+h2(b+vec2(1.-g,g)+31.),dx,dy);
        w*=mix(vec3(1.),vec3(dot(A.rgb,vec3(.3,.6,.1)),dot(B.rgb,vec3(.3,.6,.1)),dot(C.rgb,vec3(.3,.6,.1)))*3.,.6); w=pow(max(w,1e-4),vec3(5.)); w/=w.x+w.y+w.z; return A*w.x+B*w.y+C*w.z; }
      float ln(float d,float w){ float f=fwidth(d)+.001; return 1.-smoothstep(w-f,w+f,abs(d)); }`)
      .replace('#include <map_fragment>', `
      vec2 p=vW.xz; vec4 gm=abs(p.x)<${HALF}.&&abs(p.y)<${HALF}.?texture2D(gM,p/${HALF * 2}.+.5):vec4(0.,.6,.3,1.);
      vec3 a=${q ? 'hexT' : 'texture2D'}(gA,p/6.).rgb, b=texture2D(gA,p.yx/23.+.3).rgb; vec4 tf=turf(p); float mac=tf.x;
      vec3 pr=(a*.62+b*.55)*mix(vec3(.82,.82,.62),vec3(1.45,1.02,.58),mac);
      float ov=pow(abs(p.x)/${(F.A + 1.5).toFixed(1)},2.4)+pow(abs(p.y)/${(F.B + 1.5).toFixed(1)},2.4), fw=fwidth(ov)+.002; float pit=1.-smoothstep(1.-fw,1.+fw,ov);
      vec3 mow=mix(vec3(.082,.140,.028),vec3(.128,.196,.038),tf.y)*(.32+a.g*3.3)*(.78+.44*mac); mow=mix(mow,vec3(.30,.27,.095)*(.5+a.g*2.3),tf.z*.55); pr=mix(pr,pr*vec3(1.35,1.05,.72),tf.z*.6);
      vec3 c=mix(pr,mow,pit); float dis=length(p);
      float line=max(ln(dis-12.,.16),ln(p.y,.14)); line=max(line,ln(length(vec2(p.x/8.4,(abs(p.y)-${F.GOAL_Z}.)/5.4))-1.,.028)); line=max(line,ln(abs(p.y)-${F.GOAL_Z}.,.13)*step(abs(p.x),14.)); line=max(line,1.-smoothstep(.7,.8,dis)); line=max(line,ln(ov-.955,.0055));
      c=mix(c,vec3(.80,.78,.68),line*pit*.55*(.45+a.g*1.2));
      vec3 di=texture2D(dA,p/4.).rgb; float pa=gm.r*smoothstep(-56.,-60.,p.x); float rut=smoothstep(.25,.75,pa+(a.g-.18)*.9); c=mix(c,di*1.05,rut); c=mix(c,di*vec3(.80,.74,.66),clamp(tf.w*pit*(.55+a.g*1.4)*1.15,0.,.94)); { vec2 ou=p/vec2(${AO_SIZE[0]}.,${AO_SIZE[1]}.)+.5; float ao=ou.x>0.&&ou.x<1.&&ou.y>0.&&ou.y<1.?texture2D(gO,ou).r:1.; gA0=mix(1.,ao,.92); }
      float bank=smoothstep(-.25,-1.1,vW.y); c=mix(c,di*vec3(.52,.5,.46),bank); c=mix(c,vec3(.105,.052,.020)+a*vec3(.42,.20,.12),gm.g*.75); gShade=gm.b; diffuseColor.rgb=c;`)
      .replace('#include <normal_fragment_maps>', `vec3 tn=${q > 1 ? 'hexT' : 'texture2D'}(gN,vW.xz/6.).xyz*2.-1.; float nk=1.-smoothstep(20.,120.,length(vViewPosition)); normal=normalize(normal+(viewMatrix*vec4(tn.x,0.,-tn.y,0.)).xyz*.55*nk);`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=1.-gShade*.86; reflectedLight.directSpecular*=(1.-gShade)*.4; reflectedLight.indirectDiffuse*=gA0; reflectedLight.directDiffuse*=mix(.55,1.,gA0);');
  };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; scene.add(mesh); return mesh;
}

// brins d'herbe autour de la caméra, visibles seulement à basse altitude
export const BLADES = [2600, 9000, 20000, 130000];
export function grassBlades(scene, n, q = 0) {
  const g = new THREE.InstancedBufferGeometry(), P = [], U = [], I = []; for (let b = 0; b < 3; b++) { const a = b * 2.1, x = Math.cos(a) * 0.06, z = Math.sin(a) * 0.06, dx = Math.cos(a + 1.2) * 0.028, dz = Math.sin(a + 1.2) * 0.028, o = P.length / 3; P.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + dx * 0.6 + x, 0.55, z + dz * 0.6 + z, x - dx * 0.6 + x, 0.55, z - dz * 0.6 + z, x * 4.5, 1, z * 4.5); U.push(0, 0, 0.55, 0.55, 1); I.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 3, o + 2, o + 4); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('h', new THREE.Float32BufferAttribute(U, 1)); g.setIndex(I);
  const R = new Float32Array(n * 3); for (let i = 0; i < R.length; i++) R[i] = Math.random(); g.setAttribute('r', new THREE.InstancedBufferAttribute(R, 3)); g.instanceCount = n; g.userData.n = n;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: T, uC: { value: new THREE.Vector3() }, uH: { value: 1 }, sm: SH.map, sM: SH.mat, hvNoise: NOISE_U, ...LV },
    vertexShader: `attribute vec3 r; attribute float h; uniform float uT,uH; uniform vec3 uC; centroid varying vec3 vCol,vBk; uniform sampler2D sm; uniform mat4 sM;
#include <common>
#include <packing>
#include <fog_pars_vertex>
${TURF}
void main(){ const float D=${q > 2 ? '66.' : '44.'}; vec2 b=r.xy*D; vec2 w=uC.xz+mod(b-uC.xz+D*.5,D)-D*.5; float dd=length(w-uC.xz)/(D*.5); float ov=pow(abs(w.x)/${(F.A + 1.5).toFixed(1)},2.4)+pow(abs(w.y)/${(F.B + 1.5).toFixed(1)},2.4), pit=step(ov,1.); vec4 tf=turf(w);
 // fondu : les brins raccourcissent avec la distance et la hauteur de vue, le sol détaillé prend le relais
 float s=mix(.58,.17,pit)*(.6+r.z*.8)*(1.-smoothstep(.45,1.,dd))*uH*(1.-.9*tf.w*pit); if(w.x<-90.&&abs(w.y)<40.||w.x<-118.||(ov>1.&&ov<${A.index ? '1e9' : '1.75'})) s=0.;
 float a=r.z*40.; vec3 p=position; p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz; p.xz*=(.65+s)*smoothstep(0.,.09,s); p.y*=s;
 float gu=texture2D(hvNoise,w*.013-uT*vec2(.045,.027)).b; p.xz+=vec2(.8,.5)*(.10+.75*gu*gu+.10*sin(uT*4.+w.x*.9+w.y*.7+r.z*6.))*h*h*s; p.y*=1.-.25*gu*h;
 vec4 sc=sM*vec4(w.x,.3,w.y,1.); float L=step(sc.z-.0012,unpackRGBAToDepth(texture2D(sm,sc.xy)))*cloudShade(vec3(w.x,0.,w.y),uT); vec3 e=normalize(vec3(w.x,0.,w.y)-cameraPosition); float bk=pow(max(dot(e,HV_SUN),0.),3.);
 vec3 lo=mix(vec3(.08,.115,.022),mix(vec3(.05,.10,.018),vec3(.075,.13,.024),tf.y),pit), hi=mix(vec3(.46,.40,.12),mix(vec3(.19,.32,.055),vec3(.27,.41,.075),tf.y),pit); hi=mix(hi,vec3(.62,.52,.20),tf.z*.7);
 vCol=mix(lo,hi,h)*(.7+.6*r.z)*(mix(${A.blades[0]},${A.blades[1]},L)${A.index ? '+spots(vec3(w.x,.2,w.y),vec3(0.,1.,0.))*.8' : ''}); vBk=mix(vec3(.62,.78,.10),vec3(.9,.72,.2),tf.z)*bk*h*L*1.25;   // lumière qui traverse le brin à contre-jour
 vec4 mvPosition=viewMatrix*vec4(vec3(w.x,0.,w.y)+p,1.); gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`, fragmentShader: `centroid varying vec3 vCol,vBk;
#include <fog_pars_fragment>
void main(){ gl_FragColor=vec4(vCol+vBk,1.);
#include <fog_fragment>
}` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); return mesh;
}

// ---------- Ruisseau : la scène est redessinée à l'envers dans un reflet plan ----------
function stream(scene) {
  const pos = [], idx = [], uv = []; let i = 0; for (let z = -420; z <= 420; z += 5) { const x = streamX(z); pos.push(x - 5.6, WATER, z, x + 5.6, WATER, z); uv.push(0, z / 5, 1, z / 5); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } i++; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
  const rt = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType }), mat = new THREE.Matrix4(), cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = false;
  const m = new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), refl: { value: rt.texture }, tm: { value: mat }, uT: T, on: { value: 0 } },
    vertexShader: `uniform mat4 tm; varying vec4 vS; varying vec3 vW; varying vec2 vUv;
#include <fog_pars_vertex>
void main(){ vUv=uv; vW=position; vS=tm*vec4(position,1.); vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`, fragmentShader: `uniform sampler2D refl; uniform float uT,on; varying vec4 vS; varying vec3 vW; varying vec2 vUv; ${NOISE}
#include <fog_pars_fragment>
void main(){ vec2 p=vec2(vW.x*1.3,vW.z*.55-uT*1.1); float e=.12; float a=vn(p*1.7,vec2(999.))+.5*vn(p*4.1+uT*.4,vec2(999.)), b=vn(p*1.7+vec2(e,0.),vec2(999.))+.5*vn(p*4.1+uT*.4+vec2(e,0.),vec2(999.)), c=vn(p*1.7+vec2(0.,e),vec2(999.))+.5*vn(p*4.1+uT*.4+vec2(0.,e),vec2(999.));
 vec3 n=normalize(vec3((a-b)*1.1,1.,(a-c)*1.1)); vec3 v=normalize(cameraPosition-vW); float f=.03+.97*pow(1.-max(dot(n,v),0.),5.); vec3 r=reflect(-v,n);
 vec3 rf=mix(mix(vec3(.62,.62,.52),vec3(.2,.42,.72),clamp(r.y*1.4,0.,1.)),texture2D(refl,clamp(vS.xy/vS.w+n.xz*.06,.002,.998)).rgb,on);
 float bank=min(vUv.x,1.-vUv.x)*2.; vec3 deep=mix(vec3(.16,.17,.09),vec3(.022,.075,.07),smoothstep(.1,.7,bank)); vec3 k=mix(deep,rf,clamp(f+.16,0.,1.)); k+=vec3(1.,.8,.55)*9.*pow(max(dot(r,${glv(SUN)}),0.),220.); k=mix(k,vec3(.7),smoothstep(.62,.72,vn(p*3.,vec2(999.)))*smoothstep(.32,.05,bank)*.5); gl_FragColor=vec4(k,1.);
#include <fog_fragment>
}` });
  const mesh = new THREE.Mesh(g, m); scene.add(mesh); const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), flip = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * WATER, 0, 0, 1, 0, 0, 0, 0, 1);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER + 0.05);
  mesh.userData.reflect = (renderer, camera, enabled) => {
    const near = camera.position.distanceTo(new THREE.Vector3(streamX(camera.position.z), 0, camera.position.z)) < 130;
    m.uniforms.on.value = enabled && near ? 1 : 0; if (!enabled || !near) return;
    fr.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); if (!fr.intersectsObject(mesh)) return;
    cam.projectionMatrix.copy(camera.projectionMatrix).scale(new THREE.Vector3(1, -1, 1)); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();   // double inversion : l'ordre des faces reste correct
    cam.matrixWorld.copy(flip).multiply(camera.matrixWorld); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrixWorldAutoUpdate = false; cam.layers.mask = 1;
    mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    mesh.visible = false; const c = renderer.clippingPlanes, a = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.clippingPlanes = [plane]; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.clippingPlanes = c; renderer.shadowMap.autoUpdate = a; mesh.visible = true;
  };
  return mesh;
}

function bridge(scene, tex) {      // petit pont : culées de pierre, tablier de planches, garde-corps
  let x = -152; for (let i = 0; i < 12; i++) x = streamX(pathZ(x)); const z = pathZ(x), a = Math.atan2(pathZ(x - 1) - pathZ(x + 1), 2), st = new Geo(), wd = new Geo(); for (const g of [st, wd]) g.at(x, 0, z, a);
  for (const s of [-1, 1]) st.box(s * 6.6, -0.7, 0, 2, 2.6, 5.6);
  const Y = (u) => 0.65 + 1.0 * Math.cos(Math.min(1, Math.abs(u) / 8) * Math.PI / 2);
  for (let i = 0; i < 34; i++) { const u = -8 + (i + 0.5) * 16 / 34; wd.at(u, Y(u) - 0.25, 0, 0, 0, Math.atan2(Y(u + 0.1) - Y(u - 0.1), 0.2)).box(0, 0, 0, 0.43, 0.12, 4.6).pop(); }
  for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) { const u = -8 + i * 2, w = u + 2; wd.beam([u, Y(u) - 0.5, s * 2], [w, Y(w) - 0.5, s * 2], 0.3, 0.36); wd.beam([u, Y(u) + 0.75, s * 2.15], [w, Y(w) + 0.75, s * 2.15], 0.12); wd.beam([u, Y(u) + 0.3, s * 2.15], [w, Y(w) + 0.3, s * 2.15], 0.08); wd.box(u, Y(u) + 0.2, s * 2.15, 0.16, 1.3, 0.16); } }
  for (const [g, t] of [[st, tex.stone], [wd, tex.plank]]) { const m = new THREE.Mesh(g.build(), pbr(t)); m.receiveShadow = true; scene.add(m); }
}

// Montagnes : crêtes lointaines, bruyère en bas, roche dans les pentes
function mountains(scene) {
  const A = 220, R = 30, p = [], c = [], ix = [], hh = (a, r) => { const x = Math.cos(a) * r, z = Math.sin(a) * r, t = S(980, 1650, r) * (1 - 0.55 * S(1900, 2300, r)); let v = 0, amp = 1, f = 0.0011; for (let o = 0; o < 6; o++) { v += amp * (1 - Math.abs(noise(x * f + 17 + o * 9, z * f + 31) * 2 - 1)) ** 1.6; amp *= 0.48; f *= 2.1; } return -30 + t * (90 + v * 235 * (0.55 + 0.75 * noise(Math.cos(a) * 1.7 + 5, Math.sin(a) * 1.7 + 5))); };
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, r = 980 + (j / R) ** 1.15 * 1320, h = hh(a, r); p.push(Math.cos(a) * r, h, Math.sin(a) * r); c.push(noise(i * 0.31, j * 0.4)); if (i < A && j < R) { const k = j * (A + 1) + i; ix.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vG=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vG;').replace('#include <color_fragment>', `vec4 a=texture2D(hvNoise,vW.xz/900.), b=texture2D(hvNoise,vec2(vW.x+vW.z,vW.y*2.2)/260.); float sl=abs(normalize(vG).y); float rk=smoothstep(.86,.62,sl+(b.b-.5)*.34)+smoothstep(260.,420.,vW.y+(a.g-.5)*160.)*.6;
      vec3 k=mix(mix(vec3(.30,.17,.06),vec3(.17,.16,.06),a.g),vec3(.27,.13,.09),smoothstep(.5,.8,a.b)); diffuseColor.rgb=mix(k,mix(vec3(.13,.11,.10),vec3(.36,.31,.28),b.g*.6+b.a*.4),clamp(rk,0.,1.))*(.75+.5*b.b);`); };
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; scene.add(M);
}

export function buildWorld(renderer, scene, tex, q) {
  { const w = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); w.needsUpdate = true; GAO.value = w; }
  const trees = placeTrees(q), gm = groundMap(trees.all, [1024, 2048, 2048, 4096][q]);
  terrain(scene, tex, gm, q); buildTrees(renderer, scene, trees, q, tex); const water = stream(scene); bridge(scene, tex);
  if (q > 1) leaves(scene, q > 2 ? 1500 : 420); mountains(scene); const blades = grassBlades(scene, BLADES[q], q);
  return { water, blades, counts: { proches: trees.near.length, lointains: trees.far.length } };
}
