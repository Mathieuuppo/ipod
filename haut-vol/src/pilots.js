// Ailes de course et voltigeurs articulés, ballon, traînées, anneaux de course et couloir de vent.
import * as THREE from 'three';
import { col } from './geo.js';
import { buildParts, LU, LF } from './craft.js';
import { TEAM, detailArray, livery, numbers, capeAtlas, craftMaterial, capeMaterial, glassMaterial } from './livery.js';
import { Capes } from './cloth.js';
import { T } from './world.js';
import { F } from './sim.js';

const NAMES = [['MARLOW', 7], ['SORREL', 9], ['HALDEN', 1], ['BRANE', 4], ['WICK', 11]], NAMES2 = [['OSTREN', 8], ['VALE', 10], ['KORDA', 1], ['RUSK', 5], ['TAMSIN', 12]];

export const ROSTER = [NAMES, NAMES2];
const V3 = (h) => new THREE.Vector3(...h), V2 = (a, b) => new THREE.Vector2(a, b);
// teint, cheveux et coiffure de chacun (voir hair() dans craft.js)
const SKIN = [[0.60, 0.335, 0.22], [0.24, 0.115, 0.06], [0.60, 0.34, 0.22], [0.42, 0.225, 0.125], [0.66, 0.385, 0.27]], SKIN2 = [[0.50, 0.28, 0.165], [0.60, 0.335, 0.225], [0.13, 0.058, 0.032], [0.58, 0.32, 0.21], [0.33, 0.165, 0.09]];
const HAIR = [[0.10, 0.045, 0.018], [0.012, 0.010, 0.010], [0.34, 0.19, 0.075], [0.022, 0.014, 0.010], [0.36, 0.095, 0.025]], HAIR2 = [[0.03, 0.017, 0.011], [0.42, 0.27, 0.12], [0.010, 0.009, 0.009], [0.30, 0.29, 0.28], [0.045, 0.02, 0.012]];
const STYLE = [[4, 3], [1, 1], [4, 2], [2, 4], [5, 5]], STYLE2 = [[4, 4], [5, 5], [2, 4], [2, 4], [1, 1]];
export function buildPilots(renderer, scene, q) {
  const det = detailArray(renderer, [256, 512, 1024, 2048][q]), G = [buildParts(q), buildParts(q > 1 ? q - 2 : -1)], REACH = [10, 18, 26, 42][q], people = [0, 1].map((t) => ({ skin: (t ? SKIN2 : SKIN).map(V3), hair: (t ? HAIR2 : HAIR).map(V3), style: (t ? STYLE2 : STYLE).map((a) => V2(...a)), wind: Array.from({ length: 5 }, () => new THREE.Vector4()), suit: ['base', 'deep', 'cream', 'gold'].map((k) => V3(col(TEAM[t][k]))) }));
  const mats = [0, 1].map((t) => craftMaterial(det, livery(t, [1024, 2048, 2048, 4096][q], q > 0), numbers(ROSTER[t], t, [128, 192, 256, 512][q]), people[t], q)), cm = capeMaterial(det, capeAtlas(ROSTER, [200, 320, 512, 800][q]), q), gm = glassMaterial(); mats.push(cm, gm); for (const m of mats) { m.envMap = scene.environment; m.envMapIntensity = 1; }
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.receiveShadow = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(o); return o; }, NAMESP = ['hull', 'wingR', 'wingL', 'body', 'head', 'foreR', 'foreL', 'hair', 'upper'];
  // deux finesses par équipe : seuls les voltigeurs proches reçoivent le modèle complet ; iid = numéro du joueur dans l'équipe
  const parts = [0, 1].map((t) => G.map((L0) => { const o = {}; for (const n of NAMESP) { const c = n === 'upper' ? 10 : 5, g = L0[n][t]; g.setAttribute('iid', new THREE.InstancedBufferAttribute(new Float32Array(c), 1).setUsage(THREE.DynamicDrawUsage)); o[n] = inst(g, mats[t], c); o[n].castShadow = n !== 'hair' && (q > 1 || L0 === G[0] || ['hull', 'wingR', 'wingL', 'body'].includes(n)); } o.n = 0; return o; })), glass = G[0].glass.map((g) => { const o = inst(g, gm, 10); o.receiveShadow = false; o.renderOrder = 2; return o; }), capes = new Capes(scene, cm, q);
  const hi = new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: '#fff3c4', fog: false }), hu = { value: 0.05 }; hi.onBeforeCompile = (s) => { s.uniforms.th = hu; s.vertexShader = 'uniform float th;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=normalize(normal)*th;'); };
  const outline = {}; for (const n of NAMESP) if (n !== 'hair') { const m = new THREE.InstancedMesh(G[0][n][0], hi, n === 'upper' ? 2 : 1); m.frustumCulled = false; m.visible = false; scene.add(m); outline[n] = m; }
  // squelette : une hiérarchie par joueur sert seulement à calculer les matrices
  const rigs = []; for (let i = 0; i < 10; i++) { const o = (p, x = 0, y = 0, z = 0) => { const n = new THREE.Object3D(); n.position.set(x, y, z); if (p) p.add(n); return n; }; const root = o(null), hull = o(root), wingR = o(hull, 0.24, 0.02, 0.05), wingL = o(hull, -0.24, 0.02, 0.05), body = o(hull), head = o(body, 0, 1.08, -0.31); root.rotation.order = 'YXZ'; rigs.push({ root, hull, wingR, wingL, body, head, upR: o(body), foreR: o(body), upL: o(body), foreL: o(body), reach: 0, wing: 0, joy: 0, eff: 0 }); }
  const v = new THREE.Vector3(), e1 = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0), point = (o, a, b, len) => { v.copy(b).sub(a); const l = v.length(); o.position.copy(a); o.rotation.order = 'YXZ'; o.rotation.set(Math.asin(v.y / l), Math.atan2(-v.x, -v.z), 0); o.scale.set(1, 1, l / len); };
  // bras à deux segments : le coude se place seul, vers le bas et l'extérieur
  const S0 = new THREE.Vector3(), H0 = new THREE.Vector3(), E0 = new THREE.Vector3(), pole = new THREE.Vector3(), aim = (up, fo, s, x, y, z) => { S0.set(s * 0.2, 0.96, -0.2); H0.set(x, y, z); e1.copy(H0).sub(S0); const d = e1.length(), k = Math.max(1, d / (LU + LF - 0.004)), a = LU * k, b = LF * k; e1.divideScalar(d); const m = (d * d + a * a - b * b) / (2 * d), h = Math.sqrt(Math.max(0, a * a - m * m)); pole.set(s * 0.75, -0.65, 0.35); pole.addScaledVector(e1, -pole.dot(e1)).normalize(); E0.copy(S0).addScaledVector(e1, m).addScaledVector(pole, h); point(up, S0, E0, LU); point(fo, E0, H0, LF); };
  const lerp = (a, b, k) => a + (b - a) * k, la = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

  // pointe d'échappement lumineuse pendant le sprint : losanges de choc
  const jg = new THREE.ConeGeometry(0.2, 1, 12, 1, true); jg.rotateX(Math.PI / 2); jg.translate(0, 0, 0.5); const jm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: T }, vertexShader: 'attribute float pw; varying float z,p,t; varying vec3 n,e; void main(){ z=position.z; p=pw; t=instanceMatrix[3].x; mat4 m=modelViewMatrix*instanceMatrix; n=mat3(m)*normal; vec4 q=m*vec4(position,1.); e=q.xyz; gl_Position=projectionMatrix*q; }', fragmentShader: 'uniform float uT; varying float z,p,t; varying vec3 n,e; void main(){ float f=abs(dot(normalize(n),normalize(e))); float d=pow(abs(sin(z*17.-uT*2.)),6.)*(1.-z); vec3 c=mix(vec3(.35,.55,1.6),vec3(1.7,1.1,2.),d); float a=(d*2.2+.55*(1.-z))*f*f*(1.-z)*p*(.85+.15*sin(uT*70.+t)); gl_FragColor=vec4(c*a*1.6,1.); }' });
  const jets = new THREE.InstancedMesh(jg, jm, 10); const pw = new THREE.InstancedBufferAttribute(new Float32Array(10), 1); jg.setAttribute('pw', pw); jets.frustumCulled = false; scene.add(jets);
  const trails = new Trails(scene, 21, 26), boost = new Float32Array(10), m4 = new THREE.Matrix4(), s4 = new THREE.Matrix4();

  const self = { rigs, trails, mats, capes, people, full: -1,
    update(sim, k, dt, target, camPos, clear = 0, zoom = 1) {
      for (const t of parts) for (const o of t) o.n = 0; let ng = 0;
      for (const p of sim.players) {
        const r = rigs[p.id], i = p.slot;
        if (!p.active) { capes.hide(p.id); jets.setMatrixAt(p.id, zero); trails.kill(p.id * 2); trails.kill(p.id * 2 + 1); continue; }
        const t = T.value + p.id * 1.7, tumble = p.stun > 0.05 && p.slot !== 2 ? Math.sin(p.stun * 8) * 0.9 : 0;
        r.root.position.set(lerp(p.prev.x, p.pos.x, k), lerp(p.prev.y, p.pos.y, k) + Math.sin(t * 2.3) * 0.05, lerp(p.prev.z, p.pos.z, k));
        r.root.rotation.set(la(p.ppitch, p.pitch, k), la(p.pyaw, p.yaw, k), la(p.proll, p.roll, k) + tumble); r.root.scale.setScalar(clear && r.root.position.distanceTo(camPos) < clear ? 0.001 : 1.18);
        const lean = clamp1(p.turn), climb = p.pitch; r.wing = lerp(r.wing, lean, Math.min(1, dt * 7)); const flap = Math.sin(t * 5) * 0.025;
        r.wingR.rotation.set(-r.wing * 0.3 - climb * 0.16, -Math.max(0, p.speed - 20) * 0.022, 0.12 + flap - r.wing * 0.22); r.wingL.rotation.set(r.wing * 0.3 - climb * 0.16, Math.max(0, p.speed - 20) * 0.022, -0.12 - flap - r.wing * 0.22);
        r.body.rotation.set(-0.04 - Math.max(0, p.speed - 18) * 0.008, 0, -r.wing * 0.2); r.body.position.x = r.wing * 0.05; r.head.rotation.set(0.12 + climb * 0.3, -r.wing * 0.5, r.wing * 0.28);
        const has = sim.ball.owner === p, want = has ? 1 : p.reach > 0 || p.catchFx > 0 ? 0.8 : 0; r.reach = lerp(r.reach, want, Math.min(1, dt * 14)); const q = r.reach; aim(r.upL, r.foreL, -1, -0.3, 0.6, -0.66);
        aim(r.upR, r.foreR, 1, lerp(0.3, 0.62, q), lerp(0.6, has ? 0.32 : 0.95, q), lerp(-0.66, has ? -0.42 : -0.95, q)); r.root.updateMatrixWorld(true);
        const far = r.root.position.distanceTo(camPos); r.near = far < REACH * (r.near ? 1.12 : 1) * zoom || p === target || self.full === p.id; const P = parts[p.team][r.near ? 0 : 1], N = P.n++; if (r.root.scale.x > 0.01) {
          for (const n of SOLO) { P[n].setMatrixAt(N, r[n].matrixWorld); P[n].geometry.attributes.iid.array[N] = i; } P.hair.setMatrixAt(N, r.head.matrixWorld); P.hair.geometry.attributes.iid.array[N] = i; P.upper.setMatrixAt(N * 2, r.upR.matrixWorld); P.upper.setMatrixAt(N * 2 + 1, r.upL.matrixWorld); P.upper.geometry.attributes.iid.array.fill(i, N * 2, N * 2 + 2); glass[0].setMatrixAt(ng, r.hull.matrixWorld); glass[1].setMatrixAt(ng++, r.head.matrixWorld); } else P.n--;
        const glad = sim.phase === 'goal' && sim.lastGoal === p.team ? 1 : 0; r.joy = lerp(r.joy, glad, Math.min(1, dt * 5)); r.eff = lerp(r.eff, p.sprintT > 0 || p.stun > 0 || p.reach > 0 ? 1 : 0.15, Math.min(1, dt * 6)); people[p.team].wind[i].set(clamp((p.speed - 8) / 24, 0.05, 1.15), r.eff * (1 - r.joy), r.joy, 0); if (r.root.scale.x < 0.01) capes.hide(p.id); else capes.update(p.id, r.body.matrixWorld, p, dt, T.value, far);
        const on = p.sprintT > 0 || p.inWind > 0.3 || p.charge > 0 ? 1 : 0; boost[p.id] = lerp(boost[p.id], on, Math.min(1, dt * (on ? 12 : 4))); const L = boost[p.id]; jets.setMatrixAt(p.id, m4.copy(r.hull.matrixWorld).multiply(s4.makeScale(1, 1, 0.01 + L * 3.4).setPosition(0, 0, 1.86))); pw.array[p.id] = L;
        const a = clamp((p.speed - 15) / 14, 0, 1) * 0.55 + Math.abs(r.wing) * 0.4 + L * 0.3; for (const s of [0, 1]) { v.set(s ? -1.62 : 1.62, 0.1, 0.45).applyMatrix4(s ? r.wingL.matrixWorld : r.wingR.matrixWorld); trails.add(p.id * 2 + s, v, a * 0.6, p.team ? [1.0, 0.72, 0.42] : [0.72, 0.78, 0.95], dt, 0.075); }
      }
      capes.flush(); for (const g of glass) { g.count = ng; g.instanceMatrix.needsUpdate = true; } for (const t of parts) for (const P of t) for (const n of NAMESP) { const m = P[n]; m.count = n === 'upper' ? P.n * 2 : P.n; m.visible = P.n > 0; m.instanceMatrix.needsUpdate = m.geometry.attributes.iid.needsUpdate = true; } jets.instanceMatrix.needsUpdate = true; pw.needsUpdate = true;
      for (const n in outline) outline[n].visible = !!target; if (target) { const r = rigs[target.id]; hu.value = 0.028 + r.root.position.distanceTo(camPos) * 0.0032; outline.upper.setMatrixAt(0, r.upR.matrixWorld); outline.upper.setMatrixAt(1, r.upL.matrixWorld); for (const n of SOLO) outline[n].setMatrixAt(0, r[n].matrixWorld); for (const n in outline) outline[n].instanceMatrix.needsUpdate = true; }
    } }; return self;
}
const SOLO = ['hull', 'wingR', 'wingL', 'body', 'head', 'foreR', 'foreL'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), clamp1 = (v) => clamp(v, -1, 1);

