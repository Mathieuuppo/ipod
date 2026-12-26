// Moteur de match, sans aucune dépendance à l'affichage : il tourne aussi bien dans Node (tests).
// Repère : x = est, y = haut, z = sud. L'équipe 0 (Cobalt) attaque vers le nord (-z).

export const F = {
  A: 54, B: 98, N: 2.4,            // ovale de jeu : |x/A|^N + |z/B|^N = 1
  CEIL: 54, FLOOR: 1.4,
  GOAL_Z: 72, GOAL_W: 6, GOAL_LO: 4, GOAL_HI: 20, NET: 3.2,
  BALL_R: 0.45, G: 9,
  CRUISE: 17.5, VMAX: 38,
  MATCH: 240, RACES: [55, 150], RACE_MAX: 30, CORRIDOR: 10,
  SPRINT: 1.2, SPRINT_CD: 3.6,
};
export const ROLES = ['attaquant', 'attaquant', 'gardien', 'intercepteur', 'eclaireur'];
export const KEEPER = 2, INTER = 3, SCOUT = 4;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const V = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const ovalF = (x, z, k = 1) => Math.abs(x / (F.A * k)) ** F.N + Math.abs(z / (F.B * k)) ** F.N;
export function ovalNormal(x, z) {
  const nx = Math.sign(x) * Math.abs(x / F.A) ** (F.N - 1) / F.A, nz = Math.sign(z) * Math.abs(z / F.B) ** (F.N - 1) / F.B;
  const l = Math.hypot(nx, nz) || 1;
  return [nx / l, nz / l];
}
export const attackDir = (team) => (team === 0 ? -1 : 1);
const fwd = (p) => { const c = Math.cos(p.pitch); return V(-Math.sin(p.yaw) * c, Math.sin(p.pitch), -Math.cos(p.yaw) * c); };

