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
  marble: [4, 1024, 1.0, `                                   // grand appareil de marbre pâle, veines et joints fins
    float rows=4.; float y=uv.y*rows, ro=floor(y), cn=2.; float x=uv.x*cn+mod(ro,2.)*.5; float ci=mod(floor(x),cn); vec2 f=vec2(fract(x),fract(y)); float id=h1(vec2(ci,ro)+5.); vec2 e=min(f,1.-f)/vec2(cn,rows)*4.; float edge=smoothstep(.006,.022,min(e.x,e.y));
    float w=fb(uv+id*.37,vec2(4,4),5); float v1=abs(fb(uv+w*.35+id,vec2(5,5),4)-.5), v2=abs(fb(uv.yx+w*.3,vec2(11,11),3)-.5); float ve=smoothstep(.045,0.,v1)*.75+smoothstep(.03,0.,v2)*.3; float n=fb(uv,vec2(40,40),3);
    A=mix(vec3(.50,.52,.57),vec3(.70,.71,.73),w*.7+id*.4); A=mix(A,vec3(.24,.28,.38),ve*.62); A*=.92+.16*n; A=mix(vec3(.17,.18,.22),A,edge); R=mix(.62,.30+.22*n,edge); H=edge*.016+n*.0016+id*.003;`],
  plank: [2, 1024, 1.0, `
    float n=8.; float id=floor(uv.y*n), v=fract(uv.y*n); float r=h1(vec2(id,3.));
    vec2 g=vec2(uv.x+r,uv.y); float w=fb(g,vec2(3,16),4);
    float ring=sin((uv.y*n*9.+w*9.+r*40.)*2.)*.5+.5; float fine=fb(g,vec2(10,220),3);
    vec3 k=vor(vec2(uv.x*3.,uv.y*n)+vec2(r*3.,0.)*0.,vec2(3,n)); float knot=smoothstep(.2,.02,k.x)*step(.62,k.z);
    float gap=smoothstep(.0,.05,v)*smoothstep(1.,.95,v); float jx=fract(uv.x+r); gap*=smoothstep(0.,.004,jx)*smoothstep(1.,.996,jx);
    A=mix(vec3(.105,.066,.042),vec3(.37,.255,.165),fine*.62+ring*.18+r*.32); A=mix(A,vec3(.33,.285,.235)*(.6+fine*.7),smoothstep(.36,.74,fb(uv,vec2(4,10),4))*.72); float ck=smoothstep(.66,.74,fb(vec2(uv.x+r,uv.y),vec2(3,90),3)); A*=1.-ck*.62;
    A*=mix(1.,.35,knot)*(.35+.65*gap); float moss=smoothstep(.56,.74,fb(uv+.3,vec2(6,6),5)); A=mix(A,vec3(.10,.15,.035)*(.6+fine),moss*.28);
    R=.7+.25*fine; H=gap*.016+fine*.005+ring*.002-knot*.003-ck*.006+moss*.002;`],
  oak: [2, 512, 1.0, `
    float w=fb(uv,vec2(2,8),4); float ring=sin((uv.y*34.+w*10.)*2.)*.5+.5, fine=fb(uv,vec2(6,160),3); float crack=smoothstep(.72,.8,fb(uv+.4,vec2(3,60),2));
    A=mix(vec3(.13,.082,.05),vec3(.43,.30,.195),fine*.7+ring*.22); A=mix(A,vec3(.36,.31,.255)*(.55+fine*.8),smoothstep(.38,.72,fb(uv+.6,vec2(2,7),4))*.65); A*=1.-crack*.72; R=.68+.2*fine; H=fine*.006+ring*.002-crack*.012;`],
  stone: [3, 1024, 1.0, `
    float rows=6.; float y=uv.y*rows, ro=floor(y); float cn=4.; float x=uv.x*cn+h1(vec2(ro,1.))+.12*sin(ro*4.); float ci=mod(floor(x),cn); vec2 f=vec2(fract(x),fract(y));
    float id=h1(vec2(ci,ro)*1.7+2.); vec2 e=min(f,1.-f)/vec2(cn,rows)*3.; float wob=fb(uv,vec2(24,24),3)*.03; float edge=smoothstep(.015,.055,min(e.x,e.y)-wob+.012);
    float n=fb(uv,vec2(14,14),5), sp=fb(uv+.5,vec2(90,90),2); A=mix(vec3(.25,.245,.235),vec3(.47,.45,.41),n*.7+id*.35); A*=.82+.36*sp; A=mix(vec3(.2,.185,.16),A,edge);
    float moss=smoothstep(.5,.72,fb(uv+.2,vec2(5,5),5)+(1.-edge)*.12); A=mix(A,mix(vec3(.09,.13,.03),vec3(.21,.26,.07),sp),moss*.72); R=.8+.15*n; H=edge*(.03+id*.012)+n*.018+sp*.004+moss*.008;`],
  copper: [3, 1024, 1.0, `                                   // bardeaux de cèdre
    float n=9.; float ro=floor(uv.y*n); float cn=12.; float x=uv.x*cn+h1(vec2(ro,4.))*.9; float ci=mod(floor(x),cn), fx=fract(x), fy=fract(uv.y*n); float id=h1(vec2(ci,ro)+3.); float lip=smoothstep(.0,.10,fy-id*.10); float gap=smoothstep(0.,.05,fx)*smoothstep(1.,.95,fx);
    float fine=fb(uv+id,vec2(150,8),3), bl=fb(uv,vec2(5,5),4); A=mix(vec3(.085,.06,.046),vec3(.30,.225,.17),fine*.55+id*.5); A=mix(A,vec3(.30,.27,.235)*(.6+fine*.6),smoothstep(.4,.75,bl)*.6); A*=(.3+.7*gap)*(.35+.65*lip); A=mix(A,vec3(.12,.13,.04),smoothstep(.62,.8,bl+(1.-lip)*.15)*.5); R=.85; H=gap*.012+(1.-fy)*.034*lip+fine*.004;`],
  cloth: [2.4, 1024, 1.0, `
    vec2 q=uv*200.; float a=sin(q.x*6.2832)*.5+.5,b=sin(q.y*6.2832)*.5+.5; float ch=mod(floor(q.x)+floor(q.y),2.); float w=mix(a,b,ch); float n=fb(uv,vec2(5,5),4); float g=uv.x+(fb(uv,vec2(2,2),3)-.5)*.16; float fo=pow(sin(g*6.2832*3.)*.5+.5,2.)*.6+pow(sin(g*6.2832*7.+n*5.)*.5+.5,3.)*.28; fo*=.55+.45*sin(uv.y*6.2832+g*9.); A=vec3(.70+.16*w+.2*(n-.5)+.12*fo); R=.85; H=w*.0006+n*.005+fo*.032;`],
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

