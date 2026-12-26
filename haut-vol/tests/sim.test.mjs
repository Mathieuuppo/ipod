import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, F, V, KEEPER, INTER, SCOUT, dist } from '../src/sim.js';

const DT = 1 / 60;
const run = (s, seconds, each) => { for (let i = 0; i < seconds * 60; i++) { s.step(DT); if (each && each(i) === false) return; } };
const away = (s, keep) => s.players.forEach((p) => { if (!keep.includes(p.id)) p.active = false; });

test('une passe en altitude arrive, passe au-dessus d’un défenseur, ou se fait couper', () => {
  const setup = () => {
    const s = new Sim({ seed: 4 }); s.drain(); away(s, [0, 1, 5]);
    s.players[0].pos = V(0, 24, 30); s.players[1].pos = V(0, 24, -5); s.players[1].speed = 5;
    s.give(s.players[0], true); return s;
  };
  let s = setup(); s.players[5].pos = V(30, 5, 60); assert.ok(s.userPass());
  let ev = []; run(s, 2.5, () => { ev.push(...s.drain()); });
  assert.ok(ev.some((e) => e.type === 'catch' && e.completed), 'la passe libre est reçue');
  assert.equal(s.control, 1, 'le contrôle passe au receveur');

  s = setup(); const d = s.players[5]; d.pos = V(0, 24.8, 12); d.speed = 5; let cut = false, high = 0;
  s.pass(s.players[0], s.players[1], { lob: false, error: 0 }); s.drain();
  run(s, 1.5, () => { if (!s.ball.owner && dist(d.pos, s.ball.pos) < 6) s.intercept(d); high = Math.max(high, s.ball.pos.y); for (const e of s.drain()) if (e.type === 'catch' && e.intercepted && e.player === d) cut = true; return !cut; });
  assert.ok(cut, 'le défenseur coupe la passe'); assert.ok(high > 20, 'en altitude');
});

test('un but ne compte qu’une seule fois', () => {
  const s = new Sim({ seed: 2 }); s.drain(); away(s, [0]);
  s.players[0].pos = V(0, 12, -F.GOAL_Z + 22); s.give(s.players[0], true);
  s.shoot(s.players[0], V(3, 15, -F.GOAL_Z), { error: 0 });
  let goals = 0; run(s, 3, () => { goals += s.drain().filter((e) => e.type === 'goal').length; });
  assert.equal(goals, 1); assert.deepEqual(s.score, [1, 0]);
  s.goal(0); s.goal(0); assert.deepEqual(s.score, [1, 0], 'appels répétés sans effet');
});

test('le ballon doit franchir entièrement la ligne, entre les montants', () => {
  const s = new Sim({ seed: 2 }); away(s, []);
  const b = s.ball; b.owner = null;
  b.pos = V(0, 12, -F.GOAL_Z + 0.3); b.vel = V(0, 0, -10); s.stepBall(DT); s.stepBall(DT); s.stepBall(DT);
  assert.ok(b.pos.z < -F.GOAL_Z + 0 && b.pos.z > -F.GOAL_Z - F.BALL_R); assert.deepEqual(s.score, [0, 0], 'à cheval sur la ligne : rien');
  for (let i = 0; i < 6; i++) s.stepBall(DT); assert.deepEqual(s.score, [1, 0]);
  const t = new Sim({ seed: 2 }); away(t, []); t.ball.pos = V(8, 12, -F.GOAL_Z + 2); t.ball.vel = V(0, 0, -20); for (let i = 0; i < 40; i++) t.stepBall(DT); assert.deepEqual(t.score, [0, 0], 'à côté du cadre');
  t.ball.pos = V(0, 12, -F.GOAL_Z - 6); t.ball.vel = V(0, 2, 20); for (let i = 0; i < 40; i++) t.stepBall(DT); assert.deepEqual(t.score, [0, 0], 'par derrière');
});

test('après un but, le gardien battu relance (courte ou longue)', () => {
  const s = new Sim({ seed: 9 }); s.goal(1); run(s, 3.5);
  assert.equal(s.ball.owner, s.players[KEEPER]); assert.equal(s.control, KEEPER);
  const t = s.keeperTargets(); assert.notEqual(t.short, t.long);
  assert.ok(s.userLong()); assert.ok(s.ball.vel.z < -15);
});

test('le match continue pendant la course des éclaireurs', () => {
  for (const mine of [true, false]) {
    const s = new Sim({ seed: 5 }); s.startRace(); const clock = s.clock; let moved = 0, touches = 0, prev = { ...s.ball.pos };
    if (mine) { s.userScout(); assert.equal(s.control, SCOUT); }
    run(s, 8, () => { moved += dist(prev, s.ball.pos); prev = { ...s.ball.pos }; touches += s.drain().filter((e) => ['catch', 'pass', 'shot'].includes(e.type)).length; if (mine && s.race) assert.equal(s.control, SCOUT); });
    assert.ok(s.clock < clock - 4); assert.ok(moved > 60, 'le ballon vit'); assert.ok(touches >= 2, 'on se passe le ballon');
    if (mine) { s.userScout(); assert.notEqual(s.control, SCOUT); }
  }
});

