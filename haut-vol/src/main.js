// Assemblage : chargement, boucle de jeu, caméra, interface et déroulement d'une partie.
import * as THREE from 'three';
import { Sim, F, KEEPER, attackDir, clamp, dist } from './sim.js';
import { bakeMaterials, noiseTexture, quadMat, fullscreen, NOISE } from './textures.js';
import { installShadows, Sun } from './shadows.js';
import { A, ARENAS, SUN, SUN_COLOR, sunGLSL, setArena, T } from './arena.js';
import { buildSky, buildWorld, BLADES } from './world.js';
import { buildCeleste, buildCelesteWorld } from './celeste.js';
import * as lightvol from './lightvol.js';
import { Fx } from './fx.js';
import { Director, Tape } from './cine.js';
import * as shots from './shots.js';
import { buildStadium } from './stadium.js';
import { buildPilots, buildBall, buildWind } from './pilots.js';
import { Post } from './post.js';
import { Input } from './input.js';
import { Sound } from './audio.js';

import { menu as buildMenu, career } from './menu.js';
const $ = (id) => document.getElementById(id), store = { get(k) { try { return localStorage.getItem('hautvol.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('hautvol.' + k, v); } catch { /* stockage indisponible */ } } };
const stage = $('stage'), phone = matchMedia('(pointer:coarse)').matches, touch = phone || navigator.maxTouchPoints > 1, sound = new Sound();
const ICON = { pass: 'M3 17c4-9 9-11 16-10M14 3l6 4-5 5', shoot: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12', change: 'M4 9h13l-4-5M20 15H7l4 5', cut: 'M7 21v-7l-3-4 2-1 3 3V4l2-1 1 7 1-8 2 1v8l2-6 2 1-1 11-3 5', charge: 'M3 12h11M10 6l6 6-6 6M20 4v16', short: 'M4 15c4-5 8-6 12-5M12 6l5 4-5 4', long: 'M2 18C7 5 16 4 21 11M21 4v7h-7' };
let q = 1, auto = true;              // 0 Bas, 1 Moyen, 2 Élevé ; choisi par mesure tant que le joueur n'impose rien

let renderer, scene, camera, post, world, stadium, pilots, ball, wind, sun, fx, input, sim, mode = 'load', paused = false, forced = false, scale = 1, built = 0, W = 1, H = 1, baseDpr = 1;
const step = async (pc, msg) => { $('bar').firstElementChild.style.width = pc + '%'; $('loadT').textContent = msg; await new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); }, 0)); }); };

let looping = false;
async function boot(place) {
  setArena(place); store.set('arena', place); $('load').dataset.a = place; $('loadN').textContent = A.name; window.HV_READY = false;
  if (renderer) {                   // changement de stade : contexte graphique neuf, l'ancien est rendu au téléphone
    const old = renderer, c = $('gl').cloneNode(false); await step(4, 'On change de stade'); $('gl').replaceWith(c); old.dispose(); old.forceContextLoss(); renderer = post = null; }
  layout(); await step(12, 'Mise en place du rendu');
  renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance', stencil: false }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap; $('gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); pause('L’appareil a libéré la mémoire graphique. Recharge la page pour relancer le jeu.'); }); renderer.info.autoReset = false;
  { const m = store.get('qm'); auto = !(m >= 0 && m <= 3 && m !== null && m !== ''); q = auto ? guess() : +m; if (q > 2 && phone) q = 2; built = q; } installShadows(q, sunGLSL, A.clouds, place === 1 ? lightvol : null); noiseTexture();
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(62, 2, 0.4, 2600); await step(24, A.steps[0]); const sky = place === 1, tex = bakeMaterials(renderer, [0.5, 1, 1, 2][q], sky ? ['marble', 'stone', 'cloth', 'grass'] : null);
  await step(38, A.steps[1]); if (!sky) buildSky(renderer, scene, q); scene.environmentIntensity = A.env;
  sun = new Sun(scene, SUN, SUN_COLOR, A.power, q); scene.add(new THREE.HemisphereLight(...A.hemi));
  await step(52, A.steps[2]); world = (sky ? buildCelesteWorld : buildWorld)(renderer, scene, tex, q); await step(70, A.steps[3]); try { await Promise.race([Promise.all([document.fonts.load('800 40px "Barlow Condensed"', '0123456789'), document.fonts.load('600 20px "Barlow Condensed"')]), new Promise((r) => setTimeout(r, 1500))]); } catch { /* police de secours */ }
  stadium = (sky ? buildCeleste : buildStadium)(renderer, scene, tex, q); await step(84, 'Les voltigeurs s’échauffent'); pilots = buildPilots(renderer, scene, q); ball = buildBall(scene); wind = buildWind(scene); fx = new Fx(scene, q); post = new Post(renderer, q ? 4 : 2, q > 2);
  sim = new Sim({ human: false }); if (!input) bindUI(); setQuality(q); layout(); reflections(); await step(94, 'Derniers réglages'); renderer.compile(scene, camera); show('menu'); $('menu').hidden = true; if (!looping) { looping = true; frame(performance.now()); } await step(100, ''); window.HV_READY = true; $('load').style.opacity = 0; setTimeout(() => { if (mode !== 'load') $('load').hidden = true; }, 750); if (mode === 'menu') $('menu').hidden = false; places();
}
const rebuild = () => travel(A.index, null, true);   // modèles et textures refaits au niveau choisi
async function travel(i, then, force = false) {      // va dans un autre stade, puis enchaîne
  if (mode === 'load') return; if (A.index === i && !force) { then?.(); return; } dir.stop(false); mode = 'load'; for (const id of ['menu', 'end', 'hud']) $(id).hidden = true; $('load').hidden = false; $('load').style.opacity = 1; await boot(i); then?.();
}
const places = () => document.querySelectorAll('#places button').forEach((b) => { const on = +b.dataset.a === A.index; b.setAttribute('aria-pressed', String(on)); b.querySelector('.vl').textContent = on ? 'Choisi' : 'Voyager'; });

