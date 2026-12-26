// Les stades : chacun a son ciel, sa lumière, sa brume et ses trajectoires de caméra. Tout le reste du jeu est commun.
import * as THREE from 'three';

export const glv = (v) => `vec3(${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)})`;
export const SUN = new THREE.Vector3(), SUN_COLOR = new THREE.Color();
export let sunGLSL = '';
export const T = { value: 0 };   // temps partagé par les shaders

export const ARENAS = [
  { id: 'pre', name: 'Le Pré-aux-Vents', sub: 'Stade d’entraînement', sun: [-0.66, 0.48, -0.58], color: [1.0, 0.68, 0.40], power: 5.8, hemi: [0xb8a0b4, 0x6e5a3a, 0.85], env: 1.15,
    fog: [0.43, 0.32, 0.37], density: 0.00085, scatter: 'vec3(.66,.28,.09)', ext: 'vec3(.86,1.,1.16)', crowd: ['vec3(1.,.68,.40)*1.8', 'vec3(.36,.33,.40)', 'vec3(.24,.21,.26)'], blades: ['vec3(.26,.32,.42)', 'vec3(1.25,.98,.70)'], ray: 'vec3(1.,.62,.36)', vol: 'vec3(1.,.60,.34)', exposure: 1.6, clouds: 0.56,
    steps: ['Taille du bois et de la pierre', 'Lever des nuages', 'La forêt pousse', 'Montage des tribunes'],
    fly: [[-300, 40, 20], [-232, 33, 6], [-176, 27, 14], [-126, 30, 48], [-94, 41, 84], [-36, 47, 100], [12, 32, 68], [14, 18.5, 31]], see: [[-150, 24, 4], [-120, 20, 0], [-90, 16, 0], [-60, 15, 0], [-30, 14, -8], [0, 13, -14], [8, 13, -40], [14, 15, -20]], menu: [114, 144, 50] },
  { id: 'ciel', name: 'L’Arène Céleste', sub: 'Stade de championnat', sun: [-0.52, 0.56, -0.64], color: [0.62, 0.78, 1.0], power: 2.9, hemi: [0x9fb2f0, 0xc09070, 0.40], env: 1.15,
    fog: [0.034, 0.056, 0.115], density: 0.00075, scatter: 'vec3(.08,.13,.23)', ext: 'vec3(1.1,1.,.86)', crowd: ['vec3(.62,.78,1.)*.95', 'vec3(.24,.22,.27)', 'vec3(.16,.14,.17)'], blades: ['vec3(.16,.22,.32)', 'vec3(.42,.58,.74)'], ray: 'vec3(.30,.42,.62)', vol: 'vec3(.40,.55,.85)', exposure: 1.6, clouds: 0.2,
    steps: ['Taille du marbre', 'Lever de la lune', 'La mer de nuages se forme', 'Les flèches s’illuminent'],
    fly: [[-330, -22, 210], [-262, -8, 168], [-206, 22, 128], [-160, 54, 96], [-104, 72, 88], [-40, 58, 96], [10, 34, 66], [14, 18.5, 31]], see: [[-150, 10, 60], [-90, 14, 30], [-50, 20, 10], [-20, 24, 0], [0, 20, 0], [0, 15, -14], [8, 13, -40], [14, 15, -20]], menu: [150, 178, 62] },
];
export const A = {};               // stade chargé

const INC = THREE.ShaderChunk;
INC.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogP;\n#endif';
INC.fog_vertex = '#ifdef USE_FOG\nvFogP = mvPosition.xyz;\n#endif';
INC.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogP;\n#endif';

export function setArena(i) {
  Object.assign(A, ARENAS[i], { index: i }); SUN.set(...A.sun).normalize(); SUN_COLOR.setRGB(...A.color); sunGLSL = glv(SUN);
  // brume analytique : intégrale d'une densité qui décroît avec l'altitude. Rien avant 80 m ; elle s'éclaire vers l'astre.
  INC.fog_fragment = `#ifdef USE_FOG
{ float fd=length(vFogP); vec3 fw=vFogP*mat3(viewMatrix)/fd; float dy=fw.y*fd*.011, dn=exp(-max(cameraPosition.y,0.)*.011)*(abs(dy)>.001?(1.-exp(-dy))/dy:1.);
  vec3 ft=exp(-fogDensity*max(fd-80.,0.)*dn*${A.ext}); float fs=max(dot(fw,${sunGLSL}),0.);
  gl_FragColor.rgb=gl_FragColor.rgb*ft+(fogColor+${A.scatter}*pow(fs,5.))*(1.-ft); }
#endif`;
}
setArena(0);
