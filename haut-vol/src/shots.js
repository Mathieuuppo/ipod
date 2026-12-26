// Le découpage : quels plans, dans quel ordre, pour l'ouverture, les buts, les courses, le but en or et la fin.
import * as THREE from 'three';
import { A } from './arena.js';
import { F, clamp } from './sim.js';
import { pose, puppet } from './cine.js';
import { ROSTER } from './pilots.js';

export const NAME = ['Cobalt', 'Safran'], ROLE = ['Attaque', 'Attaque', 'Gardien', 'Interception', 'Éclaireur'];
export const who = (p) => ({ name: ROSTER[p.team][p.slot][0], no: ROSTER[p.team][p.slot][1], team: p.team });
const V3 = (a) => new THREE.Vector3(...a), ease = (u) => u * u * (3 - 2 * u), mix = (a, b, u) => a + (b - a) * u;
const inside = (p, k = 1) => { const f = (Math.abs(p.x) / (F.A * k)) ** F.N + (Math.abs(p.z) / (F.B * k)) ** F.N; if (f > 1) { const s = f ** (-1 / F.N); p.x *= s; p.z *= s; } p.y = Math.max(p.y, 2); return p; };
const doll = puppet(), P = new THREE.Vector3(), Q = new THREE.Vector3();

function party(G, team, n = 3) {     // confettis depuis les tribunes, feux d'artifice au-dessus
  G.stadium.beams?.party(team);
  for (let i = 0; i < n; i++) { const z = (team ? -1 : 1) * (14 + i * 22), side = i % 2 ? 1 : -1; G.fx.confetti({ x: side * 50, y: 11, z }, team, 120, [-side * 0.75, 1, 0], 13); }
  for (let i = 0; i < n + 1; i++) G.fx.firework({ x: (Math.random() - 0.5) * 110, y: 62 + Math.random() * 22, z: (Math.random() - 0.5) * 130 }, team, 0.15 + i * 0.32);
}

// ---------- Ouverture ----------
export function opening(G) {
  const fly = new THREE.CatmullRomCurve3(A.fly.map(V3)), see = new THREE.CatmullRomCurve3(A.see.map(V3));
  const team = (t) => ({ d: 4.3, in: () => { G.ui.title(''); G.ui.wipe(t); G.ui.squad(t); G.sound.play('sting'); G.stadium.crowd.cheer(t, 0.7); G.stadium.beams?.party(t); G.fx.confetti({ x: -26, y: 22, z: t ? -20 : 20 }, t, 70, [0.4, 0.6, 0], 8); G.fx.confetti({ x: 26, y: 22, z: t ? -20 : 20 }, t, 70, [-0.4, 0.6, 0], 8); }, out: () => G.ui.squad(-1),
    pose: (time) => { const s = t ? -1 : 1; doll.ball.owner = null; doll.ball.pos.y = doll.ball.prev.y = 60; for (const p of doll.players) p.active = false; [3, 0, 2, 1, 4].forEach((slot, i) => { const o = i - 2; pose(doll.players[t * 5 + slot], o * 4.3 * s, 15 + Math.sin(time * 1.5 + i) * 0.18 - Math.abs(o) * 0.35, s * (20 + Math.abs(o) * 1.7), t ? Math.PI : 0, 0.04, Math.sin(time * 1.1 + i * 2) * 0.06, { speed: 15 }); }); return doll; },
    cam: (u) => { const s = t ? -1 : 1, x = mix(-7.5, 6.5, ease(u)) * s; G.look([x, 15.4 + u * 0.9, s * (20 - mix(7.2, 9.6, u))], [x * 0.62, 15.9, s * 21], s * mix(0.05, -0.04, u)); return mix(50, 44, u); } });
  return [
    { d: 8.2, in: () => { G.ui.title(A.name, A.sub, 'place'); G.sound.play('fanfare'); }, cam: (u) => { const e = u < 0.5 ? u * (0.86 + 0.28 * u) : 1 - (1 - u) * (0.86 + 0.28 * (1 - u)); fly.getPoint(clamp(e, 0, 1), P); see.getPoint(clamp(e, 0, 1), Q); G.look([P.x, P.y, P.z], [Q.x, Q.y, Q.z]); return 58; } },
    team(0), team(1) ];
}
export const countdown = (G) => [3, 2, 1].map((n) => ({ d: 0.7, in: () => { G.ui.title(String(n), '', 'count'); G.sound.play('tick'); } }));

