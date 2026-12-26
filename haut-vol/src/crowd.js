// Public : quatre silhouettes détaillées près de la caméra, imposteurs photographiés au chargement pour tous les autres.
import { A } from './arena.js';
import { LV } from './lightvol.js';
import * as THREE from 'three';
import { Geo } from './geo.js';
import { T } from './world.js';
import { SH } from './shadows.js';
import { NOISE_U, coverageTexture } from './textures.js';

// pièces (rm.x) : 0 vêtement, 1 peau, 2 cheveux, 3 pantalon, 4 accessoire ; rm.y : bras gauche -1, bras droit +1
function person(v, det = 1) {
  const g = new Geo(), W = [1, 1, 1], b = [1, 0.88, 1.2, 0.94][v], o = { c: W }; g.color = W; g.det = det;
  g.rm = [0, 0]; g.lathe([[0.2 * b, 0.42], [0.255 * b, 0.62], [0.235 * b, 0.86], [0.25 * b, 1.08], [0.17, 1.22], [0.075, 1.29]], 9, { ...o, sz: v === 2 ? 0.86 : 0.7 });
  if (v === 1 || v === 3) g.lathe([[0.36, 0.3], [0.33, 0.44], [0.2, 0.62]], 9, { ...o, sz: 0.95 });                     // jupe ou manteau long
  g.rm = [1, 0]; g.cyl([0, 1.24, 0], [0, 1.36, 0.01], 0.065, 0.06, 7, { c: W, caps: false }); g.ball(0, 1.47, 0.02, 0.118, 0.155, 0.135, 9, 7, o); g.ball(0, 1.455, 0.155, 0.022, 0.03, 0.025, 4, 3, o);
  g.rm = [2, 0];
  if (v === 0) g.ball(0, 1.515, -0.012, 0.128, 0.13, 0.14, 9, 5, o);
  else if (v === 1) { g.ball(0, 1.51, -0.02, 0.135, 0.14, 0.145, 9, 5, o); g.ball(0, 1.33, -0.085, 0.13, 0.22, 0.07, 8, 5, o); }
  else if (v === 2) g.ball(0, 1.40, 0.055, 0.1, 0.085, 0.105, 8, 5, o);                                                // barbe
  else { g.ball(0, 1.51, -0.02, 0.13, 0.135, 0.14, 9, 5, o); g.ball(0, 1.62, -0.09, 0.062, 0.06, 0.06, 7, 5, o); }
  g.rm = [4, 0];
  if (v === 0) g.lathe([[0.1, 1.27], [0.145, 1.22], [0.12, 1.31], [0.08, 1.34]], 9, o);                                  // écharpe
  if (v === 2) { g.ball(0, 1.58, 0, 0.145, 0.07, 0.16, 9, 4, o); g.box(0, 1.56, 0.17, 0.17, 0.018, 0.12, o); }            // casquette
  if (v === 3) g.lathe([[0.26, 1.565], [0.14, 1.59], [0.13, 1.68], [0.02, 1.71]], 10, o);                               // chapeau
  for (const s of [-1, 1]) {
    g.rm = [3, 0]; g.cyl([s * 0.1, 0.46, 0.02], [s * 0.125, 0.47, 0.42], 0.095, 0.075, 7, { c: W, caps: false }); g.ball(s * 0.125, 0.47, 0.42, 0.077, 0.077, 0.077, 6, 4, o); g.cyl([s * 0.125, 0.47, 0.42], [s * 0.125, 0.07, 0.46], 0.07, 0.05, 6, { c: W, caps: false }); g.box(s * 0.125, 0.035, 0.52, 0.1, 0.07, 0.24, o);
    g.rm = [0, s]; g.cyl([s * 0.235 * b, 1.13, 0], [s * 0.3 * b, 0.84, 0.07], 0.072, 0.058, 7, { c: W, caps: false }); g.cyl([s * 0.3 * b, 0.84, 0.07], [s * 0.2 * b, 0.62, 0.25], 0.056, 0.044, 6, { c: W, caps: false }); g.rm = [1, s]; g.ball(s * 0.19 * b, 0.6, 0.28, 0.045, 0.05, 0.055, 6, 4, o);
  }
  return g.build();
}