let HI = false;                      // Ultra : relief creusé pixel par pixel (parallaxe d'occlusion)
export function bakeMaterials(renderer, scale = 1, only = null) { HI = scale > 1;
  const out = {}, tmp = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }), aniso = Math.min(scale > 1 ? 16 : 8, renderer.capabilities.getMaxAnisotropy());
  for (const [name, [size, res, bump, code]] of Object.entries(RECIPES)) { if (only && !only.includes(name)) continue;
    const px = Math.max(256, res * scale), mk = (srgb) => new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace });
    const head = `precision highp float; in vec2 vUv; out vec4 o; ${NOISE} void surf(vec2 uv, out vec3 A, out float R, out float H){ ${code} }`;
    // 1) hauteur et rugosité ; 2) albédo ; 3) relief ; 4) une seule texture pour l'occlusion (R), la rugosité (V) et les creux (B)
    const a = mk(true), n = mk(false), r = mk(false), e = `ivec2 z=ivec2(${px}); ivec2 I=ivec2(gl_FragCoord.xy); #define G(x,y) texelFetch(t,(I+ivec2(x,y)+z)%z,0).r\n`.replace('#define', '\n#define'), k = (bump * px / size).toFixed(3);
    tmp.setSize(px, px); const pass = (to, frag, u) => { const m = quadMat(frag, u); fullscreen(renderer, to, m); m.dispose(); }, H2 = 'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; ';
    pass(tmp, `${head} void main(){ vec3 A; float R,H; surf(vUv,A,R,H); o=vec4(H*16.,R,0.,1.); }`); pass(a, `${head} void main(){ vec3 A; float R,H; surf(vUv,A,R,H); o=vec4(clamp(A,0.,1.),1.); }`);
    let lo = 0, amp = 1; if (HI) { const b = new Uint16Array(256 * 256 * 4); renderer.readRenderTargetPixels(tmp, 0, 0, 256, 256, b); const v = []; for (let i = 0; i < b.length; i += 28) v.push(THREE.DataUtils.fromHalfFloat(b[i]) / 16); v.sort((x, y) => x - y); lo = v[Math.floor(v.length * 0.01)]; amp = Math.max(1e-5, v[Math.floor(v.length * 0.99)] - lo); }
    pass(n, `${H2} void main(){ ${e} float h=G(0,0); vec3 n=normalize(vec3((h-G(1,0))*${k}/16.,(h-G(0,1))*${k}/16.,1.)); o=vec4(n*.5+.5,clamp((h/16.-(${lo.toFixed(6)}))/${amp.toFixed(6)},0.,1.)); }`, { t: { value: tmp.texture } });
    pass(r, `${H2} void main(){ ${e} float h=G(0,0), s=0.; for(int i=0;i<8;i++){ float g=float(i)*.785398; ivec2 d=ivec2(round(vec2(cos(g),sin(g))*3.)), f=ivec2(round(vec2(cos(g+.4),sin(g+.4))*9.)); s+=max(G(d.x,d.y)-h,0.)*1.4+max(G(f.x,f.y)-h,0.)*.7; } float c=s*${(px / size / 16 / 8 * 0.16).toFixed(4)}; o=vec4(clamp(1.-c*1.05,.35,1.),texelFetch(t,I,0).g,clamp(c*2.,0.,1.),1.); }`, { t: { value: tmp.texture } });
    for (const t of [a.texture, n.texture, r.texture]) t.repeat.set(1 / size, 1 / size);
    out[name] = { map: a.texture, normalMap: n.texture, orm: r.texture, size, deep: Math.min(0.07, amp * bump) / size };
  }
  tmp.dispose(); return out;
}

