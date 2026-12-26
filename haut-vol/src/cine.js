// Cinématiques : un magnétoscope qui garde les dernières secondes de jeu, et un réalisateur qui enchaîne les plans.
// Le moteur de match est figé pendant les plans qui ne sont pas « live » : les règles et le chronomètre n'en savent rien.
const K = ['yaw', 'pitch', 'roll', 'turn', 'speed', 'stun', 'sprintT', 'inWind', 'charge', 'reach', 'catchFx'], W = 3 + K.length, N = 330, SZ = 10 * W + 4;
const V = () => ({ x: 0, y: 0, z: 0 });

// faux match, lisible par les voltigeurs et le ballon comme le vrai
export function puppet() {
  return { players: Array.from({ length: 10 }, (_, id) => ({ id, team: id < 5 ? 0 : 1, slot: id % 5, active: true, pos: V(), prev: V(), yaw: 0, pitch: 0, roll: 0, pyaw: 0, ppitch: 0, proll: 0, turn: 0, speed: 16, stun: 0, sprintT: 0, inWind: 0, charge: 0, reach: 0, catchFx: 0 })), ball: { pos: V(), prev: V(), owner: null, dead: false }, race: null, corridor: null };
}
export function pose(p, x, y, z, yaw, pitch = 0, roll = 0, o = {}) { p.active = true; p.pos.x = p.prev.x = x; p.pos.y = p.prev.y = y; p.pos.z = p.prev.z = z; p.yaw = p.pyaw = yaw; p.pitch = p.ppitch = pitch; p.roll = p.proll = roll; p.turn = 0; p.stun = p.sprintT = p.inWind = p.charge = p.reach = p.catchFx = 0; Object.assign(p, o); }

export class Tape {
  constructor() { this.d = new Float32Array(N * SZ); this.view = puppet(); this.clear(); }
  clear() { this.n = 0; this.goal = -1; }
  rec(sim) {
    const d = this.d; let o = (this.n++ % N) * SZ; for (const p of sim.players) { d[o] = p.pos.x; d[o + 1] = p.pos.y; d[o + 2] = p.pos.z; for (let i = 0; i < K.length; i++) d[o + 3 + i] = p[K[i]]; o += W; this.view.players[p.id].active = p.active; }
    const b = sim.ball; d[o] = b.pos.x; d[o + 1] = b.pos.y; d[o + 2] = b.pos.z; d[o + 3] = b.owner ? b.owner.id : -1;
  }
  mark() { this.goal = this.n - 1; }
  // s = secondes par rapport au but ; renvoie la fraction entre deux images enregistrées
  seek(s) {
    const lo = Math.max(0, this.n - N), f = Math.min(this.n - 2, Math.max(lo, this.goal + s * 60)), i = Math.max(0, Math.floor(f)), d = this.d, v = this.view; let a = (i % N) * SZ, b = ((i + 1) % N) * SZ;
    for (const p of v.players) { p.prev.x = d[a]; p.prev.y = d[a + 1]; p.prev.z = d[a + 2]; p.pos.x = d[b]; p.pos.y = d[b + 1]; p.pos.z = d[b + 2]; p.pyaw = d[a + 3]; p.ppitch = d[a + 4]; p.proll = d[a + 5]; for (let k = 0; k < K.length; k++) p[K[k]] = d[b + 3 + k]; a += W; b += W; }
    const q = v.ball; q.prev.x = d[a]; q.prev.y = d[a + 1]; q.prev.z = d[a + 2]; q.pos.x = d[b]; q.pos.y = d[b + 1]; q.pos.z = d[b + 2]; q.owner = d[b + 3] < 0 ? null : v.players[d[b + 3]]; return f - i;
  }
  span() { return Math.min(this.goal, N - 90) / 60; }     // secondes disponibles avant le but
}

// un plan : { d durée, live, tape:[début, fin], pose(t), cam(u, t) → focale, in(), out(), clear }
export class Director {
  constructor(tape) { this.tape = tape; this.list = null; this.i = 0; this.t = 0; this.k = 0; this.rate = 1; this.view = null; this.age = 0; }
  get on() { return !!this.list; }
  get shot() { return this.list?.[this.i]; }
  play(list, end, o = {}) { this.stop(false); this.list = list; this.end = end; this.i = -1; this.age = 0; this.opt = o; this.next(); }
  next() { this.shot?.out?.(); this.i++; this.t = 0; if (this.i >= this.list.length) { this.stop(true); return; } this.set(0); this.shot.in?.(); }
  stop(call = true) { if (!this.list) return; const e = this.end; this.list = null; this.view = null; this.rate = 1; this.end = null; if (call) e?.(); }
  skip() { if (!this.list) return; this.shot?.out?.(); const f = this.opt.skip; this.stop(!f); f?.(); }
  set() { const s = this.shot; this.rate = 1; this.view = null; if (s.tape) { const [a, b] = s.tape, u = Math.min(1, this.t / s.d); this.k = this.tape.seek(a + (b - a) * u); this.view = this.tape.view; this.rate = (b - a) / s.d; } else if (s.pose) { this.view = s.pose(this.t); this.k = 1; } }
  tick(dt) { if (!this.list) return; this.t += dt; this.age += dt; if (this.t >= this.shot.d) this.next(); else this.set(); }
}