// mesure éclair de la carte graphique : un calcul lourd sur 1 million de pixels, chronométré au premier lancement
function guess() {
  const a = store.get('qg'); if (a !== null && a !== '' && +a >= 0 && +a <= 3) return +a;
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false }), px = new Uint8Array(4), m = quadMat(`precision highp float; in vec2 vUv; out vec4 o; ${NOISE} void main(){ float s=0.; for(int i=0;i<10;i++) s+=fb(vUv+float(i)*.1,vec2(8.),6); o=vec4(s*.1); }`); let best = 1e9;
  for (let i = 0; i < 4 && best > 0; i++) { const t = performance.now(); fullscreen(renderer, rt, m); renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px); const d = performance.now() - t; if (i || d > 250) best = Math.min(best, d); if (d > 250) break; } rt.dispose(); m.dispose();
  const r = best < 2.4 && !phone ? 3 : best < 9 ? 2 : best < 45 ? 1 : 0, mem = navigator.deviceMemory || 8; return mem <= 3 ? 0 : mem <= 4 ? Math.min(r, 1) : r;
}
function reflections() {            // le stade et la forêt vus depuis le centre du terrain, pour les reflets des engins
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), c = new THREE.CubeCamera(0.5, 2600, rt); c.position.set(0, 14, 0); camera.position.set(0, 14, 0); camera.updateMatrixWorld(); sun.update(camera, 0); stadium.crowd.view(new THREE.Vector3(0, 900, 0));
  c.update(renderer, scene); const p = new THREE.PMREMGenerator(renderer); const env = p.fromCubemap(rt.texture).texture; for (const m of pilots.mats) { m.envMap = env; m.needsUpdate = true; } p.dispose(); rt.dispose();
}

function setQuality(n) {
  q = n; store.set(auto ? 'qg' : 'qm', n); if (auto) store.set('qm', ''); baseDpr = n > 2 ? Math.min(2.4, Math.max(1, window.devicePixelRatio || 1) * 1.5) : Math.min(window.devicePixelRatio || 1, [1.2, 1.6, 2][n])   // Ultra : image calculée plus grande que l'écran, puis réduite
    ; gov.drop = gov.good = 0; gov.half = false; gov.wait = 2; scale = 1; if (post) { post.useAO = post.volOn = n > 1; post.bk = n ? 2 : 4; post.sharp = n ? 1 : 0; post.rays = n > 0; } world.blades.geometry.instanceCount = Math.min(world.blades.geometry.userData.n, BLADES[n]); sun.setNear(n > 0); weak = 0; stadium.crowd.setLevel(n);
  document.querySelectorAll('#qual button').forEach((b) => b.setAttribute('aria-pressed', String(auto ? b.dataset.q === '-1' : +b.dataset.q === n))); $('qual').firstElementChild.textContent = auto ? `Auto : ${['bas', 'moyen', 'élevé', 'ultra'][n]}` : 'Auto'; resize();
}
function layout() {                 // portrait : invitation ; écran verrouillé : la scène pivote d'un quart de tour
  const portrait = innerHeight > innerWidth * 1.02, narrow = portrait && (touch || innerWidth < 620); if (!portrait) forced = false;
  stage.classList.toggle('rot', narrow && forced); $('turn').style.display = narrow && !forced ? 'flex' : 'none';
  if (input) { input.rotated = narrow && forced; input.reset(); } if (narrow && !forced && (mode === 'match' || mode === 'train' || mode === 'intro')) pause('Tu peux reprendre en paysage.');
  [W, H] = narrow && forced ? [innerHeight, innerWidth] : [innerWidth, innerHeight]; resize();
}
function resize() { if (!post) return; const k = Math.min(baseDpr, Math.sqrt([1.5e6, 2.6e6, 4.4e6, 8.4e6][q] / (W * H))) * scale;   // grand écran : nombre de pixels plafonné
  renderer.setPixelRatio(1); renderer.setSize(Math.round(W * k), Math.round(H * k), false); post.resize(Math.round(W * k), Math.round(H * k)); camera.aspect = W / H; camera.updateProjectionMatrix(); }