// Bruit partagé, répétable, calculé une fois : R couverture nuageuse, V taches larges, B taches moyennes, A grain fin
export const NOISE_U = { value: null };
export function noiseTexture(N = 256) {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, d = new Uint8Array(N * N * 4);
  const layer = (oct) => { const o = new Float32Array(N * N); let a = 1; for (const f of oct) { const g = Float32Array.from({ length: f * f }, rnd); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * f, v = y / N * f, i = u | 0, j = v | 0, p = u - i, q = v - j, m = p * p * (3 - 2 * p), n = q * q * (3 - 2 * q), I = (i + 1) % f, J = (j + 1) % f; o[x + y * N] += a * ((g[i + j * f] * (1 - m) + g[I + j * f] * m) * (1 - n) + (g[i + J * f] * (1 - m) + g[I + J * f] * m) * n); } a *= 0.55; } const t = Float32Array.from(o).sort(), lo = t[N * N * 0.01 | 0], hi = t[N * N * 0.99 | 0]; return o.map((v) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)))); };
  const C = layer([3, 6, 12, 24]), G = layer([4, 8, 16, 32, 64]), B = layer([8, 16, 32, 64, 128]), A = layer([32, 64, 128, 256]);
  for (let i = 0; i < N * N; i++) { const c = Math.min(1, Math.max(0, (C[i] - 0.52) / 0.2)); d[i * 4] = 255 * c * c * (3 - 2 * c); d[i * 4 + 1] = 255 * G[i]; d[i * 4 + 2] = 255 * B[i]; d[i * 4 + 3] = 255 * A[i]; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; NOISE_U.value = t;
  for (const k of ['physical', 'standard', 'lambert', 'basic']) THREE.ShaderLib[k].uniforms.hvNoise = { value: t }; return t;
}

