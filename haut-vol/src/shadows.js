// Ombres : deux cascades (stade entier + zone proche très précise), pénombre variable (PCSS) et ombres de nuages.
import * as THREE from 'three';

export const SH = { map: { value: null }, mat: { value: new THREE.Matrix4() } };   // cascade large, relue par l'herbe et le public lointain

let ORIG = null;
export function installShadows(q, sunGLSL, clouds = 0.56, lamps = null) {
  const C = THREE.ShaderChunk; ORIG ??= { common: C.common, shadowmap_pars_fragment: C.shadowmap_pars_fragment, lights_fragment_begin: C.lights_fragment_begin }; Object.assign(C, ORIG);   // réinstallable à chaque changement de stade
  const taps = [5, 9, 16, 28][q], search = [0, 5, 8, 14][q];
  C.common += `
#ifndef HV_CLOUD
#define HV_CLOUD
#define HV_SUN ${sunGLSL}
uniform sampler2D hvNoise;
// une texture de nuages qui défile, projetée dans l'axe du soleil
float cloudShade(vec3 w,float t){ return 1.-${clouds.toFixed(2)}*texture2D(hvNoise,(w.xz-HV_SUN.xz/HV_SUN.y*w.y)/520.+t*vec2(.0052,.0031)).r; }
#endif
`;
  C.shadowmap_pars_fragment += `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
float hvShadow(sampler2D m,vec2 size,float bias,float k,vec4 co){
  vec3 c=co.xyz/co.w; c.z+=bias; if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
  float a=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), tx=1./size.x, r=1.6*tx;
  ${search ? `float R=clamp(k*.09,2.*tx,14.*tx), zb=0., nb=0.;
  for(int i=0;i<${search};i++){ float f=float(i), g=a+f*2.3999632; float d=unpackRGBAToDepth(texture2D(m,c.xy+vec2(cos(g),sin(g))*R*sqrt((f+.5)/${search}.))); if(d<c.z){ zb+=d; nb+=1.; } }
  if(nb<.5) return 1.; r=clamp((c.z-zb/nb)*k,1.3*tx,14.*tx);` : ''}
  float s=0.; for(int i=0;i<${taps};i++){ float f=float(i), g=a+f*2.3999632; s+=step(c.z,unpackRGBAToDepth(texture2D(m,c.xy+vec2(cos(g),sin(g))*r*sqrt((f+.5)/${taps}.)))); }
  return s/${taps}.; }
#endif
`;
  // lumière 0 : soleil et cascade large ; lumière 1 : ne sert qu'à porter la cascade proche
  const from = C.lights_fragment_begin.indexOf('directionalLightShadow = directionalLightShadows[ i ];'), rest = C.lights_fragment_begin.slice(from), end = rest.indexOf('#pragma unroll_loop_end');
  const body = `
    #if UNROLLED_LOOP_INDEX == 0
    { vec3 hw=cameraPosition-(vViewPosition*mat3(viewMatrix)); float hs=1.;
      if(receiveShadow){
        #if NUM_DIR_LIGHT_SHADOWS > 1
        vec2 e=abs(vDirectionalShadowCoord[1].xy-.5); float nz=1.-smoothstep(.42,.49,max(e.x,e.y));
        if(nz>0.) hs=hvShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,vDirectionalShadowCoord[1]);
        if(nz<1.) hs=mix(hvShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]),hs,nz);
        #else
        hs=hvShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
        #endif
      }
      directLight.color*=hs*cloudShade(hw,directionalLightShadows[0].shadowIntensity); }
    #endif
    #endif
    #if UNROLLED_LOOP_INDEX == 0
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    #endif
  }
  `;
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, from) + body + rest.slice(end);
  if (lamps) { C.common += lamps.LIGHT_GLSL; C.lights_fragment_begin += lamps.LIGHT_FRAG; for (const k of ['physical', 'standard', 'lambert']) Object.assign(THREE.ShaderLib[k].uniforms, lamps.LV); }
}

export class Sun {
  constructor(scene, dir, color, power, q) {
    this.dir = dir; this.q = q; const mk = (size, half, near, far, pen) => {
      const l = new THREE.DirectionalLight(color, power), s = l.shadow; l.castShadow = true; s.mapSize.setScalar(size); Object.assign(s.camera, { left: -half[0], right: half[0], top: half[1], bottom: -half[1], near, far }); s.autoUpdate = false; s.needsUpdate = true;
      s.radius = (far - near) * pen / (half[0] * 2); scene.add(l, l.target); return l; };
    this.far = mk([2048, 2048, 4096, 6144][q], [150, 108], 60, 520, 0.03); this.far.position.copy(dir).multiplyScalar(290).add(new THREE.Vector3(16, 0, 0)); this.far.target.position.set(16, 0, 0); this.far.shadow.bias = -0.0007; this.far.shadow.normalBias = 0.12;
    if (q) { this.near = mk([0, 1536, 2048, 4096][q], [34, 34], 4, 250, 0.03); this.near.color.setScalar(0); this.near.shadow.bias = -0.0005; this.near.shadow.normalBias = 0.035; }
    this.x = new THREE.Vector3(0, 1, 0).cross(dir).normalize(); this.y = new THREE.Vector3().crossVectors(dir, this.x); this.c = new THREE.Vector3(); this.f = new THREE.Vector3(); this.n = 0;
  }
  setNear(on) { if (this.near) this.near.visible = on; }
  update(camera, t) {
    SH.map.value = this.far.shadow.map?.texture ?? null; SH.mat.value.copy(this.far.shadow.matrix);
    this.far.shadow.intensity = t;                 // canal libre : transporte l'heure pour les ombres de nuages
    const near = this.near?.visible, every = near ? 3 : this.q ? 1 : 2; this.far.shadow.needsUpdate = this.n++ % every === 0; if (!near || (this.q === 1 && this.n % 2)) return;   // en Équilibré, la zone proche est redessinée une image sur deux
    const texel = 68 / this.near.shadow.mapSize.x, { c, f } = this; camera.getWorldDirection(f); f.y *= 0.5; c.copy(camera.position).addScaledVector(f, 24); c.y = Math.max(c.y * 0.6, 0);
    const u = Math.round(c.dot(this.x) / texel) * texel, v = Math.round(c.dot(this.y) / texel) * texel, w = c.dot(this.dir); c.copy(this.x).multiplyScalar(u).addScaledVector(this.y, v).addScaledVector(this.dir, w);   // calé sur la grille : pas de scintillement
    this.near.target.position.copy(c); this.near.position.copy(c).addScaledVector(this.dir, 140); this.near.shadow.needsUpdate = true;
  }
}