function rngFrom(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Sim {
  constructor({ seed = Date.now(), human = true } = {}) {
    this.rand = rngFrom(seed);
    this.human = human;
    this.ease = human ? 1 : 0;       // adversaires un peu plus lents et moins précis face à un humain
    this.players = [];
    for (let team = 0; team < 2; team++) for (let i = 0; i < 5; i++) {
      this.players.push({
        id: team * 5 + i, team, slot: i, role: ROLES[i], active: true,
        pos: V(), prev: V(), vel: V(), push: V(), yaw: 0, pitch: 0, roll: 0, turn: 0, speed: F.CRUISE,
        pyaw: 0, ppitch: 0, proll: 0,
        inp: { turn: 0, climb: 0, throttle: 1 }, sprintT: 0, sprintCd: 0, stun: 0, over: 0, charge: 0, chargeCd: 0, chargeDir: V(),
        reach: 0, reachCd: 0, noCatch: 0, think: 0, mode: 'far', modeT: 0, side: i ? -1 : 1, hold: 0, inWind: 0, catchFx: 0,
      });
    }
    this.ball = { pos: V(), prev: V(), vel: V(), owner: null, last: null, pass: null, shot: null, freeT: 0, dead: false };
    this.trail = [];                // historique de positions : temps de réaction des adversaires
    this.input = { turn: 0, climb: 0 };
    this.events = [];
    this.startMatch();
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }
  team(t) { return this.players.slice(t * 5, t * 5 + 5); }
  get me() { return this.players[this.control]; }

  // ---------- Déroulement ----------
  startMatch() {
    this.score = [0, 0]; this.clock = F.MATCH; this.elapsed = 0; this.golden = false; this.winner = null;
    this.phase = 'play'; this.phaseT = 0; this.training = false; this.scoutMode = false;
    this.race = null; this.racesDone = 0; this.corridor = null;
    this.events.length = 0;
    for (const p of this.players) p.active = true;
    this.control = 0;
    this.lineup();
    const b = this.ball;            // coup d'envoi : ballon lancé au centre
    b.pos = V(0, 12, 0); b.vel = V((this.rand() - 0.5) * 3, 9, 0);
    b.prev = { ...b.pos };
  }
  lineup(keepRacers = false) {
    const spots = [[14, 16, 22], [-14, 20, 22], [0, 12, F.GOAL_Z - 3], [0, 14, 42], [19, 18, 38]];
    for (const p of this.players) {
      if (keepRacers && this.race && p.slot === SCOUT) continue;
      const s = spots[p.slot], d = p.team === 0 ? 1 : -1;
      p.pos = V(s[0] * d, s[1], s[2] * d); p.prev = { ...p.pos };
      p.yaw = p.pyaw = p.team === 0 ? 0 : Math.PI; p.pitch = p.ppitch = p.roll = p.proll = p.turn = 0;
      p.speed = p.slot === KEEPER ? 0 : 12; p.vel = V(); p.push = V();
      p.sprintT = p.sprintCd = p.stun = p.over = p.charge = p.chargeCd = p.reach = p.reachCd = p.noCatch = p.hold = p.inWind = 0;
      p.think = this.rand() * 0.4; p.inp = { turn: 0, climb: 0, throttle: 1 };
    }
    Object.assign(this.ball, { owner: null, last: null, pass: null, shot: null, freeT: 0, dead: false });
    this.trail.length = 0;
  }
  startTraining() {
    this.startMatch();
    this.training = true;
    this.players.forEach((p) => { p.active = p.id === 0 || p.id === 1 || p.id === 5 + KEEPER; });
    this.resetTraining();
  }
  resetTraining() {
    this.phase = 'play'; this.lineup(); this.control = 0;
    const a = this.players[0], m = this.players[1];
    a.pos = V(13, 20, 6); m.pos = V(-10, 24, -8);
    a.prev = { ...a.pos }; m.prev = { ...m.pos };
    this.give(a, true);
  }

  // ---------- Possession ----------
  handPos(p) {
    const f = fwd(p), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    return V(p.pos.x + rx * 1.0 + f.x * 0.5, p.pos.y + 0.25 + f.y * 0.5, p.pos.z + rz * 1.0 + f.z * 0.5);
  }
  give(p, silent = false) {
    const b = this.ball, was = b.pass, lastTeam = b.last ? b.last.team : null;
    const quick = this.queuedShot;
    b.owner = p; b.last = p; b.pass = null; b.shot = null; b.freeT = 0; b.vel = V(); b.pos = this.handPos(p);
    p.hold = 0; p.catchFx = 1; p.think = p.slot === KEEPER ? 1.3 + this.rand() * 0.7 : 0.45 + this.rand() * 0.35;
    if (!silent) this.emit('catch', { player: p, intercepted: !!was && was.team !== p.team, completed: !!was && was.team === p.team, turnover: lastTeam !== null && lastTeam !== p.team });
    if (this.human && p.team === 0) {
      if (!this.scoutMode && this.control !== p.id) { this.control = p.id; this.emit('switch', { player: p, reason: 'reception' }); }
      if (quick && this.control === p.id && p.slot !== KEEPER) { this.queuedShot = null; this.shoot(p, quick); }
    } else this.queuedShot = null;
  }
  release(vel, info) {
    const b = this.ball, p = b.owner;
    b.pos = this.handPos(p); b.vel = vel; b.owner = null; b.freeT = 0; b.last = p; p.noCatch = 0.45;
    b.pass = info.pass || null; b.shot = info.shot || null;
    b.rolls = {};
  }
  knock(p, vel, by) {
    if (this.ball.owner !== p) return;
    this.release(vel, {}); p.noCatch = 0.9; p.stun = 0.75;
    this.emit('knock', { player: p, by });
  }
  lineClear(a, b, team) {           // distance du défenseur le plus proche de la ligne de passe
    let best = 99; const d = V(b.x - a.x, b.y - a.y, b.z - a.z), L2 = d.x * d.x + d.y * d.y + d.z * d.z || 1;
    for (const o of this.players) if (o.active && o.team !== team) {
      const t = clamp(((o.pos.x - a.x) * d.x + (o.pos.y - a.y) * d.y + (o.pos.z - a.z) * d.z) / L2, 0, 1);
      if (t < 0.04) continue;
      best = Math.min(best, Math.hypot(a.x + d.x * t - o.pos.x, a.y + d.y * t - o.pos.y, a.z + d.z * t - o.pos.z));
    }
    return best;
  }
  pass(p, mate, { lob = null, error = 1 } = {}) {
    if (this.ball.owner !== p || !mate || !mate.active) return false;
    const from = this.handPos(p); let d = dist(from, mate.pos), t = d / (25 + Math.min(11, d * 0.16)), to;
    const high = lob ?? (this.lineClear(from, mate.pos, p.team) < 3 && d > 12);
    for (let i = 0; i < 4; i++) {
      to = V(mate.pos.x + mate.vel.x * t * 0.92, clamp(mate.pos.y + mate.vel.y * t * 0.7, 3, F.CEIL - 3), mate.pos.z + mate.vel.z * t * 0.92);
      const f = ovalF(to.x, to.z, 0.93); if (f > 1) { const k = f ** (-1 / F.N); to.x *= k; to.z *= k; }
      d = dist(from, to); t = Math.max(0.18, d / (25 + Math.min(11, d * 0.16))) * (high ? 1.45 : 1);
    }
    const e = error * (0.25 + d * 0.014);
    to.x += (this.rand() - 0.5) * 2 * e; to.y += (this.rand() - 0.5) * 2 * e; to.z += (this.rand() - 0.5) * 2 * e;
    const v = V((to.x - from.x) / t, (to.y - from.y) / t + F.G * t / 2, (to.z - from.z) / t);
    this.release(v, { pass: { from: p, to: mate, team: p.team, eta: t, high } });
    this.emit('pass', { player: p, to: mate, high });
    return true;
  }
  shoot(p, target, { error = 1 } = {}) {
    if (this.ball.owner !== p) return false;
    const from = this.handPos(p), d = dist(from, target), t = Math.max(0.12, d / 41);
    const e = error * (0.15 + Math.max(0, d - 14) * 0.035);
    const to = V(target.x + (this.rand() - 0.5) * 2 * e, target.y + (this.rand() - 0.5) * 2 * e, target.z);
    this.release(V((to.x - from.x) / t, (to.y - from.y) / t + F.G * t / 2, (to.z - from.z) / t), { shot: { from: p, team: p.team, t: 0 } });
    this.emit('shot', { player: p, target: to });
    return true;
  }

  // ---------- Actions du joueur humain ----------
  passTarget(p = this.me) {         // coéquipier vers lequel je regarde
    let best = null, bs = -1e9; const f = fwd(p);
    for (const m of this.team(p.team)) {
      if (m === p || !m.active || m.slot === KEEPER) continue;
      const d = dist(p.pos, m.pos) || 1, h = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) || 1, fh = Math.hypot(f.x, f.z) || 1;
      const dot = ((m.pos.x - p.pos.x) * f.x + (m.pos.z - p.pos.z) * f.z) / (h * fh);
      const s = dot * 3 - d * 0.012 - Math.abs((m.pos.y - p.pos.y) / d - f.y) * 0.4 + (this.lastTarget === m ? 0.18 : 0);
      if (s > bs) { bs = s; best = m; }
    }
    this.lastTarget = best; return best;
  }
  keeperTargets(p = this.me) {      // relance courte : le plus libre à proximité ; longue : l'autre moitié
    const mates = this.team(p.team).filter((m) => m.slot !== KEEPER && m.active), dir = attackDir(p.team);
    const free = (m) => Math.min(...this.players.filter((o) => o.team !== p.team && o.active).map((o) => dist(o.pos, m.pos)).concat(30));
    const short = [...mates].sort((a, b) => (dist(a.pos, p.pos) - free(a) * 1.4) - (dist(b.pos, p.pos) - free(b) * 1.4))[0];
    const long = mates.filter((m) => m !== short).sort((a, b) => (b.pos.z * dir + free(b) * 0.8) - (a.pos.z * dir + free(a) * 0.8))[0];
    return { short, long: long || short };
  }
  userPass() {
    const p = this.me; if (this.phase !== 'play' || this.ball.owner !== p) return false;
    return this.pass(p, p.slot === KEEPER ? this.keeperTargets(p).short : this.passTarget(p), { error: 0.7 });
  }
  userLong() {                      // relance longue : point de chute dans l'autre moitié
    const p = this.me; if (this.phase !== 'play' || this.ball.owner !== p) return false;
    const m = this.keeperTargets(p).long, dir = attackDir(p.team), from = this.handPos(p);
    const to = V(m.pos.x * 0.8 + m.vel.x, 14, dir * Math.max(9, m.pos.z * dir + 10)), t = dist(from, to) / 33;
    this.release(V((to.x - from.x) / t, (to.y - from.y) / t + F.G * t / 2, (to.z - from.z) / t), { pass: { from: p, to: m, team: p.team, eta: t, high: true } });
    this.emit('pass', { player: p, to: m, high: true, long: true });
    return true;
  }
  userShoot(target) {
    const p = this.me; if (this.phase !== 'play') return false;
    if (this.ball.owner === p) return this.shoot(p, target, { error: 0.55 });
    if (this.ball.pass && this.ball.pass.team === 0) { this.queuedShot = target; return true; } // première intention
    return false;
  }
  userSprint() { return this.sprint(this.me); }
  sprint(p) {
    if (p.sprintCd > 0 || p.stun > 0 || p.over > 0 || p.slot === KEEPER) return false;
    p.sprintT = F.SPRINT; p.sprintCd = F.SPRINT + F.SPRINT_CD; this.emit('sprint', { player: p }); return true;
  }
  userChange() {
    if (this.ball.owner === this.me) return false;
    const c = this.bestDefender(0, this.control); if (!c) return false;
    this.scoutMode = false; this.control = c.id; this.emit('switch', { player: c, reason: 'change' }); return true;
  }
  bestDefender(team, except = -1) {
    const b = this.ball, a = b.owner || null, goal = -attackDir(team) * F.GOAL_Z;
    const ref = V(b.pos.x + (a ? a.vel.x : b.vel.x) * 0.5, b.pos.y, b.pos.z + (a ? a.vel.z : b.vel.z) * 0.5);
    let best = null, bs = 1e9;
    for (const p of this.team(team)) {
      if (p.id === except || !p.active || p.stun > 0) continue;
      if (p.slot === KEEPER && Math.abs(ref.z - goal) > 18) continue;
      let s = dist(p.pos, ref) + (p.slot === INTER ? -4 : 0);
      if (Math.sign(goal) * (p.pos.z - ref.z) < 0) s += 7;  // déjà dépassé
      if (s < bs) { bs = s; best = p; }
    }
    return best;
  }
  userIntercept() { return this.phase === 'play' ? this.intercept(this.me) : false; }
  intercept(p) {
    if (p.stun > 0 || p.over > 0 || p.charge > 0) return false;
    const c = this.ball.owner;
    if (p.slot === INTER && c && c.team !== p.team && dist(c.pos, p.pos) < 11) {
      if (p.chargeCd > 0) return false;
      const d = dist(c.pos, p.pos), t = d / 34;
      const dx = c.pos.x + c.vel.x * t - p.pos.x, dy = c.pos.y + c.vel.y * t - p.pos.y, dz = c.pos.z + c.vel.z * t - p.pos.z, l = Math.hypot(dx, dy, dz) || 1;
      p.chargeDir = V(dx / l, dy / l, dz / l); p.charge = 0.42; p.chargeCd = 3; p.yaw = Math.atan2(-dx, -dz);
      this.emit('charge', { player: p }); return true;
    }
    if (p.reachCd > 0) return false;
    p.reach = 0.55; p.reachCd = 0.95; this.emit('reach', { player: p });
    if (c && c.team !== p.team && dist(c.pos, p.pos) < 3.2 && this.rand() < 0.45) {
      const v = V(c.vel.x * 0.4 + (this.rand() - 0.5) * 10, 5, c.vel.z * 0.4 + (this.rand() - 0.5) * 10);
      this.knock(c, v, p); c.stun = 0.3;
    }
    return true;
  }
  userScout() {
    if (this.scoutMode) {
      const o = this.ball.owner; this.scoutMode = false;
      const c = o && o.team === 0 ? o : this.team(0).filter((p) => p.active && p.slot !== SCOUT).sort((a, b) => dist(a.pos, this.ball.pos) - dist(b.pos, this.ball.pos))[0];
      this.control = c.id; this.emit('switch', { player: c, reason: 'retour' }); return true;
    }
    if (!this.race) return false;
    this.scoutMode = true; this.control = SCOUT; this.emit('switch', { player: this.me, reason: 'course' }); return true;
  }

  // ---------- Course des éclaireurs ----------
  startRace() {
    const s = this.rand() < 0.5 ? 1 : -1, r = () => (this.rand() - 0.5) * 6;
    this.race = { t: 0, next: [0, 0], gates: [
      { pos: V(s * 27 + r() * 0.4, 30 + r() * 0.5, 8 + r()), r: 5 },
      { pos: V(-s * 7 + r(), 11 + r() * 0.3, -18 + r()), r: 5 },
      { pos: V(-s * 26 + r() * 0.4, 38 + r() * 0.5, 18 + r()), r: 5 }] };
    this.racesDone++; this.emit('race', { gates: this.race.gates });
  }
  stepRace(dt) {
    const r = this.race;
    if (!r) { if (!this.training && this.racesDone < F.RACES.length && this.elapsed >= F.RACES[this.racesDone]) this.startRace(); return; }
    r.t += dt;
    for (let t = 0; t < 2; t++) {
      const s = this.players[t * 5 + SCOUT], g = r.gates[r.next[t]];
      if (dist(s.pos, g.pos) < g.r) {
        r.next[t]++; this.emit('gate', { team: t, index: r.next[t], pos: g.pos });
        if (r.next[t] === 3) {
          const dir = attackDir(t), side = this.rand() < 0.5 ? 1 : -1;
          this.corridor = { team: t, t: F.CORRIDOR, a: V(side * 21, 27, -dir * 4), b: V(side * 8.5, 14, dir * (F.GOAL_Z - 13)), r: 6 };
          this.race = null; this.emit('corridor', { team: t }); return;
        }
      }
    }
    if (r.t > F.RACE_MAX) { this.race = null; this.emit('raceEnd'); }
  }
  windAt(p) {                       // position du joueur dans le couloir, ou null
    const c = this.corridor; if (!c || c.team !== p.team || p.slot === KEEPER) return null;
    const d = V(c.b.x - c.a.x, c.b.y - c.a.y, c.b.z - c.a.z), L = Math.hypot(d.x, d.y, d.z);
    const t = ((p.pos.x - c.a.x) * d.x + (p.pos.y - c.a.y) * d.y + (p.pos.z - c.a.z) * d.z) / (L * L);
    if (t < -0.05 || t > 0.97) return null;
    const q = V(c.a.x + d.x * t, c.a.y + d.y * t, c.a.z + d.z * t);
    return dist(q, p.pos) < c.r ? { t, q, dir: V(d.x / L, d.y / L, d.z / L) } : null;
  }

  // ---------- Pas de simulation ----------
  step(dt) {
    const b = this.ball;
    for (const p of this.players) { p.prev.x = p.pos.x; p.prev.y = p.pos.y; p.prev.z = p.pos.z; p.pyaw = p.yaw; p.ppitch = p.pitch; p.proll = p.roll; }
    b.prev.x = b.pos.x; b.prev.y = b.pos.y; b.prev.z = b.pos.z;
    if (this.phase === 'end') { this.idle(dt); return; }
    if (this.phase === 'goal') {
      this.phaseT -= dt; this.idle(dt); this.stepBall(dt);
      if (this.phaseT <= 0) this.restart();
      return;
    }
    if (!this.training) {
      this.elapsed += dt;
      if (!this.golden) {
        this.clock = Math.max(0, this.clock - dt);
        if (this.clock === 0) {
          if (this.score[0] !== this.score[1]) { this.finish(); return; }
          this.golden = true; this.emit('golden');
        }
      }
    }
    this.trail.push([b.pos.x, b.pos.y, b.pos.z]); if (this.trail.length > 60) this.trail.shift();
    if (this.corridor && (this.corridor.t -= dt) <= 0) this.corridor = null;
    this.stepRace(dt);
    this.assign();
    for (const p of this.players) if (p.active) {
      const user = this.human && p.id === this.control;
      if (user) { p.inp.turn = this.input.turn; p.inp.climb = this.input.climb; p.inp.throttle = 1; if (b.owner === p) this.userHold(p, dt); } else this.think(p, dt);
      if (p.slot === KEEPER) this.flyKeeper(p, dt, user); else this.fly(p, dt, user);
    }
    this.separate();
    this.stepBall(dt);
  }
  userHold(p, dt) {                 // un gardien humain ne peut pas garder le ballon indéfiniment
    p.hold += dt;
    if (p.slot === KEEPER && p.hold > 9) this.userPass();
  }
  finish() {
    this.phase = 'end'; this.winner = this.score[0] > this.score[1] ? 0 : 1;
    this.race = null; this.corridor = null; this.emit('end', { winner: this.winner });
  }
  goal(team) {
    if (this.phase !== 'play' || this.ball.dead) return;     // un but ne compte qu'une fois
    this.ball.dead = true;
    const by = this.ball.shot?.from || this.ball.last;
    if (!this.training) this.score[team]++;
    this.phase = 'goal'; this.phaseT = 3.4; this.lastGoal = team; this.queuedShot = null;
    this.emit('goal', { team, by, score: [...this.score] });
  }
  restart() {
    if (this.training) { this.resetTraining(); this.emit('restart'); return; }
    if (this.golden) { this.finish(); return; }
    this.phase = 'play'; this.lineup(true);
    const conceded = 1 - this.lastGoal;
    if (!this.scoutMode) this.control = conceded === 0 ? KEEPER : INTER;
    this.give(this.players[conceded * 5 + KEEPER], true); // relance par le gardien battu
    this.emit('restart', { team: conceded });
  }
  idle(dt) {
    for (const p of this.players) if (p.active) {
      p.inp.turn = p.slot === KEEPER ? 0 : 0.45; p.inp.climb = 0; p.inp.throttle = 0.7;
      if (p.slot === KEEPER) this.flyKeeper(p, dt, false, true); else this.fly(p, dt, false);
    }
    const b = this.ball; if (b.owner) b.pos = this.handPos(b.owner);
  }

  // ---------- Vol ----------
  fly(p, dt, user) {
    const i = p.inp, b = this.ball, locked = p.stun > 0 || p.over > 0 || p.charge > 0;
    for (const k of ['sprintT', 'sprintCd', 'stun', 'over', 'chargeCd', 'reach', 'reachCd', 'noCatch', 'catchFx']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
    const turn = locked ? 0 : i.turn, climb = locked ? 0 : i.climb;
    p.turn += (turn - p.turn) * Math.min(1, dt * 9);
    p.yaw = wrap(p.yaw - p.turn * (2.25 - 0.55 * clamp((p.speed - 16) / 18, 0, 1)) * dt);
    p.pitch += (climb * (climb > 0 ? 0.78 + 0.42 * clamp((p.speed - 17) / 13, 0, 1) : 0.95) - p.pitch) * Math.min(1, dt * 3.8);
    p.pitch = clamp(p.pitch, -Math.max(0, (p.pos.y - F.FLOOR) * 0.22), Math.max(0, (F.CEIL - p.pos.y) * 0.2));
    p.roll += (-p.turn * 1.12 - p.roll) * Math.min(1, dt * 8);
    const cruise = F.CRUISE * (b.owner === p ? 0.95 : 1) * i.throttle * (p.team && this.ease ? 0.9 : 1);
    // piqué : la pesanteur accélère peu à peu ; cabré : l'élan se dépense en altitude
    let acc = -Math.sin(p.pitch) * (p.pitch < 0 ? 15 : 7) + (cruise - p.speed) * (p.speed > cruise ? 0.5 : 1.8);
    if (p.sprintT > 0) acc += 24 * (1 - clamp((p.speed - 24) / 9, 0, 1));
    const w = this.windAt(p); p.inWind = w ? Math.min(1, p.inWind + dt * 4) : Math.max(0, p.inWind - dt * 2);
    if (w) {
      acc += 34 * (1 - clamp((p.speed - 26) / 9, 0, 1));
      const f = fwd(p); if (f.x * w.dir.x + f.z * w.dir.z > 0) { p.push.x += (w.q.x - p.pos.x) * dt * 3; p.push.y += (w.q.y - p.pos.y) * dt * 3; p.push.z += (w.q.z - p.pos.z) * dt * 3; }
    }
    p.speed = clamp(p.speed + acc * dt, user ? 9 : 5, F.VMAX);
    const f = fwd(p);
    if (p.charge > 0) {
      p.charge -= dt; p.vel = V(p.chargeDir.x * 34, p.chargeDir.y * 34, p.chargeDir.z * 34); p.speed = 30;
      const c = b.owner;
      if (c && c.team !== p.team && dist(c.pos, p.pos) < 2.5) {
        this.knock(c, V(c.vel.x * 0.4 + p.chargeDir.x * 9, 6, c.vel.z * 0.4 + p.chargeDir.z * 9), p);
        c.push = V(p.chargeDir.x * 12, 0, p.chargeDir.z * 12); p.charge = 0; p.speed = 14; p.hitFx = 1;
      } else if (p.charge <= 0) { p.over = 0.95; this.emit('missed', { player: p }); }  // emporté par l'élan
    } else p.vel = V(f.x * p.speed, f.y * p.speed, f.z * p.speed);
    // aide à la réception et à l'interception : le bras (et l'aile) vont chercher le ballon proche
    if (!b.owner && !b.dead && p.stun <= 0 && p.over <= 0 && p.noCatch <= 0) {
      const mine = b.pass && b.pass.to === p, range = mine ? 9 : p.reach > 0 ? 7 : !b.pass && !b.shot ? 5.5 : 0;
      if (range && dist(p.pos, b.pos) < range) {
        let bt = 0, bd = 1e9;
        for (let t = 0; t < 0.6; t += 0.06) { const d = Math.hypot(b.pos.x + (b.vel.x - p.vel.x) * t - p.pos.x, b.pos.y + (b.vel.y - p.vel.y) * t - F.G * t * t / 2 - p.pos.y, b.pos.z + (b.vel.z - p.vel.z) * t - p.pos.z); if (d < bd) { bd = d; bt = t; } }
        const ex = b.pos.x + (b.vel.x - p.vel.x) * bt - p.pos.x, ey = b.pos.y + (b.vel.y - p.vel.y) * bt - p.pos.y, ez = b.pos.z + (b.vel.z - p.vel.z) * bt - p.pos.z;
        const g = Math.min(1, dt * 14), l = Math.hypot(ex, ey, ez) || 1, s = Math.min(mine ? 13 : 10, l / Math.max(bt, 0.12));
        p.push.x += (ex / l * s - p.push.x) * g; p.push.y += (ey / l * s - p.push.y) * g; p.push.z += (ez / l * s - p.push.z) * g;
      }
    }
    const k = Math.exp(-dt * 3.2); p.push.x *= k; p.push.y *= k; p.push.z *= k;
    p.pos.x += (p.vel.x + p.push.x) * dt; p.pos.y += (p.vel.y + p.push.y) * dt; p.pos.z += (p.vel.z + p.push.z) * dt;
    p.pos.y = clamp(p.pos.y, F.FLOOR, F.CEIL);
    this.contain(p, dt);
  }
  contain(p, dt) {
    const near = ovalF(p.pos.x, p.pos.z, 0.95);
    if (near > 0.72) {
      const [nx, nz] = ovalNormal(p.pos.x, p.pos.z), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), out = fx * nx + fz * nz;
      if (out > 0) {                // virage assisté le long des tribunes
        let tx = fx - nx * (out + 0.15), tz = fz - nz * (out + 0.15);
        if (Math.hypot(tx, tz) < 0.2) { tx = -nz; tz = nx; }
        p.yaw = wrap(p.yaw + wrap(Math.atan2(-tx, -tz) - p.yaw) * Math.min(1, dt * 7 * clamp((near - 0.72) / 0.28, 0, 1)));
      }
      if (near > 1) { const k = near ** (-1 / F.N); p.pos.x *= k; p.pos.z *= k; }
    }
    // la surface devant chaque but est réservée au gardien
    const gz = Math.sign(p.pos.z) * F.GOAL_Z, dx = p.pos.x / 8.4, dz = (p.pos.z - gz) / 5.4, dy = (p.pos.y - 12) / 11, r = Math.hypot(dx, dz, dy * 0.8);
    if (r < 1) { const s = 1 / Math.max(r, 0.05); p.pos.x = dx * s * 8.4; if (Math.abs(p.pos.z) < F.GOAL_Z || Math.abs(dx) > 0.5) p.pos.z = gz + dz * s * 5.4; else p.pos.z = gz + Math.sign(gz) * 5.4; }
  }
  flyKeeper(p, dt, user, rest = false) {
    for (const k of ['stun', 'reach', 'reachCd', 'noCatch', 'catchFx']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
    const out = attackDir(p.team), has = this.ball.owner === p, face = p.team === 0 ? 0 : Math.PI;
    let vx = 0, vy = 0, vz = 0, max = 10.5;
    if (user) {
      if (has) { p.yaw = wrap(p.yaw - p.inp.turn * 1.7 * dt); p.pitch += (p.inp.climb * 0.5 - p.pitch) * Math.min(1, dt * 4); vz = (out * (F.GOAL_Z - 4) * -1 - p.pos.z) * 2; }
      else {
        const s = p.team === 0 ? 1 : -1; vx = p.inp.turn * 11 * s; vy = p.inp.climb * 11; vz = (-out * (F.GOAL_Z - 3) - p.pos.z) * 2;
        p.yaw += wrap(face - p.yaw) * Math.min(1, dt * 5); p.pitch *= 0.9;
      }
    } else {
      const g = rest ? p.pos : p.goalPos || p.pos;
      vx = (g.x - p.pos.x) * 5; vy = (g.y - p.pos.y) * 5; vz = (g.z - p.pos.z) * 5; max = p.keepMax || 10;
      const a = has || rest ? face : clamp(wrap(Math.atan2(-(this.ball.pos.x - p.pos.x), -(this.ball.pos.z - p.pos.z)) - face), -1.1, 1.1) + face;
      p.yaw = wrap(p.yaw + wrap(a - p.yaw) * Math.min(1, dt * 6)); p.pitch *= 0.92;
    }
    const l = Math.hypot(vx, vy, vz); if (l > max) { vx *= max / l; vy *= max / l; vz *= max / l; }
    const g = Math.min(1, dt * (p.keepMax > 15 && !user ? 13 : 7)); p.vel.x += (vx - p.vel.x) * g; p.vel.y += (vy - p.vel.y) * g; p.vel.z += (vz - p.vel.z) * g;
    if (p.stun > 0) { p.vel.x *= 0.9; p.vel.y *= 0.9; }
    p.pos.x = clamp(p.pos.x + p.vel.x * dt, -16, 16); p.pos.y = clamp(p.pos.y + p.vel.y * dt, 3, 24); p.pos.z += p.vel.z * dt;
    p.pos.z = -out * clamp(-out * p.pos.z, F.GOAL_Z - 16, F.GOAL_Z - 1);
    p.speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
    const side = p.vel.x * Math.cos(p.yaw) - p.vel.z * Math.sin(p.yaw); p.roll += (-side * 0.07 - p.roll) * Math.min(1, dt * 7);
  }
  separate() {
    const P = this.players;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j]; if (!a.active || !b.active) continue;
      const d = dist(a.pos, b.pos); if (d > 2.2 || d < 1e-4) continue;
      const k = (2.2 - d) / d * 0.25;
      for (const c of ['x', 'y', 'z']) { const o = (a.pos[c] - b.pos[c]) * k; a.pos[c] += o; b.pos[c] -= o; }
      a.pos.y = Math.max(F.FLOOR, a.pos.y); b.pos.y = Math.max(F.FLOOR, b.pos.y);
    }
  }

  // ---------- Ballon ----------
  stepBall(dt) {
    const b = this.ball, R = F.BALL_R;
    if (b.owner) { b.pos = this.handPos(b.owner); return; }
    b.freeT += dt; if (b.shot) b.shot.t += dt;
    const o = { ...b.pos };
    b.vel.y -= F.G * dt; const k = b.pass || b.shot ? 1 : Math.exp(-dt * 0.25); b.vel.x *= k; b.vel.z *= k;
    b.pos.x += b.vel.x * dt; b.pos.y += b.vel.y * dt; b.pos.z += b.vel.z * dt;
    const s = Math.sign(b.pos.z) || 1, line = s * (F.GOAL_Z + R);
    // but : le ballon entier a franchi la ligne, entre les montants, en venant du terrain
    if (!b.dead && this.phase === 'play' && (o.z - line) * s <= 0 && (b.pos.z - line) * s > 0) {
      const t = (line - o.z) / (b.pos.z - o.z), x = o.x + (b.pos.x - o.x) * t, y = o.y + (b.pos.y - o.y) * t;
      if (Math.abs(x) < F.GOAL_W - R && y > F.GOAL_LO + R && y < F.GOAL_HI - R) this.goal(s < 0 ? 0 : 1);
    }
    if (b.dead) {                   // retenu par le filet
      if (Math.abs(b.pos.z) > F.GOAL_Z + F.NET - R) { b.pos.z = Math.sign(b.pos.z) * (F.GOAL_Z + F.NET - R); b.vel.z *= -0.12; b.vel.x *= 0.5; b.vel.y *= 0.6; }
      if (b.pos.y < F.GOAL_LO + R && Math.abs(b.pos.z) > F.GOAL_Z) { b.pos.y = F.GOAL_LO + R; b.vel.y *= -0.3; b.vel.x *= 0.9; b.vel.z *= 0.9; }
    } else this.frameHit(o);
    if (b.pos.y < R) { b.pos.y = R; if (b.vel.y < -2) this.emit('bounce', { v: -b.vel.y }); b.vel.y *= -0.62; b.vel.x *= 0.88; b.vel.z *= 0.88; if (b.freeT > 0.6) b.pass = null; b.shot = null; }
    if (b.pos.y > F.CEIL + 6) { b.pos.y = F.CEIL + 6; b.vel.y = -Math.abs(b.vel.y) * 0.4; }
    const f = ovalF(b.pos.x, b.pos.z, 0.985);
    if (f > 1) {
      const q = f ** (-1 / F.N); b.pos.x *= q; b.pos.z *= q; const [nx, nz] = ovalNormal(b.pos.x, b.pos.z), vn = b.vel.x * nx + b.vel.z * nz;
      if (vn > 0) { b.vel.x -= nx * vn * 1.6; b.vel.z -= nz * vn * 1.6; b.shot = null; this.emit('bounce', { v: vn }); }
    }
    if (b.pass && b.freeT > b.pass.eta + 0.9) b.pass = null;
    // ballon oublié : il remonte en douceur vers l'aire de jeu pour rester jouable
    if (!b.dead && b.freeT > 3) { const e = Math.min(1, dt * 1.5); const behind = Math.abs(b.pos.z) > F.GOAL_Z - 0.5 && Math.abs(b.pos.x) < 9.5; b.vel.x += ((behind ? (b.pos.x < 0 ? -6 : 6) : -b.pos.x * 0.12) - b.vel.x) * e; b.vel.y += (8 - b.pos.y) * dt * 2 + F.G * dt - b.vel.y * e; b.vel.z += ((behind ? 0 : -b.pos.z * 0.12) - b.vel.z) * e; }
    if (!b.dead && this.phase === 'play') this.catches();
    if (this.training && !b.owner && b.freeT > 5 && this.phase === 'play') { this.resetTraining(); this.emit('restart'); }
  }
  frameHit(o) {                     // montants, barres et dos du filet
    const b = this.ball, R = F.BALL_R + 0.28, s = Math.sign(b.pos.z) || 1, gz = s * F.GOAL_Z;
    if (Math.abs(b.pos.x) > F.GOAL_W + 1.5 || b.pos.y > F.GOAL_HI + 1.5 || b.pos.y < F.GOAL_LO - 1.5) return;
    const hit = (dx, dy, dz) => {
      const d = Math.hypot(dx, dy, dz); if (d >= R || d < 1e-5) return; const nx = dx / d, ny = dy / d, nz = dz / d, vn = b.vel.x * nx + b.vel.y * ny + b.vel.z * nz;
      if (vn < 0) { b.vel.x -= nx * vn * 1.6; b.vel.y -= ny * vn * 1.6; b.vel.z -= nz * vn * 1.6; b.pass = null; b.shot = null; this.emit('post', {}); }
      b.pos.x += nx * (R - d); b.pos.y += ny * (R - d); b.pos.z += nz * (R - d);
    };
    for (const x of [-F.GOAL_W, F.GOAL_W]) if (b.pos.y > F.GOAL_LO && b.pos.y < F.GOAL_HI) hit(b.pos.x - x, 0, b.pos.z - gz);
    for (const y of [F.GOAL_LO, F.GOAL_HI]) if (Math.abs(b.pos.x) < F.GOAL_W) hit(0, b.pos.y - y, b.pos.z - gz);
    const back = s * (F.GOAL_Z + F.NET);
    if (Math.abs(b.pos.x) < F.GOAL_W && b.pos.y > F.GOAL_LO && b.pos.y < F.GOAL_HI && (o.z - back) * s >= 0 && (b.pos.z - back) * s < 0) { b.pos.z = back; b.vel.z *= -0.4; }
  }
  catches() {
    const b = this.ball; let best = null, bd = 1e9;
    for (const p of this.players) {
      if (!p.active || p.stun > 0 || p.over > 0 || p.noCatch > 0) continue;
      const mine = b.pass && b.pass.to === p, opp = b.last && b.last.team !== p.team;
      let r = p.slot === KEEPER ? 2.3 : mine ? 2.7 : 1.75;
      if (b.shot && p.slot !== KEEPER) r = 1.15;
      if (p.reach > 0) r += p.slot === KEEPER ? 0.6 : 1.5;
      if (opp && b.freeT < 0.16) continue;   // temps de réaction minimal
      const d = dist(p.pos, b.pos);
      if (d < r && d - (mine ? 0.5 : 0) < bd) { bd = d; best = p; }
    }
    if (!best) return;
    if (b.shot && best.team !== b.shot.team) {
      this.emit('save', { player: best, keeper: best.slot === KEEPER });
      if (best.slot !== KEEPER || this.rand() < 0.35) {   // repoussé : le ballon reste en jeu
        const out = attackDir(best.team);
        b.vel = V((b.pos.x - best.pos.x) * 5 + (this.rand() - 0.5) * 14, 5 + this.rand() * 5, out * (7 + this.rand() * 8)); b.shot = null; b.pass = null; b.last = best; best.noCatch = 0.5; best.stun = 0.25; return;
      }
    }
    this.give(best);
  }
  predict(t) { const b = this.ball; return b.owner ? V(b.pos.x + b.owner.vel.x * t, b.pos.y + b.owner.vel.y * t, b.pos.z + b.owner.vel.z * t) : V(b.pos.x + b.vel.x * t, Math.max(1, b.pos.y + b.vel.y * t - F.G * t * t / 2), b.pos.z + b.vel.z * t); }
  meet(p, speed = 20) {             // premier point de la trajectoire que le joueur peut atteindre
    for (let t = 0.1; t < 3; t += 0.1) { const q = this.predict(t); if (dist(q, p.pos) < speed * t + 1.2) return q; }
    return this.predict(1.2);
  }
  seen(delay) { const n = this.trail.length; if (!n) return this.ball.pos; const q = this.trail[Math.max(0, n - 1 - Math.round(delay * 60))]; return V(q[0], q[1], q[2]); }

  // ---------- Intelligence artificielle ----------
  assign() {
    const b = this.ball; this.chaser = [null, null]; this.marks = {};
    for (let t = 0; t < 2; t++) {
      const pool = this.team(t).filter((p) => p.active && p.slot !== KEEPER && p.stun <= 0 && !(this.race && p.slot === SCOUT));
      if (!b.owner || b.owner.team !== t) {
        const ref = b.owner ? b.owner.pos : this.predict(0.5);
        this.chaser[t] = [...pool].sort((x, y) => (dist(x.pos, ref) - (x.slot === INTER ? 6 : 0) - (x === this.lastChaser?.[t] ? 3 : 0)) - (dist(y.pos, ref) - (y.slot === INTER ? 6 : 0) - (y === this.lastChaser?.[t] ? 3 : 0)))[0] || null;
        const home = -attackDir(t) * F.GOAL_Z;
        const threats = this.team(1 - t).filter((o) => o.active && o !== b.owner && o.slot !== KEEPER).sort((x, y) => Math.abs(x.pos.z - home) - Math.abs(y.pos.z - home));
        const left = pool.filter((p) => p !== this.chaser[t]);
        for (const o of threats) { if (!left.length) break; left.sort((x, y) => dist(x.pos, o.pos) - dist(y.pos, o.pos)); this.marks[left.shift().id] = o; }
      }
    }
    this.lastChaser = [...this.chaser];
  }
  steer(p, q, thr = 1) {
    const dx = q.x - p.pos.x, dy = q.y - p.pos.y, dz = q.z - p.pos.z, h = Math.hypot(dx, dz), e = wrap(Math.atan2(-dx, -dz) - p.yaw);
    p.inp.turn = h < 1.5 ? 0 : clamp(-e * 2.4, -1, 1);
    p.inp.climb = clamp(Math.atan2(dy, Math.max(h, 5)) / 0.8, -1, 1);
    p.inp.throttle = clamp(Math.hypot(h, dy) / 9, 0.32, 1) * thr * (Math.abs(e) > 1.3 ? 0.55 : 1);
  }
  think(p, dt) {
    if (p.slot === KEEPER) return this.thinkKeeper(p, dt);
    const b = this.ball, dir = attackDir(p.team), c = b.owner;
    p.think -= dt; p.modeT -= dt;
    if (this.race && p.slot === SCOUT && c !== p) {           // la course se joue pendant le match
      const g = this.race.gates[this.race.next[p.team]]; this.steer(p, g.pos, p.team === 1 ? 0.95 : 0.97); p.inp.throttle = Math.max(p.inp.throttle, 0.62);
      if (dist(p.pos, g.pos) > 16 && Math.abs(p.inp.turn) < 0.4) this.sprint(p); return;
    }
    if (c === p) return this.thinkCarrier(p, dt);
    if (!c) {
      if (b.pass && b.pass.to === p) { this.receive(p); return; }
      if (b.pass && b.pass.team !== p.team && b.freeT > 0.2 && !b.rolls[p.id]) {    // coupe une passe qui s'approche
        const q = this.predict(0.22); if (dist(q, p.pos) < 5) { b.rolls[p.id] = 1; if (this.rand() < (p.slot === INTER ? 0.62 : 0.34) * (p.team && this.ease ? 0.6 : 1)) this.intercept(p); }
      }
      if (this.chaser[p.team] === p && (!b.pass || b.pass.team !== p.team)) { this.steer(p, this.meet(p), 1); if (!b.pass && dist(p.pos, b.pos) > 14) this.sprint(p); return; }
    }
    const attacking = c ? c.team === p.team : b.pass ? b.pass.team === p.team : false;
    if (attacking) return this.support(p, c || b.pass.to);
    return this.defend(p, c);
  }
  receive(p) {                      // garde sa ligne et règle sa vitesse sur le point de rendez-vous
    const b = this.ball, te = b.pass.eta - b.freeT;
    if (te < 0.05) { this.steer(p, this.meet(p), 1); return; }
    const q = this.predict(te), d = dist(q, p.pos), f = fwd(p);
    this.steer(p, q);
    if (d < 5 && f.x * (q.x - p.pos.x) + f.z * (q.z - p.pos.z) < d * 0.6) { p.inp.turn *= 0.25; p.inp.throttle = 0.3; }
    else p.inp.throttle = clamp(d / te / F.CRUISE, 0.3, 1.25);
  }
  support(p, c) {
    const dir = attackDir(p.team), w = this.corridor, side = Math.sign(c.pos.x) || 1; let q;
    if (p.slot < 2 && w && w.team === p.team) {               // l'attaquant s'engage dans le couloir de vent
      const at = this.windAt(p); q = at ? w.b : (p.pos.z - w.a.z) * dir < 8 ? w.a : V(w.b.x, w.b.y, w.b.z);
      this.steer(p, q); p.inp.throttle = Math.max(0.8, p.inp.throttle); return;
    }
    if (p.slot < 2) {
      if (p.modeT <= 0) { const r = this.rand(); p.mode = r < 0.5 ? 'second' : r < 0.75 ? 'dos' : 'retrait'; p.modeT = 2.6 + this.rand() * 2; p.alt = c.pos.y < 13 ? 17 + this.rand() * 4 : 7 + this.rand() * 4; }
      const lim = c.pos.z * dir + 34;
      const s = c.slot > 1 ? (p.slot ? -1 : 1) : -side;
      if (p.mode === 'second') q = V(s * 8, p.alt, dir * Math.min(F.GOAL_Z - 10, lim));
      else if (p.mode === 'dos') q = V(s * 11.5, clamp(p.alt + 5, 6, 26), dir * Math.min(F.GOAL_Z - 5, lim));
      else q = V(c.pos.x * 0.35 + s * 6, clamp(c.pos.y + 5, 6, 30), c.pos.z - dir * 11);
      this.steer(p, q);
      if (dist(p.pos, q) > 26 && this.rand() < 0.01) this.sprint(p);
      return;
    }
    if (p.slot === SCOUT) q = V(clamp(c.pos.x - side * 16, -32, 32), clamp(c.pos.y + (c.pos.y > 19 ? -5 : 5), 5, 32), dir * Math.min(c.pos.z * dir + 2, F.GOAL_Z - 16)); // appui court
    else q = V(c.pos.x * 0.45, 14, dir * Math.min(c.pos.z * dir - 22, 14));                                                    // couverture
    this.steer(p, q);
  }
  defend(p, c) {
    const dir = attackDir(p.team), home = -dir * F.GOAL_Z;
    if (c && this.chaser[p.team] === p) {
      const s = this.seen(0.26), d = dist(p.pos, c.pos);
      this.steer(p, V(s.x + c.vel.x * 0.42, s.y + c.vel.y * 0.3, s.z + c.vel.z * 0.42)); p.inp.throttle = Math.max(0.7, p.inp.throttle);
      if (d > 12 && d < 34 && this.rand() < 0.02) this.sprint(p);
      if (p.think <= 0) {
        p.think = 0.3; const f = fwd(p), dot = ((c.pos.x - p.pos.x) * f.x + (c.pos.y - p.pos.y) * f.y + (c.pos.z - p.pos.z) * f.z) / (d || 1);
        const hard = p.team === 1 ? (this.ease ? 0.17 : 0.27) : 0.27;
        if (c.slot !== KEEPER && p.slot === INTER && d < 8.5 && dot > 0.7 && p.chargeCd <= 0 && this.rand() < hard) this.intercept(p);
        else if (c.slot !== KEEPER && p.slot !== INTER && d < 2.9 && this.rand() < hard) this.intercept(p);
      }
      return;
    }
    const m = this.marks[p.id], ref = this.seen(0.3); let q;
    if (m) { q = V(m.pos.x * 0.72 + ref.x * 0.2, m.pos.y * 0.8 + ref.y * 0.2, m.pos.z * 0.7 + home * 0.16 + ref.z * 0.14); }
    else q = V(ref.x * 0.4, 13, (ref.z + home) / 2);
    this.steer(p, q);
  }
  shotOption(p) {
    const dir = attackDir(p.team), gz = dir * F.GOAL_Z, k = this.players[(1 - p.team) * 5 + KEEPER], d = Math.hypot(p.pos.x, p.pos.y - 12, p.pos.z - gz);
    if ((gz - p.pos.z) * dir < 3.5) return { p: 0, d };
    const angle = Math.abs(gz - p.pos.z) / (Math.hypot(p.pos.x, p.pos.z - gz) || 1); let best = null, bo = -1;
    for (const x of [-4.6, 0, 4.6]) for (const y of [6, 12, 18]) {
      const o = Math.hypot(p.pos.x + (x - p.pos.x) * (1 - 3 / d) - k.pos.x, (p.pos.y + (y - p.pos.y) * (1 - 3 / d)) - k.pos.y) + this.rand() * 1.6;
      if (o > bo) { bo = o; best = V(x, y, gz); }
    }
    return { p: clamp((bo - 3.4) / 5.5, 0, 1) * clamp(1.45 - d / 32, 0, 1) * clamp(angle * 1.6, 0, 1), target: best, d };
  }
  thinkCarrier(p, dt) {
    const dir = attackDir(p.team), gz = dir * F.GOAL_Z; p.hold += dt;
    if (p.hold < 0.05) { p.side = Math.sign(p.pos.x) || p.side; p.plan = this.rand() < 0.5 ? 8 : 18; }
    const left = (gz - p.pos.z) * dir;
    let q = left > 34 ? V(p.side * 19, 20, p.pos.z + dir * 20) : V(p.side * 8, p.plan || 9, gz - dir * 11), near = null, nd = 1e9;
    for (const o of this.players) if (o.active && o.team !== p.team && o.slot !== KEEPER) {
      const d = dist(o.pos, p.pos); if (d < nd) { nd = d; near = o; }
    }
    if (near && nd < 11 && (near.pos.z - p.pos.z) * dir > -3) {      // esquive par le côté et l'altitude
      q = V(q.x + Math.sign(p.pos.x - near.pos.x || 1) * 9, p.pos.y + (p.pos.y >= near.pos.y ? 6 : -6), q.z); if (nd < 9 && this.rand() < 0.03) this.sprint(p);
    }
    this.steer(p, q); p.inp.throttle = Math.max(0.75, p.inp.throttle);
    if (p.think > 0) return; p.think = 0.42 + this.rand() * 0.2 + (p.team && this.ease ? 0.5 : 0);
    if (this.race && p.slot === SCOUT) { const m = this.bestMate(p, true); if (m) { this.pass(p, m.mate); return; } }
    const s = this.shotOption(p);
    const m = this.bestMate(p, nd < 6 || p.hold > 4);
    if (s.p > 0.34 || (s.d < 17 && s.p > 0.1)) { if (!(m && m.shot > s.p + 0.22 && m.clear > 3)) { this.shoot(p, s.target, { error: p.team && this.ease ? 4.2 : 1.15 }); return; } }
    if (m && (m.score > 0.62 || ((nd < 6.5 || p.hold > 4.5 || left < 9) && m.clear > 1.8))) this.pass(p, m.mate);
  }
  bestMate(p, need) {
    const dir = attackDir(p.team); let best = null;
    for (const m of this.team(p.team)) {
      if (m === p || !m.active || m.slot === KEEPER || (this.race && m.slot === SCOUT)) continue;
      const d = dist(m.pos, p.pos); if (d < 6 || d > 62) continue;
      const clear = this.lineClear(p.pos, m.pos, p.team), prog = (m.pos.z - p.pos.z) * dir, sh = this.shotOption(m).p;
      const score = clamp(clear / 7, 0, 1) * 0.45 + clamp(prog / 40, -0.4, 0.5) + sh * 0.5 - d * 0.003 + (need ? 0.1 : 0) + (this.rand() - 0.5) * 0.12;
      if (!best || score > best.score) best = { mate: m, score, clear, shot: sh };
    }
    return best;
  }
  thinkKeeper(p, dt) {
    const b = this.ball, dir = attackDir(p.team), home = -dir * F.GOAL_Z; p.think -= dt;
    if (b.owner === p) {
      p.hold += dt; p.goalPos = V(p.pos.x * 0.98, 12, home + dir * 4); p.keepMax = 6;
      if (p.think <= 0) {
        const t = this.keeperTargets(p), m = this.rand() < 0.68 ? t.short : t.long; if (!m) return;
        if (this.lineClear(p.pos, m.pos, p.team) > 2 || p.hold > 3) this.pass(p, m); else p.think = 0.3;
      }
      return;
    }
    if (b.shot && b.shot.team !== p.team && b.shot.t > (p.team && this.ease ? 0.2 : 0.13)) {  // réflexe, après un léger temps de réaction
      const plane = home + dir * 1.6, t = (plane - b.pos.z) / (b.vel.z || 1e-6);
      if (t > 0 && t < 3) { const q = this.predict(t); p.goalPos = V(clamp(q.x, -7, 7), clamp(q.y, 4, 20.5), plane); p.keepMax = p.team && this.ease ? 15.5 : 19; return; }
    }
    if (b.shot && b.shot.team !== p.team) return;
    const s = this.seen(0.3), far = Math.abs(s.z - home);
    if (!b.owner && b.pass && b.pass.team !== p.team && b.freeT > 0.3) {     // sortie sur une passe trop proche
      const q = this.meet(p, 11); if (Math.abs(q.z - home) < 9 && Math.abs(q.x) < 10 && dist(q, b.pass.to.pos) > 5.5) { p.goalPos = q; p.keepMax = 11.5; return; }
    }
    if (!b.owner && !b.pass && !b.shot && dist(b.pos, p.pos) < 11 && Math.abs(b.pos.z - home) < 12) { p.goalPos = this.meet(p, 11); p.keepMax = 11.5; return; }
    // suit l'angle du porteur : sur la droite ballon-centre du but, plus avancé quand le tir se rapproche
    const out = clamp(6 - far * 0.045, 2.2, 5.5), k = clamp(out / Math.max(far, 4), 0, 1), cy = 12;
    // il lit le piqué du porteur et descend avec lui : c'est ce qui libère le haut du second poteau
    if (b.owner && far < 45) { const L = 0.75; s.x += b.owner.vel.x * L * 0.6; s.y = clamp(s.y + b.owner.vel.y * L, 3, 30); }
    p.goalPos = V(clamp(s.x * k * 1.6 + clamp(s.x, -5, 5) * 0.42, -5.4, 5.4), clamp(cy + (s.y - cy) * (far < 32 ? 0.72 : 0.3), 5.5, 18.8), home + dir * out); p.keepMax = far < 36 ? 11.5 : 8;
  }
}
