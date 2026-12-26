// Image finale : occlusion ambiante, halo lumineux, rayons crépusculaires, flou de vitesse et étalonnage.
import * as THREE from 'three';
import { fullscreen, quadMat } from './textures.js';
import { buildLUT, LUT_GLSL } from './lut.js';
import { A, SUN, sunGLSL } from './arena.js';

const H = 'precision highp float; in vec2 vUv; out vec4 o; ';
export class Post {
  constructor(renderer, samples, hi = false) {      // hi : version PC, échantillonnage renforcé
    this.r = renderer; const half = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float'); this.type = half ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const rt = (depth, s = 0) => { const t = new THREE.WebGLRenderTarget(4, 4, { type: depth === 2 ? THREE.UnsignedByteType : this.type, depthBuffer: depth === 1, samples: s }); if (depth === 1) { t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); } return t; };
    this.scene = rt(1, samples); this.b = [rt(), rt(), rt()]; this.u = [rt(), rt()]; this.ray = [rt(), rt()]; this.ao = rt(2); this.aoB = rt(2); this.vol = [rt(), rt()]; this.volOn = false; this.bk = 2; this.sharp = 1; this.rays = true; this.sunW = SUN.clone().multiplyScalar(1000); this.v = new THREE.Vector3();
    const U = (v) => ({ value: v }), px = () => U(new THREE.Vector2());
    this.mB = quadMat(H + 'uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 d=vec2(float(i&1),float(i>>1))*2.-1.; vec3 s=min(texture(t,vUv+d*px).rgb,vec3(12.)); c+=s/(1.+max(s.r,max(s.g,s.b))*.25); } c*=.25; float l=max(c.r,max(c.g,c.b)); o=vec4(c*smoothstep(1.15,3.,l),1.); }', { t: U(null), px: px() });
    this.mD = quadMat(H + 'uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture(t,vUv).rgb*4.; c+=texture(t,vUv+px).rgb+texture(t,vUv-px).rgb+texture(t,vUv+vec2(px.x,-px.y)).rgb+texture(t,vUv+vec2(-px.x,px.y)).rgb; o=vec4(c/8.,1.); }', { t: U(null), px: px() });
    this.mU = quadMat(H + 'uniform sampler2D t,a; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<8;i++){ float g=float(i)*.7853982; c+=texture(t,vUv+vec2(cos(g),sin(g))*px*1.6).rgb; } o=vec4(texture(a,vUv).rgb+c/8.*.9,1.); }', { t: U(null), a: U(null), px: px() });
    this.mM = quadMat(H + 'uniform sampler2D t,d; uniform vec2 s; uniform float asp; void main(){ float z=texture(d,vUv).r; vec3 c=min(texture(t,vUv).rgb,vec3(6.)); vec2 q=(vUv-s)*vec2(asp,1.); float g=exp(-dot(q,q)*3.2); o=vec4(z>=.99999?c*g*.55:vec3(0.),1.); }', { t: U(null), d: U(null), s: px(), asp: U(1) });
    this.mR = quadMat(H + 'uniform sampler2D t; uniform vec2 s; uniform float k; void main(){ vec2 d=(s-vUv)*k; vec3 c=vec3(0.); float w=0.; for(int i=0;i<10;i++){ float f=float(i)/10.; float g=1.-f*.55; c+=texture(t,vUv+d*f).rgb*g; w+=g; } o=vec4(c/w,1.); }', { t: U(null), s: px(), k: U(1) });
    this.mA = quadMat(H + `uniform sampler2D d; uniform mat4 ip,pr; uniform vec2 px; uniform vec3 L; uniform float ps; vec3 P(vec2 u){ vec4 q=ip*vec4(vec3(u,texture(d,u).r)*2.-1.,1.); return q.xyz/q.w; }
      void main(){ vec3 p=P(vUv); if(-p.z>170.){ o=vec4(1.); return; } vec3 l=p-P(vUv-vec2(px.x,0.)), r=P(vUv+vec2(px.x,0.))-p, b=p-P(vUv-vec2(0.,px.y)), t=P(vUv+vec2(0.,px.y))-p; vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
      vec2 g=mod(floor(gl_FragCoord.xy),4.); float j=(g.x+g.y*4.)/16.; float R=clamp(ps*1.5/-p.z,3.*px.y,.12), a=0.; for(int s=0;s<${hi ? 6 : 3};s++){ float an=(float(s)+j)*${hi ? '.5235988' : '1.0471976'}; vec2 dr=vec2(cos(an)*px.x/px.y,sin(an)); for(int e=-1;e<=1;e+=2){ float h=0.; for(int k=1;k<=${hi ? 8 : 4};k++){ float f=(float(k)-.5*fract(j*7.))/${hi ? 8 : 4}.; vec3 v=P(vUv+dr*float(e)*R*f*f)-p; float L=length(v); h=max(h,(dot(v,n)/(L+1e-4)-.09)*(1.-smoothstep(.8,2.6,L))); } a+=h; } }
      // ombres de contact en espace écran : quelques pas vers le soleil dans la profondeur
      float cs=1., ln=.3-p.z*.014; if(dot(n,L)>.02&&-p.z<110.){ for(int i=0;i<${hi ? 18 : 9};i++){ vec3 q=p+n*.03+L*ln*(float(i)+j)/${hi ? 18 : 9}.; vec4 c=pr*vec4(q,1.); vec2 u=c.xy/c.w*.5+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) break; float dz=P(u).z-q.z; if(dz>.02-p.z*.0016&&dz<.35-p.z*.02){ cs=float(i)/${hi ? 28 : 14}.; break; } } cs=mix(cs,1.,smoothstep(70.,110.,-p.z)); }
      o=vec4(clamp(1.-a/${hi ? 12 : 6}.*1.65*(1.-smoothstep(110.,170.,-p.z)),0.,1.),cs,1.,1.); }`, { pr: U(new THREE.Matrix4()), L: U(new THREE.Vector3()), d: U(null), ip: U(new THREE.Matrix4()), px: px(), ps: U(1) });
    this.mAB = quadMat(H + 'uniform sampler2D t,d; uniform vec2 px; float L(float z){ return 1./(1.-z*.99985); } void main(){ float z=L(texture(d,vUv).r), w=0.; vec2 s=vec2(0.); for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){ vec2 u=vUv+(vec2(float(x),float(y))+.5)*px+px*.0; float k=exp(-abs(L(texture(d,u).r)-z)/z*26.); s+=texture(t,u).rg*k; w+=k; } o=vec4(w>.01?s/w:vec2(1.),1.,1.); }', { t: U(null), d: U(null), px: px() });
    // lumière volumétrique : on avance le long du regard et on demande à la carte d'ombre si l'air est éclairé
    this.mV = quadMat(H + `
      #include <packing>
      uniform sampler2D d,sm; uniform mat4 ivp,sM; uniform vec3 cp; void main(){ vec4 q=ivp*vec4(vec3(vUv,texture(d,vUv).r)*2.-1.,1.); vec3 e=q.xyz/q.w-cp; float D=length(e); e/=D; D=min(D,170.); vec2 g=mod(floor(gl_FragCoord.xy),4.); float j=fract((g.x*5.+g.y*7.)/16.+.03), a=0.;
      for(int i=0;i<${hi ? 48 : 18};i++){ float t=D*pow((float(i)+j)/${hi ? 48 : 18}.,1.4); vec3 p=cp+e*t; vec3 c=(sM*vec4(p,1.)).xyz; float l=(c.x<0.||c.x>1.||c.y<0.||c.y>1.)?1.:step(c.z-.001,unpackRGBAToDepth(texture(sm,c.xy))); a+=l*exp(-max(p.y,0.)/26.)*pow((float(i)+j)/${hi ? 48 : 18}.,.4)*1.4; }
      float m=max(dot(e,${sunGLSL}),0.); o=vec4(vec3(a/${hi ? 48 : 18}.*D*.0004*(.10+2.4*pow(m,4.))),1.); }`, { d: U(null), sm: U(null), ivp: U(new THREE.Matrix4()), sM: U(new THREE.Matrix4()), cp: U(new THREE.Vector3()) });
    this.mVB = quadMat(H + 'uniform sampler2D t; uniform vec2 px; void main(){ float s=0.; for(int y=-2;y<2;y++)for(int x=-2;x<2;x++) s+=texture(t,vUv+(vec2(float(x),float(y))+.5)*px).r; o=vec4(vec3(s/16.),1.); }', { t: U(null), px: px() });
    this.mC = quadMat(H + `precision highp sampler3D; uniform sampler3D lut; uniform sampler2D t,b,g,a,v; uniform vec2 px,s; uniform float sp,time,ray,aoK,fade,warm,vk,sh; ${LUT_GLSL}
      void main(){ vec2 q=vUv-.5; float r=dot(q,q); vec3 c; if(sp>.02){ c=vec3(0.); float w=0.; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); for(int i=0;i<10;i++){ float f=(float(i)+j)/10.; c+=min(texture(t,vUv-q*f*sp*r*.42).rgb,vec3(20.)); w+=1.; } c/=w; } else if(sh<=0.) c=texture(t,vUv).rgb; else { c=texture(t,vUv).rgb; vec3 n1=texture(t,vUv+vec2(px.x,0.)).rgb,n2=texture(t,vUv-vec2(px.x,0.)).rgb,n3=texture(t,vUv+vec2(0.,px.y)).rgb,n4=texture(t,vUv-vec2(0.,px.y)).rgb; vec3 mn=min(c,min(min(n1,n2),min(n3,n4))),mx=max(c,max(max(n1,n2),max(n3,n4))); vec3 w=-sqrt(clamp(min(mn,2.-mx)/max(mx,1e-3),0.,1.))*.13; c=max((c+(n1+n2+n3+n4)*w)/(1.+4.*w),0.); }
      if(aoK>0.){ vec2 as=texture(a,vUv).rg; float ao=as.r; c*=mix(vec3(.5,.53,.62),vec3(1.),as.g); c*=mix(vec3(1.),mix(vec3(.17,.14,.17),vec3(1.),ao),aoK); }
      c+=texture(b,vUv).rgb*.17; c+=texture(g,vUv).rgb*${A.ray}*ray; if(vk>0.) c+=texture(v,vUv).r*${A.vol}*vk; c*=1.-r*.62; c=lut3(c*mix(vec3(1.),vec3(1.12,1.,.82),warm)); float l=c.g; float n=fract(sin(dot(gl_FragCoord.xy+fract(time)*91.,vec2(12.9898,78.233)))*43758.5453)-.5; c+=n*(.018*(1.-l)+.004); o=vec4(c*fade,1.); }`, { t: U(null), b: U(null), g: U(null), a: U(null), px: px(), s: px(), sp: U(0), time: U(0), ray: U(0), aoK: U(0), fade: U(1), warm: U(0), v: U(null), vk: U(0), sh: U(1), lut: U(buildLUT(A.exposure, 33, A.index)) });
    this.useAO = true; this.vk = hi ? 2 : 4;
  }
  resize(w, h) { this.w = w; this.h = h; const S = (t, k) => t.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))); S(this.scene, 1); this.b.forEach((t, i) => S(t, this.bk * 2 ** i)); this.u.forEach((t, i) => S(t, this.bk * 2 ** i)); this.ray.forEach((t) => S(t, 4)); S(this.ao, 2); S(this.aoB, 2); this.vol.forEach((t) => S(t, this.vk)); }
  render(scene, camera, dt, speed, sun) {
    const { r, w, h } = this, go = (m, t, u) => { for (const k in u) { const c = m.uniforms[k]; if (c.value && c.value.isVector2) c.value.set(u[k][0], u[k][1]); else c.value = u[k]; } fullscreen(r, t, m); };
    r.setRenderTarget(this.scene); r.render(scene, camera); r.setRenderTarget(null);
    const B = this.bk, T = this.scene.texture, D = this.scene.depthTexture;
    go(this.mB, this.b[0], { t: T, px: [1 / w, 1 / h] }); go(this.mD, this.b[1], { t: this.b[0].texture, px: [B / w, B / h] }); go(this.mD, this.b[2], { t: this.b[1].texture, px: [2 * B / w, 2 * B / h] });
    go(this.mU, this.u[1], { t: this.b[2].texture, a: this.b[1].texture, px: [4 * B / w, 4 * B / h] }); go(this.mU, this.u[0], { t: this.u[1].texture, a: this.b[0].texture, px: [2 * B / w, 2 * B / h] });
    this.v.copy(this.sunW).add(camera.position).project(camera); const fwd = camera.getWorldDirection(new THREE.Vector3()).dot(SUN), s = [this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5], off = Math.max(Math.abs(s[0] - 0.5), Math.abs(s[1] - 0.5)), ray = this.rays && fwd > 0.05 ? Math.max(0, 1 - Math.max(0, off - 0.5) / 0.75) : 0;
    if (ray > 0) { go(this.mM, this.ray[0], { t: T, d: D, s, asp: w / h }); go(this.mR, this.ray[1], { t: this.ray[0].texture, s, k: 0.62 }); go(this.mR, this.ray[0], { t: this.ray[1].texture, s, k: 0.12 }); }
    if (this.useAO) go(this.mA, this.ao, { d: D, pr: camera.projectionMatrix, L: this.v.copy(SUN).transformDirection(camera.matrixWorldInverse), ip: camera.projectionMatrixInverse, px: [2 / w, 2 / h], ps: camera.projectionMatrix.elements[5] * 0.5 });
    if (this.useAO) go(this.mAB, this.aoB, { t: this.ao.texture, d: D, px: [2 / w, 2 / h] });
    const vol = this.volOn && sun?.far.shadow.map; if (vol) { this.ivp ??= new THREE.Matrix4(); this.ivp.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); go(this.mV, this.vol[0], { d: D, sm: sun.far.shadow.map.texture, ivp: this.ivp, sM: sun.far.shadow.matrix, cp: camera.position }); go(this.mVB, this.vol[1], { t: this.vol[0].texture, px: [this.vk / w, this.vk / h] }); }
    const c = this.mC.uniforms; c.time.value = (c.time.value + dt) % 10; go(this.mC, null, { t: T, b: this.u[0].texture, g: this.ray[0].texture, a: this.aoB.texture, px: [1 / w, 1 / h], s, sp: speed, ray: ray * 0.38, aoK: this.useAO ? 0.85 : 0, v: this.vol[1].texture, vk: vol ? 1 : 0, sh: this.sharp });
  }
}
