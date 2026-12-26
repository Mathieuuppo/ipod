// Matières procédurales : albédo + rugosité (alpha) et relief sont calculés une fois sur le GPU au chargement.
import * as THREE from 'three';

export const NOISE = /* glsl */`
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p, vec2 per){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h1(mod(i,per)),h1(mod(i+vec2(1,0),per)),f.x),mix(h1(mod(i+vec2(0,1),per)),h1(mod(i+1.,per)),f.x),f.y); }
float fb(vec2 uv, vec2 per, int o){ float s=0.,a=.5,t=0.; for(int i=0;i<o;i++){ s+=a*vn(uv*per+float(i)*per*3.,per); t+=a; a*=.52; per*=2.; } return s/t; }
vec3 vor(vec2 p, vec2 per){ vec2 i=floor(p), f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 c=mod(i+g,per); vec2 r=g+h2(c)*.8+.1-f; float d=dot(r,r); if(d<a){b=a;a=d;id=h1(c+7.);} else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b),id); }
`;
// chaque recette écrit : A = albédo linéaire, R = rugosité, H = hauteur (m)
const RECIPES = {
  plank: [2, 1024, 1.0, `
    float n=8.; float id=floor(uv.y*n), v=fract(uv.y*n); float r=h1(vec2(id,3.));
    vec2 g=vec2(uv.x+r,uv.y); float w=fb(g,vec2(3,16),4);
    float ring=sin((uv.y*n*9.+w*9.+r*40.)*2.)*.5+.5; float fine=fb(g,vec2(10,220),3);
    vec3 k=vor(vec2(uv.x*3.,uv.y*n)+vec2(r*3.,0.)*0.,vec2(3,n)); float knot=smoothstep(.2,.02,k.x)*step(.62,k.z);
    float gap=smoothstep(.0,.05,v)*smoothstep(1.,.95,v); float jx=fract(uv.x+r); gap*=smoothstep(0.,.004,jx)*smoothstep(1.,.996,jx);
    A=mix(vec3(.15,.082,.044),vec3(.36,.215,.12),fine*.6+ring*.22+r*.25); A=mix(A,vec3(.3,.26,.21),smoothstep(.45,.8,fb(uv,vec2(5,9),4))*.55);
    A*=mix(1.,.35,knot)*(.35+.65*gap); float moss=smoothstep(.56,.74,fb(uv+.3,vec2(6,6),5)); A=mix(A,vec3(.10,.15,.035)*(.6+fine),moss*.6);
    R=.62+.3*fine; H=gap*.012+fine*.004+ring*.0015-knot*.003+moss*.003;`],
  oak: [2, 512, 1.0, `
    float w=fb(uv,vec2(2,8),4); float ring=sin((uv.y*34.+w*10.)*2.)*.5+.5, fine=fb(uv,vec2(6,160),3); float crack=smoothstep(.72,.8,fb(uv+.4,vec2(3,60),2));
    A=mix(vec3(.2,.115,.06),vec3(.47,.29,.16),fine*.65+ring*.25); A*=1.-crack*.6; R=.68+.2*fine; H=fine*.004+ring*.002-crack*.006;`],
  stone: [3, 1024, 1.0, `
    float rows=6.; float y=uv.y*rows, ro=floor(y); float cn=4.; float x=uv.x*cn+h1(vec2(ro,1.))+.12*sin(ro*4.); float ci=mod(floor(x),cn); vec2 f=vec2(fract(x),fract(y));
    float id=h1(vec2(ci,ro)*1.7+2.); vec2 e=min(f,1.-f)/vec2(cn,rows)*3.; float wob=fb(uv,vec2(24,24),3)*.03; float edge=smoothstep(.015,.055,min(e.x,e.y)-wob+.012);
    float n=fb(uv,vec2(14,14),5), sp=fb(uv+.5,vec2(90,90),2); A=mix(vec3(.25,.245,.235),vec3(.47,.45,.41),n*.7+id*.35); A*=.82+.36*sp; A=mix(vec3(.2,.185,.16),A,edge);
    float moss=smoothstep(.5,.72,fb(uv+.2,vec2(5,5),5)+(1.-edge)*.12); A=mix(A,mix(vec3(.09,.13,.03),vec3(.21,.26,.07),sp),moss*.72); R=.8+.15*n; H=edge*(.03+id*.012)+n*.018+sp*.004+moss*.008;`],
  copper: [3, 512, 1.0, `
    float s=abs(fract(uv.x*6.)-.5)*2.; float seam=smoothstep(.9,.98,s); float st=fb(uv,vec2(40,3),4), bl=fb(uv+.1,vec2(5,5),5); float pat=smoothstep(.32,.62,st*.45+bl*.62);
    A=mix(vec3(.38,.17,.08),mix(vec3(.12,.34,.28),vec3(.33,.62,.52),st),pat); A*=.8+.35*bl; A=mix(A,A*.55,smoothstep(.75,.88,s)*(1.-seam)); R=mix(.42,.74,pat); H=seam*.035+bl*.006;`],
  cloth: [1, 512, .8, `
    vec2 q=uv*96.; float a=sin(q.x*6.2832)*.5+.5,b=sin(q.y*6.2832)*.5+.5; float ch=mod(floor(q.x)+floor(q.y),2.); float w=mix(a,b,ch); float n=fb(uv,vec2(5,5),4); A=vec3(.72+.18*w+.2*(n-.5)); R=.85; H=w*.0009+n*.006;`],
  grass: [6, 1024, 1.0, `
    vec2 q=uv; q+=(vec2(fb(uv,vec2(9,9),3),fb(uv+.5,vec2(9,9),3))-.5)*.06; float b1=fb(q,vec2(150,34),3), b2=fb(q.yx+.3,vec2(130,30),3); float bl=max(b1,b2); float cl=fb(uv+.7,vec2(7,7),5); float t=smoothstep(.38,.8,bl);
    A=mix(vec3(.035,.07,.012),vec3(.23,.34,.055),t*(.55+.6*cl)); A=mix(A,vec3(.42,.38,.13)*(.4+t),smoothstep(.52,.8,fb(uv+.15,vec2(11,11),4))*.42);
    vec3 v=vor(uv*46.,vec2(46.)); float fl=smoothstep(.13,.08,v.x)*step(.93,v.z); A=mix(A,mix(vec3(.9,.86,.7),vec3(.95,.72,.12),step(.965,v.z)),fl*.75); R=.9; H=bl*.05+cl*.03;`],
  dirt: [4, 512, 1.0, `
    vec3 v=vor(uv*30.,vec2(30.)); float n=fb(uv,vec2(6,6),6), f=fb(uv,vec2(80,80),2); float p=smoothstep(.4,.15,v.x)*step(.55,v.z); A=mix(vec3(.23,.15,.085),vec3(.47,.34,.21),n*.8+f*.3); A=mix(A,vec3(.45,.41,.35)*(.6+v.z*.6),p*.8); R=.93; H=n*.03+p*.02;`],
  bark: [2, 512, 1.2, `
    float w=fb(uv,vec2(4,3),4); vec3 v=vor(vec2(uv.x*4.,uv.y*20.+w*3.),vec2(4,20)); float c=smoothstep(.03,.3,v.y-v.x); A=mix(vec3(.05,.035,.024),vec3(.27,.2,.14),c*(.5+.6*w)); A=mix(A,vec3(.12,.16,.05),smoothstep(.55,.75,fb(uv+.4,vec2(5,5),4))*.5); R=.95; H=c*.035;`],
};