// animation commune au modèle et à l'imposteur. a = (hasard, équipe, debout, hasard), ex = (joie Cobalt, joie Safran, dépit Cobalt, dépit Safran)
const POSE = /* glsl */`
uniform float uT; uniform vec4 ex;
float joy(vec4 a){ float e=a.y<.5?ex.x:a.y<1.5?ex.y:max(ex.x,ex.y)*.4; return clamp(e*1.7-a.x*.7,0.,1.); }
float sad(vec4 a){ float e=a.y<.5?ex.z:a.y<1.5?ex.w:0.; return clamp(e*1.5-a.w*.6,0.,1.); }
vec2 rot(vec2 v,float r){ float c=cos(r),s=sin(r); return vec2(c*v.x-s*v.y,s*v.x+c*v.y); }
void pose(inout vec3 p, inout vec3 n, float pt, float side, vec4 a, float w, float d, float t){
  float up=clamp(max(a.z,w*1.4),0.,1.), clap=step(.45,a.x)*(1.-smoothstep(.55,.9,w))*smoothstep(.07,.2,w+.13*step(.86,fract(a.w*7.+t*.03)));
  if(abs(side)>.5){ vec3 s=vec3(side*.24,1.13,0.); vec3 q=p-s; float r=mix(.12+.35*step(.7,a.w),1.05,clap); r=mix(r,2.35+.4*a.x+.22*sin(t*(7.+a.x*4.)+a.w*30.),smoothstep(.35,.8,w)); r=mix(r,2.75,d*step(.4,a.x));
    q.yz=rot(q.yz,-r); n.yz=rot(n.yz,-r); float L=clamp(length(q)*1.6,0.,1.); q.x-=side*L*clap*(.1+.07*sin(t*(11.+a.x*5.)+a.w*40.)); q.x+=side*L*.16*w; p=s+q; }
  if(pt>2.5&&pt<3.5){ float k=clamp(p.z/.42,0.,1.); p.y+=up*.36*(1.-k); p.z-=up*k*.4; }
  else { float lean=(.10+.16*step(.6,a.w))*(1.-up)-.05*w+.3*d; if(p.y>.45){ vec2 b=rot(vec2(p.y-.45,p.z),lean); p.y=.45+b.x; p.z=b.y; } p.y+=up*.36; }
  p.y+=abs(sin(t*(5.+a.x*3.)+a.x*30.))*smoothstep(.4,.9,w)*.24; p.x+=sin(t*(.8+a.w)+a.x*40.)*.03*p.y;
}`;

