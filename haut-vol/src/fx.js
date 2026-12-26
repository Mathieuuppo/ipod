// Confettis et feux d'artifice : la carte graphique calcule seule la trajectoire de chaque particule.
import * as THREE from 'three';
import { T } from './arena.js';

const CONF = 1100, SPARK = 1300;
function cloud(scene, n, add) {
  const g = new THREE.BufferGeometry(), a = {}; for (const [k, z] of [['position', 3], ['vel', 3], ['col', 3], ['life', 3]]) { a[k] = new THREE.BufferAttribute(new Float32Array(n * z), z).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a[k]); }
  for (let i = 0; i < n; i++) a.life.array[i * 3] = -99;
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uT: T, px: { value: 500 } },
    vertexShader: `attribute vec3 vel,col,life; uniform float uT,px; varying vec3 c; varying float a,s; void main(){ float t=uT-life.x, k=t/life.y; vec3 p=position; ${add
      ? 'float d=(1.-exp(-t*1.9))/1.9; p+=vel*d; p.y-=2.6*t*t; a=(1.-k)*(1.-k)*(.7+.3*sin(uT*40.+life.z*90.)); s=0.; float z=.55;'
      : 'float d=(1.-exp(-t*1.4))/1.4; p+=vel*d; p.y-=2.1*max(t-d,0.)*1.5; p.xz+=vec2(sin(t*3.1+life.z*40.),cos(t*2.7+life.z*60.))*.5*min(t,1.5); a=smoothstep(1.,.85,k); s=sin(t*(7.+life.z*6.)+life.z*50.); float z=.30;'}
      c=col; vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=k<0.||k>1.?0.:clamp(px*z/-q.z,1.5,${add ? '26.' : '18.'}); if(k<0.||k>1.) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: `varying vec3 c; varying float a,s; void main(){ vec2 q=gl_PointCoord*2.-1.; ${add ? 'float r=dot(q,q); if(r>1.) discard; gl_FragColor=vec4(c*3.2*a*exp(-r*3.5),1.);' : 'if(abs(q.y)>abs(s)*.85+.08||abs(q.x)>.62) discard; gl_FragColor=vec4(c*(.55+.6*abs(s)),a);'} }` }));
  m.frustumCulled = false; m.renderOrder = 5; m.visible = false; scene.add(m); let head = 0, until = 0;
  return { m, put(p, v, c, life, late = 0) { const i = head++ % n; a.position.setXYZ(i, p.x, p.y, p.z); a.vel.setXYZ(i, v[0], v[1], v[2]); a.col.setXYZ(i, ...c); a.life.setXYZ(i, T.value + late, life, Math.random()); until = Math.max(until, T.value + life + late); },
    done() { for (const k in a) a[k].needsUpdate = true; }, tick(px) { m.visible = T.value < until; m.material.uniforms.px.value = px; } };
}
export const HUES = [[[0.05, 0.16, 0.75], [0.75, 0.80, 0.95], [0.9, 0.62, 0.16], [0.1, 0.35, 0.9]], [[0.85, 0.24, 0.02], [0.95, 0.85, 0.7], [0.9, 0.55, 0.1], [0.6, 0.1, 0.02]]];
export class Fx {
  constructor(scene, q) { this.k = [0.45, 0.75, 1, 1][q]; this.conf = cloud(scene, CONF, false); this.spark = cloud(scene, SPARK, true); }
  confetti(p, team, n = 160, dir = [0, 1, 0], v = 11) { for (let i = 0; i < n * this.k; i++) { const r = () => Math.random() * 2 - 1; this.conf.put({ x: p.x + r(), y: p.y + r(), z: p.z + r() }, [dir[0] * v + r() * 7, dir[1] * v * (0.6 + Math.random() * 0.8) + r() * 3, dir[2] * v + r() * 7], HUES[team][Math.floor(Math.random() * 4)], 3.4 + Math.random() * 2.2, Math.random() * 0.25); } this.conf.done(); }
  firework(p, team, late = 0) { const c = HUES[team][Math.floor(Math.random() * 4)], w = 13 + Math.random() * 9; for (let i = 0; i < 120 * this.k; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.2832, s = Math.sqrt(1 - u * u), v = w * (0.85 + Math.random() * 0.15); this.spark.put(p, [Math.cos(a) * s * v, u * v, Math.sin(a) * s * v], i % 9 ? c : [1, 0.9, 0.7], 1.5 + Math.random() * 0.8, late); } this.spark.done(); }
  tick(h) { this.conf.tick(h); this.spark.tick(h); }
}
