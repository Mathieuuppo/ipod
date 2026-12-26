// Matières et décoration des engins : relief fin par matière (tableau de textures), livrée peinte par équipe, capes brodées.
import * as THREE from 'three';
import { NOISE, quadMat, fullscreen } from './textures.js';
import { T } from './arena.js';

// couches : 0 caoutchouc, 1 laque, 2 métal brossé, 3 cuir, 4 toile technique, 5 peau, 6 bois verni, 7 cheveux, 8 plis, 9 carbone ; 10 = lumineux
export const L = { rubber: 0, paint: 1, metal: 2, leather: 3, suit: 4, skin: 5, wood: 6, hair: 7, folds: 8, carbon: 9, glow: 10 };
const SIZE = [0.12, 0.7, 0.28, 0.16, 0.105, 0.07, 0.8, 0.09, 0.62, 0.05];
// A : clarté (1 = neutre), R : écart de rugosité, H : hauteur en millimètres
const CODE = [
  'float n=fb(uv,vec2(60),3); A=.9+.2*n; R=(n-.5)*.3; H=n*.10;',
  'float n=fb(uv,vec2(46),3), d=fb(uv+.3,vec2(5),5); vec2 q=uv+vec2(fb(uv,vec2(3),2)*.1,0.); float s=smoothstep(.985,1.,vn(q*vec2(9.,420.),vec2(9.,420.)))*smoothstep(.5,.8,d); A=.965+.07*d-s*.05; R=(d-.5)*.16+s*.25; H=n*.035-s*.02;',
  'float s=fb(uv,vec2(5,340),3), n=fb(uv+.4,vec2(7),5); A=.93+.06*s+.08*(n-.5); R=(s-.5)*.14+(n-.5)*.2; H=s*.012+n*.03;',
  'vec3 v=vor(uv*38.,vec2(38.)), w=vor(uv*90.+.3,vec2(90.)); float c=smoothstep(.02,.24,v.y-v.x), f=smoothstep(.03,.3,w.y-w.x), n=fb(uv,vec2(5),5); float k=smoothstep(.06,.0,abs(fb(uv+.6,vec2(4),4)-.5)); A=(.74+.26*c)*(.78+.44*n)*(1.-.2*k); R=(1.-c)*.25-(n-.5)*.3; H=c*.32+f*.07+n*.5-k*.35;',
  'vec2 q=uv*52.; float a=sin(q.x*6.2832)*.5+.5,b=sin(q.y*6.2832)*.5+.5,ch=mod(floor(q.x)+floor(q.y),2.); float w=mix(a,b,ch); vec2 g=abs(fract(uv*6.5)-.5); float rip=smoothstep(.44,.47,max(g.x,g.y)); A=.86+.16*w+.035*rip; R=.05-.1*w; H=w*.09+rip*.05;',
  'vec3 v=vor(uv*44.,vec2(44.)); float p=smoothstep(.16,.02,v.x)*step(.35,v.z), n=fb(uv,vec2(8),5), l=fb(uv,vec2(30,70),3); A=.93+.14*n-p*.03; R=(n-.5)*.22+p*.08; H=-p*.05+l*.05+n*.05;',
  'float w=fb(uv,vec2(3,9),4), r=sin((uv.y*24.+w*8.)*6.2832/2.)*.5+.5, f=fb(uv,vec2(5,240),3); float lam=smoothstep(0.,.02,abs(fract(uv.y*8.)-.5)); A=(.62+.34*r+.34*(f-.5))*(.7+.3*lam); R=(f-.5)*.12; H=f*.02+lam*.05;',
  'float s=fb(uv,vec2(90,3),3), t=fb(uv+.5,vec2(30,2),2); A=.55+.6*s+.3*(t-.5); R=(s-.5)*.3; H=s*.35+t*.4;',
  'vec2 q=uv+(vec2(fb(uv,vec2(3),3),fb(uv+.5,vec2(3),3))-.5)*.34; float a=1.-abs(fb(q,vec2(3,7),3)*2.-1.), b=1.-abs(fb(q+.37,vec2(6,4),3)*2.-1.); float f=pow(a,3.)*.7+pow(b,4.)*.5; A=.86+.2*f; R=0.; H=f*9.;',
  'vec2 q=uv*10.; vec2 i=floor(q), f=fract(q); float t=mod(i.x+i.y,4.); float w=t<2.?sin(f.x*3.1416):sin(f.y*3.1416); float th=t<2.?sin(q.y*50.):sin(q.x*50.); A=(t<2.?.72:1.12)*(.75+.3*w); R=.02*th; H=w*.12+th*.012;',
];
export function detailArray(renderer, px) {
  const rt = new THREE.WebGLArrayRenderTarget(px, px, CODE.length, { depthBuffer: false });      // cette cible ignore les options de texture : réglées à la main
  Object.assign(rt.texture, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, anisotropy: Math.min(16, renderer.capabilities.getMaxAnisotropy()) });
  CODE.forEach((code, i) => { const m = quadMat(`precision highp float; in vec2 vUv; out vec4 o; ${NOISE} void surf(vec2 uv,out float A,out float R,out float H){ ${code} } void main(){ float A,R,h,a,b,x,y; surf(vUv,A,R,h); float e=1./${px}.; surf(vUv+vec2(e,0.),a,b,x); surf(vUv+vec2(0.,e),a,b,y); vec2 n=vec2(h-x,h-y)*${(0.001 * px / SIZE[i]).toFixed(5)}; n/=sqrt(1.+dot(n,n)); o=vec4(n*.5+.5,clamp(R+.5,0.,1.),clamp(A*.5,0.,1.)); }`); fullscreen.s || fullscreen(renderer, null, m); fullscreen.m.material = m; renderer.setRenderTarget(rt, i); renderer.render(fullscreen.s, fullscreen.c); m.dispose(); }); renderer.setRenderTarget(null); return rt.texture;
}