export function buildCrowd(renderer, scene, seats, fans, q, TEAM, occ) {
  let s = 99; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = seats.filter(() => R() < 0.9); for (let i = pick.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pick[i], pick[j]] = [pick[j], pick[i]]; }
  const list = [...fans, ...pick].slice(0, [3200, 4600, 6000, 9000][q]), n = list.length, c = new THREE.Color(), ex = { value: new THREE.Vector4(0.05, 0.05, 0, 0) };
  const pal = ['#d9cdb4', '#6d5238', '#7f8a5a', '#a8452f', '#4b5560', '#c9a65a', '#efe6d2', '#36404f', '#8d6a86', '#5b7f86'], skin = ['#f0c6a0', '#d9a07a', '#a86d47', '#6f4429', '#e8b48c', '#4d2f1e'], hair = ['#1a120c', '#3a2415', '#6e4a25', '#b58a4a', '#8c8a86', '#7a2f14'];
  const B = { m: new Float32Array(n * 16), ia: new Float32Array(n * 4), ic: new Float32Array(n * 3), is: new Float32Array(n * 4), ih: new Float32Array(n * 4), ip: new Float32Array(n * 4), iv: new Float32Array(n * 3), v: new Uint8Array(n) };
  const m4 = new THREE.Matrix4(), qn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), sc = new THREE.Vector3();
  list.forEach((f, i) => {
    const fan = i < fans.length, child = !fan && R() < 0.1, h = (child ? 0.74 : 0.92 + R() * 0.17), w = h * (0.9 + R() * 0.24), yaw = f[3] + (R() - 0.5) * 0.5, v = Math.floor(R() * 4), stand = fan || R() < 0.14 ? 1 : 0;
    m4.compose(at.set(f[0], f[1], f[2]), qn.setFromAxisAngle(up, yaw), sc.set(w, h, w)); m4.toArray(B.m, i * 16); B.v[i] = v; B.ip.set([f[0], f[1], f[2], yaw], i * 4); B.iv.set([v, w, h], i * 3); B.ia.set([R(), f[4], stand, R()], i * 4);
    const team = f[4] < 2 && R() < 0.36; if (team) c.set(f[4] ? '#c2611a' : '#23428f').lerp(new THREE.Color('#8a7a66'), 0.18 + R() * 0.34).multiplyScalar(0.6 + R() * 0.55); else c.set(pal[Math.floor(R() * pal.length)]).multiplyScalar(0.75 + R() * 0.4); B.ic.set([c.r, c.g, c.b], i * 3);
    c.set(skin[Math.floor(R() * skin.length)]); B.is.set([c.r, c.g, c.b, occ ? occ.at(f[0], f[1] + 0.9, f[2]) : 1], i * 4); c.set(hair[Math.floor(R() * hair.length)]); B.ih.set([c.r, c.g, c.b, f[4] < 2 && R() < 0.7 ? f[4] : 2], i * 4);
  });

  // ----- modèles proches -----
  const cap = [70, 220, 420, 1100][q], reach = [15, 24, 36, 62][q], geos = [0, 1, 2, 3].map((v) => person(v, q > 2 ? 2 : 1)), U = { uT: T, ex, uR: { value: reach }, uCam: { value: new THREE.Vector3() } };
  const cols = `vec3 part(float pt){ if(pt<.5) return ic; if(pt<1.5) return is.rgb; if(pt<2.5) return ih.rgb; if(pt<3.5) return mix(vec3(.035,.04,.06),vec3(.2,.13,.08),ia.w); return ih.a<.5?vec3(.03,.075,.32):ih.a<1.5?vec3(.52,.15,.025):ic.bgr*.8+.05; }`;
  const mat = new THREE.MeshLambertMaterial(); mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `attribute vec4 ia,is,ih; attribute vec3 ic; attribute vec2 rm; varying vec3 vP; varying float vA; uniform float uR; uniform vec3 uCam;\n${POSE}\n${cols}\n` + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 hp=position; { float w=joy(ia); pose(hp,objectNormal,rm.x,rm.y,ia,w,sad(ia),uT); } vP=part(rm.x); vA=is.a*(.6+.4*smoothstep(.1,.9,position.y));').replace('#include <begin_vertex>', 'vec3 transformed=hp; { vec3 o=instanceMatrix[3].xyz-uCam; if(dot(o,o)>uR*uR) transformed=vec3(0.); }');
    sh.fragmentShader = 'varying vec3 vP; varying float vA;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=vP;').replace('#include <opaque_fragment>', `outgoingLight+=diffuseColor.rgb*${A.crowd[2]}*vA;\n#include <opaque_fragment>`);
  };
  const near = geos.map((g) => { const M = new THREE.InstancedMesh(g, mat, cap); for (const [k, z] of [['ia', 4], ['ic', 3], ['is', 4], ['ih', 4]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * z), z); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); M.count = 0; M.receiveShadow = true; M.frustumCulled = false; scene.add(M); return M; });

  // ----- photographie des imposteurs : 8 angles × (4 silhouettes × 2 poses). R vêtement, V peau, B cheveux et pantalon -----
  const cell = [64, 64, 128, 256][q], size = cell * 8, rt = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.NoColorSpace }), cam = new THREE.OrthographicCamera(-0.75, 0.75, 2.6, -0.02, 0.1, 10), S = new THREE.Scene();
  const bm = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, ex, a: { value: new THREE.Vector4() }, w: { value: 0 } }, side: THREE.DoubleSide, vertexShader: `attribute vec2 rm; varying vec3 c; varying vec3 vn; uniform vec4 a; uniform float w; ${POSE} void main(){ vec3 p=position,n=normal; pose(p,n,rm.x,rm.y,a,w,0.,uT); vn=n; float l=.62+.38*smoothstep(.2,1.2,p.y); c=rm.x<.5||rm.x>3.5?vec3(l,0.,0.):rm.x<1.5?vec3(0.,l,0.):vec3(0.,0.,l); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: 'varying vec3 c; varying vec3 vn; void main(){ vec3 n=normalize(vn); gl_FragColor=vec4(c*(.72+.28*n.y)*(.75+.25*abs(n.z)),1.); }' });
  const body = new THREE.Mesh(geos[0], bm); body.frustumCulled = false; S.add(body); const old = new THREE.Color(), oa = renderer.getClearAlpha(); renderer.getClearColor(old); renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); const ac = renderer.autoClear; renderer.autoClear = false;
  for (let v = 0; v < 4; v++) for (let p = 0; p < 2; p++) for (let k = 0; k < 8; k++) { const r = k * Math.PI / 4; body.geometry = geos[v]; bm.uniforms.a.value.set(0.4, 0, p, 0.3); bm.uniforms.w.value = p; bm.uniformsNeedUpdate = true; cam.position.set(Math.sin(r) * 5, 0, Math.cos(r) * 5); cam.rotation.set(0, r, 0); cam.updateMatrixWorld(); rt.viewport.set(k * cell, (v * 2 + p) * cell, cell, cell); rt.scissor.copy(rt.viewport); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(S, cam); }
  const px = new Uint8Array(size * size * 4); renderer.readRenderTargetPixels(rt, 0, 0, size, size, px); renderer.setRenderTarget(null); renderer.autoClear = ac; renderer.setClearColor(old, oa); rt.dispose(); bm.dispose();
  const atlas = coverageTexture(px, size, 0.4, false, 5);

  const ig = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; g.setAttribute('ip', new THREE.InstancedBufferAttribute(B.ip, 4)); return g; };
  const fg = ig(); for (const [k, z] of [['ia', 4], ['ic', 3], ['is', 4], ['ih', 4], ['iv', 3]]) fg.setAttribute(k, new THREE.InstancedBufferAttribute(B[k], z));
  const far = new THREE.Mesh(fg, new THREE.ShaderMaterial({ alphaToCoverage: true, side: THREE.DoubleSide, uniforms: { ...U, map: { value: atlas }, sm: SH.map, sM: SH.mat, hvNoise: NOISE_U, ...LV, uFog: { value: 0 } },
    vertexShader: `attribute vec4 ip,ia,is,ih; attribute vec3 ic,iv; varying vec2 vU; varying vec3 vA,vB,vC,vL; uniform float uR; uniform vec3 uCam; uniform sampler2D sm; uniform mat4 sM;