class Trails {                       // rubans d'air en bout d'aile, un seul maillage pour tous
  constructor(scene, n, len) {
    this.n = n; this.len = len; this.h = Array.from({ length: n }, () => []); const V = n * len * 2, idx = []; this.pos = new Float32Array(V * 3); this.col = new Float32Array(V * 4);
    for (let i = 0; i < n; i++) for (let j = 0; j < len - 1; j++) { const a = (i * len + j) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('c', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec4 c; varying vec4 vc; void main(){ vc=c; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec4 vc; void main(){ gl_FragColor=vec4(vc.rgb*1.25,vc.a); }' })); m.frustumCulled = false; m.renderOrder = 3; scene.add(m); this.acc = 0;
  }
  kill(i) { this.h[i].length = 0; }
  add(i, p, a, c, dt, w) { const h = this.h[i], f = h[0]; if (f && Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z) > 9) h.length = 0; if (!h.length || Math.hypot(h[0].x - p.x, h[0].y - p.y, h[0].z - p.z) > 0.42) { h.unshift({ x: p.x, y: p.y, z: p.z, a, t: 0 }); if (h.length > this.len) h.pop(); } h.c = c; h.w = w; for (const q of h) q.t += dt; h.tip = [p.x, p.y, p.z]; }
  flush(cam) {
    const { len, pos, col } = this; for (let i = 0; i < this.n; i++) { const h = this.h[i]; for (let j = 0; j < len; j++) { const k = (i * len + j) * 2, q = h[Math.min(j, h.length - 1)]; let x = 0, y = -99, z = 0, a = 0, ux = 0, uy = 0, uz = 0; if (q) { [x, y, z] = j ? [q.x, q.y, q.z] : h.tip; const n = h[Math.min(j + 1, h.length - 1)], dx = x - n.x, dy = y - n.y, dz = z - n.z, cx = cam.x - x, cy = cam.y - y, cz = cam.z - z; ux = dy * cz - dz * cy; uy = dz * cx - dx * cz; uz = dx * cy - dy * cx; const l = Math.hypot(ux, uy, uz) || 1, s = h.w * (1 - j / len * 0.6) / l; ux *= s; uy *= s; uz *= s; a = j >= h.length ? 0 : q.a * Math.max(0, 1 - q.t * 1.5) * (1 - j / len) * Math.min(1, (Math.hypot(cx, cy, cz) - 2) / 5); }
      pos.set([x + ux, y + uy, z + uz, x - ux, y - uy, z - uz], k * 3); const c = h.c || [1, 1, 1]; col.set([c[0], c[1], c[2], Math.max(0, a), c[0], c[1], c[2], Math.max(0, a)], k * 4); } }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.c.needsUpdate = true;
  }
}

export function buildBall(scene) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff6dc'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#ffd34a'; g.fillRect(0, 112, 512, 32); g.strokeStyle = '#a8762c'; g.lineWidth = 4; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.bezierCurveTo(i * 64 + 30, 90, i * 64 - 30, 166, i * 64, 256); g.stroke(); } g.strokeRect(-4, 112, 520, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const b = new THREE.Mesh(new THREE.SphereGeometry(F.BALL_R, 28, 18), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: '#ffe9b8', emissiveIntensity: 0.32, emissiveMap: t })); b.castShadow = true; scene.add(b);
  const k = document.createElement('canvas'); k.width = k.height = 64; const q = k.getContext('2d'), r = q.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(255,240,190,.9)'); r.addColorStop(0.35, 'rgba(255,225,150,.35)'); r.addColorStop(1, 'rgba(255,210,120,0)'); q.fillStyle = r; q.fillRect(0, 0, 64, 64); const kt = new THREE.CanvasTexture(k);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: kt, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.7 })); scene.add(halo);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity: 0.5, depthWrite: false, fog: false })); scene.add(ring);
  const spin = new THREE.Vector3(), prev = new THREE.Vector3();
  return { mesh: b, update(sim, kf, dt, cam, trails, rigs) {
    const s = sim.ball, o = s.owner; if (o) { b.position.set(0.72, 0.28, -0.5).applyMatrix4(rigs[o.id].body.matrixWorld); } else b.position.set(s.prev.x + (s.pos.x - s.prev.x) * kf, s.prev.y + (s.pos.y - s.prev.y) * kf, s.prev.z + (s.pos.z - s.prev.z) * kf);
    spin.copy(b.position).sub(prev); prev.copy(b.position); if (!o) { b.rotation.x += spin.z * 0.9; b.rotation.z -= spin.x * 0.9; } const d = b.position.distanceTo(cam); b.scale.setScalar(o ? 0.86 : 1 + clamp((d - 25) / 70, 0, 0.75)); halo.position.copy(b.position); halo.scale.setScalar((o ? 1.7 : 2.6) * (1 + d / 55)); halo.material.opacity = o ? 0.32 : 0.7;
    const h = Math.max(0, b.position.y); ring.position.set(b.position.x, 0.07, b.position.z); ring.scale.setScalar(0.75 + h * 0.055); ring.visible = !s.dead; trails.add(20, b.position, o ? 0 : 0.85, [1.4, 1.15, 0.6], dt, 0.2);
  } };
}

