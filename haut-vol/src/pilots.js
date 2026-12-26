// Ailes de course et voltigeurs articulés, ballon, traînées, anneaux de course et couloir de vent.
import * as THREE from 'three';
import { Geo, col } from './geo.js';
import { pbr } from './textures.js';
import { T } from './world.js';
import { F } from './sim.js';

const DARK = col('#23262c'), WOOD = col('#a8693a'), PALE = col('#d9b27c'), BRASS = col('#d8a748'), LEATHER = col('#5b3420'), SKIN = col('#c98d66');
function teamParts(team) {           // cinq pièces articulées, répétées pour les cinq joueurs
  const C = team ? col('#f08212') : col('#1d53dc'), D = team ? col('#8f3f06') : col('#0e2a78'), W = col('#f3ecdc'), g = (rm, c) => { const o = new Geo(); o.rm = rm; o.color = c; return o; };
  // -- coque : bois lamellé, selle basse, dérive --
  const h = g([0.38, 0.05], WOOD); h.push(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).lathe([[0.01, -1.75], [0.13, -1.6], [0.25, -1.0], [0.31, -0.2], [0.3, 0.5], [0.22, 1.2], [0.1, 1.68], [0.01, 1.8]], 16, { sz: 0.78, cs: [D, D, C, WOOD, PALE, WOOD, C, C] }).pop();
  h.rm = [0.25, 0.95]; for (const [z, r] of [[-1.3, 0.21], [-0.62, 0.297], [0.98, 0.262]]) h.cyl([0, 0, z - 0.035], [0, 0, z + 0.035], r, r, 16, { c: BRASS, flat: 0.8 }); h.cyl([0, 0, 1.55], [0, 0, 1.98], 0.13, 0.2, 14, { c: BRASS, caps: false }); h.cyl([0, 0, 1.96], [0, 0, 1.6], 0.17, 0.09, 12, { c: DARK });
  h.rm = [0.55, 0]; h.ball(0, 0.27, 0.3, 0.25, 0.11, 0.56, 14, 8, { c: LEATHER }); h.ball(0, 0.38, 0.78, 0.2, 0.14, 0.14, 12, 7, { c: LEATHER }); h.cyl([0, 0.15, -0.5], [0, 0.58, -0.68], 0.045, 0.035, 8, { c: DARK }); h.cyl([-0.36, 0.6, -0.66], [0.36, 0.6, -0.66], 0.035, 0.035, 8, { c: DARK }); for (const s of [-1, 1]) h.cyl([s * 0.22, 0.6, -0.66], [s * 0.38, 0.6, -0.66], 0.05, 0.05, 8, { c: LEATHER });
  const fin = (p, t, c) => { for (const s of [1, -1]) { const q = p.map(([y, z]) => [s * t, y, z]); if (s < 0) q.reverse(); h.quad(q[0], q[1], q[2], q[3], { col: c }); } for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; h.quad([t, a[0], a[1]], [-t, a[0], a[1]], [-t, b[0], b[1]], [t, b[0], b[1]], { col: W }); } }; fin([[0.14, 1.0], [0.78, 1.62], [0.78, 1.9], [0.1, 1.72]], 0.026, C); fin([[-0.14, 1.72], [-0.46, 1.8], [-0.46, 1.6], [-0.14, 1.12]], 0.022, D);
  for (const s of [-1, 1]) { h.cyl([s * 0.16, -0.16, 0.35], [s * 0.34, -0.2, 0.62], 0.03, 0.03, 6, { c: DARK }); h.cyl([s * 0.3, -0.38, -0.7], [s * 0.3, -0.38, 0.9], 0.028, 0.028, 6, { c: BRASS }); h.cyl([s * 0.16, -0.15, -0.3], [s * 0.3, -0.38, -0.3], 0.024, 0.024, 6, { c: DARK }); h.cyl([s * 0.16, -0.15, 0.6], [s * 0.3, -0.38, 0.6], 0.024, 0.024, 6, { c: DARK }); }
  // -- aile droite (la gauche est son miroir) : profil bombé, nervures, bandes d'équipe --
  const wing = (m) => { const w = g([0.6, 0], C); if (m < 0) w.push(new THREE.Matrix4().makeScale(-1, 1, 1)); const N = 8, K = 10, S = 1.62, at = (i, j, up) => { const t = i / N, ch = 1.02 - 0.5 * t ** 1.4, z0 = -0.42 + 0.42 * t * t, k = j / K, th = 0.075 * (1 - 0.6 * t) * Math.sin(Math.PI * k ** 0.6) + 0.006; return [t * S, (up ? th : -th * 0.35) + 0.1 * t * t + 0.05 * Math.sin(k * Math.PI), z0 + k * ch]; };
    const paint = (i, j) => (j < 1 ? PALE : i === 5 ? W : i === 6 ? D : j > 8 ? D : C); for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) for (const up of [1, 0]) { const a = at(i, j, up), b = at(i, j + 1, up), c = at(i + 1, j + 1, up), d = at(i + 1, j, up); const Q = up ? [a, b, c, d] : [a, d, c, b]; w.rm = j < 1 ? [0.35, 0.05] : [0.62, 0]; w.quad(...Q, { col: paint(i, j), k: up ? [1, 1, 1, 1] : [0.8, 0.8, 0.8, 0.8] }); }
    w.rm = [0.35, 0.05]; for (let i = 1; i < N; i += 2) for (let j = 1; j < K; j += 2) { const a = at(i, j, 1), b = at(i, Math.min(K, j + 2), 1); w.beam([a[0], a[1] + 0.004, a[2]], [b[0], b[1] + 0.004, b[2]], 0.022, 0.016, { c: PALE }); } const tip = at(N, 4, 1); w.cyl([tip[0], tip[1] - 0.02, -0.02], [tip[0] + 0.08, tip[1] + 0.3, 0.42], 0.05, 0.02, 8, { c: W }); w.cyl([tip[0], tip[1], -0.03], [tip[0], tip[1], 0.52], 0.035, 0.03, 8, { c: BRASS });
    w.rm = [0.3, 0.9]; w.cyl([0.02, -0.12, 0.05], [0.85, 0.02, 0.1], 0.022, 0.022, 6, { c: BRASS }); if (m < 0) w.pop(); return w; };
  // -- buste, bassin et jambes repliées --
  const b = g([0.78, 0], C), limb = (a, e, ra, rb, c) => { b.cyl(a, e, ra, rb, 10, { c, caps: false }); b.ball(...e, rb, rb, rb, 10, 6, { c }); };
  b.ball(0, 0.5, 0.36, 0.2, 0.17, 0.2, 12, 8, { c: D }); b.cyl([0, 0.52, 0.34], [0, 0.78, 0.02], 0.185, 0.2, 14, { c: C, cb: C, caps: false }); b.cyl([0, 0.78, 0.02], [0, 0.98, -0.2], 0.2, 0.185, 14, { c: C, cb: W, caps: false }); b.ball(0, 0.98, -0.21, 0.2, 0.13, 0.15, 14, 8, { c: W }); for (const s of [-1, 1]) b.ball(s * 0.2, 0.97, -0.2, 0.105, 0.105, 0.105, 10, 7, { c: D });
  b.rm = [0.5, 0]; b.cyl([0, 0.545, 0.31], [0, 0.6, 0.24], 0.2, 0.205, 14, { c: LEATHER, caps: false }); b.at(0, 0.88, 0.1, 0, -0.86).box(0, 0, 0, 0.23, 0.3, 0.05, { c: W }).box(team ? 0 : -0.0, 0, 0.03, 0.06, 0.22, 0.02, { c: D }).pop(); b.cyl([0, 1.0, -0.23], [0, 1.1, -0.3], 0.075, 0.07, 10, { c: SKIN, caps: false }); b.rm = [0.78, 0]; b.cyl([0.06, 0.98, -0.12], [0.02, 1.07, 0.24], 0.05, 0.02, 6, { c: team ? D : W });
  for (const s of [-1, 1]) { limb([s * 0.12, 0.47, 0.32], [s * 0.3, 0.2, -0.12], 0.118, 0.085, D); limb([s * 0.3, 0.2, -0.12], [s * 0.33, -0.1, 0.5], 0.082, 0.056, W); b.rm = [0.45, 0]; b.cyl([s * 0.318, 0.02, 0.24], [s * 0.33, -0.1, 0.52], 0.082, 0.068, 10, { c: LEATHER }); b.ball(s * 0.335, -0.16, 0.57, 0.062, 0.13, 0.08, 10, 7, { c: LEATHER }); b.ball(s * 0.3, 0.22, -0.16, 0.085, 0.085, 0.05, 8, 6, { c: BRASS }); b.rm = [0.78, 0]; }
  // -- tête : casque, visière, protège-nuque --
  const k = g([0.3, 0.05], C); k.ball(0, 0.13, 0.0, 0.155, 0.17, 0.185, 18, 12, { c: C }); k.ball(0, 0.285, 0.02, 0.022, 0.02, 0.16, 8, 6, { c: W }); k.rm = [0.7, 0]; k.ball(0, 0.055, -0.075, 0.105, 0.115, 0.11, 12, 8, { c: SKIN }); k.rm = [0.08, 0.75]; k.ball(0, 0.135, -0.085, 0.132, 0.062, 0.115, 16, 8, { c: col(team ? '#2a3f4c' : '#c98422') }); k.rm = [0.5, 0]; k.cyl([0, 0.16, 0.12], [0, 0.0, 0.17], 0.12, 0.13, 12, { c: LEATHER, caps: false });
  // -- bras : longueur 1 vers -z, léger coude --
  const a = g([0.78, 0], D), J = [0, -0.1, -0.5]; a.cyl([0, 0, 0], J, 0.088, 0.066, 10, { c: C, caps: false }); a.ball(...J, 0.068, 0.068, 0.068, 10, 6, { c: D }); a.cyl(J, [0, 0, -0.9], 0.064, 0.048, 10, { c: W, caps: false }); a.rm = [0.5, 0]; a.cyl([0, -0.03, -0.76], [0, 0, -0.9], 0.07, 0.055, 10, { c: LEATHER, caps: false }); a.ball(0, 0, -0.96, 0.06, 0.045, 0.085, 10, 6, { c: LEATHER });
  return { hull: h.build(), wingR: wing(1).build(), wingL: wing(-1).build(), body: b.build(), head: k.build(), arm: a.build() };
}

