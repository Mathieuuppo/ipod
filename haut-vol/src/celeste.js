// L'Arène Céleste : un stade de marbre posé sur une île, la nuit, au-dessus d'une mer de nuages.
import * as THREE from 'three';
import { Geo, col } from './geo.js';
import { pbr, NOISE_U } from './textures.js';
import { sunGLSL, T } from './arena.js';
import { GAO, TURF, buildSky, grassBlades, BLADES, noise } from './world.js';
import { AO_SIZE, Occlusion, bakedChunks } from './bake.js';
import { Beams, bakeLight } from './lightvol.js';
import { PITCH, Windows } from './tower.js';
import { buildCrowd } from './crowd.js';
import { PER, TEAM, WIND, flag, flapPanel, hang, net, rim } from './stadium.js';
import { F } from './sim.js';

const COB = col('#27459a'), SAF = col('#c9661b'), PALE = [1, 1, 1], SHADE = [0.62, 0.65, 0.74], DEEP = [0.2, 0.23, 0.34], GOLD = col('#d9a845');
const ICE = [1.1, 2.4, 3.6], WARM = [3.6, 2.1, 0.85], BLUE = [0.35, 0.95, 3.6], FIRE = [3.8, 1.25, 0.22];
const D0 = 2.2, BASE = 2.5, RISE = 0.78, DEPTH = 0.98, ROWS = 9, TOP = BASE + ROWS * RISE, BACK = D0 + 0.6 + ROWS * DEPTH, UP = 8, Y2 = 18.6, D2 = 13.4, EDGE = 27;

// ---------- Ciel de nuit ----------
const SKY = /* glsl */`
vec3 sky(vec3 d){ float y=max(d.y,0.), s=max(dot(d,SUN),0.); vec3 c=mix(vec3(.052,.088,.180),vec3(.016,.030,.085),smoothstep(0.,.24,y)); c=mix(c,vec3(.0035,.0065,.026),smoothstep(.14,.8,y));
  c+=vec3(.16,.26,.46)*.34*pow(s,9.)+vec3(.7,.85,1.)*.7*pow(s,90.); c+=vec3(.005,.050,.036)*exp(-pow((y-.34)*4.2,2.))*(.35+.65*max(0.,dot(normalize(d.xz+1e-4),vec2(.45,-.89))));
  float b=fb(vec2(atan(d.z,d.x)/6.2831853,y*1.4),vec2(5.,4.),5); c+=vec3(.022,.036,.075)*smoothstep(.45,.8,b)*exp(-y*5.); if(d.y<0.) c=mix(c,vec3(.050,.080,.155),smoothstep(0.,-.1,d.y)); return c; }`;
const STARS = /* glsl */`
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 stars(vec3 n,float k){ vec3 q=n*k, i=floor(q); float h=h31(i); if(h<.955) return vec3(0.); vec3 o=vec3(h31(i+3.),h31(i+7.),h31(i+11.))*.6+.2; float d=length(fract(q)-o); float m=pow(h31(i+19.),5.); return mix(vec3(.65,.8,1.),vec3(1.,.86,.66),h31(i+5.))*smoothstep(.17,.02,d)*(.35+4.5*m)*(.75+.25*sin(uT*(1.5+h31(i+2.)*3.)+h*900.)); }
vec3 aurora(vec3 n){ if(n.y<.06) return vec3(0.); vec3 c=vec3(0.); for(int i=0;i<7;i++){ float h=1.+float(i)*.13; vec2 p=n.xz/(n.y+.12)*h; float a=texture2D(hvNoise,p*.035+vec2(uT*.0016,.21)).g, b=texture2D(hvNoise,vec2(p.x*.16+a*.5,p.y*.02+uT*.004)).a; float r=smoothstep(.13,0.,abs(a-.5))*(.35+.65*b); c+=mix(vec3(.05,.95,.52),vec3(.42,.16,.95),float(i)/6.)*r*exp(-float(i)*.28); } return c*.17*smoothstep(.06,.22,n.y)*smoothstep(1.,.5,n.y)*(.25+.75*smoothstep(-.5,.7,dot(normalize(n.xz),vec2(.45,-.89)))); }`;
const DOME = /* glsl */`
 float vis=smoothstep(.02,.22,n.y); c+=(stars(n,70.)+stars(n,150.)*.55)*vis*(1.-smoothstep(.985,.995,s)); c+=aurora(n);
 // la lune : disque granuleux, mers sombres, halo
 vec3 mu=normalize(cross(vec3(0.,1.,0.),MOON)), mv=cross(MOON,mu); vec2 m=vec2(dot(n,mu),dot(n,mv))/.082; float r=length(m); if(s>0.&&r<1.05){ float z=sqrt(max(0.,1.-r*r)); vec2 q=m*(1.25-.25*z); float ma=texture2D(hvNoise,q*.16+.31).g*.65+texture2D(hvNoise,q*.55).b*.35; vec3 mo=mix(vec3(.95,1.02,1.15),vec3(.42,.52,.72),smoothstep(.42,.72,ma))*(.55+.45*z)*2.5; c=mix(c,mo,1.-smoothstep(.97,1.02,r)); } c+=vec3(.22,.34,.60)*(.42*exp(-max(r-1.,0.)*2.6)+.09*exp(-max(r-1.,0.)*.7))*step(0.,s);`;