// ---------- But ----------
export function goal(G, e, info) {
  const s = Math.sign(e.at.z), by = e.by, g = e.at, full = e.team === 0 || info.last, rig = () => G.pilots.rigs[by.id].root, ball = () => G.ball.mesh.position, sp = Math.min(G.tape.span(), 2.4), side = by.pos.x > g.x ? 1 : -1, list = [];
  const own = by.team !== e.team, star = own ? G.sim.players[e.team * 5] : by, w = who(star);
  list.push({ d: 1.55, live: true, clear: 7, in: () => { G.ui.title('But !', own ? `Contre son camp : ${who(by).name}` : `${who(by).name} · ${NAME[e.team]}`, 'goal t' + e.team); party(G, e.team, 2); }, cam: (u, t) => { const r = rig().position; G.look([g.x * 0.4 + 8, g.y * 0.6 + 7, (F.GOAL_Z - 17 + t * 1.5) * s], [mix(g.x, r.x, 0.18), mix(g.y, r.y, 0.18), mix(g.z, r.z, 0.18)]); return 58 - 6 * u; } });
  const rep = (o) => ({ ...o, in: () => { G.ui.title(''); G.ui.wipe(e.team); G.ui.replay(true); G.sound.play('sting'); }, out: () => G.ui.replay(false) });
  const chase = rep({ d: Math.max(1.4, sp * 1.1), tape: [-sp, -0.05], cam: (u) => { const r = rig().position, b = ball(); P.set(r.x + side * mix(8.5, 6.5, u), r.y + mix(1.2, 3, u), r.z + s * mix(6.5, -4.5, u)); inside(P, 0.98); G.look([P.x, P.y, P.z], [mix(r.x, b.x, 0.45), mix(r.y, b.y, 0.45) + 0.4, mix(r.z, b.z, 0.45)], side * 0.05); return mix(52, 46, u); } });
  let hit = false; const net = rep({ d: 2.5, tape: [-Math.min(sp, 0.85), 0.42], cam: (u) => { const b = ball(); if (!hit && u > 0.67) { hit = true; G.stadium.ripple(e.team, g.x, g.y); G.sound.play('save'); } G.look([clamp(g.x, -4, 4) * 0.5 - side * 4.6, mix(6.4, 7.4, u), s * (F.GOAL_Z + 10.5)], [mix(b.x, g.x, 0.25), mix(b.y, g.y, 0.2), b.z], -side * 0.04); return mix(56, 44, ease(u)); } });
  const ride = rep({ d: 2.1, tape: [-Math.min(sp, 1.0), 0.18], cam: (u) => { const b = ball(); P.set(b.x + (b.x - g.x) * 0.12 + side * 1.1, b.y + 1.5, b.z - s * mix(4.4, 6.2, u)); G.look([P.x, P.y, P.z], [mix(b.x, g.x, 0.35), mix(b.y, g.y, 0.35), b.z + s * 8], 0); return 62; } });
  if (sp > 0.6) list.push(...(full ? [[chase, net], [chase, ride], [ride, net]][info.n % 3] : [info.n % 2 ? net : chase]));
  if (full) { const E = info.n % 2 ? 1 : -1, z0 = (e.team ? -1 : 1) * 34; list.push({ d: 1.5, in: () => { G.ui.wipe(e.team); G.stadium.crowd.cheer(e.team, 1.2); party(G, e.team, 2); }, cam: (u) => { G.look([E * 35, 8.6 + u, z0 + mix(-7, 1, u)], [E * 70, 12.5, z0 + 4], 0); return 46; } }); }
  // le buteur, de face ; le moteur reprend et finit seul la phase de but
  list.push({ d: 6, live: true, in: () => { G.ui.wipe(e.team); G.ui.lower({ ...w, sub: own ? NAME[e.team] : info.sub }); if (e.team === 0) party(G, 0, 1); }, out: () => G.ui.lower(null), cam: (u, t) => { const r = G.pilots.rigs[star.id].root, a = r.rotation.y + mix(0.75, -0.35, Math.min(1, t / 1.9)); P.set(r.position.x - Math.sin(a) * 5.4, r.position.y + 1.1, r.position.z - Math.cos(a) * 5.4); G.look([P.x, P.y, P.z], [r.position.x, r.position.y + 0.75, r.position.z], 0.03); return 46; } });
  return list;
}