// ---------- Interface ----------
const car = career(store); let nav = null;
function bindUI() {
  input = new Input(stage, { stick: $('stick'), knob: $('knob') }, {
    canAim: () => { const o = sim.ball.owner; return !dir.on && sim.phase === 'play' && sim.me.slot !== KEEPER && (o === sim.me || (!o && sim.ball.pass?.team === 0 && !sim.scoutMode)); },
    aimStart: () => { aimBase = null; }, aimCancel: () => {}, shoot: () => { if (aimPoint) sim.userShoot({ x: aimPoint.x, y: aimPoint.y, z: aimPoint.z }); },
    a: () => { if (dir.on) return; sim.ball.owner === sim.me ? sim.userPass() : sim.userChange(); }, b: () => { if (dir.on) return; if (sim.ball.owner === sim.me) sim.userLong(); else sim.userIntercept(); }, c: () => { if (!dir.on) sim.userSprint(); }, scout: () => { if (!dir.on && (sim.race || sim.scoutMode)) { sim.userScout(); sound.play('tap'); } }, pause: () => (paused ? resume() : pause('')), device: setDevice, busy: () => dir.on, ui: command,
  });
  const on = (id, f) => $(id).addEventListener('click', () => { sound.unlock(); sound.play('tap'); f(); });
  on('play', () => { full(); store.get('trained') || A.index ? startIntro() : startTraining(); }); on('train', () => { full(); travel(0, startTraining); }); document.querySelectorAll('#places button').forEach((b) => b.addEventListener('click', () => { sound.unlock(); sound.play('tap'); travel(+b.dataset.a); })); on('pause', () => pause('')); on('resume', resume); on('quit', toMenu); on('home', toMenu); on('again', startMatch);
  on('skip', () => { if (dir.on) dir.skip(); else if (mode === 'train') { store.set('trained', 1); startIntro(); } }); const mute = () => { sound.mute(!sound.muted); for (const i of ['mute', 'mute2']) $(i).textContent = sound.muted ? 'Son coupé' : 'Son activé'; }; on('mute', mute); on('mute2', mute); nav = buildMenu($, car, () => { sound.unlock(); sound.play('tap'); }); bindPC();
  $('qual').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; auto = b.dataset.q === '-1'; const n = auto ? guess() : +b.dataset.q; if (n > built || (built > 2 && n < 3)) { store.set(auto ? 'qg' : 'qm', n); if (auto) store.set('qm', ''); rebuild(); } else setQuality(n); }); $('force').addEventListener('click', () => { forced = true; layout(); });
  let down = false; stage.addEventListener('pointerdown', (e) => { down = dir.on && !paused && dir.age > (mode === 'intro' ? 0.4 : 1) && !e.target.closest('[data-ui]'); }); stage.addEventListener('pointerup', () => { if (down && dir.on && !paused && dir.opt.skip) dir.skip(); down = false; });
  addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 250)); visualViewport?.addEventListener('resize', layout); document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(''); sound.hush(true); } else if (!paused) sound.hush(false); });
}
// ---------- PC : touches affichées, raccourcis, plein écran ----------
let device = ''; const LET = { up: 'Z', left: 'Q', tab: 'A' };
const HELP = { touch: () => [['Pouce gauche', 'Voler : glisse où tu veux aller'], ['Tir', 'Maintiens, glisse pour viser, relâche'], ['Passe', 'Vers le partenaire au contour doré'], ['Intercepter', 'Sans ballon, près de l’adversaire'], ['Sprint', 'Accélérer un court instant'], ['Portrait', 'Piloter l’éclaireur pendant la course']], pc: () => [[`${LET.up} ${LET.left} S D`, 'Voler (ou les flèches)'], ['Clic gauche', 'Tirer : maintiens, vise, relâche. Sans ballon : intercepter'], ['Clic droit', 'Passer. Sans ballon : changer de joueur'], ['Espace', 'Sprint'], ['E', 'Éclaireur'], ['Échap', 'Pause'], ['F', 'Plein écran'], ['J K L', 'Passe, tir, sprint sans souris']], pad: () => [['Stick gauche', 'Voler'], ['X ou RT', 'Tirer : maintiens, vise au stick droit, relâche'], ['A', 'Passer, changer'], ['B ou RB', 'Sprint'], ['Y', 'Éclaireur'], ['Start', 'Pause']] };
const CAPS = { pc: ['Clic droit', 'Clic gauche', 'Espace', 'E'], pad: ['A', 'X', 'B', 'Y'] };
function setDevice(d) {
  if (d === device) return; device = d; stage.classList.toggle('pc', d !== 'touch'); ['a', 'b', 'c', 'scout'].forEach((id, i) => { $(id).dataset.k = CAPS[d]?.[i] || ''; });
  document.querySelectorAll('.keys').forEach((k) => { k.innerHTML = HELP[d]().map(([a, b]) => `<div><kbd>${a}</kbd><span>${b}</span></div>`).join(''); }); const T = { pc: [LET.tab, 'E'], pad: ['LB', 'RB'] }[d] || ['‹', '›']; $('prev').firstElementChild.textContent = T[0]; $('next').firstElementChild.textContent = T[1]; if (mode === 'train') coach(trainStep);
}
function command(c) {                // Entrée, Échap, Start… hors du vol
  if (mode === 'menu' && !$('menu').hidden) { if (c === 'prev' || c === 'next') nav.step(c === 'next' ? 1 : -1); else if (c === 'pause' || c === 'ok') { if (nav.reading) nav.close(); else if (nav.tab !== 'jouer') nav.go('jouer'); else if (c === 'ok') $('play').click(); } return; }
  if (c === 'pause') { if (paused) resume(); else pause(''); } else if (c === 'ok') { if (paused) resume(); else if (dir.on) { if (dir.opt.skip && dir.age > (mode === 'intro' ? 0.4 : 1)) dir.skip(); } else if (mode === 'end') $('again').click(); }
}
function bindPC() {
  setDevice(matchMedia('(hover:hover) and (pointer:fine)').matches ? 'pc' : 'touch'); navigator.keyboard?.getLayoutMap?.().then((m) => { LET.up = (m.get('KeyW') || 'z').toUpperCase(); LET.left = (m.get('KeyA') || 'q').toUpperCase(); LET.tab = (m.get('KeyQ') || 'a').toUpperCase(); const d = device; device = ''; setDevice(d); }).catch(() => {});
  addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), b = e.target.closest?.('button'); if (mode === 'menu' && !nav.reading && ['KeyQ', 'KeyE', 'ArrowLeft', 'ArrowRight'].includes(e.code)) command(e.code === 'KeyE' || e.code === 'ArrowRight' ? 'next' : 'prev'); else if (k === 'escape' || k === 'p') command('pause'); else if (k === 'f') wide(); else if (k === 'm') $('mute').click(); else if ((k === 'enter' || k === ' ' && (dir.on || paused)) && !(b && b.offsetParent)) { e.preventDefault(); command('ok'); } });
  let was = false; document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; if (was && !on && device !== 'touch') pause(''); was = on; $('wide').textContent = on ? 'Quitter le plein écran' : 'Plein écran'; });
  addEventListener('blur', () => { if (device !== 'touch') pause(''); }); $('wide').hidden = !document.fullscreenEnabled; $('wide').addEventListener('click', wide);
}
function wide() { try { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); p?.catch?.(() => {}); } catch { /* refusé par la page qui contient le jeu */ } }
function full() { if (!touch || device !== 'touch') return; try { const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); p?.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch { /* non disponible (iPhone) */ } }
function pause(msg) { if (paused || !['match', 'train', 'intro'].includes(mode) || sim.phase === 'end') return; paused = true; input.reset(); input.enabled = false; $('pauseMsg').textContent = msg; $('pauseMsg').hidden = !msg; $('paused').hidden = false; sound.hush(true); }
function resume() { document.activeElement?.blur?.(); paused = false; $('paused').hidden = true; input.enabled = mode !== 'intro'; acc = 0; sound.hush(false); }
function show(m) { document.activeElement?.blur?.(); dir.stop(false); clean(); mode = m; paused = false; for (const id of ['menu', 'paused', 'end']) $(id).hidden = id !== m; $('hud').hidden = !['match', 'train', 'intro'].includes(m); $('controls').hidden = m === 'intro'; $('score').hidden = m !== 'match'; $('coach').hidden = m !== 'train'; $('skip').hidden = !(m === 'train' || m === 'intro'); $('radar').hidden = m !== 'match'; $('skip').textContent = m === 'train' ? 'Passer l’entraînement' : 'Passer'; $('toast').classList.remove('on'); input.reset(); input.enabled = m === 'match' || m === 'train'; acc = 0; for (const i of ['aim', 'arrow', 't0', 't1']) $(i).hidden = true; sound.hush(false); }
function toMenu() { nav.go('jouer'); sim = new Sim({ human: false }); stadium.setScore(0, 0, false); show('menu'); }
let trainStep = 0, train = null, toastT = 0;
function startIntro() { sim = new Sim({}); stadium.setScore(0, 0, false); show('intro'); cinema(shots.opening(G), startMatch, startMatch); }
function startMatch() { if (!sim.human) sim = new Sim({}); sim.startMatch(); sim.drain(); stadium.setScore(0, 0, false); show('match'); tape.clear(); stats = freshStats(); cam.from(1.7); cinema(shots.countdown(G), kickoff, kickoff, 'soft'); }
function kickoff() { ui.title('Envol !', '', 'count now'); setTimeout(() => { if (!dir.on) ui.title(''); }, 700); sound.play('horn'); stadium.crowd.cheer(0, 0.6); stadium.crowd.cheer(1, 0.6); }
const COACH = [['Vole', 'Pouce gauche : à gauche et à droite pour tourner, en haut pour monter, en bas pour plonger.'], ['Passe', 'Tourne vers ton partenaire. Quand le contour doré l’entoure, touche PASSE.'], ['Tire', 'Maintiens TIR, glisse le pouce pour placer le viseur loin du gardien, puis relâche.'], ['But !', 'Tu es prêt. Le match commence.']];
function startTraining() { sim = new Sim({}); sim.startTraining(); stadium.setScore(0, 0, false); show('train'); cam.cut = true; train = { turn: 0, up: 0, down: 0, t: 0 }; coach(0); }
const COACH_PC = { pc: () => [`${LET.up} et S pour monter et plonger, ${LET.left} et D pour tourner. Les flèches marchent aussi.`, 'Tourne vers ton partenaire. Quand le contour doré l’entoure, fais un clic droit.', 'Maintiens le clic gauche, déplace la souris pour viser loin du gardien, puis relâche.'], pad: () => ['Stick gauche : à gauche et à droite pour tourner, en haut pour monter, en bas pour plonger.', 'Tourne vers ton partenaire. Quand le contour doré l’entoure, appuie sur A.', 'Maintiens X, place le viseur au stick droit loin du gardien, puis relâche.'] };
function coach(n) { trainStep = n; $('coach').firstElementChild.textContent = COACH[n][0]; $('coach').lastElementChild.textContent = COACH_PC[device]?.()[n] || COACH[n][1]; $('a').classList.toggle('hint', n === 1); $('b').classList.toggle('hint', n === 2); }
function toast(m, s = 2.4) { $('toast').textContent = m; $('toast').classList.add('on'); toastT = s; }