// Mipmaps à couverture préservée : à chaque niveau, l'alpha est remonté pour que la découpe garde la même surface.
export function coverageTexture(px, w, ref, srgb = true, levels = 20, h = w) {
  let mr = 0, mg = 0, mb = 0, ma = 0; for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; mr += px[i] * a; mg += px[i + 1] * a; mb += px[i + 2] * a; ma += a; } const mean = [mr / ma, mg / ma, mb / ma];
  const base = new Uint8Array(px); let cov = 0; for (let i = 0; i < base.length; i += 4) { if (base[i + 3] < 4) { base[i] = mean[0]; base[i + 1] = mean[1]; base[i + 2] = mean[2]; } if (base[i + 3] >= ref * 255) cov++; } cov /= base.length / 4;
  const mips = [{ data: base, width: w, height: h }]; let raw = Float32Array.from(base), W = w, Hh = h;
  while (Math.max(W, Hh) > 1 && mips.length < levels) {
    const X = Math.max(1, W >> 1), Y = Math.max(1, Hh >> 1), o = new Float32Array(X * Y * 4), hist = new Uint32Array(256);
    for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { let r = 0, g = 0, b = 0, a = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const k = (Math.min(W - 1, x * 2 + i) + Math.min(Hh - 1, y * 2 + j) * W) * 4, q = raw[k + 3] + 0.01; r += raw[k] * q; g += raw[k + 1] * q; b += raw[k + 2] * q; a += q; } const k = (x + y * X) * 4; o[k] = r / a; o[k + 1] = g / a; o[k + 2] = b / a; o[k + 3] = a / 4 - 0.01; hist[Math.min(255, Math.max(0, Math.round(o[k + 3])))]++; }
    let n = 0, t = 255; for (; t > 1; t--) { n += hist[t]; if (n >= cov * X * Y) break; } const s = Math.min(4, Math.max(1, ref * 255 / t)), d = new Uint8Array(o.length); for (let i = 0; i < o.length; i++) d[i] = Math.min(255, Math.max(0, i % 4 === 3 ? o[i] * s : o[i])); mips.push({ data: d, width: X, height: Y }); raw = o; W = X; Hh = Y;
  }
  const t = new THREE.DataTexture(base, w, h); t.mipmaps = mips; t.generateMipmaps = false; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// Usure, en espace monde : teinte par zone, coulures sous les rebords, saleté et mousse au pied des murs
const WEATHER = {
  stone: `diffuseColor.rgb*=mix(vec3(.70,.74,.82),vec3(1.24,1.12,.94),z1.g)*(.86+.28*z1.b); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.50,.47,.42),streak*.75); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.06,.038),foot*.62);
    float mo=smoothstep(.62,.86,z1.b*.6+foot*.42+max(wn.y,0.)*.3+orm.b*.25); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.045,.075,.014),vec3(.15,.2,.04),z2.a),mo*.8);`,
  wood: `diffuseColor.rgb*=mix(vec3(.72,.70,.70),vec3(1.22,1.1,.98),z1.g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*vec3(1.22,1.18,1.1),smoothstep(.45,.85,z1.b)*(.25+.45*max(wn.y,0.))); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.42,.40,.38),streak*.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.05,.028),foot*.6);`,
  roof: `diffuseColor.rgb*=mix(vec3(.72,.80,.84),vec3(1.2,1.08,.98),z1.g); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.55,.5,.46),streak*.6); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.45,smoothstep(.55,.8,z1.b)*.4);`,
};

