// Image finale : occlusion ambiante, halo lumineux, rayons crépusculaires, flou de vitesse et étalonnage.
import * as THREE from 'three';
import { fullscreen, quadMat } from './textures.js';
import { SUN } from './world.js';

const H = 'precision highp float; in vec2 vUv; out vec4 o; ';
export class Post {
  constructor(renderer, samples) {
    this.r = renderer; const half = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float'); this.type = half ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const rt = (depth, s = 0) => { const t = new THREE.WebGLRenderTarget(4, 4, { type: depth === 2 ? THREE.UnsignedByteType : this.type, depthBuffer: depth === 1, samples: s }); if (depth === 1) { t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); } return t; };
    this.scene = rt(1, samples); this.b = [rt(), rt(), rt()]; this.u = [rt(), rt()]; this.ray = [rt(), rt()]; this.ao = rt(2); this.aoB = rt(2); this.sunW = SUN.clone().multiplyScalar(1000); this.v = new THREE.Vector3();
    const U = (v) => ({ value: v }), px = () => U(new THREE.Vector2());
    this.mB = quadMat(H + 'uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 d=vec2(float(i&1),float(i>>1))*2.-1.; vec3 s=min(texture(t,vUv+d*px).rgb,vec3(12.)); c+=s/(1.+max(s.r,max(s.g,s.b))*.25); } c*=.25; float l=max(c.r,max(c.g,c.b)); o=vec4(c*smoothstep(1.0,2.3,l),1.); }', { t: U(null), px: px() });
    this.mD = quadMat(H + 'uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture(t,vUv).rgb*4.; c+=texture(t,vUv+px).rgb+texture(t,vUv-px).rgb+texture(t,vUv+vec2(px.x,-px.y)).rgb+texture(t,vUv+vec2(-px.x,px.y)).rgb; o=vec4(c/8.,1.); }', { t: U(null), px: px() });
    this.mU = quadMat(H + 'uniform sampler2D t,a; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<8;i++){ float g=float(i)*.7853982; c+=texture(t,vUv+vec2(cos(g),sin(g))*px*1.6).rgb; } o=vec4(texture(a,vUv).rgb+c/8.*.9,1.); }', { t: U(null), a: U(null), px: px() });
    this.mM = quadMat(H + 'uniform sampler2D t,d; uniform vec2 s; uniform float asp; void main(){ float z=texture(d,vUv).r; vec3 c=min(texture(t,vUv).rgb,vec3(6.)); vec2 q=(vUv-s)*vec2(asp,1.); float g=exp(-dot(q,q)*3.2); o=vec4(z>=.99999?c*g*.55:vec3(0.),1.); }', { t: U(null), d: U(null), s: px(), asp: U(1) });
    this.mR = quadMat(H + 'uniform sampler2D t; uniform vec2 s; uniform float k; void main(){ vec2 d=(s-vUv)*k; vec3 c=vec3(0.); float w=0.; for(int i=0;i<10;i++){ float f=float(i)/10.; float g=1.-f*.55; c+=texture(t,vUv+d*f).rgb*g; w+=g; } o=vec4(c/w,1.); }', { t: U(null), s: px(), k: U(1) });
    this.mA = quadMat(H + `uniform sampler2D d; uniform mat4 ip; uniform vec2 px; uniform float ps; vec3 P(vec2 u){ vec4 q=ip*vec4(vec3(u,texture(d,u).r)*2.-1.,1.); return q.xyz/q.w; }
      void main(){ vec3 p=P(vUv); if(-p.z>170.){ o=vec4(1.); return; } vec3 l=p-P(vUv-vec2(px.x,0.)), r=P(vUv+vec2(px.x,0.))-p, b=p-P(vUv-vec2(0.,px.y)), t=P(vUv+vec2(0.,px.y))-p; vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
      vec2 g=mod(floor(gl_FragCoord.xy),4.); float j=(g.x+g.y*4.)/16.; float R=clamp(ps*1.5/-p.z,3.*px.y,.12), a=0.; for(int s=0;s<3;s++){ float an=(float(s)+j)*1.0471976; vec2 dr=vec2(cos(an)*px.x/px.y,sin(an)); for(int e=-1;e<=1;e+=2){ float h=0.; for(int k=1;k<=4;k++){ float f=(float(k)-.5*fract(j*7.))/4.; vec3 v=P(vUv+dr*float(e)*R*f*f)-p; float L=length(v); h=max(h,(dot(v,n)/(L+1e-4)-.09)*(1.-smoothstep(.8,2.6,L))); } a+=h; } }
      o=vec4(vec3(clamp(1.-a/6.*1.65*(1.-smoothstep(110.,170.,-p.z)),0.,1.)),1.); }`, { d: U(null), ip: U(new THREE.Matrix4()), px: px(), ps: U(1) });
    this.mAB = quadMat(H + 'uniform sampler2D t,d; uniform vec2 px; float L(float z){ return 1./(1.-z*.99985); } void main(){ float z=L(texture(d,vUv).r), s=0., w=0.; for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){ vec2 u=vUv+(vec2(float(x),float(y))+.5)*px+px*.0; float k=exp(-abs(L(texture(d,u).r)-z)/z*26.); s+=texture(t,u).r*k; w+=k; } o=vec4(vec3(w>.01?s/w:1.),1.); }', { t: U(null), d: U(null), px: px() });
    this.mC = quadMat(H + `uniform sampler2D t,b,g,a,d; uniform vec2 px,s; uniform float sp,time,ray,aoK,fade,warm; 
      vec3 aces(vec3 x){ x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.); }
      void main(){ vec2 q=vUv-.5; float r=dot(q,q); vec3 c; if(sp>.02){ c=vec3(0.); float w=0.; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); for(int i=0;i<10;i++){ float f=(float(i)+j)/10.; c+=min(texture(t,vUv-q*f*sp*r*.42).rgb,vec3(20.)); w+=1.; } c/=w; } else c=texture(t,vUv).rgb;
      if(aoK>0.){ float ao=texture(a,vUv).r; c*=mix(vec3(1.),mix(vec3(.17,.14,.17),vec3(1.),ao),aoK); }
      c+=texture(b,vUv).rgb*.34; c+=texture(g,vUv).rgb*vec3(1.,.8,.55)*ray; c*=1.-r*.62; c=aces(c*1.34);
      float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.13); c=mix(c*vec3(.94,.99,1.09),c*vec3(1.045,1.0,.93),smoothstep(.1,.75,l)); c=mix(c,vec3(1.,.94,.8),warm); c=max(c,0.);
      c=mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); float n=fract(sin(dot(gl_FragCoord.xy+fract(time)*91.,vec2(12.9898,78.233)))*43758.5453)-.5; c+=n*(.018*(1.-l)+.004); o=vec4(c*fade,1.); }`, { t: U(null), b: U(null), g: U(null), a: U(null), d: U(null), px: px(), s: px(), sp: U(0), time: U(0), ray: U(0), aoK: U(0), fade: U(1), warm: U(0) });
    this.useAO = true;
  }
  resize(w, h) { this.w = w; this.h = h; const S = (t, k) => t.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))); S(this.scene, 1); this.b.forEach((t, i) => S(t, 4 * 2 ** i)); this.u.forEach((t, i) => S(t, 4 * 2 ** i)); this.ray.forEach((t) => S(t, 4)); S(this.ao, 2); S(this.aoB, 2); }
  render(scene, camera, dt, speed) {
    const { r, w, h } = this, go = (m, t, u) => { for (const k in u) { const c = m.uniforms[k]; if (c.value && c.value.isVector2) c.value.set(u[k][0], u[k][1]); else c.value = u[k]; } fullscreen(r, t, m); };
    r.setRenderTarget(this.scene); r.render(scene, camera); r.setRenderTarget(null);
    const T = this.scene.texture, D = this.scene.depthTexture;
    go(this.mB, this.b[0], { t: T, px: [1 / w, 1 / h] }); go(this.mD, this.b[1], { t: this.b[0].texture, px: [4 / w, 4 / h] }); go(this.mD, this.b[2], { t: this.b[1].texture, px: [8 / w, 8 / h] });
    go(this.mU, this.u[1], { t: this.b[2].texture, a: this.b[1].texture, px: [16 / w, 16 / h] }); go(this.mU, this.u[0], { t: this.u[1].texture, a: this.b[0].texture, px: [8 / w, 8 / h] });
    this.v.copy(this.sunW).add(camera.position).project(camera); const fwd = camera.getWorldDirection(new THREE.Vector3()).dot(SUN), s = [this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5], off = Math.max(Math.abs(s[0] - 0.5), Math.abs(s[1] - 0.5)), ray = fwd > 0.05 ? Math.max(0, 1 - Math.max(0, off - 0.5) / 0.75) : 0;
    if (ray > 0) { go(this.mM, this.ray[0], { t: T, d: D, s, asp: w / h }); go(this.mR, this.ray[1], { t: this.ray[0].texture, s, k: 0.62 }); go(this.mR, this.ray[0], { t: this.ray[1].texture, s, k: 0.12 }); }
    if (this.useAO) go(this.mA, this.ao, { d: D, ip: camera.projectionMatrixInverse, px: [2 / w, 2 / h], ps: camera.projectionMatrix.elements[5] * 0.5 });
    if (this.useAO) go(this.mAB, this.aoB, { t: this.ao.texture, d: D, px: [2 / w, 2 / h] });
    const c = this.mC.uniforms; c.time.value = (c.time.value + dt) % 10; go(this.mC, null, { t: T, b: this.u[0].texture, g: this.ray[0].texture, a: this.aoB.texture, px: [1 / w, 1 / h], s, sp: speed, ray: ray * 0.95, aoK: this.useAO ? 0.85 : 0 });
  }
}