function trainTick(dt, ev) {
  const t = train; t.t += dt; if (trainStep === 0) { t.turn += Math.abs(input.x) * dt; t.up += Math.max(0, input.y) * dt; t.down += Math.max(0, -input.y) * dt; if (t.turn > 0.5 && t.up > 0.3 && t.down > 0.3) { sim.resetTraining(); cam.from(); coach(1); } }
  for (const e of ev) { if (e.type === 'catch' && e.completed && trainStep === 1) coach(2); if (e.type === 'goal') { coach(3); t.done = 2.4; } if (e.type === 'save' && e.keeper) toast('Arrêté ! Vise le côté qu’il laisse libre'); if (e.type === 'restart') cam.from(); }
  if (sim.ball.owner?.team === 1 && (t.lost = (t.lost || 0) + dt) > 0.8) { t.lost = 0; sim.resetTraining(); cam.from(); } if (t.done && (t.done -= dt) <= 0) { store.set('trained', 1); startIntro(); }
}
function events(ev) {
  if (mode === 'match') count(ev);
  for (const e of ev) {
    const mine = e.player && e.player.team === 0, near = e.player ? clamp(1 - dist(e.player.pos, sim.me.pos) / 90, 0.15, 1) : 1;
    if (e.type === 'switch') cam.from(e.reason === 'reception' ? 0.34 : 0.42);
    else if (e.type === 'pass') { if (near > 0.3) sound.play('pass'); } else if (e.type === 'shot') { sound.play('shot'); stadium.crowd.cheer(e.player.team, 0.35); sound.cheer(0.25); } else if (e.type === 'catch') { sound.play(mine ? 'mine' : 'catch'); if (e.intercepted) toast(mine ? 'Interception !' : 'Passe coupée', 1.3); }
    else if (e.type === 'knock') { sound.play('knock'); shake = Math.max(shake, e.player === sim.me || e.by === sim.me ? 1 : 0.25); toast(mine ? 'Ballon perdu sur la charge' : 'Ballon arraché !', 1.4); } else if (e.type === 'missed' && e.player === sim.me) toast('Charge manquée', 1.2);
    else if (e.type === 'save') { sound.play('save'); if (e.keeper) toast(mine ? 'Arrêt de ton gardien !' : 'Arrêt du gardien', 1.4); } else if (e.type === 'post') sound.play('post'); else if (e.type === 'sprint' && e.player === sim.me) sound.play('sprint'); else if (e.type === 'gate') { if (near) sound.play('gate'); } else if (e.type === 'race') { sound.play('race'); if (mode === 'match') { const back = () => { cam.from(0.55); toast(`Course des éclaireurs : ${{ pc: 'appuie sur E', pad: 'appuie sur Y' }[device] || 'touche le portrait'} pour la voler`, 4); }; cinema(shots.race(G, e.gates), back, back); } } else if (e.type === 'raceEnd') toast('La rafale retombe');
    else if (e.type === 'corridor') { sound.play('corridor'); toast(e.team === 0 ? 'Couloir de vent ouvert : fonce !' : 'Safran ouvre le couloir de vent', 3); } else if (e.type === 'golden') { sound.play('horn'); const back = () => { cam.from(0.55); toast('Égalité : le prochain but décide du match', 4); }; cinema(shots.golden(G), back, back); }
    else if (e.type === 'goal') { const s = e.team === 0 ? 0 : 1; if (!sim.training) stadium.setScore(...sim.score); stadium.beams?.party(e.team); stadium.ripple(s, sim.ball.pos.x, sim.ball.pos.y); stadium.crowd.cheer(e.team, 1.1); sound.cheer(1); sound.bell(); goalAt = { x: sim.ball.pos.x, y: sim.ball.pos.y, z: sim.ball.pos.z, by: e.by }; input.reset(); cam.from(0.6); if (mode === 'match') scored(e); else { ui.title('But !', '', 'goal t0'); fx.confetti({ x: 0, y: 14, z: goalAt.z * 0.86 }, 0, 160); } }
    else if (e.type === 'restart') { dir.stop(false); clean(); cam.from(0.7); if (mode === 'match' && e.team === 0) toast('Relance : courte ou longue', 2.4); }
    else if (e.type === 'end') { sound.play('horn'); sound.cheer(1); input.enabled = false; input.reset(); cinema(shots.finale(G, e.winner), finish, finish); }
  }
}
function finish() { const [a, b] = sim.score; show('end'); $('endT').textContent = a > b ? 'Victoire' : 'Défaite'; $('f0').textContent = a; $('f1').textContent = b; $('endP').textContent = `${A.name}${sim.golden ? ' · but en or' : ''}`; report(); tally(a, b); }
function tally(a, b) { const mine = stats.t[0]; car.add('buts', a); if (a > 2) car.add('triple'); car.add('tirs', mine.shots); car.add('coupes', mine.cuts); car.add('arrets', mine.saves); car.add('couloirs', stats.wind); car.add(A.index ? 'celeste' : 'pre'); if (a > b) { car.add('gagnes'); if (!b) car.add('net'); if (a - b > 2) car.add('large'); if (sim.golden) car.add('or'); } nav.refresh(); }

