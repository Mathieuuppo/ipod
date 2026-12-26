// Fenêtres des flèches. L'intérieur n'est pas modélisé : le shader lance un rayon derrière chaque ouverture
// (« interior mapping ») et y trouve un escalier en colimaçon, son noyau de pierre et ses lanternes, avec la bonne perspective.
// Des nappes de lumière (« light shafts ») prolongent ensuite chaque fenêtre dans l'air.
import * as THREE from 'three';

export const PITCH = 7;                 // hauteur d'un tour d'escalier
const WARMTH = [1.0, 0.56, 0.22];

export class Windows {
  constructor() { this.p = []; this.a = []; this.b = []; this.s = []; this.i = []; this.f = { p: [], q: [], n: [], i: [] }; this.out = []; }
  // g : marbre, déjà placé dans le repère de la tour ; a : angle de la face ; r : distance du mur à l'axe ; k : échelle horizontale
  add(g, a, r, y, w, H, k) {
    g.at(Math.cos(a) * r, y, Math.sin(a) * r, -a); const M = g.M, W = (x, yy, z) => new THREE.Vector3(x, yy, z).applyMatrix4(M), arch = (e) => { const o = [[w + e, 0]]; for (let j = 0; j <= 6; j++) { const t = Math.PI * j / 6; o.push([Math.cos(t) * (w + e), H - w + Math.sin(t) * (w + e)]); } o.push([-w - e, 0]); return o; };
    // encadrement en pierre : bandeau, ébrasement, flanc, appui
    const I = arch(0), O = arch(0.27), col = [0.93, 0.95, 1], Q = (p, want) => { const e = p[1].map((v, j) => v - p[0][j]), f = p[2].map((v, j) => v - p[0][j]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0) p = [p[3], p[2], p[1], p[0]]; g.quad(...p, { col }); };
    for (let j = 0; j < I.length - 1; j++) { const [z0, y0] = I[j], [z1, y1] = I[j + 1], [Z0, Y0] = O[j], [Z1, Y1] = O[j + 1], cz = (Z0 + Z1) / 2, cy = Math.max(0, (Y0 + Y1) / 2 - (H - w)); Q([[0.36, y0, z0], [0.36, Y0, Z0], [0.36, Y1, Z1], [0.36, y1, z1]], [1, 0, 0]); Q([[0.36, y0, z0], [0.36, y1, z1], [-0.05, y1, z1], [-0.05, y0, z0]], [0, -cy, -cz]); Q([[0.36, Y0, Z0], [0.36, Y1, Z1], [-0.25, Y1, Z1], [-0.25, Y0, Z0]], [0, cy, cz]); }
    g.box(0.2, -0.13, 0, 0.8, 0.26, w * 2 + 0.9, { c: [0.93, 0.95, 1] });
    // ouverture
    const c = new THREE.Vector3(-r, 0, 0).applyMatrix4(M), n = W(1, 0, 0).sub(W(0, 0, 0)).normalize(), t = W(0, 0, 1).sub(W(0, 0, 0)).normalize(), phi = Math.atan2(n.z, n.x), o = this.p.length / 3;
    for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const q = W(0.03, v * H, u * w); this.p.push(q.x, q.y, q.z); this.a.push(c.x, c.z, r * k * 1.05, phi); this.b.push(q.y - v * H, u * w * k, v * H, 0); this.s.push(w * k, H); }
    this.i.push(o, o + 2, o + 1, o, o + 3, o + 2);
    // nappes : une verticale et une couchée, qui descendent doucement en s'écartant
    const L = 8.5, F = this.f, card = (A, B, spread, nn) => { const e = F.p.length / 3, d = n.clone().multiplyScalar(L).add(new THREE.Vector3(0, -L * 0.42, 0)), mid = A.clone().add(B).multiplyScalar(0.5); for (const [p, x, l] of [[A, -1, 0], [B, 1, 0], [B, 1, 1], [A, -1, 1]]) { const v = l ? p.clone().sub(mid).multiplyScalar(spread).add(mid).add(d) : p; F.p.push(v.x, v.y, v.z); F.q.push(x, l); F.n.push(nn.x, nn.y, nn.z); } F.i.push(e, e + 1, e + 2, e, e + 2, e + 3); };
    const dir = n.clone().multiplyScalar(L).add(new THREE.Vector3(0, -L * 0.42, 0)).normalize(); card(W(0.1, 0.1, 0), W(0.1, H - 0.1, 0), 1.7, t); card(W(0.1, H * 0.5, -w * 1.15), W(0.1, H * 0.5, w * 1.15), 3.4, new THREE.Vector3().crossVectors(dir, t).normalize());
    const l = W(1.5, H * 0.42, 0); this.out.push([l.x, l.y, l.z, ...WARMTH.map((v) => v * 1.45), 1, 1]); g.pop();
  }
  build(scene, T, noise, led, q) {
    const B = (a, n) => new THREE.Float32BufferAttribute(a, n), g = new THREE.BufferGeometry(); g.setAttribute('position', B(this.p, 3)); g.setAttribute('aA', B(this.a, 4)); g.setAttribute('aB', B(this.b, 4)); g.setAttribute('aS', B(this.s, 2)); g.setIndex(this.i);
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => {
      s.uniforms.uT = T; s.uniforms.led = led;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aA,aB; attribute vec2 aS; varying vec4 vA,vB; varying vec2 vS; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=aA; vB=aB; vS=aS; vP=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vA,vB; varying vec2 vS; varying vec3 vP; uniform float uT,led;
const float TAU=6.2831853, PT=${PITCH.toFixed(1)}, NS=18.;
// position dans la spirale : 0 sur la marche, vers 1 sous la volée suivante
float spiral(vec3 p,float st){ float t=(atan(p.z,p.x)-vA.w)/TAU; float s=mix(t,ceil(t*NS)/NS,st); return fract((p.y-vB.x+1.1)/PT*2.-s*2.); }   // deux volées entrelacées
vec3 room(vec3 ro,vec3 rd,float R){
  float a=dot(rd.xz,rd.xz)+1e-5,b=dot(ro.xz,rd.xz),t=(-b+sqrt(max(0.,b*b-a*(dot(ro.xz,ro.xz)-R*R))))/a, rc=R*.14, k=b*b-a*(dot(ro.xz,ro.xz)-rc*rc); int id=0;
  if(k>0.){ float c=(-b-sqrt(k))/a; if(c>0.&&c<t){ t=c; id=1; } } t=min(t,14.);
  float st=t/float(${[18, 28, 28, 56][q]}),u=st*.35,h0=spiral(ro,1.); bool hit=false;
  for(int i=0;i<${[18, 28, 28, 56][q]};i++){ float h=spiral(ro+rd*u,1.); if(h>.87){ hit=true; break; } h0=h; u+=st; if(u>t) break; }
  vec3 n; if(hit){ float lo=u-st,hi=u; for(int i=0;i<5;i++){ float md=(lo+hi)*.5; if(spiral(ro+rd*md,1.)>.87) hi=md; else lo=md; } t=hi; h0=spiral(ro+rd*lo,1.); id=h0<.022?2:h0>.845?3:4; }
  vec3 p=ro+rd*t; float an=atan(p.z,p.x)-vA.w, r=length(p.xz); vec3 al=vec3(.50,.43,.37);
  if(id==2){ n=vec3(0.,1.,0.); al*=1.5*mix(1.,.45,smoothstep(.75,1.,fract(an/TAU*NS))); }          // dessus de marche
  else if(id==4){ n=normalize(vec3(p.z,.0,-p.x)); n*=-sign(dot(n,rd)); al*=.62; }                     // contremarche
  else if(id==3){ n=vec3(0.,-1.,0.); al*=.42; }                                                       // sous la volée
  else { n=vec3(p.x,0.,p.z)/r*(id==1?1.:-1.); float row=p.y/.55; float w=fwidth(row); vec2 e=vec2(fract(an/TAU*(id==1?8.:26.)+.5*mod(floor(row),2.)),fract(row)); float jo=smoothstep(0.,.07+w,e.y)*smoothstep(0.,.05+w,e.x); al*=mix(1.-.42*(1.-jo),.9,min(1.,w*2.))*(.9+.2*fract(sin(floor(row)*17.+floor(an*4.))*43.)); float h=spiral(p,0.); al*=.16+.84*smoothstep(0.,.25,h)*smoothstep(.87,.55,h); }
  // lanternes : quatre par tour, accrochées au noyau
  float y0=vB.x+1.35,j0=floor((p.y-y0)/(PT*.25)+.5); vec3 c=al*vec3(.055,.030,.020);
  for(float j=-1.;j<2.;j++){ float jj=j0+j,g=vA.w+(jj+.0)*TAU*.25; vec3 l=vec3(cos(g)*R*.42,y0+jj*PT*.25-ro.y*0.,sin(g)*R*.42),d=l-p; float dd=dot(d,d); c+=al*vec3(1.,.55,.23)*(max(dot(n,d)/sqrt(dd),0.)*.85+.15)*4.2/(dd+1.1); }
  float jn=floor((ro.y-y0)/(PT*.25)+.5); for(float j=-1.;j<2.;j++){ float g=vA.w+(jn+j)*TAU*.25; vec3 l=vec3(cos(g)*R*.42,y0+(jn+j)*PT*.25,sin(g)*R*.42)-ro; float s=dot(l,rd); if(s>0.&&s<t+.3){ vec3 q=l-rd*s; float dd=dot(q,q); float fl=.93+.07*sin(uT*9.+g*5.); c+=fl*(vec3(1.,.55,.2)*.035/(dd+.05)+vec3(5.,3.3,1.7)*smoothstep(.040,.022,dd)); } }
  return c;
}`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 w=vec2(vB.y,vB.z); float hw=vS.x,H=vS.y,top=H-hw; vec2 e=vec2(w.x,max(0.,w.y-top)); if(length(e)>hw*1.04) discard;
  vec3 V=vP-cameraPosition; float D=length(V); vec3 ro=vec3(vP.x-vA.x,vP.y,vP.z-vA.y); float far=smoothstep(75.,150.,D);
  vec3 c=vec3(.95,.50,.20)*(.65+.5*smoothstep(H,0.,abs(w.y-H*.45)*2.)); if(far<1.) c=mix(room(ro,V/D,vA.z),c,far);
  float px=max(length(fwidth(w)),.001),ba=max(1.-smoothstep(.035,.035+px,abs(w.x)),1.-smoothstep(.03,.03+px,abs(fract(w.y/1.05+.5)-.5)*1.05)); c*=1.-.88*ba*(1.-far*.5);   // croisillons
  c*=mix(.45,1.,smoothstep(0.,.22,hw-length(e))); diffuseColor.rgb=c*(1.35+led*.5); }`); };
    const M = new THREE.Mesh(g, m); M.matrixAutoUpdate = false; scene.add(M);
    const F = this.f, f = new THREE.BufferGeometry(); f.setAttribute('position', B(F.p, 3)); f.setAttribute('q', B(F.q, 2)); f.setAttribute('nn', B(F.n, 3)); f.setIndex(F.i);
    const s = new THREE.Mesh(f, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: T, hvNoise: noise, led }, vertexShader: 'attribute vec2 q; attribute vec3 nn; varying vec2 v; varying vec3 w,n; void main(){ v=q; w=position; n=nn; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform sampler2D hvNoise; uniform float uT,led; varying vec2 v; varying vec3 w,n; void main(){ vec3 V=w-cameraPosition; float d=length(V),f=abs(dot(normalize(n),V/d)),x=1.-v.x*v.x,s=texture2D(hvNoise,vec2(v.x*.13+w.x*.01,w.z*.01+uT*.006)).g*.7+texture2D(hvNoise,w.xz*.05+vec2(w.y*.04,-uT*.01)).b*.5; float a=x*x*smoothstep(.05,.75,f)*(1.-v.y)*exp(-v.y*1.9)*(.3+s)*smoothstep(1.5,7.,d)*exp(-d*.003); gl_FragColor=vec4(vec3(1.,.60,.27)*a*(.62+led*.5),1.); }' })); s.renderOrder = 4; s.matrixAutoUpdate = false; scene.add(s);
    return (this.i.length + F.i.length) / 3;
  }
}