export function fullscreen(renderer, target, material) {
  if (!fullscreen.s) { fullscreen.s = new THREE.Scene(); fullscreen.c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); fullscreen.m = new THREE.Mesh(g, null); fullscreen.m.frustumCulled = false; fullscreen.s.add(fullscreen.m); }
  fullscreen.m.material = material; renderer.setRenderTarget(target); renderer.render(fullscreen.s, fullscreen.c); renderer.setRenderTarget(null);
}
export const quadMat = (fragmentShader, uniforms = {}, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, depthTest: false, depthWrite: false, vertexShader: 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader, ...extra });

export function bakeMaterials(renderer, scale = 1) {
  const out = {}, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const [name, [size, res, bump, code]] of Object.entries(RECIPES)) {
    const px = Math.max(256, res * scale), mk = (srgb) => new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace });
    const head = `precision highp float; in vec2 vUv; out vec4 o; ${NOISE} void surf(vec2 uv, out vec3 A, out float R, out float H){ ${code} }`;
    const a = mk(true), n = mk(false), ma = quadMat(`${head} void main(){ vec3 A; float R,H; surf(vUv,A,R,H); o=vec4(clamp(A,0.,1.),R); }`);
    const mn = quadMat(`${head} void main(){ vec3 A; float R,H,X,Y; float e=1./${px.toFixed(1)}; surf(vUv,A,R,H); surf(vUv+vec2(e,0.),A,R,X); surf(vUv+vec2(0.,e),A,R,Y); vec3 n=normalize(vec3((H-X)*${bump.toFixed(2)}/(e*${size.toFixed(1)}),(H-Y)*${bump.toFixed(2)}/(e*${size.toFixed(1)}),1.)); o=vec4(n*.5+.5,1.); }`);
    fullscreen(renderer, a, ma); fullscreen(renderer, n, mn); ma.dispose(); mn.dispose();
    for (const t of [a.texture, n.texture]) t.repeat.set(1 / size, 1 / size);
    out[name] = { map: a.texture, normalMap: n.texture, size };
  }
  return out;
}