// ---------- Course des éclaireurs, but en or ----------
export function race(G, gates) {
  const p = gates.map((g) => new THREE.Vector3(g.pos.x, g.pos.y, g.pos.z)), path = new THREE.CatmullRomCurve3([p[0].clone().add(new THREE.Vector3(p[0].x * 0.3, 7, 24)), ...p, p[2].clone().add(new THREE.Vector3(-p[2].x * 0.3, 6, 14))]);
  return [{ d: 2.3, in: () => { G.ui.title('La rafale se lève', 'Trois anneaux pour ouvrir le couloir de vent', 'mid'); }, cam: (u) => { const e = 0.02 + 0.74 * ease(u); path.getPoint(e, P); path.getPoint(e + 0.13, Q); P.y += 2.6; G.look([P.x, P.y, P.z], [Q.x, Q.y, Q.z], Math.sin(u * 5) * 0.12); return 66; } }];
}
export const golden = (G) => [{ d: 2.4, in: () => { G.ui.title('But en or', 'Le prochain but gagne le match', 'mid'); G.sound.play('fanfare'); }, cam: (u) => { G.look([mix(-8, 14, ease(u)), mix(24, 29, u), mix(26, 9, u)], [F.A + 10, 28, 0]); return mix(56, 42, u); } }];

// ---------- Fin de match ----------
export function finale(G, win) {
  const fly = (t) => { const a = t * 0.4 + (win ? 3.6 : 0.4), L = (b) => [Math.cos(b) * 27, 17 + Math.sin(b * 1.7) * 2.2, Math.sin(b) * 40]; doll.players.forEach((p) => { p.active = false; }); [0, 1, 3, 4, 2].forEach((slot, i) => { const row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1, b = a - row * 0.105, c = L(b), n = L(b + 0.02), tx = n[0] - c[0], tz = n[2] - c[2], l = Math.hypot(tx, tz) || 1, yaw = Math.atan2(-tx, -tz); pose(doll.players[win * 5 + slot], c[0] + tz / l * sd * row * 3.1, c[1] + row * 0.5 + Math.sin(t * 2 + i) * 0.15, c[2] - tx / l * sd * row * 3.1, yaw, 0.02, -0.28 + Math.sin(t * 1.3 + i) * 0.05, { speed: 22, sprintT: i ? 0 : 1, turn: 0.5 }); }); doll.ball.owner = doll.players[win * 5]; doll.lead = L(a); doll.dir = L(a + 0.02); return doll; };
  let off = 0; const cheer = () => { G.stadium.crowd.cheer(win, 1.2); party(G, win, 3); };
  return [
    { d: 3.4, in: () => { G.ui.wipe(win); G.ui.title(win ? 'Défaite' : 'Victoire', `${NAME[win]} remporte le match`, 'final t' + win); G.sound.play('fanfare'); cheer(); }, pose: fly, cam: (u) => { const p = doll.lead, n = doll.dir, l = Math.hypot(n[0] - p[0], n[2] - p[2]) || 1, fx = (n[0] - p[0]) / l, fz = (n[2] - p[2]) / l; G.look([p[0] + fx * mix(9, 7, u) + fz * mix(5, -3, u), p[1] + mix(3, 0.6, u), p[2] + fz * mix(9, 7, u) - fx * mix(5, -3, u)], [p[0] - fx * 2.5, p[1] + 0.8, p[2] - fz * 2.5], 0.04); return 56; } },
    { d: 1.8, in: () => { off = 3.4; G.ui.wipe(win); cheer(); }, cam: (u) => { const E = win ? 1 : -1, z0 = (win ? -1 : 1) * 30; G.look([E * 34, 8.4 + u * 1.4, z0 + mix(8, -2, u)], [E * 70, 13, z0 - 5]); return 48; } },
    { d: 3.2, in: () => { G.ui.wipe(win); cheer(); }, pose: (t) => fly(t + off), cam: (u) => { const p = doll.lead; G.look([-30, mix(7, 13, u), mix(-58, -44, u)], [p[0] * 0.3, mix(24, 30, u), p[2] * 0.3], 0); return 64; } } ];
}