export function buildPilots(scene, tex) {
  const mat = pbr(null, { vertexRM: true, normalMap: tex.cloth.normalMap, normalScale: new THREE.Vector2(0.22, 0.22), envMap: scene.environment, envMapIntensity: 1.35, gloss: 0.7, key: 'pilot' });
  const parts = [0, 1].map((t) => { const g = teamParts(t), o = {}; for (const n in g) { const m = new THREE.InstancedMesh(g[n], mat, n === 'arm' ? 10 : 5); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); o[n] = m; } return o; });
  const hi = new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: '#fff3c4', fog: false }), hu = { value: 0.05 }; hi.onBeforeCompile = (s) => { s.uniforms.th = hu; s.vertexShader = 'uniform float th;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=normalize(normal)*th;'); };
  const outline = {}; for (const n in parts[0]) { const m = new THREE.InstancedMesh(parts[0][n].geometry, hi, n === 'arm' ? 2 : 1); m.frustumCulled = false; m.visible = false; scene.add(m); outline[n] = m; }
  // squelette : une hiérarchie par joueur sert seulement à calculer les matrices
  const rigs = []; for (let i = 0; i < 10; i++) { const o = (p, x = 0, y = 0, z = 0) => { const n = new THREE.Object3D(); n.position.set(x, y, z); if (p) p.add(n); return n; }; const root = o(null), hull = o(root), wingR = o(hull, 0.24, 0.02, 0.05), wingL = o(hull, -0.24, 0.02, 0.05), body = o(hull), head = o(body, 0, 1.08, -0.31), armR = o(body, 0.21, 0.97, -0.21), armL = o(body, -0.21, 0.97, -0.21); root.rotation.order = 'YXZ'; rigs.push({ root, hull, wingR, wingL, body, head, armR, armL, reach: 0, wing: 0 }); }
  const v = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0), aim = (arm, x, y, z) => { v.set(x, y, z).sub(arm.position); const L = v.length(); arm.rotation.order = 'YXZ'; arm.rotation.set(Math.asin(v.y / L), Math.atan2(-v.x, -v.z), 0); arm.scale.set(1, 1, L); };
  const lerp = (a, b, k) => a + (b - a) * k, la = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

  // pointe d'échappement lumineuse pendant le sprint : losanges de choc
  const jg = new THREE.ConeGeometry(0.2, 1, 12, 1, true); jg.rotateX(Math.PI / 2); jg.translate(0, 0, 0.5); const jm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: T }, vertexShader: 'attribute float pw; varying float z,p,t; varying vec3 n,e; void main(){ z=position.z; p=pw; t=instanceMatrix[3].x; mat4 m=modelViewMatrix*instanceMatrix; n=mat3(m)*normal; vec4 q=m*vec4(position,1.); e=q.xyz; gl_Position=projectionMatrix*q; }', fragmentShader: 'uniform float uT; varying float z,p,t; varying vec3 n,e; void main(){ float f=abs(dot(normalize(n),normalize(e))); float d=pow(abs(sin(z*17.-uT*2.)),6.)*(1.-z); vec3 c=mix(vec3(.35,.55,1.6),vec3(1.7,1.1,2.),d); float a=(d*2.2+.55*(1.-z))*f*f*(1.-z)*p*(.85+.15*sin(uT*70.+t)); gl_FragColor=vec4(c*a*1.6,1.); }' });
  const jets = new THREE.InstancedMesh(jg, jm, 10); const pw = new THREE.InstancedBufferAttribute(new Float32Array(10), 1); jg.setAttribute('pw', pw); jets.frustumCulled = false; scene.add(jets);
  const trails = new Trails(scene, 21, 26), boost = new Float32Array(10), m4 = new THREE.Matrix4(), s4 = new THREE.Matrix4();

  return { rigs, trails, mat,
    update(sim, k, dt, target, camPos, clear = 0) {
      for (const p of sim.players) {
        const r = rigs[p.id], P = parts[p.team], i = p.slot;
        if (!p.active) { for (const n in P) { if (n === 'arm') { P.arm.setMatrixAt(i * 2, zero); P.arm.setMatrixAt(i * 2 + 1, zero); } else P[n].setMatrixAt(i, zero); } jets.setMatrixAt(p.id, zero); trails.kill(p.id * 2); trails.kill(p.id * 2 + 1); continue; }
        const t = T.value + p.id * 1.7, tumble = p.stun > 0.05 && p.slot !== 2 ? Math.sin(p.stun * 8) * 0.9 : 0;
        r.root.position.set(lerp(p.prev.x, p.pos.x, k), lerp(p.prev.y, p.pos.y, k) + Math.sin(t * 2.3) * 0.05, lerp(p.prev.z, p.pos.z, k));
        r.root.rotation.set(la(p.ppitch, p.pitch, k), la(p.pyaw, p.yaw, k), la(p.proll, p.roll, k) + tumble); r.root.scale.setScalar(clear && r.root.position.distanceTo(camPos) < clear ? 0.001 : 1.18);
        const lean = clamp1(p.turn), climb = p.pitch; r.wing = lerp(r.wing, lean, Math.min(1, dt * 7)); const flap = Math.sin(t * 5) * 0.025;
        r.wingR.rotation.set(-r.wing * 0.3 - climb * 0.16, -Math.max(0, p.speed - 20) * 0.022, 0.12 + flap - r.wing * 0.22); r.wingL.rotation.set(r.wing * 0.3 - climb * 0.16, Math.max(0, p.speed - 20) * 0.022, -0.12 - flap - r.wing * 0.22);
        r.body.rotation.set(-0.04 - Math.max(0, p.speed - 18) * 0.008, 0, -r.wing * 0.2); r.body.position.x = r.wing * 0.05; r.head.rotation.set(0.12 + climb * 0.3, -r.wing * 0.5, r.wing * 0.28);
        const has = sim.ball.owner === p, want = has ? 1 : p.reach > 0 || p.catchFx > 0 ? 0.8 : 0; r.reach = lerp(r.reach, want, Math.min(1, dt * 14)); const q = r.reach; aim(r.armL, -0.3, 0.6, -0.66);
        aim(r.armR, lerp(0.3, 0.62, q), lerp(0.6, has ? 0.32 : 0.95, q), lerp(-0.66, has ? -0.42 : -0.95, q)); r.root.updateMatrixWorld(true);
        for (const n of ['hull', 'wingR', 'wingL', 'body', 'head']) P[n].setMatrixAt(i, r[n].matrixWorld); P.arm.setMatrixAt(i * 2, r.armR.matrixWorld); P.arm.setMatrixAt(i * 2 + 1, r.armL.matrixWorld);
        const on = p.sprintT > 0 || p.inWind > 0.3 || p.charge > 0 ? 1 : 0; boost[p.id] = lerp(boost[p.id], on, Math.min(1, dt * (on ? 12 : 4))); const L = boost[p.id]; jets.setMatrixAt(p.id, m4.copy(r.hull.matrixWorld).multiply(s4.makeScale(1, 1, 0.01 + L * 3.4).setPosition(0, 0, 1.86))); pw.array[p.id] = L;
        const a = clamp((p.speed - 15) / 14, 0, 1) * 0.55 + Math.abs(r.wing) * 0.4 + L * 0.3; for (const s of [0, 1]) { v.set(s ? -1.62 : 1.62, 0.1, 0.45).applyMatrix4(s ? r.wingL.matrixWorld : r.wingR.matrixWorld); trails.add(p.id * 2 + s, v, a, p.team ? [1.0, 0.72, 0.42] : [0.62, 0.78, 1.0], dt, 0.075); }
      }
      for (const P of parts) for (const n in P) P[n].instanceMatrix.needsUpdate = true; jets.instanceMatrix.needsUpdate = true; pw.needsUpdate = true;
      for (const n in outline) outline[n].visible = !!target; if (target) { const r = rigs[target.id]; hu.value = 0.028 + r.root.position.distanceTo(camPos) * 0.0032; outline.arm.setMatrixAt(0, r.armR.matrixWorld); outline.arm.setMatrixAt(1, r.armL.matrixWorld); for (const n of ['hull', 'wingR', 'wingL', 'body', 'head']) outline[n].setMatrixAt(0, r[n].matrixWorld); for (const n in outline) outline[n].instanceMatrix.needsUpdate = true; }
    } };
}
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