test('la course ouvre un couloir de vent de dix secondes qui accélère les partenaires', () => {
  const s = new Sim({ seed: 5, human: false }); s.startRace(); let team = null;
  run(s, 30, () => { for (const e of s.drain()) if (e.type === 'corridor') team = e.team; return team === null; });
  assert.notEqual(team, null); const c = s.corridor; assert.ok(Math.abs(c.t - 10) < 0.1);
  const p = s.players[team * 5]; p.pos = { ...c.a }; p.yaw = Math.atan2(-(c.b.x - c.a.x), -(c.b.z - c.a.z)); p.speed = 15;
  for (let i = 0; i < 50; i++) { p.inp = { turn: 0, climb: -0.2, throttle: 1 }; s.fly(p, DT, true); }
  assert.ok(p.speed > 27, `vitesse ${p.speed}`); let n = 0; while (s.corridor === c && n < 700) { if (s.phase === "play") n++; s.step(DT); } assert.ok(n < 640);
});

test('piqué puis cabré : la vitesse devient de l’altitude', () => {
  const fly = (dive) => {
    const s = new Sim({ seed: 1 }); away(s, []); const p = s.players[0]; p.pos = V(20, 38, 70); p.speed = 16;
    const seg = (climb, t) => { for (let i = 0; i < t * 60; i++) { p.inp = { turn: 0, climb, throttle: 1 }; s.fly(p, DT, true); } };
    if (dive) seg(-1, 1.4); const v = p.speed, y = p.pos.y; seg(1, 1); return [v, p.pos.y - y];
  };
  const [v, up] = fly(true), [v0, up0] = fly(false); assert.ok(v > v0 + 7); assert.ok(up > up0 + 3, `${up} contre ${up0}`);
});

test('une charge manquée emporte l’intercepteur ; une charge réussie libère le ballon', () => {
  for (const hit of [true, false]) {
    const s = new Sim({ seed: 3 }); away(s, [INTER, 5]); const p = s.players[INTER], c = s.players[5]; s.control = INTER;
    c.pos = V(0, 15, 0); c.vel = V(0, 0, 12); p.pos = V(0, 15, 7); p.yaw = 0; s.give(c, true); s.drain(); assert.ok(s.userIntercept());
    if (!hit) c.pos.y = 26; let ev = []; run(s, 0.6, () => { ev.push(...s.drain().map((e) => e.type)); });
    assert.equal(ev.includes('knock'), hit); assert.equal(ev.includes('missed'), !hit); if (!hit) assert.ok(p.over > 0.5);
  }
});

test('durée de quatre minutes, but décisif en cas d’égalité', () => {
  const s = new Sim({ seed: 3 }); away(s, []); s.clock = 0.5; run(s, 1); assert.ok(s.golden); assert.equal(s.phase, 'play');
  s.goal(1); run(s, 4); assert.equal(s.phase, 'end'); assert.equal(s.winner, 1); assert.equal(F.MATCH, 240);
});

test('« Revanche » remet le score, le chronomètre et les courses à zéro', () => {
  const s = new Sim({ seed: 8 }); s.score = [3, 2]; s.clock = 0.01; s.racesDone = 2; run(s, 0.1); assert.equal(s.phase, 'end');
  s.startMatch(); assert.deepEqual([s.score, s.clock, s.phase, s.racesDone, s.golden, s.elapsed], [[0, 0], 240, 'play', 0, false, 0]);
  run(s, 3); assert.ok(s.clock < 237.1); assert.ok(s.players.every((p) => p.active));
});

test('des matchs complets se terminent toujours, sans ballon bloqué', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = new Sim({ seed, human: false }); let free = 0, i = 0;
    while (s.phase !== 'end' && i++ < 60 * 600) { s.step(DT); s.drain(); if (!s.ball.owner && s.phase === 'play') free = Math.max(free, s.ball.freeT); }
    assert.equal(s.phase, 'end'); assert.ok(free < 25, `ballon libre ${free}s`); assert.equal(s.racesDone, 2);
    assert.ok(s.players.every((p) => Number.isFinite(p.pos.x + p.pos.y + p.pos.z)));
  }
});

test('l’action type : attirer le gardien en bas, servir le second poteau plus haut, finir de première intention', () => {
  let combo = 0, solo = 0, first = 0; const N = 40;
  for (let seed = 1; seed <= N; seed++) for (const pass of [true, false]) {
    const s = new Sim({ seed }); away(s, [0, 1, 5 + KEEPER]); const a = s.players[0], m = s.players[1]; s.drain();
    a.pos = V(13, 22, -36); a.yaw = 0.12; a.speed = 17; m.pos = V(-10, 21, -42); m.yaw = -0.1; m.speed = 12; s.players[5 + KEEPER].pos = V(1, 13, -68); s.give(a, true);
    let done = false, goal = false; s.input = { turn: 0, climb: -0.75 };
    run(s, 4.5, () => {
      if (!done && a.pos.z < -49) { done = true; s.input = { turn: 0, climb: 0 }; if (pass) { assert.ok(s.passTarget()); s.userPass(); s.userShoot(V(-4, 16.5, -F.GOAL_Z)); } else s.userShoot(V(3.5, 8, -F.GOAL_Z)); }
      for (const e of s.drain()) { if (e.type === 'goal' && e.team === 0) goal = true; if (e.type === 'shot' && e.player === m) first++; } return !goal; });
    if (goal) pass ? combo++ : solo++;
  }
  assert.ok(first >= N * 0.8, `reprises ${first}/${N}`); assert.ok(combo >= N * 0.6, `but après passe ${combo}/${N}`); console.log(`second poteau ${combo}/${N}, en solo ${solo}/${N}, reprises ${first}`); assert.ok(combo > solo + N * 0.15, `la passe doit payer : ${combo} contre ${solo} en solo`);
});