// matériau standard : albédo, relief, et une texture unique occlusion + rugosité. baked = occlusion du stade dans l'alpha des sommets
export function pbr(tex, { vertexRM = false, patch = null, key = '', baked = false, weather = '', gloss = 0, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...(tex ? { map: tex.map, normalMap: tex.normalMap } : {}), ...o });
  m.onBeforeCompile = (s) => {
    const F = (a, b) => { s.fragmentShader = s.fragmentShader.replace(a, b); }, V = (a, b) => { s.vertexShader = s.vertexShader.replace(a, b); }, add = (a, c) => F(a, `${a}\n${c}`);
    const pom = HI && tex?.deep > 0.0004; if (pom) { const u = /vMapUv|vNormalMapUv/g; for (const c of ['map_fragment', 'normal_fragment_maps']) s.fragmentShader = s.fragmentShader.replace(`#include <${c}>`, THREE.ShaderChunk[c].replace(u, 'hvU'));
      s.fragmentShader = s.fragmentShader.replace('#include <logdepthbuf_fragment>', `#include <logdepthbuf_fragment>
      vec2 hvU=vMapUv; float hvS=1.; { float D=length(vViewPosition); if(D<34.&&gl_FrontFacing){ mat3 F=getTangentFrame(-vViewPosition,normalize(vNormal),vMapUv); vec3 V=vViewPosition/D; vec3 t=vec3(dot(V,F[0]),dot(V,F[1]),max(dot(V,F[2]),.22)); vec2 gx=dFdx(vMapUv),gy=dFdy(vMapUv); float K=${tex.deep.toFixed(6)}*(1.-smoothstep(18.,34.,D)); const float N=18.; vec2 st=-t.xy/t.z*K/N; float h=1.,p=textureGrad(normalMap,hvU,gx,gy).a,q=p;
        for(int i=0;i<18;i++){ if(h<=p) break; hvU+=st; h-=1./N; q=p; p=textureGrad(normalMap,hvU,gx,gy).a; } float a=p-h,b=h+1./N-q; hvU-=st*clamp(a/max(a+b,1e-4),0.,1.); } }`); }
    if (tex) { s.uniforms.hvORM = { value: tex.orm }; add('#include <common>', 'uniform sampler2D hvORM;'); }
    if (weather) { V('#include <common>', '#include <common>\nvarying vec3 vWp,vWn;'); V('#include <begin_vertex>', '#include <begin_vertex>\nvWp=position; vWn=normal;'); add('#include <common>', 'varying vec3 vWp,vWn;'); }
    add('#include <color_fragment>', `${tex ? `vec3 orm=texture2D(hvORM,${pom ? 'hvU' : 'vMapUv'}).rgb;` : 'vec3 orm=vec3(1.);'} float bAO=1.; ${baked ? 'diffuseColor.rgb*=2.; bAO=vColor.a;' : ''}
      ${weather ? `{ vec3 wn=normalize(vWn); vec4 z1=texture2D(hvNoise,vWp.xz*.019+vWp.y*vec2(.013,.031)), z2=texture2D(hvNoise,vec2(vWp.x+vWp.z,vWp.y*.09)*.11); float sd=1.-abs(wn.y), foot=smoothstep(2.4,.1,vWp.y+(z1.b-.5)*2.2)*sd, streak=smoothstep(.5,.82,z2.b)*sd*smoothstep(.25,.6,z1.g+.2); ${WEATHER[weather]} }` : ''}`);
    if (tex) F('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * orm.g;');
    if (vertexRM) { V('#include <common>', '#include <common>\nattribute vec2 rm; varying vec2 vRM;'); V('#include <begin_vertex>', '#include <begin_vertex>\nvRM=rm;'); add('#include <common>', 'varying vec2 vRM;'); F(/#include <roughnessmap_fragment>|float roughnessFactor = roughness \* orm\.g;/, 'float roughnessFactor = vRM.x;'); F('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;'); }
    F('#include <aomap_fragment>', `{ float a=orm.r*bAO; reflectedLight.indirectDiffuse*=a; reflectedLight.indirectSpecular*=a*a; reflectedLight.directDiffuse*=mix(.72,1.,orm.r)*mix(.86,1.,bAO); }
      ${gloss ? `{ vec3 e=normalize(vViewPosition); float f=.045+.955*pow(1.-max(dot(e,nonPerturbedNormal),0.),5.); reflectedLight.indirectSpecular+=getIBLRadiance(e,nonPerturbedNormal,.05)*f*${gloss.toFixed(2)}*(1.-smoothstep(.42,.72,vRM.x)); }` : ''}`);
    if (patch) patch(s);
  };
  m.customProgramCacheKey = () => `pbr${HI && tex ? tex.deep.toFixed(6) : ''}${tex ? 1 : 0}${vertexRM ? 1 : 0}${baked ? 1 : 0}${weather}${gloss}${key}`;
  return m;
}

// touffes de feuilles et rameaux (seules textures dessinées au trait, pour leur découpe)
// rameau d'automne en haute définition : feuilles lobées, nervures, ombrage, taches
function leafHD(g, R) {
  const twig = (x, y, a, l, w, d) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = '#4a3622'; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + X) / 2 + R(-0.02, 0.02), (y + Y) / 2 + R(-0.02, 0.02), X, Y); g.stroke(); if (d) for (let i = 0; i < 3; i++) twig(x + (X - x) * R(0.4, 1), y + (Y - y) * R(0.4, 1), a + R(-0.9, 0.9), l * R(0.45, 0.75), w * 0.6, d - 1); };
  for (let i = 0; i < 9; i++) twig(0.5, 0.5, i * 0.7 + R(-0.3, 0.3), R(0.16, 0.24), 0.0055, 2);
  const N = 780; for (let i = 0; i < N; i++) { const a = R(0, 6.28), r = Math.sqrt(Math.random()) * 0.435, L = R(0.020, 0.036), t = i / N, lt = 34 + t * 36 + R(-9, 9), hu = R(30, 60), sa = R(10, 36); g.save(); g.translate(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r); g.rotate(a + R(-1.2, 1.2)); g.scale(L, L * R(0.55, 1)); g.shadowColor = 'rgba(20,10,0,.55)'; g.shadowBlur = 5; g.shadowOffsetY = 2;
    const G = g.createLinearGradient(-1, -0.6, 1, 0.6); G.addColorStop(0, `hsl(${hu},${sa}%,${lt - 9}%)`); G.addColorStop(0.5, `hsl(${hu + 4},${sa}%,${lt + 4}%)`); G.addColorStop(1, `hsl(${hu - 8},${sa + 8}%,${lt - 3}%)`); g.fillStyle = G; g.beginPath(); g.moveTo(-1, 0); const lobes = 4; for (const s of [1, -1]) { for (let k = 0; k < lobes; k++) { const f = s > 0 ? k : lobes - 1 - k, x = -0.72 + f * 0.44, w = 0.62 * Math.sin((f + 0.9) / (lobes + 0.7) * Math.PI) + 0.12, x2 = x + 0.24 * s; if (s > 0) { g.quadraticCurveTo(x - 0.05, w * 1.25, x + 0.16, w); g.quadraticCurveTo(x + 0.3, w * 0.62, x2 + 0.06, w * 0.5); } else { g.quadraticCurveTo(x + 0.3, -w * 0.62, x + 0.16, -w); g.quadraticCurveTo(x - 0.05, -w * 1.25, x2 - 0.02, -w * 0.5); } } g.lineTo(s > 0 ? 1.05 : -1, 0); } g.closePath(); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(250,240,190,.45)'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(-1.25, 0); g.lineTo(0.95, 0); for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { g.moveTo(-0.75 + k * 0.42, 0); g.lineTo(-0.5 + k * 0.42, s * 0.42); } g.stroke(); if (Math.random() < 0.35) { g.fillStyle = 'rgba(70,30,8,.35)'; g.beginPath(); g.arc(R(-0.5, 0.6), R(-0.25, 0.25), R(0.06, 0.16), 0, 7); g.fill(); } g.restore(); }
}
export function foliageTexture(kind, res = 512) {
  const c = document.createElement('canvas'); c.width = c.height = res; const g = c.getContext('2d'), R = (a, b) => a + Math.random() * (b - a);
  g.scale(res, res);
  if (kind === 'leaf' && res > 512) leafHD(g, R); else if (kind === 'leaf') {
    g.strokeStyle = '#4a3a20'; for (let i = 0; i < 16; i++) { const a = R(0, 6.28); g.lineWidth = 0.006; g.beginPath(); g.moveTo(0.5, 0.5); g.quadraticCurveTo(0.5 + Math.cos(a) * 0.2, 0.5 + Math.sin(a) * 0.2, 0.5 + Math.cos(a + 0.3) * 0.38, 0.5 + Math.sin(a + 0.3) * 0.38); g.stroke(); }
    for (let i = 0; i < 420; i++) {
      const a = R(0, 6.28), r = Math.sqrt(Math.random()) * 0.42, L = R(0.03, 0.055), t = i / 420; g.save(); g.translate(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r); g.rotate(a + R(-1.1, 1.1));
      g.fillStyle = `hsl(${R(34, 58)},${R(10, 34)}%,${40 + t * 34 + R(-9, 9)}%)`; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L * 0.1, -L * 0.62, L, 0); g.quadraticCurveTo(-L * 0.1, L * 0.62, -L, 0); g.fill();
      g.strokeStyle = 'rgba(235,240,170,.25)'; g.lineWidth = 0.0016; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L * 0.9, 0); g.stroke(); g.restore();
    }
  } else {
    for (let b = 0; b < 9; b++) { const s = b ? (b % 2 ? 1 : -1) : 0, x0 = 0.5, y0 = 0.04 + b * 0.085, L = b ? 0.46 * (1 - b * 0.085) : 0, x1 = b ? x0 + s * L : 0.5, y1 = b ? y0 + 0.2 : 0.96; const n = b ? 120 : 150;
      g.strokeStyle = '#3d2c18'; g.lineWidth = 0.01; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, a = Math.atan2(y1 - y0, x1 - x0) + (i % 2 ? 1 : -1) * R(0.4, 0.9), l = R(0.04, 0.075); g.strokeStyle = `hsl(${R(88, 118)},${R(24, 38)}%,${R(18, 36)}%)`; g.lineWidth = 0.0095; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
  }
  const id = g.getImageData(0, 0, res, res).data, px = new Uint8Array(id.length); for (let y = 0; y < res; y++) px.set(id.subarray(y * res * 4, (y + 1) * res * 4), (res - 1 - y) * res * 4); return coverageTexture(px, res, 0.42);
}