export const TEAM = [{ base: '#1746c4', deep: '#0a1a52', cream: '#efe4c8', gold: '#d9a842', hot: '#39a7ff' }, { base: '#d4530c', deep: '#4d1a06', cream: '#f3e3c2', gold: '#e0b04a', hot: '#ffb03a' }];
const FONT = '"Barlow Condensed","Arial Narrow",Impact,sans-serif';
export function crest(g, x, y, s, fill, line) {      // emblème : deux ailes autour d'un losange
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = fill; g.strokeStyle = line; g.lineWidth = 0.035; g.lineJoin = 'round';
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(k * 0.13, -0.18 + i * 0.13); g.quadraticCurveTo(k * (0.6 - i * 0.05), -0.52 + i * 0.16, k * (1 - i * 0.17), -0.42 + i * 0.2); g.quadraticCurveTo(k * (0.62 - i * 0.08), -0.1 + i * 0.12, k * 0.13, -0.05 + i * 0.13); g.closePath(); g.fill(); g.stroke(); }
  g.beginPath(); g.moveTo(0, -0.5); g.lineTo(0.17, 0); g.lineTo(0, 0.62); g.lineTo(-0.17, 0); g.closePath(); g.fill(); g.stroke(); g.restore();
}
// zones de l'atlas (origine en haut à gauche) : ailes dessus/dessous, fuselage, casque, blanc
export const AT = { topR: [0, 0, 0.5, 0.25], topL: [0.5, 0, 0.5, 0.25], botR: [0, 0.25, 0.5, 0.25], botL: [0.5, 0.25, 0.5, 0.25], hull: [0, 0.5, 1, 0.28], helm: [0, 0.78, 0.5, 0.22], white: [0.9, 0.9] };
// numéro : origine et taille (signées) dans l'atlas
const NUM = [[0.135, 0.04, 0.11, 0.115], [0.755, 0.04, 0.11, 0.115], [0.565, 0.6, -0.06, -0.055], [0.505, 0.685, 0.06, 0.055]];
export function livery(team, S, relief) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), k = document.createElement('canvas'), R = relief ? S / 2 : 4; k.width = k.height = R; const h = k.getContext('2d', { willReadFrequently: true }), P = TEAM[team];
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); h.fillStyle = '#808080'; h.fillRect(0, 0, R, R); let sd = 5 + team; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const zone = ([x, y, w, H], f, flip) => { for (const [q, s] of [[g, S], [h, R]]) { q.save(); q.beginPath(); q.rect(x * s, y * s, w * s, H * s); q.clip(); q.translate((flip ? x + w : x) * s, y * s); q.scale((flip ? -1 : 1) * w * s, H * s); } f(w / H); g.restore(); h.restore(); };
  const px = 1 / S; const seam = (pts, dots = true, A = 2) => {              // ligne de tôle et rivets, en couleur et en creux
    for (const [q, col, wd] of [[g, 'rgba(8,10,18,.62)', 2.2 * px], [h, '#101010', 3.4 * px]]) { q.strokeStyle = col; q.lineWidth = wd * 3; q.beginPath(); pts.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); q.stroke(); }
    if (dots) for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], dx = (b[0] - a[0]) * A, dy = b[1] - a[1], l = Math.hypot(dx, dy), n = Math.floor(l / 0.035), ox = -dy / l * 0.016 / A, oy = dx / l * 0.016; for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, x = a[0] + (b[0] - a[0]) * t + ox, y = a[1] + (b[1] - a[1]) * t + oy; g.fillStyle = 'rgba(0,0,0,.30)'; g.beginPath(); g.ellipse(x, y, 0.0036 / A, 0.0036, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.32)'; g.beginPath(); g.ellipse(x - 0.001 / A, y - 0.001, 0.0018 / A, 0.0018, 0, 0, 7); g.fill(); h.fillStyle = '#e8e8e8'; h.beginPath(); h.ellipse(x, y, 0.0042 / A, 0.0042, 0, 0, 7); h.fill(); } } };
  const poly = (col, pts) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
  const grime = (n, W, a) => { for (let i = 0; i < n; i++) { const x = rnd(), y = rnd(), r = 0.02 + rnd() * 0.1, q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(20,14,8,${a})`); q.addColorStop(1, 'rgba(20,14,8,0)'); g.save(); g.translate(x, y); g.scale(r / W * 1.4, r); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); } };
  const wing = (top) => () => { const G = g.createLinearGradient(0, 0, 1, 0); G.addColorStop(0, P.base); G.addColorStop(0.55, P.base); G.addColorStop(1, P.deep); g.fillStyle = top ? G : P.cream; g.fillRect(0, 0, 1, 1);
    if (top) { poly(P.deep, [[0, 0.72], [0.5, 1], [0, 1]]); poly(P.cream, [[0.56, 0], [0.69, 0], [0.60, 1], [0.47, 1]]); poly(P.gold, [[0.705, 0], [0.72, 0], [0.63, 1], [0.615, 1]]); poly(P.gold, [[0.53, 0], [0.545, 0], [0.455, 1], [0.44, 1]]); poly(P.hot, [[0.83, 0], [0.855, 0], [0.79, 1], [0.765, 1]]); g.fillStyle = 'rgba(12,14,20,.9)'; g.fillRect(0, 0.1, 0.1, 0.62); g.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 9; i++) g.fillRect(0.008, 0.13 + i * 0.064, 0.084, 0.02); }
    else { poly(P.base, [[0.62, 0], [1, 0], [1, 1], [0.5, 1]]); poly(P.gold, [[0.59, 0], [0.605, 0], [0.485, 1], [0.47, 1]]); g.save(); g.translate(0.28, 0.45); g.scale(0.5, 1); crest(g, 0, 0, 0.3, P.base, P.gold); g.restore(); }
    for (const x of [0.13, 0.27, 0.41, 0.74, 0.87]) seam([[x, 0.05], [x, 0.7]]); seam([[0.02, 0.3], [0.98, 0.3]]); seam([[0.02, 0.05], [0.98, 0.05]]); seam([[0.16, 0.75], [0.16, 0.995]], false); seam([[0.16, 0.75], [0.44, 0.75], [0.44, 0.995]]); seam([[0.47, 0.75], [0.47, 0.995]], false); seam([[0.47, 0.75], [0.8, 0.75], [0.8, 0.995]]);
    for (const [x, y] of [[0.24, 0.75], [0.36, 0.75], [0.55, 0.75], [0.72, 0.75]]) { g.fillStyle = 'rgba(15,16,20,.85)'; g.fillRect(x - 0.006, y - 0.03, 0.012, 0.06); h.fillStyle = '#fff'; h.fillRect(x - 0.006, y - 0.03, 0.012, 0.06); }
    grime(26, 2, 0.055); };
  zone(AT.topR, wing(true)); zone(AT.topL, wing(true), true); zone(AT.botR, wing(false)); zone(AT.botL, wing(false), true);
  zone(AT.hull, () => { g.fillStyle = P.base; g.fillRect(0, 0, 1, 1);   // v : dessous 0, flanc droit .25, dessus .5, flanc gauche .75
    for (const m of [0, 1]) { const Y = (y) => (m ? 1 - y : y); poly('#2a2f3a', [[0, Y(0)], [1, Y(0)], [1, Y(0.12)], [0.5, Y(0.15)], [0.16, Y(0.02)]]); g.fillStyle = P.cream; g.beginPath(); g.moveTo(0.05, Y(0.25)); g.bezierCurveTo(0.3, Y(0.12), 0.6, Y(0.16), 1, Y(0.26)); g.lineTo(1, Y(0.36)); g.bezierCurveTo(0.65, Y(0.30), 0.35, Y(0.30), 0.05, Y(0.25)); g.fill(); g.strokeStyle = P.gold; g.lineWidth = 0.011; g.beginPath(); g.moveTo(0.05, Y(0.262)); g.bezierCurveTo(0.35, Y(0.325), 0.65, Y(0.325), 1, Y(0.385)); g.stroke(); poly(P.deep, [[0.8, Y(0.5)], [1, Y(0.5)], [1, Y(0.4)], [0.9, Y(0.4)]]);
      seam([[0.16, Y(0.02)], [0.16, Y(0.48)]], true, 3.6); for (const x of [0.29, 0.46, 0.68, 0.84]) seam([[x, Y(0.02)], [x, Y(0.47)]], true, 3.6); seam([[0.16, Y(0.11)], [0.98, Y(0.11)]], true, 3.6); seam([[0.29, Y(0.4)], [0.84, Y(0.4)]], true, 3.6); seam([[0.7, Y(0.16)], [0.8, Y(0.16)], [0.8, Y(0.24)], [0.7, Y(0.24)], [0.7, Y(0.16)]], true, 3.6);
      g.fillStyle = 'rgba(10,12,16,.92)'; h.fillStyle = '#000'; for (let i = 0; i < 6; i++) for (const q of [g, h]) q.fillRect(0.865 + i * 0.013, Math.min(Y(0.2), Y(0.3)), 0.006, 0.1); }
    g.fillStyle = P.deep; g.fillRect(0, 0, 0.09, 1); g.fillStyle = P.gold; g.fillRect(0.09, 0, 0.006, 1); g.fillRect(0.102, 0, 0.003, 1); for (const [y, r] of [[0.33, Math.PI], [0.67, 0]]) { g.save(); g.translate(0.4, y); g.rotate(r); g.scale(0.28, 1); g.fillStyle = P.cream; g.font = `800 0.052px ${FONT}`; g.restore(); }
    const G = g.createLinearGradient(0.86, 0, 1, 0); G.addColorStop(0, 'rgba(10,8,8,0)'); G.addColorStop(1, 'rgba(14,10,10,.7)'); g.fillStyle = G; g.fillRect(0.86, 0, 0.14, 1); grime(40, 3.6, 0.07); });
  zone(AT.helm, () => { g.fillStyle = P.base; g.fillRect(0, 0, 1, 1); g.fillStyle = P.deep; g.fillRect(0, 0, 0.2, 1); g.fillRect(0.8, 0, 0.2, 1); g.fillStyle = P.cream; g.fillRect(0.4, 0, 0.2, 1); g.fillStyle = P.gold; for (const x of [0.375, 0.61, 0.205, 0.78]) g.fillRect(x, 0, 0.015, 1); seam([[0.5, 0], [0.5, 1]], false); grime(14, 2, 0.05); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 16; let nm = null;
  if (relief) { const a = h.getImageData(0, 0, R, R).data, o = new Uint8Array(R * R * 4), H = (x, y) => a[(((x + R) % R) + ((y + R) % R) * R) * 4]; for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const dx = (H(x - 1, y) - H(x + 1, y)) / 255 * 0.9, dy = (H(x, y - 1) - H(x, y + 1)) / 255 * 0.9, l = Math.hypot(dx, dy, 1), i = (x + y * R) * 4; o[i] = 127.5 + dx / l * 127; o[i + 1] = 127.5 + dy / l * 127; o[i + 2] = 255; o[i + 3] = 255; } nm = new THREE.DataTexture(o, R, R); nm.generateMipmaps = true; nm.minFilter = THREE.LinearMipmapLinearFilter; nm.magFilter = THREE.LinearFilter; nm.anisotropy = 8; nm.needsUpdate = true; }
  return { map: t, nm };
}
export function numbers(list, team, h) {
  const c = document.createElement('canvas'); c.width = h * 5; c.height = h; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; list.forEach(([, no], i) => { g.font = `800 ${h * 0.98}px ${FONT}`; const x = (i + 0.5) * h, y = h * 0.54, w = h * 0.86; g.lineWidth = h * 0.1; g.strokeStyle = TEAM[team].deep; g.strokeText(String(no), x, y, w); g.fillStyle = '#fbf3df'; g.fillText(String(no), x, y, w); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 16; return t;
}
export function capeAtlas(rosters, w) {              // dix capes : brocart, galon brodé, emblème, nom et numéro ; bande du bas : écharpe
  const H = Math.round(w * 1.5), c = document.createElement('canvas'); c.width = w * 5; c.height = H * 2; const g = c.getContext('2d');
  rosters.forEach((list, t) => list.forEach(([name, no], i) => { const P = TEAM[t]; g.save(); g.translate(i * w, t * H); g.beginPath(); g.rect(0, 0, w, H); g.clip(); g.scale(w, w); const h = 1.5 * 0.94;
    const G = g.createLinearGradient(0, 0, 0, h); G.addColorStop(0, P.deep); G.addColorStop(0.28, P.base); G.addColorStop(0.8, P.base); G.addColorStop(1, P.deep); g.fillStyle = G; g.fillRect(0, 0, 1, 1.5);
    g.globalAlpha = 0.13; for (let y = 0; y < 16; y++) for (let x = 0; x < 9; x++) crest(g, (x + (y % 2) * 0.5 + 0.25) / 9, (y + 0.5) * h / 16, 0.036, '#000', '#fff'); g.globalAlpha = 1;
    for (const [e, lw, col] of [[0.03, 0.05, P.gold], [0.03, 0.036, P.deep], [0.064, 0.007, P.gold], [0.076, 0.003, P.cream]]) { g.strokeStyle = col; g.lineWidth = lw; g.strokeRect(e, -0.2, 1 - 2 * e, h - e + 0.2); }
    g.strokeStyle = P.gold; g.lineWidth = 0.0055; const motif = (x, y) => { g.beginPath(); g.arc(x, y, 0.0095, 0, 7); g.moveTo(x - 0.017, y); g.lineTo(x, y - 0.017); g.lineTo(x + 0.017, y); g.lineTo(x, y + 0.017); g.closePath(); g.stroke(); }; for (let y = 0.02; y < h - 0.05; y += 0.04) { motif(0.03, y); motif(0.97, y); } for (let x = 0.07; x < 0.95; x += 0.04) motif(x, h - 0.03);
    crest(g, 0.5, 0.34, 0.16, P.gold, P.deep); g.textAlign = 'center'; g.lineJoin = 'round'; g.font = `800 0.52px ${FONT}`; g.lineWidth = 0.034; g.strokeStyle = P.gold; g.strokeText(String(no), 0.5, 0.98, 0.7); g.lineWidth = 0.014; g.strokeStyle = P.deep; g.strokeText(String(no), 0.5, 0.98, 0.7); g.fillStyle = P.cream; g.fillText(String(no), 0.5, 0.98, 0.7); g.font = `800 0.135px ${FONT}`; g.lineWidth = 0.016; g.strokeStyle = P.deep; g.strokeText(name, 0.5, 1.18, 0.78); g.fillStyle = P.gold; g.fillText(name, 0.5, 1.18, 0.78);
    g.fillStyle = P.cream; g.fillRect(0, h, 1, 0.1); for (let x = 0; x < 6; x++) { g.fillStyle = x % 2 ? P.gold : P.base; g.fillRect(0.1 + x * 0.15, h, 0.07, 0.1); } g.restore(); }));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 16; return t;
}

const BUMP = `vec3 hvBump(vec3 N,vec2 uv,vec2 d){ vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(uv),s1=dFdy(uv); vec3 a=cross(q1,N),b=cross(N,q0); vec3 t=a*s0.x+b*s1.x,u=a*s0.y+b*s1.y; float m=max(dot(t,t),dot(u,u)); return m==0.?N:normalize(N+(t*d.x+u*d.y)*inversesqrt(m)*FACE); }`;
const DET = `uniform sampler2DArray hvD; const float SZ[10]=float[10](${SIZE.map((v) => v.toFixed(3)).join(',')});`;
// matière unique des engins et des voltigeurs : la couche est portée par les sommets
export function craftMaterial(det, liv, num, people, q) {
  const phys = q >= 2, m = new (phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ vertexColors: true, roughness: 1, metalness: 0, ...(phys ? { clearcoat: 1, clearcoatRoughness: 0.05 } : {}) });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { hvD: { value: det }, liv: { value: liv.map }, livN: { value: liv.nm }, numT: { value: num }, uT: T, uSkin: { value: people.skin }, uHair: { value: people.hair }, uSty: { value: people.style }, uW: { value: people.wind }, uP: { value: people.suit } });
    const V = (a, b) => { s.vertexShader = s.vertexShader.replace(a, a + '\n' + b); }, F = (a, b, keep = true) => { s.fragmentShader = s.fragmentShader.replace(a, (keep ? a + '\n' : '') + b); };
    V('#include <common>', 'attribute float iid; attribute vec2 rm; attribute vec4 la; uniform float uT; uniform vec3 uSkin[5],uHair[5]; uniform vec2 uSty[5]; uniform vec4 uW[5]; flat varying float vA; varying vec2 vRM,vU,vL; varying vec3 vP,vN0; varying float vIn; flat varying float vLa; flat varying mat3 vM;');
    V('#include <color_vertex>', '{ int id=int(iid); if(la.x>4.5&&la.x<5.5) vColor.rgb*=uSkin[id]; if(la.x>6.5&&la.x<7.5) vColor.rgb*=uHair[id]; }');
    V('#include <begin_vertex>', `vRM=rm; vU=uv; vL=la.zw; vP=position; vN0=normal; vM=mat3(modelViewMatrix)*mat3(instanceMatrix)/length(instanceMatrix[0].xyz); vLa=la.x; vA=la.y; vIn=iid; float fi=vIn; vec4 wd=uW[int(iid)];   // vent relatif, effort, sourire, secousse
      if(la.x>6.5&&la.x<7.5){ vRM.y=0.; if(rm.y>.5&&abs(rm.y-uSty[int(min(fi,4.))].x)>.1&&abs(rm.y-uSty[int(min(fi,4.))].y)>.1) transformed=vec3(0.); else {
        float f=la.y, p=uT*13.+fi*3.-position.z*15.; transformed+=f*f*(.35+.9*wd.x)*vec3(.10*sin(p*.7+position.x*30.),.085*sin(p)+.04*sin(p*2.3+position.x*50.),0.); } }
      else if(la.y>8.){ float a=uT*31.+fi; transformed.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy; }
      else if(la.y<-.5){ float b=fract(uT*.21+fi*.37), k=max(smoothstep(.965,.98,b)*smoothstep(1.,.985,b),.12+.06*sin(uT*3.+fi)); k=max(k,.26+.22*wd.y+.18*wd.z); float a=1.25*(1.-k); vec2 c=vec2(.142,-.079), v=position.yz-c; transformed.yz=c+mat2(cos(a),sin(a),-sin(a),cos(a))*v; }
      else if(la.x>4.5&&la.x<5.5){ float r=sin(uT*34.+position.y*95.+fi)*sin(uT*21.+position.z*70.+fi*2.);           // visage : joues plaquées et plissées par l'air, sourcils et bouche
        transformed.z+=la.y*wd.x*.0075; transformed+=normal*la.y*wd.x*wd.x*.0024*r; transformed+=la.z*vec3(sign(position.x)*(.0045*wd.z+.0035*wd.y),.0075*wd.z-.0025*wd.y,.004*wd.z); transformed.y-=la.w*(.0055*wd.y-.003*wd.z); }
      if(la.x>3.5&&la.x<4.5) transformed+=normal*(.0008+.0034*wd.x)*sin(uT*41.+position.z*47.+position.y*39.+fi)*sin(position.x*31.+uT*17.);`);     // la toile vibre au vent
    F('#include <common>', `${DET} uniform vec3 uP[4]; flat varying float vA; uniform sampler2D liv,numT${liv.nm ? ',livN' : ''}; varying vec2 vRM,vU,vL; varying vec3 vP,vN0; varying float vIn; flat varying float vLa; flat varying mat3 vM; float gR,gC; vec4 gD; vec2 gS; vec3 gT;
      // relief : projection sur trois axes (formes sculptées) ou uv ; la pente est cumulée dans le repère de la pièce, sans couture
      vec3 gO=vec3(0.); vec4 det(int l,float k,float bi){ if(vU.x<900.) return texture(hvD,vec3(vU/SZ[l],float(l)),bi);
        vec3 w=pow(abs(normalize(vN0)),vec3(6.)); w/=w.x+w.y+w.z; vec4 a=texture(hvD,vec3(vP.zy/SZ[l],float(l)),bi),b=texture(hvD,vec3(vP.xz/SZ[l],float(l)),bi),c=texture(hvD,vec3(vP.xy/SZ[l],float(l)),bi);
        vec2 p=a.rg*2.-1.,q=b.rg*2.-1.,r=c.rg*2.-1.; gO+=k*(w.x*vec3(0.,p.y,p.x)+w.y*vec3(q.x,0.,q.y)+w.z*vec3(r.x,r.y,0.)); return a*w.x+b*w.y+c*w.z; }
      #define FACE 1.
      ${BUMP}`);
    F('#include <color_fragment>', `int lay=int(vLa+.5); gD=lay>9?vec4(.5):det(lay,${q ? '1.' : '.7'},lay==4?.4:0.); gC=lay==1||lay==6||lay==9?1.:0.; gR=vRM.x+(gD.b-.5)*(lay==10?0.:.8); diffuseColor.rgb*=gD.a*2.;
      { vec4 lv=texture2D(liv,vL); if(lay==1){ diffuseColor.rgb*=lv.rgb; vec4 R[4]=vec4[4](${NUM.map((n) => `vec4(${n.map((v) => v.toFixed(4)).join(',')})`).join(',')}); for(int i=0;i<4;i++){ vec2 k=(vL-R[i].xy)/R[i].zw; if(k.x>0.&&k.x<1.&&k.y>0.&&k.y<1.){ vec4 n=textureGrad(numT,vec2((k.x+vIn)/5.,k.y),dFdx(vL)/R[i].zw*vec2(.2,1.),dFdy(vL)/R[i].zw*vec2(.2,1.)); diffuseColor.rgb=mix(diffuseColor.rgb,n.rgb/max(n.a,.01),n.a); } } } }
      vec4 fo=vec4(.5); if(lay==4&&vA>.5){ vec2 w=fwidth(vL)+1e-5, a=smoothstep(-w,w,vL), g=abs(vL); vec3 c=mix(mix(uP[0],uP[1],a.y),uP[2],a.x); vec2 pi=1.-smoothstep(vec2(.0042)-w*.5,vec2(.0042)+w,g), st=(1.-smoothstep(vec2(.0009),vec2(.0009)+w,abs(g-.0095)))*step(.35,fract((vP.x+vP.y*1.3+vP.z)*110.)); c=mix(c,uP[1]*.35,clamp(max(st.x,st.y),0.,1.)*.7); c=mix(c,uP[3],max(pi.x,pi.y)); diffuseColor.rgb*=c; }
      if(lay==4){ fo=det(8,.85,0.); diffuseColor.rgb*=.55+.5*fo.a*2.*.9; }`);
    F('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.045,1.);', false); F('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;', false);
    F('#include <normal_fragment_maps>', `{ vec3 N=normal; if(lay<10){ if(vU.x<900.) N=hvBump(N,vU,gD.rg*2.-1.); else N=normalize(N+vM*gO); ${liv.nm ? 'if(lay==1) N=hvBump(N,vL,(texture2D(livN,vL).rg*2.-1.)*.9);' : ''} } normal=N; }`);
    if (phys) F('#include <lights_physical_fragment>', 'material.clearcoat*=gC;');
    F('#include <lights_fragment_end>', `if(lay==5){ float nl=dot(normal,directionalLights[0].direction); reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*vec3(.16,.045,.02)*(smoothstep(-.4,.55,nl)-max(nl,0.)*.6); }`);
    F('#include <opaque_fragment>', `if(lay==10) outgoingLight=vColor.rgb; ${phys ? '' : 'else if(gC>.5){ vec3 e=normalize(vViewPosition); float f=.04+.96*pow(1.-max(dot(e,nonPerturbedNormal),0.),5.); outgoingLight+=getIBLRadiance(e,nonPerturbedNormal,.06)*f*.8; }'}\n#include <opaque_fragment>`, false);
  };
  m.customProgramCacheKey = () => `craft${q}${liv.nm ? 1 : 0}`; return m;
}
export function capeMaterial(det, map, q) {
  const phys = q >= 2, m = new (phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ map, side: THREE.DoubleSide, roughness: 0.78, ...(phys ? { sheen: 0.7, sheenRoughness: 0.42, sheenColor: new THREE.Color('#8f8a9c') } : {}) });
  m.onBeforeCompile = (s) => { s.uniforms.hvD = { value: det }; const F = (a, b, k = true) => { s.fragmentShader = s.fragmentShader.replace(a, (k ? a + '\n' : '') + b); };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cu; attribute float ct; varying vec2 vC; varying float vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=cu; vT=ct;');
    F('#include <common>', `${DET} varying vec2 vC; varying float vT; vec4 gD;\n#define FACE faceDirection\n#define HVB ${BUMP.replace(/\n/g, ' ').replace('FACE', '1.')}\nHVB`);
    F('#include <map_fragment>', 'gD=texture(hvD,vec3(vC/SZ[4],4.),.9); diffuseColor.rgb*=gD.a*1.9; if(!gl_FrontFacing){ float b=smoothstep(.47,.44,abs(fract(vMapUv.x*5.)-.5)); vec3 li=vT<.5?vec3(.62,.42,.13):vec3(.10,.035,.05); vec2 k=abs(fract(vC*24.+vec2(0.,floor(vC.x*24.)*.5))-.5); li*=.8+.35*smoothstep(.34,.30,k.x+k.y); diffuseColor.rgb=mix(diffuseColor.rgb,li*gD.a*1.9,b); }');
    F('#include <normal_fragment_maps>', 'normal=hvBump(normal,vC,(gD.rg*2.-1.)*.5);');
    F('#include <lights_fragment_end>', '{ float tr=max(-dot(normal,directionalLights[0].direction),0.); reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*tr*.10; }'); };
  m.customProgramCacheKey = () => 'cape' + q; return m;
}
export function glassMaterial() { return new THREE.MeshPhysicalMaterial({ color: '#dfeaf2', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, specularIntensity: 1, envMapIntensity: 1.6 }); }