export function buildWind(scene) {   // rafale (trois anneaux et leur sillage) et couloir de vent
  const mk = (geo, fs, u) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: T, a: { value: 0 }, c: { value: new THREE.Color(1, 1, 1) }, ...u }, vertexShader: 'varying vec2 vUv; varying vec3 n,e; void main(){ vUv=uv; vec4 q=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; e=q.xyz; gl_Position=projectionMatrix*q; }', fragmentShader: 'uniform float uT,a; uniform vec3 c; varying vec2 vUv; varying vec3 n,e; void main(){ ' + fs + ' }' })); m.visible = false; m.frustumCulled = false; m.renderOrder = 4; scene.add(m); return m; };
  const gates = [0, 1, 2].map(() => mk(new THREE.TorusGeometry(4.5, 0.2, 10, 56), 'float f=.6+.4*sin(vUv.x*75.-uT*9.); gl_FragColor=vec4(c*(f*1.5+.5)*a,1.);')), discs = [0, 1, 2].map(() => mk(new THREE.CircleGeometry(4.4, 40), 'vec2 q=vUv*2.-1.; float r=length(q),g=atan(q.y,q.x); float s=pow(.5+.5*sin(g*5.+r*9.-uT*5.),4.)*r*r; gl_FragColor=vec4(c*s*.32*a,1.);'));
  const flow = 'float s=0.; for(int i=0;i<3;i++){ float k=float(i); float l=fract(sin(floor(vUv.y*(14.+k*9.))*(91.7+k*13.))*437.5); s+=pow(max(0.,sin((vUv.x*(5.+k*2.)-uT*(1.5+l*1.6)+l)*6.2832)),14.)*step(.45,l); } float f=pow(1.-abs(dot(normalize(n),normalize(e))),1.5); float en=smoothstep(0.,.06,vUv.x)*smoothstep(1.,.92,vUv.x); gl_FragColor=vec4(c*(s*.75+f*.28)*en*a,1.);';
  let path = null, tube = null; const up = new THREE.Vector3();
  const set = (m, geo) => { m.geometry.dispose(); m.geometry = geo; }; path = mk(new THREE.BufferGeometry(), flow); tube = mk(new THREE.BufferGeometry(), flow);
  let raceA = 0, corA = 0, race = null, cor = null;
  return { update(sim, dt, scout) {
    if (sim.race && sim.race !== race) { race = sim.race; const p = race.gates.map((g) => new THREE.Vector3(g.pos.x, g.pos.y, g.pos.z)), curve = new THREE.CatmullRomCurve3([p[0].clone().add(new THREE.Vector3(p[0].x * 0.5, 6, 26)), ...p, p[2].clone().add(new THREE.Vector3(p[2].x * 0.4, 8, 12))]); set(path, new THREE.TubeGeometry(curve, 90, 0.75, 10)); race.gates.forEach((g, i) => { curve.getTangentAt([0.28, 0.52, 0.78][i], up); for (const m of [gates[i], discs[i]]) { m.position.copy(p[i]); m.lookAt(p[i].x + up.x, p[i].y + up.y * 0.4, p[i].z + up.z); } }); }
    raceA += ((sim.race ? 1 : 0) - raceA) * Math.min(1, dt * 4); path.visible = raceA > 0.02; path.material.uniforms.a.value = raceA; path.material.uniforms.c.value.setRGB(1.0, 0.95, 0.6);
    gates.forEach((g, i) => { const nx = race ? race.next[0] : 0, cur = i === nx; for (const m of [g, discs[i]]) { m.visible = raceA > 0.02; m.material.uniforms.a.value = raceA * (i < nx ? 0.16 : cur ? 0.95 : 0.4); m.material.uniforms.c.value.setRGB(...(cur ? [1.3, 1.05, 0.35] : [0.5, 0.9, 1.1])); } g.scale.setScalar(cur && scout ? 1 + Math.sin(T.value * 7) * 0.04 : 1); });
    if (sim.corridor && sim.corridor !== cor) { cor = sim.corridor; const a = new THREE.Vector3(cor.a.x, cor.a.y, cor.a.z), b = new THREE.Vector3(cor.b.x, cor.b.y, cor.b.z); set(tube, new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 30, cor.r * 0.82, 22)); tube.material.uniforms.c.value.setRGB(...(cor.team ? [1.4, 0.75, 0.25] : [0.45, 0.85, 1.5])); }
    corA += ((sim.corridor ? Math.min(1, sim.corridor.t / 1.5) : 0) - corA) * Math.min(1, dt * 5); tube.visible = corA > 0.02; tube.material.uniforms.a.value = corA;
  } };
}