// ---------- Caméra ----------
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), tmp = V3(), look = V3(), want = V3(), wq = new THREE.Quaternion(), m4 = new THREE.Matrix4(), UP = V3(0, 1, 0);
let shake = 0, goalAt = null, aimBase = null, aimPoint = null, aimK = 0, bound = 0;
const cam = { yaw: 0, pitch: 0, roll: 0, fov: 62, t: 1, dur: 0.35, p0: V3(), q0: new THREE.Quaternion(), f0: 62, cut: true, id: -1, from(d = 0.4) { this.p0.copy(camera.position); this.q0.copy(camera.quaternion); this.f0 = camera.fov; this.t = 0; this.dur = d; this.id = -1; } };
function setLook(p, l, roll = 0) { want.copy(p); m4.lookAt(p, l, UP); wq.setFromRotationMatrix(m4); if (roll) wq.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), roll)); }

function moveCamera(dt) {
  let fov = 62, target = null;
  if (dir.on && dir.shot.cam) { fov = dir.shot.cam(Math.min(1, dir.t / dir.shot.d), dir.t); cam.t = 1; cam.fov = fov; cam.id = -1; }
  else if (mode === 'menu' || mode === 'end') { const a = T.value * 0.045 + 2.55, [x, z, y] = A.menu; setLook(V3(Math.cos(a) * x, y + Math.sin(a * 2) * 9, Math.sin(a) * z), V3(0, 9 + A.index * 7, 0)); fov = 50; if (mode === 'menu') { cam.t = 1; } }
  else if (sim.phase === 'goal' && goalAt) {
    const e = 3.4 - sim.phaseT, s = Math.sign(goalAt.z); if (e < 1.5 || sim.training) { const r = goalAt.by ? pilots.rigs[goalAt.by.id].root.position : null; setLook(V3(goalAt.x * 0.4 + 8, goalAt.y * 0.6 + 7, (F.GOAL_Z - 17 + e * 1.5) * s), r ? look.set(goalAt.x, goalAt.y, goalAt.z).lerp(r, 0.18) : V3(goalAt.x, goalAt.y, goalAt.z)); fov = 58; }
    else { if (cam.stage !== 'tour') { cam.stage = 'tour'; cam.from(0.01); } setLook(V3(6 + e * 1.6, 29, 13 - e * 1.6), V3(F.A + 10, 31, 0)); fov = 44; }
  } else {
    cam.stage = ''; const p = sim.me, r = pilots.rigs[p.id], pos = r.root.position, yaw = r.root.rotation.y, pit = r.root.rotation.x, keep = p.slot === KEEPER, has = sim.ball.owner === p; let ty = yaw;
    if (!has && !keep) { const b = ball.mesh.position, d = Math.atan2(Math.sin(Math.atan2(-(b.x - pos.x), -(b.z - pos.z)) - yaw), Math.cos(Math.atan2(-(b.x - pos.x), -(b.z - pos.z)) - yaw)); if (Math.abs(d) < 1.5) ty = yaw + clamp(d, -0.32, 0.32); }
    if (cam.id !== p.id || cam.cut) { cam.id = p.id; cam.yaw = ty; cam.pitch = pit * 0.72; cam.roll = 0; }
    const g = 1 - Math.exp(-dt * 6.5); cam.yaw += Math.atan2(Math.sin(ty - cam.yaw), Math.cos(ty - cam.yaw)) * g; cam.pitch += (pit * 0.72 - cam.pitch) * g; cam.roll += (r.root.rotation.z * 0.24 - cam.roll) * (1 - Math.exp(-dt * 5));
    aimK += ((input.aim && aimPoint ? 1 : 0) - aimK) * Math.min(1, dt * 7); let cy = cam.yaw, cp = cam.pitch;
    if (aimK > 0.01 && aimPoint) { const dx = aimPoint.x * 0.35 - pos.x, dy = 12 + (aimPoint.y - 12) * 0.3 - pos.y, dz = aimPoint.z - pos.z, a = Math.atan2(-dx, -dz), w = aimK * 0.8; cy += Math.atan2(Math.sin(a - cy), Math.cos(a - cy)) * w; cp += (Math.atan2(dy, Math.hypot(dx, dz)) - cp) * w; }
    const D = (keep ? 8.4 : 7.6) - aimK * 1.2, c = Math.cos(cp), fx = -Math.sin(cy) * c, fy = Math.sin(cp), fz = -Math.cos(cy) * c, rx = Math.cos(cy), rz = -Math.sin(cy); target = V3(pos.x - fx * D + rx * (0.75 + aimK * 0.7), Math.max(0.9, pos.y - fy * D * 0.85 + 2.45), pos.z - fz * D + rz * (0.75 + aimK * 0.7));
    if (keep) target.x = clamp(target.x, -4.6, 4.6); const f = (Math.abs(target.x) / (F.A + 1.2)) ** F.N + (Math.abs(target.z) / (F.B + 1.2)) ** F.N; if (f > 1 && target.y < 27) { const s = f ** (-1 / F.N); target.x *= s; target.z *= s; }
    look.set(pos.x + fx * 14 + rx * 0.4, pos.y + fy * 14 + 1.0, pos.z + fz * 14 + rz * 0.4); setLook(target, look, cam.roll); fov = 60 + clamp((p.speed - 15) / 20, 0, 1) * 15 + p.inWind * 5 - aimK * 9;
  }
  if (cam.cut) { cam.t = 1; cam.cut = false; cam.fov = fov; } cam.fov += (fov - cam.fov) * Math.min(1, dt * 4.5); cam.t = Math.min(1, cam.t + dt / cam.dur); const e = cam.t * cam.t * (3 - 2 * cam.t);
  camera.position.lerpVectors(cam.p0, want, e); camera.quaternion.slerpQuaternions(cam.q0, wq, e); if (cam.t >= 1) { camera.position.copy(want); camera.quaternion.copy(wq); }
  shake = Math.max(0, shake - dt * 2.4); if (shake) { const s = shake * shake * 0.05; camera.rotateX(Math.sin(T.value * 61) * s); camera.rotateZ(Math.sin(T.value * 53) * s); }
  const wide = clamp((W / H - 1.78) * 6, 0, 5); if (Math.abs(camera.fov - (cam.fov - wide)) > 0.01) { camera.fov = cam.fov - wide; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
}

function aiming() {                 // le viseur part de la direction regardée, puis suit le pouce
  if (!input.aim) { aimPoint = null; aimBase = null; return; } if (!input.cb.canAim()) { input.aim = null; aimPoint = null; return; }
  const p = sim.me, dir = attackDir(0), gz = dir * F.GOAL_Z; if (!aimBase) { const d = Math.abs(gz - p.pos.z), fz = -Math.cos(p.yaw) * dir, tx = fz > 0.25 ? p.pos.x + (-Math.sin(p.yaw) / fz) * d : 0, ty = p.pos.y + Math.tan(p.pitch) * d * 0.5; aimBase = { x: clamp(tx, -3.5, 3.5), y: clamp(ty, 7, 17) }; }
  const a = input.aim; aimPoint = V3(clamp(aimBase.x + a.x * 0.095, -7.6, 7.6), clamp(aimBase.y - a.y * 0.115, 2.4, 21.8), gz);
}
function project(p, o) { tmp.set(p.x, p.y, p.z).applyMatrix4(camera.matrixWorldInverse); const behind = tmp.z > -0.5; if (behind) tmp.z = -0.5; tmp.applyMatrix4(camera.projectionMatrix); o.x = (tmp.x * 0.5 + 0.5) * W; o.y = (0.5 - tmp.y * 0.5) * H; o.behind = behind; return o; }
const put = (el, o) => { el.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px)`; }, scr = {}, cache = {}, text = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
let btnKey = '';
function hud(dt, target, target2) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on'); if (mode !== 'match' && mode !== 'train') return; if (dir.on && !dir.shot.live) { for (const i of ['aim', 'arrow', 't0', 't1']) $(i).hidden = true; } radar();
  const me = sim.me, has = sim.ball.owner === me, keep = me.slot === KEEPER; text('s0', sim.score[0]); text('s1', sim.score[1]); const c = Math.ceil(sim.clock); text('clock', sim.golden ? 'OR' : `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`); $('clock').classList.toggle('hot', sim.golden || c <= 30);
  const flying = !sim.ball.owner && sim.ball.pass?.team === 0 && !sim.scoutMode && !keep, near = me.slot === 3 && sim.ball.owner?.team === 1 && dist(me.pos, sim.ball.owner.pos) < 11, key = has ? (keep ? 'k' : 'h') : flying ? 'f' : near ? 'c' : 'd';
  if (key !== btnKey) { btnKey = key; const [ia, ta, ib, tb] = { h: ['pass', 'PASSE', 'shoot', 'TIR'], k: ['short', 'COURTE', 'long', 'LONGUE'], f: ['change', 'CHANGER', 'shoot', 'TIR'], c: ['change', 'CHANGER', 'charge', 'CHARGE'], d: ['change', 'CHANGER', 'cut', 'INTERCEPTER'] }[key]; const set = (id, i, t) => { $(id).querySelector('svg').innerHTML = `<path d="${ICON[i]}"/>`; $(id).querySelector('span').textContent = t; }; set('a', ia, ta); set('b', ib, tb); $('controls').classList.toggle('ball', has); }
  const cd = me.sprintCd / (F.SPRINT + F.SPRINT_CD); $('cd').firstElementChild.style.strokeDashoffset = (226 * (1 - cd)).toFixed(0); $('c').classList.toggle('wait', me.sprintCd > 0);
  $('scout').classList.toggle('lit', !!sim.race && !sim.scoutMode); $('scout').classList.toggle('mine', sim.scoutMode); $('pips').hidden = !sim.race; if (sim.race) [...$('pips').children].forEach((d, t) => [...d.children].forEach((u, i) => u.classList.toggle('k', i < sim.race.next[t])));
  const tag = (id, p, s) => { const el = $(id); el.hidden = !p; if (p) { project(pilots.rigs[p.id].root.position, scr); el.hidden = scr.behind; put(el, scr); if (el.firstElementChild.textContent !== s) el.firstElementChild.textContent = s; } }; tag('t0', target, keep ? 'Courte' : ''); tag('t1', target2, 'Longue');
  const aim = $('aim'); aim.hidden = !aimPoint; if (aimPoint) { project(aimPoint, scr); scr.x = clamp(scr.x, 20, W - 20); scr.y = clamp(scr.y, 20, H - 20); put(aim, scr); }
  // flèche vers le ballon hors champ, ou vers le prochain anneau pour l'éclaireur
  const ref = sim.scoutMode && sim.race ? sim.race.gates[sim.race.next[0]].pos : ball.mesh.position, ar = $('arrow'); project(ref, scr); const m = 46, off = scr.behind || scr.x < 8 || scr.x > W - 8 || scr.y < 8 || scr.y > H - 8; ar.hidden = !off || has || dir.on || sim.phase !== 'play';
  if (!ar.hidden) { let dx = scr.x - W / 2, dy = scr.y - H / 2; if (scr.behind) { dy = Math.abs(dy) * 0.3 + 20; } const k = Math.min((W / 2 - m) / (Math.abs(dx) || 1), (H / 2 - m) / (Math.abs(dy) || 1)); dx *= k; dy *= k; ar.style.transform = `translate(${W / 2 + dx}px,${H / 2 + dy}px) rotate(${Math.atan2(dy, dx)}rad)`; }
}

// ---------- Cinématiques et habillage ----------
const tape = new Tape(), dir = new Director(tape);
const G = { get sim() { return sim; }, get pilots() { return pilots; }, get ball() { return ball; }, get stadium() { return stadium; }, get fx() { return fx; }, sound, tape, look(p, l, roll = 0) { setLook(V3(...p), V3(...l), roll); } };
const ui = G.ui = {
  title(b, s = '', c = '') { const t = $('goal'); t.className = b ? 'on ' + c : ''; if (b) { t.children[0].textContent = b; t.children[1].textContent = s; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = ''; } },
  wipe(t) { const w = $('wipe'); w.className = ''; void w.offsetWidth; w.className = 'run t' + t; },
  replay(on) { $('replay').hidden = !on; },
  lower(o) { const l = $('lower'); l.hidden = !o; if (o) { l.className = 't' + o.team; l.children[0].textContent = o.no; l.children[1].children[0].textContent = o.name; l.children[1].children[1].textContent = o.sub; } },
  squad(t) { const l = $('squad'); l.hidden = t < 0; if (t < 0) return; l.className = 't' + t; l.innerHTML = `<b class="big">${shots.NAME[t]}</b>` + [3, 0, 2, 1, 4].map((k) => { const w = shots.who(sim.players[t * 5 + k]); return `<span><u>${w.no}</u>${w.name}<i>${shots.ROLE[k]}</i></span>`; }).join(''); },
};
function clean() { ui.title(''); ui.replay(false); ui.lower(null); ui.squad(-1); stage.classList.remove('cine', 'soft'); if (mode === 'match') $('skip').hidden = true; }
function cinema(list, end, skip, cls = '') { const fin = (f) => () => { clean(); f(); }; stage.classList.remove('soft'); stage.classList.add('cine'); if (cls) stage.classList.add(cls); $('skip').textContent = 'Passer'; $('skip').hidden = cls === 'soft'; toastT = 0; $('toast').classList.remove('on'); dir.play(list, fin(end), { skip: fin(skip) }); }
const freshStats = () => ({ t: [0, 1].map(() => ({ shots: 0, saves: 0, cuts: 0, hold: 0 })), goals: [], pts: {}, wind: 0 }); let stats = freshStats();
const minute = () => { const c = Math.round(sim.golden ? sim.elapsed : F.MATCH - sim.clock); return `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`; }, point = (p, n) => { stats.pts[p.id] = (stats.pts[p.id] || 0) + n; };
function scored(e) {
  const own = e.by.team !== e.team, w = shots.who(e.by), at = minute(); stats.goals.push({ team: e.team, name: w.name + (own ? ' (csc)' : ''), at }); if (!own) point(e.by, 3);
  const n = stats.goals.filter((g) => g.name === w.name && !own).length, sub = n === 3 ? 'Coup du chapeau !' : n > 1 ? `${n}e but du match · ${at}` : `But à ${at}`;
  const end = () => { sim.phaseT = Math.min(sim.phaseT, 0.01); }; cinema(shots.goal(G, { ...e, at: goalAt }, { n: stats.goals.length, sub, last: sim.golden }), end, end);
}
function count(ev) { for (const e of ev) { if (e.type === 'corridor' && e.team === 0) stats.wind++; const t = e.player && stats.t[e.player.team]; if (e.type === 'shot') t.shots++; else if (e.type === 'save' && e.keeper) { t.saves++; point(e.player, 1); } else if (e.type === 'catch' && e.intercepted) { t.cuts++; point(e.player, 0.6); } } }
function report() {
  const [a, b] = stats.t, h = a.hold + b.hold || 1, p = Math.round(100 * a.hold / h), row = (n, x, y, s = '') => `<div><b>${x}${s}</b><i style="--k:${x + y ? x / (x + y) : 0.5}">${n}</i><b>${y}${s}</b></div>`; $('stats').innerHTML = row('Possession', p, 100 - p, ' %') + row('Tirs', a.shots, b.shots) + row('Arrêts', a.saves, b.saves) + row('Interceptions', a.cuts, b.cuts);
  const best = Object.entries(stats.pts).sort((x, y) => y[1] - x[1])[0]; $('mvp').hidden = !best; if (best) { const w = shots.who(sim.players[best[0]]); $('mvp').className = 't' + w.team; $('mvp').innerHTML = `<u>${w.no}</u><span><small>Joueur du match</small>${w.name}</span>`; }
  $('buts').textContent = stats.goals.map((g) => `${g.name} ${g.at}`).slice(-6).join('  ·  ');
}
let radarN = 0; function radar() {     // terrain vu de dessus, but adverse à droite
  if (radarN++ % 3 || mode !== 'match') return; const c = $('radar'), x = c.getContext('2d'), w = c.width, h = c.height, X = (p) => w / 2 - p.z / F.B * w * 0.47, Y = (p) => h / 2 - p.x / F.A * h * 0.45; x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(17,12,12,.68)'; x.strokeStyle = 'rgba(217,178,95,.85)'; x.lineWidth = 2; x.beginPath(); x.ellipse(w / 2, h / 2, w * 0.49, h * 0.48, 0, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(w / 2, 3); x.lineTo(w / 2, h - 3); x.stroke();
  for (const [s, k] of [[-1, '#ffa14a'], [1, '#7fa6ff']]) { x.fillStyle = k; x.fillRect(X({ z: s * F.GOAL_Z }) - 2, h / 2 - 10, 4, 20); }
  for (const p of sim.players) { x.fillStyle = p.team ? '#ff9a3c' : '#5d8dff'; x.beginPath(); x.arc(X(p.pos), Y(p.pos), p === sim.me ? 6.5 : 4.5, 0, 7); x.fill(); if (p === sim.me) { x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.stroke(); } } x.fillStyle = '#fff3b0'; x.beginPath(); x.arc(X(ball.mesh.position), Y(ball.mesh.position), 4, 0, 7); x.fill();
}

// ---------- Boucle ----------
let last = 0, acc = 0, weak = 0, frames = 0, odd = 0; const DT = 1 / 60, gov = { t: 0, n: 0, base: 0, drop: 0, good: 0, wait: 3, cap: false, half: false };
function frame(now) {
  requestAnimationFrame(frame); if (mode === 'load') return; if (gov.half && (odd ^= 1)) return; const raw = Math.min(0.1, (now - last) / 1000 || 0.016); last = now; if ($('turn').style.display === 'flex') return; const run = !paused, dt = run ? raw : 0; if (!run && frames++ % 6) return;
  input.pad(dt); tick(dt); adapt(raw);
}
function tick(dt) {
  if (dir.on && dt) dir.tick(dt); const dv = dt * dir.rate; T.value += dv; if (dt) input.tick(dt); aiming(); const live = mode === 'match' && (!dir.on || dir.shot.live) || mode === 'train' || mode === 'menu' || mode === 'end';
  if (live && dt) { sim.input.turn = input.x; sim.input.climb = input.y; acc += dt; let ev = []; while (acc >= DT) { sim.step(DT); acc -= DT; let cut = false; if (sim.events.length) { const n = sim.drain(); ev = ev.concat(n); if (mode === 'match') for (const e of n) { if (e.type === 'restart') tape.clear(); if (['goal', 'race', 'golden', 'end'].includes(e.type)) cut = true; } if (n.some((e) => e.type === 'goal')) { tape.rec(sim); tape.mark(); continue; } } if (mode === 'match') { tape.rec(sim); if (sim.ball.owner && sim.phase === 'play') stats.t[sim.ball.owner.team].hold += DT; } if (cut) { acc = 0; break; } } if (mode === 'match' || mode === 'train') { events(ev); if (mode === 'train') trainTick(dt, ev); } else { for (const e of ev) if (e.type === 'goal') { stadium.setScore(...sim.score); stadium.ripple(e.team, sim.ball.pos.x, sim.ball.pos.y); stadium.crowd.cheer(e.team, 1); } if (mode === 'menu' && sim.phase === 'end') toMenu(); } }
  draw(acc / DT, dt * dir.rate); stage.classList.toggle('fly', !paused && input.enabled && !dir.on);
}
function draw(k, dt) {
  const me = sim.me, human = mode === 'match' || mode === 'train', has = human && !dir.on && sim.ball.owner === me && sim.phase === 'play', view = dir.view || sim; let t1 = null, t2 = null; if (has) { if (me.slot === KEEPER) { const t = sim.keeperTargets(); t1 = t.short; t2 = t.long; } else t1 = sim.passTarget(); }
  if (dir.view) k = dir.k; pilots.update(view, k, dt, t1, camera.position, dir.on ? dir.shot.clear || 0 : sim.phase === 'goal' ? 7 : 0, 62 / camera.fov); ball.update(view, k, dt, camera.position, pilots.trails, pilots.rigs); moveCamera(dt); pilots.trails.flush(camera.position); wind.update(sim, dt, sim.scoutMode); const px = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)); stadium.update(dt, px); fx.tick(px);
  stadium.nets[1].material.uniforms.op.value = human && !dir.on && me.id === KEEPER ? 0.16 : 1; stadium.nets[0].material.uniforms.op.value = 1; { const u = world.blades.material.uniforms, k = 1 - clamp((camera.position.y - 9) / 12, 0, 1); world.blades.visible = k > 0.02; u.uH.value = k; camera.getWorldDirection(tmp); tmp.y = 0; u.uC.value.copy(camera.position).addScaledVector(tmp.normalize(), 13 + camera.position.y * 0.5); } stadium.crowd.view(camera.position);
  if (sim.queuedShot === undefined) sim.queuedShot = null; sound.flight(human && !dir.on ? me.speed : 9, human && !dir.on ? Math.max(0, -me.pitch) : 0); hud(dt, t1, t2);
  sun.update(camera, T.value); renderer.info.reset(); world.water.userData.reflect(renderer, camera, q > 0); post.render(scene, camera, dt, human && !paused && !dir.on ? clamp((me.speed - 22) / 13, 0, 1) : 0, sun);
}
// Régulateur : vise 60 images/s en jouant sur la définition, puis sur le niveau ; en dernier recours, 30 images/s bien régulières.
function adapt(raw) {
  if (document.hidden || paused || HV.fixed || gov.half) return; gov.t += raw; gov.n++; if (gov.t < 0.8) return; const fps = gov.n / gov.t; gov.t = gov.n = 0; if (gov.wait > 0) { gov.wait--; return; }
  if (fps < (gov.cap ? 26 : 53)) {
    gov.good = 0; if (!gov.drop) gov.base = fps;
    if (gov.drop >= 2 && !gov.cap && Math.abs(fps - 30) < 1.5 && fps < gov.base * 1.05) { gov.cap = true; gov.drop = 0; scale = 1; resize(); }     // écran bridé à 30 (économie d'énergie) : inutile de dégrader
    else if (scale > 0.62) { scale = Math.max(0.6, scale * 0.86); gov.drop++; gov.wait = 1; resize(); }
    else if (auto && q > 0) setQuality(q - 1);
    else if (weak < 2) { gov.wait = 1; if (++weak === 1) post.volOn = post.useAO = false; else sun.setNear(false); }
    else if (fps > 24 && fps < 44) { gov.half = true; odd = 0; }
  } else if (++gov.good > 16 && scale < 1) { gov.good = 0; gov.drop = 0; scale = Math.min(1, scale * 1.1); gov.wait = 1; resize(); }
}
// accès pour les tests automatiques
const HV = window.HV = { get sim() { return sim; }, get mode() { return mode; }, get paused() { return paused; }, get input() { return input; }, get device() { return device; }, get aim() { return aimPoint; }, get renderer() { return renderer; }, get camera() { return camera; }, get world() { return world; }, get stadium() { return stadium; }, get scale() { return scale; }, get post() { return post; }, get sun() { return sun; }, tick, startMatch, startIntro, startTraining, fixed: false, dir, tape, travel, cut() { while (dir.on) dir.skip(); }, car, get nav() { return nav; }, get arena() { return A.index; }, get stats() { return stats; }, G, get beams() { return stadium.beams; }, get fx() { return fx; }, cam, scene: () => scene, adapt, gov, setQuality, get level() { return q; }, get auto() { return auto; }, get built() { return built; } };
boot(+store.get('arena') === 1 ? 1 : 0);