// ---------- Mer de nuages et îles ----------
function clouds(scene, q) {
  const A0 = [96, 160, 160, 320][q], R0 = [40, 64, 64, 128][q], p = [], ix = []; for (let j = 0; j <= R0; j++) for (let i = 0; i <= A0; i++) { const a = i / A0 * Math.PI * 2, r = 20 + (j / R0) ** 2 * 2350; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); if (i < A0 && j < R0) { const k = j * (A0 + 1) + i; ix.push(k, k + 1, k + A0 + 1, k + 1, k + A0 + 2, k + A0 + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  const H = 'float ch(vec2 p){ vec2 w=vec2(uT*1.1,uT*.6); float a=texture2D(hvNoise,(p+w)/760.).g, b=texture2D(hvNoise,(p-w*.6)/290.).b, c=texture2D(hvNoise,(p+w*1.7)/110.).b; return a*46.+b*22.+c*7.; }';
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: T, hvNoise: NOISE_U },
    vertexShader: `uniform float uT; uniform sampler2D hvNoise; varying vec3 vW;\n#include <fog_pars_vertex>\n${H}\nvoid main(){ vec3 p=position; p.y=-128.+ch(p.xz)*smoothstep(2300.,900.,length(p.xz)); vW=p; vec4 mvPosition=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `uniform float uT; uniform sampler2D hvNoise; varying vec3 vW;\n#include <fog_pars_fragment>\n${H}\nvoid main(){ vec2 p=vW.xz; float e=5.+length(vW-cameraPosition)*.02, h=ch(p); vec3 n=normalize(vec3(h-ch(p+vec2(e,0.)),e*1.5,h-ch(p+vec2(0.,e)))); vec3 S=${sunGLSL}, v=normalize(cameraPosition-vW); float l=max(dot(n,S)*.8+.2,0.), w=smoothstep(18.,62.,h), r=pow(1.-max(dot(n,v),0.),3.);
      vec3 c=mix(vec3(.008,.014,.040),vec3(.050,.080,.155),w)*(.5+.5*n.y)+vec3(.40,.54,.80)*l*l*w*.36+vec3(.20,.32,.52)*r*.14*w; c+=vec3(.62,.27,.08)*exp(-dot(p,p)/46000.)*w*.34; gl_FragColor=vec4(c,1.);\n#include <fog_fragment>\n}` }));
  m.frustumCulled = false; scene.add(m);
}
const rockMat = () => { const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vG=normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vG;').replace('#include <color_fragment>', 'vec4 a=texture2D(hvNoise,vec2(vW.x+vW.z,vW.y*1.7)/64.), b=texture2D(hvNoise,vec2(vW.x-vW.z,vW.y*.35)/19.); float up=normalize(vG).y; diffuseColor.rgb=mix(vec3(.10,.115,.16),vec3(.34,.36,.43),a.g*.55+b.b*.45)*(.55+.6*b.a); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.13,.085)*(.6+b.b),smoothstep(.62,.85,up+(a.b-.5)*.3));'); }; return m; };
function rock(outline, depth, seed, na, nl, top = true) {      // dessous d'île : falaises puis pointe déchiquetée
  const p = [], ix = [], n3 = (a, j) => noise(Math.cos(a) * 3.1 + seed * 7 + j * 0.55, Math.sin(a) * 3.1 + j * 0.31) - 0.5, n4 = (a, j) => noise(Math.cos(a) * 9 + seed * 3, Math.sin(a) * 9 + j * 0.9) - 0.5;
  for (let j = 0; j <= nl; j++) { const t = j / nl, k = (1 - t) ** 0.72 * (1 - 0.18 * Math.sin(t * 9)); for (let i = 0; i <= na; i++) { const a = (i % na) / na * Math.PI * 2, [x, z] = outline(a), w = j ? k * (1 + n3(a, j) * 0.42 + n4(a, j) * 0.16) : 1; p.push(x * w, -t * depth * (1 + n3(a, 2) * 0.5) - (j ? n4(a, j) * depth * 0.05 : 0), z * w); if (i < na && j < nl) { const q = j * (na + 1) + i; ix.push(q, q + 1, q + na + 1, q + 1, q + na + 2, q + na + 1); } } }
  if (top) { const c = p.length / 3; p.push(0, depth * 0.05, 0); for (let i = 0; i < na; i++) ix.push(c, i + 1, i); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}

// ---------- Terrain ----------
function pitch(scene, tex) {
  const NA = 104, NR = 10, p = [0, 0, 0], ix = []; for (let j = 1; j <= NR; j++) for (let i = 0; i < NA; i++) { const [x, z] = rim(i / NA * PER, D0 + 0.2); p.push(x * j / NR, 0, z * j / NR); const k = 1 + (j - 1) * NA + i, n = 1 + (j - 1) * NA + (i + 1) % NA; if (j === 1) ix.push(0, n, k); else ix.push(k - NA, n - NA, k, n - NA, n, k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { gA: { value: tex.grass.map }, gN: { value: tex.grass.normalMap }, gO: GAO, uT: T });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D gA,gN,gO; uniform float uT; float gao; vec3 gE;\n${TURF}\nfloat ln(float d,float w){ float f=fwidth(d)+.001; return 1.-smoothstep(w-f,w+f,abs(d)); }`)
      .replace('#include <map_fragment>', `vec2 p=vW.xz; vec3 a=texture2D(gA,p/6.).rgb, b=texture2D(gA,p.yx/17.+.3).rgb; vec4 tf=turf(p); float dis=length(p), ov=pow(abs(p.x)/${(F.A + 1.5).toFixed(1)},2.4)+pow(abs(p.y)/${(F.B + 1.5).toFixed(1)},2.4);
      // tonte en couronnes, étoile au centre
      float ang=atan(p.y,p.x), st=smoothstep(-.2,.2,sin(pow(ov,.4166)*34.)), star=step(dis,12.*(.62+.38*abs(cos(ang*4.)))*1.0)*step(dis,11.6);
      vec3 c=mix(vec3(.030,.112,.050),vec3(.062,.190,.080),mix(st,1.-st,star))*(.45+(a.g*.6+b.g*.6)*2.8)*(.8+.4*tf.x);
      float line=max(ln(dis-12.,.15),ln(p.y,.13)*step(12.,dis)); line=max(line,ln(length(vec2(p.x/8.4,(abs(p.y)-${F.GOAL_Z}.)/5.4))-1.,.026)); line=max(line,ln(abs(p.y)-${F.GOAL_Z}.,.12)*step(abs(p.x),14.)); line=max(line,1.-smoothstep(.7,.8,dis)); line=max(line,ln(ov-.955,.0050));
      vec3 side=p.y>0.?vec3(.10,.34,1.3):vec3(1.35,.42,.07); side=mix(vec3(.42,.85,1.1),side,smoothstep(3.,30.,abs(p.y))); gE=side*line*(.62+.10*sin(uT*1.3+dis*.12)); gE+=c*side*smoothstep(.70,1.08,ov)*1.5;
      vec2 ou=p/vec2(${AO_SIZE[0]}.,${AO_SIZE[1]}.)+.5; gao=mix(1.,texture2D(gO,ou).r,.92); diffuseColor.rgb=c;`)
      .replace('#include <normal_fragment_maps>', 'vec3 tn=texture2D(gN,vW.xz/6.).xyz*2.-1.; normal=normalize((viewMatrix*vec4(tn.x*.5*(1.-smoothstep(20.,120.,length(vViewPosition))),1.,-tn.y*.5,0.)).xyz);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse*=gao; reflectedLight.directDiffuse*=mix(.55,1.,gao); reflectedLight.directSpecular*=.4; totalEmissiveRadiance+=gE;'); };
  const M = new THREE.Mesh(g, m); M.receiveShadow = true; scene.add(M);
}

export function buildCelesteWorld(renderer, scene, tex, q) {
  { const w = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); w.needsUpdate = true; GAO.value = w; }
  buildSky(renderer, scene, q, SKY, DOME, `const vec3 MOON=${sunGLSL};\n${STARS}`); clouds(scene, q); pitch(scene, tex);
  const mat = rockMat(), N = [72, 120, 120, 240][q], out = Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), X = F.A + EDGE + 3, Z = F.B + EDGE + 3, r = (Math.abs(c / X) ** 2.3 + Math.abs(s / Z) ** 2.3) ** (-1 / 2.3) * (1 + (noise(c * 5 + 9, s * 5) - 0.5) * 0.1); return [c * r, s * r]; });
  const isle = new THREE.Mesh(rock((a) => out[Math.round(a / 6.2831853 * N) % N], 118, 1, N, [12, 18, 18, 40][q], false), mat); isle.position.y = -0.7; isle.receiveShadow = true; scene.add(isle);
  // archipel : rochers suspendus, coiffés d'herbe et de cristaux
  const gl = new Geo(), R = []; const forms = [2, 3, 4].map((s) => rock((a) => { const r = 20 * (0.75 + noise(Math.cos(a) * 2 + s * 5, Math.sin(a) * 2) * 0.55); return [Math.cos(a) * r, Math.sin(a) * r]; }, 44, s, 28, 8));
  for (let i = 0; i < 16; i++) { const a = i * 2.4 + 0.5, r = 190 + (i * 67 % 330), k = 0.45 + (i * 37 % 100) / 78, y = -62 + (i * 53 % 105), M = new THREE.Mesh(forms[i % 3], mat); M.position.set(Math.cos(a) * r, y, Math.sin(a) * r * 1.15); M.scale.setScalar(k); M.rotation.y = i; M.matrixAutoUpdate = false; M.updateMatrix(); scene.add(M);
    for (let j = 0; j < 5; j++) { const b = j * 1.9 + i, d = 9 * k * (0.3 + j * 0.16), h = (3 + (i * 7 + j * 5) % 7) * k; gl.at(M.position.x + Math.cos(b) * d, y + 0.8 * k, M.position.z + Math.sin(b) * d, b, 0.25 * Math.sin(b * 3)).lathe([[0.01, 0], [0.8 * k, h * 0.25], [0.01, h]], 5, { facet: true, c: j % 2 ? ICE.map((x) => x * 0.55) : [1.1, 0.7, 2.4] }).pop(); } }
  R.push(new THREE.Mesh(gl.build(), new THREE.MeshBasicMaterial({ vertexColors: true }))); scene.add(...R);
  const blades = grassBlades(scene, BLADES[q], q); return { water: { userData: { reflect() {} } }, blades, counts: {} };
}

// ---------- Tribunes, flèches et portique ----------
export function buildCeleste(renderer, scene, tex, q) {
  const marble = new Geo(), stone = new Geo(), metal = new Geo(), cloth = new Geo(), glow = new Geo(), seats = [], fans = [], blobs = [], lamps = [], heads = [], wins = new Windows();
  marble.bevel = q ? 0.05 : 0; marble.grain = stone.grain = false; metal.rm = [0.3, 0.95]; metal.color = GOLD; cloth.rm = [0.85, 0]; glow.color = ICE;
  const nb = 104, len = PER / nb, sg = q ? 10 : 7, P = (s, d, y) => { const r = rim(s, d); return [r[0], y, r[1]]; }, lamp = (p, c, k = 1) => lamps.push([...p, ...c, k]);
  const open = (s) => { const [x, z] = rim(s), az = Math.abs(z), ax = Math.abs(x); return az < 8 || Math.abs(az - 66) < 4.6 && ax > 30; }, high = (s) => { const az = Math.abs(rim(s)[1]); return az > 9.5 && az < 58; };
  const crystal = (g, x, y, z, r, h, c) => g.at(x, y, z).lathe([[0.01, 0], [r, h * 0.32], [0.01, h]], 6, { facet: true, c }).pop();

  for (let i = 0; i < nb; i++) {
    const s0 = i * len, s1 = s0 + len, sm = s0 + len / 2, on = !open(sm), z = rim(sm)[1], team = z > 0 ? 0 : 1, hue = team ? FIRE : BLUE, B = (g, d, y, w, h, o, a = s0, b = s1) => g.beam(P(a, d, y), P(b, d, y), w, h, o);
    B(marble, D0 + 0.05, (on ? BASE : 1) / 2, 0.7, on ? BASE : 1, { c: PALE }); B(metal, D0 - 0.32, (on ? BASE : 1) - 0.18, 0.1, 0.16); B(glow, D0 - 0.34, on ? 1.5 : 0.5, 0.06, 0.13, { c: hue }); B(marble, D0 - 0.36, 0.14, 0.3, 0.28, { c: SHADE }); if (i % 2) marble.beam(P(s0, D0 - 0.4, 0), P(s0, D0 - 0.4, on ? BASE + 0.35 : 1.3), 0.5, 0.42);
    // parvis de marbre jusqu'au bord de l'île
    for (const [a, b] of [[D0, 10], [10, 18], [18, EDGE + 1]]) marble.quad(P(s1, a, -0.02), P(s0, a, -0.02), P(s0, b, -0.02), P(s1, b, -0.02), { col: SHADE, u0: s0 });
    B(marble, EDGE + 0.4, 0.45, 0.6, 0.9, { c: PALE }); if (i % 4 === 0) { const e = P(s0, EDGE + 0.4, 0); marble.at(e[0], 0, e[2]).lathe([[0.6, 0], [0.5, 1.5], [0.7, 1.6], [0.5, 1.9]], 8).pop(); crystal(glow, e[0], 1.9, e[2], 0.34, 1.3, ICE); lamp([e[0], 2.6, e[2]], ICE, 0.8); }
    if (!on) continue;
    // gradins bas : marches pleines
    const stair = i % 4 === 1; for (let r = 0; r < ROWS; r++) { const d = D0 + 0.7 + r * DEPTH, y = BASE + r * RISE; B(marble, d + 0.36, y - 0.42, 1.0, 0.86, { c: r % 2 ? [0.8, 0.82, 0.88] : [0.92, 0.94, 1] }); if (stair) for (let k = 0; k < 2; k++) B(marble, d + 0.2 + k * 0.49, y + 0.2 + k * 0.39, 0.5, 0.2, { c: PALE }, sm - 0.62, sm + 0.62);
      for (let k = 0; k < 6; k++) { const u = s0 + (k + 0.5) * len / 6; if (stair && Math.abs(u - sm) < 0.95) continue; const c = rim(u, d + 0.42); seats.push([c[0], y + 0.02, c[1], Math.atan2(-c[2], -c[3]), team]); } }
    // galerie, colonnade et arcs
    B(marble, BACK + 2.2, TOP - 0.25, 4.8, 0.5, { c: SHADE }); B(marble, BACK + 4.4, TOP / 2 - 0.3, 0.7, TOP - 0.2, { c: [0.72, 0.74, 0.82] }); const dc = BACK + 1.2, sp = 14.4, c0 = P(s0, dc, 0);
    marble.at(c0[0], 0, c0[2]).lathe([[0.72, TOP], [0.72, TOP + 0.3], [0.5, TOP + 0.5], [0.42, 13.7], [0.66, 14.1], [0.66, 14.45]], sg).pop(); metal.at(c0[0], 0, c0[2]).lathe([[0.5, 13.55], [0.56, 13.7], [0.48, 13.85]], sg).pop();
    { let l = null; const n = 7; for (let k = 0; k <= n; k++) { const t = k / n, a = Math.PI * t, p = P(s0 + len * (0.5 - 0.5 * Math.cos(a)), dc, sp + Math.sin(a) * 2.05); if (l) marble.beam(l, p, 0.7, 0.5, { c: PALE }); l = p; } } B(marble, dc, 17.25, 1.3, 1.1, { c: PALE }); B(metal, dc - 0.68, 17.55, 0.08, 0.22);
    { const m = P(sm, dc + 0.5, 15.2); glow.ball(m[0], m[1], m[2], 0.2, 0.28, 0.2, 7, 5, { c: WARM }); metal.cyl([m[0], 15.45, m[2]], [m[0], 16.4, m[2]], 0.03, 0.03, 4); lamp(m, WARM, 1); }
    { if (i % 2 === 0) { const a = P(sm - 1.1, D0 - 0.55, 0), b = P(sm + 1.1, D0 - 0.55, 0), n = 3; for (let k = 0; k < n; k++) { const y0 = 2.55 - k * 0.7, y1 = y0 - 0.7; cloth.quad([b[0], y1, b[2]], [a[0], y1, a[2]], [a[0], y0, a[2]], [b[0], y0, b[2]], { col: team ? SAF : COB, w: [-0.5 * (k + 1) / n, -0.5 * (k + 1) / n, -0.5 * k / n, -0.5 * k / n], v0: k * 0.7 }); } } }
    if (high(sm)) {              // tribune haute, portée par des arcs-boutants
      for (let r = 0; r < UP; r++) { const d = D2 - 1.2 + r * DEPTH, y = Y2 + r * RISE; B(marble, d + 0.36, y - 0.42, 1.0, 0.86, { c: r % 2 ? [0.8, 0.82, 0.88] : [0.92, 0.94, 1] }); for (let k = 0; k < 6; k++) { const u = s0 + (k + 0.5) * len / 6, c = rim(u, d + 0.42); seats.push([c[0], y + 0.02, c[1], Math.atan2(-c[2], -c[3]), team]); } }
      const dt = D2 - 1.2 + UP * DEPTH, yt = Y2 + UP * RISE; marble.quad(P(s0, dc - 0.6, 17.8), P(s1, dc - 0.6, 17.8), P(s1, dt + 0.6, yt - 1.4), P(s0, dt + 0.6, yt - 1.4), { col: DEEP.map((x) => x * 2) }); B(marble, dt + 0.35, yt - 0.1, 0.5, 2.8, { c: PALE }); B(metal, dt + 0.05, yt + 1.35, 0.1, 0.16); B(marble, D2 - 1.35, Y2 + 0.15, 0.3, 1.3, { c: PALE }); B(glow, D2 - 1.52, Y2 + 0.25, 0.05, 0.12, { c: hue });
      if (i % 2 === 0) { marble.beam(P(s0, 23.4, -0.3), P(s0, 23.0, 14), 1.3, 1.9, { c: PALE }); marble.beam(P(s0, 23.0, 13.6), P(s0, dt + 0.4, yt - 0.8), 0.9, 1.2, { c: PALE }); marble.beam(P(s0, 23.0, 8), P(s0, BACK + 4.4, TOP), 0.7, 0.9, { c: SHADE }); const f = P(s0, dt + 0.9, 0), y = yt + 0.6; marble.at(f[0], 0, f[2]).lathe([[0.7, y], [0.55, y + 4.4], [0.85, y + 4.6], [0.35, y + 5.4]], 6).pop(); crystal(glow, f[0], y + 5.4, f[2], 0.55, 2.6, i % 4 ? ICE : hue); lamp([f[0], y + 6.6, f[2]], i % 4 ? ICE : hue, 1.7);
        const o = P(s0, 23.4, 0); blobs.push([o[0], o[2], 2, 0.8]); }
      if (i % 6 === 3) flag(cloth, P(sm, dt + 0.4, yt + 5.6), team ? SAF : COB, 1.5), metal.cyl(P(sm, dt + 0.4, yt + 1), P(sm, dt + 0.4, yt + 5.7), 0.08, 0.05, 6);
    } else { B(marble, dc, 18.05, 0.5, 0.6, { c: PALE }); if (i % 2 === 0) { marble.at(c0[0], 0, c0[2]).lathe([[0.7, 17.8], [0.55, 19.6], [0.75, 19.8], [0.3, 20.4]], 6).pop(); crystal(glow, c0[0], 20.4, c0[2], 0.42, 2, hue); lamp([c0[0], 21.3, c0[2]], hue, 1.2); } }
  }

  // ---------- Flèches ----------
  const all = [marble, stone, metal, cloth, glow], spire = (x, z, face, k, h, c, banner, base = 0) => {
    all.forEach((g) => g.at(x, base, z, face).push(new THREE.Matrix4().makeScale(k, 1, k))); const L = (g, pr, o = {}) => g.lathe(pr, 8, { facet: true, a0: Math.PI / 8, ...o });
    L(marble, [[5.4, -2], [5.2, 1.2], [4.3, 1.8], [3.9, h * 0.3], [4.4, h * 0.3 + 0.5], [4.4, h * 0.3 + 1.4], [3.4, h * 0.3 + 1.8], [2.9, h * 0.62], [3.5, h * 0.62 + 0.6], [3.5, h * 0.62 + 1.6], [2.4, h * 0.62 + 2], [1.9, h * 0.85], [2.5, h * 0.85 + 0.6], [2.5, h * 0.85 + 1.2], [1.3, h * 0.85 + 1.6]], { c: PALE }); L(stone, [[1.75, h * 0.85 + 1.2], [0.9, h * 0.94], [0.25, h]], { c: [0.35, 0.42, 0.7] });
    for (const y of [h * 0.3 + 0.95, h * 0.62 + 1.1, h * 0.85 + 0.9]) { const r = y < h * 0.5 ? 4.48 : y < h * 0.8 ? 3.58 : 2.58; L(metal, [[r, y - 0.25], [r + 0.12, y], [r, y + 0.25]]); }
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, C = Math.cos(a), Z = Math.sin(a);
      if (i % 2 === 0) { const b = a + Math.PI / 8; marble.at(Math.cos(b) * 4.3, 0, Math.sin(b) * 4.3, -b).beam([0.9, -1, 0], [0, h * 0.3, 0], 0.8, 1.3).pop(); marble.at(Math.cos(b) * 3.6, 0, Math.sin(b) * 3.6).lathe([[0.4, h * 0.62 + 1.4], [0.3, h * 0.62 + 4.4], [0.04, h * 0.62 + 6.8]], 5).pop(); } }
    // fenêtres : elles montent autour de la tour en suivant l'escalier
    const wall = [[1.8, 4.3, h * 0.3, 3.9], [h * 0.3 + 1.8, 3.4, h * 0.62, 2.9], [h * 0.62 + 2, 2.4, h * 0.85, 1.9]], size = [[1.02, 4.1], [0.76, 3.7], [0.48, 2.7]];
    for (let i = 0; i < 48; i++) { const y = 3 + i * PITCH / 8, a = i * Math.PI / 4, n = wall.findIndex((w, j) => y > w[0] + 0.5 && y + size[j][1] < w[2] - 0.45); if (n < 0 || banner && i % 8 === 2 && y < h * 0.3) continue; const [y0, r0, y1, r1] = wall[n]; wins.add(marble, a, (r0 + (r1 - r0) * (y - y0) / (y1 - y0)) * Math.cos(Math.PI / 8) + 0.03, y, ...size[n], k); }
    crystal(glow, 0, h - 0.4, 0, 1.15, 7, c); if (banner) hang(cloth, -1.5, 4.55, h * 0.3 + 0.2, 3, h * 0.24, banner); all.forEach((g) => g.pop().pop()); lamp([x, base + h + 2.6, z], c, 5.5); blobs.push([x, z, 7 * k, 0.6]); };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { let best = 0, bd = 1e9; for (let s = 0; s < PER; s += 0.5) { const [x, z] = rim(s); if (Math.sign(x) !== sx || Math.sign(z) !== sz || Math.abs(x) < 26) continue; const d = Math.abs(Math.abs(z) - 66); if (d < bd) { bd = d; best = s; } } const [x, z, nx, nz] = rim(best, D0 + 8); spire(x, z, Math.atan2(-nx, -nz), 1.12, 58, sz > 0 ? BLUE : FIRE, sz > 0 ? COB : SAF); const h = [x - nx * 5, 40.5, z - nz * 5]; heads.push(h); metal.beam([x - nx * 3, 39.4, z - nz * 3], h, 0.7, 0.9); glow.ball(...h, 0.75, 0.75, 0.75, 10, 7, { c: [4, 4.2, 4.6] }); lamp(h, [2.4, 2.7, 3.2], 3); }

  // ---------- Portique d'entrée (ouest) et tour du score (est) ----------
  const WX = -F.A - D0 - 9, EX = F.A + D0 + 6.2 * 1.25, KS = 1.25;
  for (const s of [-1, 1]) { spire(WX, s * 10.5, Math.PI / 2, 0.72, 44, ICE, s > 0 ? COB : SAF); spire(EX + 4, s * 9.8, -Math.PI / 2, 0.8, 56, s > 0 ? BLUE : FIRE, null); }
  { let l = null; for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12, p = [WX, 15 + Math.sin(a) * 6.5, -Math.cos(a) * 8]; if (l) { marble.beam(l, p, 2.6, 1.3); metal.beam([l[0] + 1.4, l[1], l[2]], [p[0] + 1.4, p[1], p[2]], 0.12, 0.3); } l = p; } marble.beam([WX, 22.6, -9], [WX, 22.6, 9], 3, 1.2); marble.beam([WX, 26.2, -8.6], [WX, 26.2, 8.6], 2.2, 0.7); for (let k = -3; k <= 3; k++) marble.cyl([WX, 23.1, k * 2.5], [WX, 26, k * 2.5], 0.3, 0.26, 8); for (let k = -5; k <= 5; k++) fans.push([WX + 0.8, 23.22, k * 1.25, Math.PI / 2, k > 0 ? 0 : 1]);
    metal.push(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(WX + 1.7, 30.4, 0)); metal.lathe([[2.5, -0.3], [2.9, 0], [2.5, 0.3]], 32); metal.pop(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; metal.beam([WX + 1.7, 30.4, 0], [WX + 1.7, 30.4 + Math.sin(a) * 2.6, Math.cos(a) * 2.6], 0.16); } glow.ball(WX + 1.9, 30.4, 0, 0.9, 0.9, 0.9, 12, 8, { c: WARM }); lamp([WX + 1.9, 30.4, 0], WARM, 3.4); marble.beam([WX, 26.5, 0], [WX, 27.7, 0], 1.6); }
  const px = EX - 3.72 * KS; marble.box(EX + 3.2, 20, 0, 5.4, 40, 13.6, { c: [0.7, 0.73, 0.85] }); marble.box(EX + 3, 40.6, 0, 7.4, 1.2, 17, { c: PALE }); marble.box(EX + 3, 13.2, 0, 7.2, 1.1, 17, { c: PALE }); metal.box(EX - 0.75, 40.6, 0, 0.14, 0.4, 17); marble.box(EX + 3, 1.2, 0, 8.4, 2.4, 19, { c: SHADE });
  for (const [i, y] of [[0, 24.7], [1, 16.3]]) { stone.box(px + 2.1, y * KS, 0, 3.6, 9.7, 11.9, { c: [0.13, 0.15, 0.24] }); for (const s of [-1, 1]) { glow.box(px + 0.24, y * KS, s * 5.72, 0.12, 9.2, 0.16, { c: i ? FIRE : BLUE }); glow.box(px + 0.24, y * KS + s * 4.62, 0, 0.12, 0.16, 11.6, { c: i ? FIRE : BLUE }); } } lamp([px, 24.7 * KS, 0], BLUE, 3); lamp([px, 16.3 * KS, 0], FIRE, 3);
  const panels = [[0, 24.7], [1, 16.3]].map(([i, y]) => flapPanel(scene, i, px, y * KS, KS));

  // ---------- Buts ----------
  const nets = []; for (const s of [-1, 1]) { const z = s * F.GOAL_Z, W = F.GOAL_W + 0.25, lo = F.GOAL_LO - 0.25, hi = F.GOAL_HI + 0.25, c = s < 0 ? FIRE : BLUE; for (const x of [-W, W]) { metal.cyl([x, lo, z], [x, hi, z], 0.27, 0.27, 12); glow.cyl([x, lo + 1, z - s * 0.2], [x, hi - 1, z - s * 0.2], 0.12, 0.12, 6, { c }); marble.beam([x * 1.08, 0, z + s * 0.6], [x * 1.08, hi + 1.4, z + s * 0.6], 0.7, 0.7); marble.beam([x * 1.08, 9, z + s * 0.6], [x * 1.08, -0.2, z + s * 6], 0.5, 0.6); crystal(glow, x * 1.08, hi + 1.4, z + s * 0.6, 0.4, 1.9, c); lamp([x * 1.08, hi + 2.3, z + s * 0.6], c, 1.7); blobs.push([x * 1.08, z + s * 0.6, 1.9, 0.85], [x * 1.08, z + s * 6, 1.4, 0.7]); } for (const y of [lo, hi]) metal.cyl([-W, y, z], [W, y, z], 0.27, 0.27, 12); marble.beam([-W * 1.08, hi + 0.9, z + s * 0.6], [W * 1.08, hi + 0.9, z + s * 0.6], 0.4); nets.push(net(scene, s)); }

  // ---------- Occlusion, matières ----------
  const occ = new Occlusion([marble, stone]); GAO.value = occ.ground(blobs);
  // le liseré lumineux de la palissade éclaire aussi le bas des tribunes et la pelouse
  for (let i = 0; i < nb; i++) { const s = (i + 0.5) * len, p = P(s, D0 - 0.9, 1.6); lamps.push([...p, ...(p[2] > 0 ? BLUE : FIRE), 0.5, 1]); if (high(s)) lamps.push([...P(s, D2 - 2.1, Y2 + 0.2), ...(p[2] > 0 ? BLUE : FIRE), 0.35, 1]); }
  lamps.push(...wins.out); bakeLight(occ, lamps, q); const beams = new Beams(scene, heads, T, NOISE_U);
  const mats = { marble: pbr(tex.marble, { baked: true, key: 'mb', normalScale: new THREE.Vector2(0.8, 0.8) }), stone: pbr(tex.stone, { baked: true, key: 'st' }), metal: pbr(null, { baked: true, vertexRM: true, emissive: '#7a4508', emissiveIntensity: 0.55 }), cloth: pbr(tex.cloth, { baked: true, side: THREE.DoubleSide, normalScale: new THREE.Vector2(1.5, 1.5), key: 'wind', ...WIND }) }; let tris = glow.tris;
  for (const [n, g] of Object.entries({ marble, stone, metal, cloth })) { tris += g.tris; for (const b of bakedChunks(g, occ, n === 'marble' || n === 'stone')) { const m = new THREE.Mesh(b, mats[n]); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); } g.p = g.n = g.u = g.c = g.m = null; }
  const led = { value: 0 }, gm = new THREE.MeshBasicMaterial({ vertexColors: true }); gm.onBeforeCompile = (s) => { s.uniforms.uT = T; s.uniforms.led = led; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uT,led;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(1.,.25+2.1*pow(.5+.5*sin(abs(vW.z)*.16-uT*9.),3.),min(1.,led*3.));'); };   // vague lumineuse après un but
  scene.add(new THREE.Mesh(glow.build(), gm)); tris += wins.build(scene, T, NOISE_U, led, q);

  // halos des lampes : un seul appel de dessin
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(lamps.filter((l) => !l[7]).flatMap((l) => l.slice(0, 3)), 3)); hg.setAttribute('col', new THREE.Float32BufferAttribute(lamps.filter((l) => !l[7]).flatMap((l) => l.slice(3, 7)), 4));
  const hm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: T, px: { value: 500 }, cheer: { value: 0 } }, vertexShader: 'attribute vec4 col; uniform float uT,px,cheer; varying vec3 c; void main(){ vec4 q=modelViewMatrix*vec4(position,1.); q.z+=.6; gl_Position=projectionMatrix*q; float d=-q.z; c=col.rgb*(.115+.02*sin(uT*2.+position.x*3.+position.z))*(1.+cheer*1.4*(.5+.5*sin(uT*9.+position.z*.12)))*smoothstep(2.,9.,d)*exp(-d*.0022); gl_PointSize=clamp(px*(1.5+col.a*1.3)/d,2.,150.); }', fragmentShader: 'varying vec3 c; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; float g=(1.-r); gl_FragColor=vec4(c*(g*g*g*.55+exp(-r*26.)*1.2),1.); }' }); const halo = new THREE.Points(hg, hm); halo.frustumCulled = false; halo.renderOrder = 4; scene.add(halo);

  // astrolabe : trois anneaux d'or qui tournent au-dessus du stade autour d'une étoile captive
  const gold = new THREE.MeshStandardMaterial({ color: '#d9a845', roughness: 0.28, metalness: 0.95, emissive: '#8a5010', emissiveIntensity: 0.7 }), rings = [44, 36, 28].map((r, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.95 - i * 0.12, 6, q ? 110 : 72), gold); m.position.y = 100; scene.add(m); return m; }), core = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 3.0, 1.7) })); core.position.y = 100; scene.add(core);
  const crowd = buildCrowd(renderer, scene, seats, fans, q, TEAM, occ); let swing = 0;
  return { tris, nets, panels, crowd, beams,
    setScore(a, b, animate = true) { panels[0].set(a, animate); panels[1].set(b, animate); if (animate) swing = 1; },
    ripple(side, x, y) { nets[side].material.uniforms.hit.value.set(x, y, 1); },
    update(dt, h = 500) { const t = T.value; swing = Math.max(0, swing - dt / 6); hm.uniforms.cheer.value = led.value = swing; beams.update(dt, t); hm.uniforms.px.value = h; rings[0].rotation.set(1.25 + 0.12 * Math.sin(t * 0.1), t * 0.05, 0); rings[1].rotation.set(0.7, -t * 0.08, 0.6); rings[2].rotation.set(t * 0.11, 0.5, 1.1); core.rotation.y = t * 0.3; panels.forEach((p) => p.update(dt)); nets.forEach((n) => { n.material.uniforms.hit.value.z *= Math.exp(-dt * 1.6); }); crowd.update(dt); } };
}