// matériau standard : rugosité lue dans l'alpha de l'albédo, ou par sommet (attribut rm)
export function pbr(tex, { vertexRM = false, patch = null, key = '', ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...(tex ? { map: tex.map, normalMap: tex.normalMap } : {}), ...o });
  m.onBeforeCompile = (s) => {
    if (tex) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * sampledDiffuseColor.a;');
    if (vertexRM) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm; varying vec2 vRM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM=rm;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;').replace(/#include <roughnessmap_fragment>|float roughnessFactor = roughness \* sampledDiffuseColor.a;/, 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
    }
    if (patch) patch(s);
  };
  m.customProgramCacheKey = () => `pbr${tex ? 1 : 0}${vertexRM ? 1 : 0}${key}`;
  return m;
}

// touffes de feuilles et rameaux (seules textures dessinées au trait, pour leur découpe)
export function foliageTexture(kind, res = 512) {
  const c = document.createElement('canvas'); c.width = c.height = res; const g = c.getContext('2d'), R = (a, b) => a + Math.random() * (b - a);
  g.scale(res, res);
  if (kind === 'leaf') {
    g.strokeStyle = '#4a3a20'; for (let i = 0; i < 16; i++) { const a = R(0, 6.28); g.lineWidth = 0.006; g.beginPath(); g.moveTo(0.5, 0.5); g.quadraticCurveTo(0.5 + Math.cos(a) * 0.2, 0.5 + Math.sin(a) * 0.2, 0.5 + Math.cos(a + 0.3) * 0.38, 0.5 + Math.sin(a + 0.3) * 0.38); g.stroke(); }
    for (let i = 0; i < 420; i++) {
      const a = R(0, 6.28), r = Math.sqrt(Math.random()) * 0.42, L = R(0.03, 0.055), t = i / 420; g.save(); g.translate(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r); g.rotate(a + R(-1.1, 1.1));
      g.fillStyle = `hsl(${R(70, 96)},${R(34, 50)}%,${20 + t * 24 + R(-5, 5)}%)`; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L * 0.1, -L * 0.62, L, 0); g.quadraticCurveTo(-L * 0.1, L * 0.62, -L, 0); g.fill();
      g.strokeStyle = 'rgba(235,240,170,.25)'; g.lineWidth = 0.0016; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L * 0.9, 0); g.stroke(); g.restore();
    }
  } else {
    for (let b = 0; b < 9; b++) { const s = b ? (b % 2 ? 1 : -1) : 0, x0 = 0.5, y0 = 0.04 + b * 0.085, L = b ? 0.46 * (1 - b * 0.085) : 0, x1 = b ? x0 + s * L : 0.5, y1 = b ? y0 + 0.2 : 0.96; const n = b ? 70 : 90;
      g.strokeStyle = '#3d2c18'; g.lineWidth = 0.01; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, a = Math.atan2(y1 - y0, x1 - x0) + (i % 2 ? 1 : -1) * R(0.4, 0.9), l = R(0.03, 0.06); g.strokeStyle = `hsl(${R(88, 118)},${R(24, 38)}%,${R(18, 36)}%)`; g.lineWidth = 0.006; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