#include <common>
#include <packing>
${POSE}
void main(){ vec3 o=cameraPosition-ip.xyz; vec3 e=ip.xyz-uCam; vec3 t=normalize(vec3(o.x,0.,o.z)); float w=joy(ia), d=sad(ia); float k=mod(floor((atan(t.x,t.z)-ip.w)/6.2831853*8.+.5),8.), ps=max(step(.42,w),ia.z);
 vU=vec2((k+position.x*.48+.5)/8.,(iv.x*2.+ps+.01+position.y*.98)/8.); float b=abs(sin(uT*(5.+ia.x*3.)+ia.x*30.))*smoothstep(.4,.9,w)*.24+.05*sin(uT*(6.+ia.x*3.)+ia.w*40.)*smoothstep(.08,.3,w)-.12*d; float sw=sin(uT*(.8+ia.w)+ia.x*40.)*.05*position.y;
 vec3 p=ip.xyz+vec3(t.z,0.,-t.x)*(position.x*.75*iv.y+sw)+vec3(0.,(position.y*2.62+b)*iv.z,0.); if(dot(e,e)<=uR*uR) p=ip.xyz;
 vec4 sc=sM*vec4(ip.xyz+vec3(0.,1.1,0.),1.); float s=step(sc.z-.001,unpackRGBAToDepth(texture2D(sm,sc.xy)))*cloudShade(ip.xyz,uT); vec3 S=HV_SUN; float l=clamp(dot(normalize(t+vec3(0.,.55,0.)),S)*.75+.12,0.,1.);
 vL=${A.crowd[0]}*l*s+${A.crowd[1]}*is.a; ${A.index ? 'vec3 gd; vec3 gn=normalize(t+vec3(0.,.5,0.)); vL+=gi(ip.xyz+vec3(0.,1.2,0.),gn,gd)*.9+spots(ip.xyz,gn);' : ''} vA=ic; vB=is.rgb; vC=mix(ih.rgb,mix(vec3(.035,.04,.06),vec3(.2,.13,.08),ia.w),smoothstep(.62,.3,position.y)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vU; varying vec3 vA,vB,vC,vL; void main(){ vec4 t=texture2D(map,vU); float a=(t.a-.4)/max(fwidth(t.a),1e-3)+.5; if(a<=0.02) discard; t.rgb*=1.15; gl_FragColor=vec4((vA*t.r+vB*t.g+vC*t.b)*vL,clamp(a,0.,1.)); }` }));
  far.frustumCulled = false; scene.add(far);

  // ----- ombres rondes sous chacun, seulement à portée de vue -----
  const blob = new THREE.Mesh(ig(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'attribute vec4 ip; varying vec2 v; varying float f; void main(){ v=vec2(position.x,position.y*2.-1.); vec3 o=ip.xyz-cameraPosition; float d=length(o); f=1.-smoothstep(40.,62.,d); float c=cos(ip.w),s=sin(ip.w); vec2 q=v*vec2(.42,.5)+vec2(0.,.12); vec3 p=ip.xyz+vec3(c*q.x+s*q.y,ip.y<.5?.03:.475,-s*q.x+c*q.y); if(f<=0.) p=ip.xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: 'varying vec2 v; varying float f; void main(){ float r=1.-dot(v,v); if(r<=0.) discard; gl_FragColor=vec4(.012,.012,.02,r*.62*f); }' }));
  blob.frustumCulled = false; blob.renderOrder = 1; scene.add(blob);

  const target = [0.05, 0.05], grief = [0, 0], last = new THREE.Vector3(1e9, 0, 0); let r = reach, want = reach;
  const refill = (p) => {
    const cnt = [0, 0, 0, 0]; let over = false; const r2 = (r + 2) ** 2;
    for (let i = 0; i < n; i++) { const o = i * 4, x = B.ip[o] - p.x, y = B.ip[o + 1] - p.y, z = B.ip[o + 2] - p.z; if (x * x + y * y + z * z > r2) continue; const v = B.v[i], k = cnt[v]; if (k >= cap) { over = true; break; } cnt[v]++; const M = near[v], g = M.geometry.attributes; for (let a = 0; a < 16; a++) M.instanceMatrix.array[k * 16 + a] = B.m[i * 16 + a]; for (const [name, w] of [['ia', 4], ['ic', 3], ['is', 4], ['ih', 4]]) for (let a = 0; a < w; a++) g[name].array[k * w + a] = B[name][i * w + a]; }
    if (over) { r *= 0.86; return refill(p); }
    near.forEach((M, v) => { M.count = cnt[v]; M.instanceMatrix.needsUpdate = true; for (const k of ['ia', 'ic', 'is', 'ih']) M.geometry.attributes[k].needsUpdate = true; }); U.uR.value = r; U.uCam.value.copy(p); last.copy(p); if (Math.max(...cnt) < cap * 0.6) r = Math.min(want, r * 1.08);
  };
  return { count: n, mesh: far, near,
    setLevel(l) { fg.instanceCount = blob.geometry.instanceCount = Math.min(n, [3200, 4600, 6000, 9000][l]); want = Math.min(reach, [15, 24, 36, 62][l]); r = Math.min(r, want); last.x = 1e9; },
    cheer(t, k) { target[t] = Math.max(target[t], k); if (k >= 1) grief[1 - t] = 1; },
    view(p) { if (last.distanceToSquared(p) > 2) refill(p); },
    update(dt) { const e = ex.value, k = Math.min(1, dt * 5); for (let t = 0; t < 2; t++) { target[t] += (0.06 - target[t]) * dt * 0.35; grief[t] *= Math.exp(-dt * 0.4); } e.x += (target[0] - e.x) * k; e.y += (target[1] - e.y) * k; e.z += (grief[0] - e.z) * k; e.w += (grief[1] - e.w) * k; } };
}
