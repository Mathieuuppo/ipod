// Test dans un vrai navigateur, avec plusieurs doigts simulés. Nécessite Playwright : node tests/tactile.cjs [groupe]
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path = require('path'), assert = require('assert');
const only = process.argv[2], port = 8100 + (process.pid % 800), shots = process.env.CAPTURES;
(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.mjs')], { env: { ...process.env, PORT: port }, stdio: 'ignore' }); let browser, failed = 0;
  try {
    await new Promise((r) => setTimeout(r, 500));
    browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const open = async (w, h, trained = true) => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), page = await ctx.newPage(); page.errs = []; page.on('pageerror', (e) => page.errs.push(e.message));
      await page.route(/fonts\.googleapis/, (r) => r.abort()); await page.addInitScript((t) => { Element.prototype.requestFullscreen = undefined; localStorage.setItem('hautvol.qm', '0'); if (t) localStorage.setItem('hautvol.trained', '1'); }, trained);
      await page.goto(`http://localhost:${port}/`); if (w > h) await page.waitForFunction(() => window.HV_READY, null, { timeout: 50000 });
      page.cdp = await ctx.newCDPSession(page); page.touch = (type, pts) => page.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
      // le rendu logiciel est lent : on pilote l'horloge à la main, les événements tactiles restent réels
      page.manual = () => page.evaluate(() => { window.requestAnimationFrame = () => 0; HV.fixed = true; HV.post.render = () => {}; }); page.cut = () => page.evaluate(() => HV.cut()); page.ticks = (n) => page.evaluate((k) => { for (let i = 0; i < k; i++) HV.tick(1 / 60); }, n);
      page.mid = async (id) => { const b = await page.locator('#' + id).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }; page.shot = async (n) => { if (shots) await page.screenshot({ path: path.join(shots, n + '.png') }); }; return page;
    };
    const cases = {
      async pouces() {
        const p = await open(844, 390); await p.tap('#play'); await p.waitForFunction(() => HV.mode === 'intro'); await p.manual(); await p.ticks(40); await p.touchscreen.tap(400, 250); assert.equal(await p.evaluate(() => HV.mode), 'match', 'un appui passe l’introduction'); await p.cut();
        await p.evaluate(() => { const s = HV.sim; s.players[0].pos = { x: 4, y: 14, z: 5 }; s.players[0].yaw = 0; for (const o of s.players) if (o.team && o.slot !== 2) o.active = false; s.give(s.players[0], true); }); await p.ticks(2);
        const [bx, by] = await p.mid('b'), [cx, cy] = await p.mid('c'); await p.touch('touchStart', [[1, 150, 260]]); await p.touch('touchMove', [[1, 185, 225]]); await p.ticks(10);
        const a = await p.evaluate(() => ({ yaw: HV.sim.me.yaw, y: HV.sim.me.pos.y, x: HV.input.x, up: HV.input.y })); assert.ok(a.x > 0.3 && a.up > 0.3, 'la manette répond');
        await p.touch('touchStart', [[1, 185, 225], [2, bx, by]]); await p.ticks(2); const aim0 = await p.evaluate(() => HV.aim && [HV.aim.x, HV.aim.y]); assert.ok(aim0, 'le viseur apparaît');
        await p.touch('touchMove', [[1, 185, 225], [2, bx - 45, by - 25]]); await p.ticks(12); await p.shot('viser'); const b = await p.evaluate(() => ({ yaw: HV.sim.me.yaw, y: HV.sim.me.pos.y, x: HV.input.x, aim: [HV.aim.x, HV.aim.y], held: HV.sim.ball.owner === HV.sim.me }));
        assert.ok(b.held); assert.ok(b.yaw < a.yaw - 0.05, 'le virage continue pendant la visée'); assert.ok(b.y > a.y + 0.3, 'la montée aussi'); assert.ok(b.aim[0] < aim0[0] - 2 && b.aim[1] > aim0[1] + 1, 'le viseur suit le pouce');
        await p.touch('touchStart', [[1, 185, 225], [2, bx - 45, by - 25], [3, cx, cy]]); await p.ticks(1); assert.ok(await p.evaluate(() => HV.sim.me.sprintT > 0), 'troisième doigt : sprint');
        await p.touch('touchEnd', [[2, bx - 45, by - 25]]); await p.ticks(1); const c = await p.evaluate(() => ({ shot: !!HV.sim.ball.shot, vz: HV.sim.ball.vel.z, x: HV.input.x })); assert.ok(c.shot && c.vz < -20, 'le tir part au relâchement'); assert.ok(c.x > 0.3, 'le pouce gauche garde la main'); await p.touch('touchEnd', []); assert.equal(await p.evaluate(() => HV.input.x), 0); assert.deepEqual(p.errs, []);
      },
      async rotation() {
        const p = await open(844, 390); await p.tap('#play'); await p.waitForFunction(() => HV.mode === 'intro'); await p.evaluate(() => { HV.startMatch(); HV.cut(); }); await p.waitForTimeout(300);
        await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500); assert.ok(await p.locator('#turn').isVisible(), 'invitation à tourner'); await p.shot('portrait'); assert.ok(await p.evaluate(() => HV.paused), 'pause'); const t = await p.evaluate(() => HV.sim.clock); await p.waitForTimeout(700); assert.equal(await p.evaluate(() => HV.sim.clock), t, 'chronomètre arrêté');
        await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(500); assert.ok(!(await p.locator('#turn').isVisible())); assert.ok(await p.evaluate(() => HV.paused), 'reprise volontaire'); await p.shot('pause'); await p.tap('#resume'); await p.waitForFunction((v) => HV.sim.clock < v, t, { timeout: 8000 });
        // écran verrouillé en portrait : le jeu pivote et les doigts suivent
        await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); await p.tap('#force'); await p.waitForTimeout(300); await p.tap('#resume'); await p.manual(); await p.touch('touchStart', [[1, 150, 150]]); await p.touch('touchMove', [[1, 150, 200]]); const s = await p.evaluate(() => [HV.input.x, HV.input.y]); await p.touch('touchEnd', []); await p.shot('pivote'); assert.ok(s[0] > 0.6 && Math.abs(s[1]) < 0.1, 'vers le bas de l’écran = vers la droite du jeu ' + s); assert.deepEqual(p.errs, []);
      },
      async course() {
        const p = await open(844, 390); await p.evaluate(() => { HV.startMatch(); HV.cut(); }); await p.manual(); await p.evaluate(() => { HV.sim.startRace(); }); await p.ticks(3); const gel = await p.evaluate(() => HV.sim.clock); await p.ticks(30); assert.equal(await p.evaluate(() => HV.sim.clock), gel, 'le match attend la fin de la cinématique'); await p.cut(); await p.ticks(3); await p.waitForTimeout(350); assert.ok(await p.evaluate(() => document.getElementById('scout').classList.contains('lit')), 'portrait illuminé'); const t = await p.evaluate(() => HV.sim.clock);
        await p.tap('#scout'); assert.equal(await p.evaluate(() => HV.sim.control), 4); await p.ticks(90); await p.shot('course'); assert.ok(await p.evaluate((v) => HV.sim.clock < v - 1, t), 'le match continue'); await p.tap('#scout'); assert.notEqual(await p.evaluate(() => HV.sim.control), 4);
        // fin de match puis revanche
        await p.evaluate(() => { const s = HV.sim; s.race = null; s.phase = 'play'; s.score = [3, 1]; s.clock = 0.02; }); await p.ticks(100); assert.ok(await p.evaluate(() => HV.dir.on), 'cinématique de victoire'); await p.cut(); assert.ok(await p.locator('#end').isVisible()); await p.shot('fin'); assert.equal(await p.textContent('#endT'), 'Victoire'); await p.tap('#again'); await p.ticks(2); await p.cut(); await p.ticks(1);
        const r = await p.evaluate(() => ({ s: HV.sim.score, c: HV.sim.clock, m: HV.mode, r: HV.sim.racesDone, t: document.getElementById('clock').textContent, a: document.getElementById('s0').textContent })); assert.deepEqual(r.s, [0, 0]); assert.ok(r.c > 239.9 && r.m === 'match' && r.r === 0 && r.t === '4:00' && r.a === '0'); await p.ticks(60); assert.ok(await p.evaluate(() => HV.sim.clock < 239.2)); assert.deepEqual(p.errs, []);
      },
      async match() {            // un match entier jusqu'au résultat, interface comprise, puis revanche
        const p = await open(844, 390); await p.evaluate(() => HV.startMatch()); await p.manual(); let m = 'match', n = 0; const seen = new Set();
        while (m === 'match' && n++ < 45) { const r = await p.evaluate(() => { for (let i = 0; i < 600 && HV.mode === 'match'; i++) { if (i % 90 === 0) { HV.input.x = Math.sin(HV.sim.elapsed); HV.input.y = Math.cos(HV.sim.elapsed * 0.7) * 0.5; HV.input.cb.a(); } if (i % 240 === 0) HV.input.cb.c(); HV.tick(1 / 60); } return [HV.mode, HV.sim.clock, HV.sim.racesDone, HV.sim.score.join('-')]; }); m = r[0]; seen.add(r[2]); if (m !== 'match') console.log('     score final', r[3]); }
        assert.equal(m, 'end'); assert.ok(seen.has(2), 'deux courses'); await p.tap('#again'); assert.equal(await p.evaluate(() => HV.sim.score.join()), '0,0'); assert.deepEqual(p.errs, []);
      },
      async entrainement() {
        const p = await open(844, 390, false); await p.tap('#play'); assert.equal(await p.evaluate(() => HV.mode), 'train', 'proposé au premier lancement'); await p.manual(); await p.ticks(2);
        for (const [x, y] of [[200, 210], [100, 310], [200, 210], [100, 310]]) { await p.touch('touchStart', [[1, 150, 260]]); await p.touch('touchMove', [[1, x, y]]); await p.ticks(26); await p.touch('touchEnd', []); } assert.match(await p.textContent('#coach'), /^Passe/); await p.shot('entrainement');
        await p.tap('#a'); await p.ticks(110); assert.match(await p.textContent('#coach'), /^Tire/); assert.equal(await p.evaluate(() => HV.sim.control), 1, 'je contrôle le receveur'); await p.tap('#skip'); assert.equal(await p.evaluate(() => HV.mode), 'intro'); await p.tap('#skip'); assert.equal(await p.evaluate(() => HV.mode), 'match'); assert.deepEqual(p.errs, []);
      },
      async cinematiques() {     // un vrai but : plans enchaînés, chronomètre gelé, reprise par la relance
        const p = await open(844, 390); await p.evaluate(() => HV.startMatch()); await p.manual(); await p.ticks(60); assert.equal(await p.evaluate(() => HV.sim.elapsed), 0, 'décompte avant l’envol'); await p.ticks(90); assert.ok(await p.evaluate(() => !HV.dir.on && HV.sim.elapsed > 0), 'le match part après trois');
        const but = () => p.evaluate(() => { const s = HV.sim, m = s.players[0]; for (const o of s.players) if (o.team) o.active = false; m.pos = { x: 9, y: 14, z: -6 }; m.yaw = 0.15; s.scoutMode = false; s.control = 0; s.give(m, true); for (let i = 0; i < 75; i++) HV.tick(1 / 60); s.userShoot({ x: 2, y: 12, z: -72 }); let n = 0; while (s.phase !== 'goal' && n++ < 200) HV.tick(1 / 60); for (const o of s.players) o.active = true; return [s.phase, HV.dir.on, HV.dir.list?.length]; });
        const g = await but(); assert.equal(g[0], 'goal'); assert.ok(g[1] && g[2] >= 4, 'plusieurs plans'); const c = await p.evaluate(() => HV.sim.clock); let ral = 0, n = 0; while (await p.evaluate(() => HV.dir.on) && n++ < 80) { await p.ticks(12); if (await p.evaluate(() => !!HV.dir.view)) ral++; } assert.ok(ral > 8, 'ralentis joués'); assert.ok(n < 75, 'la séquence se termine');
        assert.ok(await p.evaluate((t) => Math.abs(HV.sim.clock - t) < 0.3 && HV.sim.phase === 'play' && HV.sim.ball.owner.id === 7, c), 'relance du gardien battu, sans temps perdu'); assert.ok(await p.evaluate(() => !document.getElementById('stage').classList.contains('cine')));
        await p.ticks(30); await but(); await p.ticks(80); await p.touchscreen.tap(420, 200); await p.ticks(3); assert.ok(await p.evaluate(() => !HV.dir.on && HV.sim.phase === 'play' && HV.sim.score[0] === 2), 'un appui passe la séquence'); assert.equal(await p.evaluate(() => HV.stats.goals.length), 2); assert.deepEqual(p.errs, []);
      },
      async stades() {           // aller dans l'Arène Céleste, y jouer, puis revenir pour l'entraînement
        const p = await open(844, 390); const ready = (i) => p.waitForFunction((k) => window.HV_READY && HV.arena === k, i, { timeout: 80000 }); await p.tap('#places button[data-a="1"]'); await ready(1); await p.shot('celeste'); await p.waitForTimeout(900); await p.tap('#play'); assert.equal(await p.evaluate(() => HV.mode), 'intro'); await p.evaluate(() => { HV.cut(); HV.cut(); }); await p.waitForFunction(() => HV.sim.elapsed > 0.2, null, { timeout: 20000 }); assert.equal(await p.evaluate(() => HV.renderer.getContext().getError()), 0);
        await p.tap('#pause'); await p.tap('#quit'); await p.waitForTimeout(200); await p.tap('#train'); await p.waitForFunction(() => window.HV_READY && HV.arena === 0 && HV.mode === 'train', null, { timeout: 80000 }); assert.ok(await p.locator('#coach').isVisible()); assert.deepEqual(p.errs, []);
      },
      async niveaux() {          // choix automatique de la qualité et résolution dynamique, avec des cadences simulées
        const p = await open(667, 375); await p.shot('menu'); const fits = await p.evaluate(() => { const r = document.getElementById('top').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }); assert.ok(fits, 'réglages dans l’écran'); assert.equal(await p.evaluate(() => HV.auto), false, 'choix du joueur gardé'); await p.tap('#qual button[data-q="-1"]'); assert.equal(await p.evaluate(() => HV.auto), true); await p.manual();
        const run = (start, fps, sec) => p.evaluate(([a, f, t]) => { HV.fixed = false; if (a !== null) HV.setQuality(a); for (let i = 0; i < f * t; i++) HV.adapt(1 / f); HV.fixed = true; return { q: HV.level, s: HV.scale, half: HV.gov.half, cap: HV.gov.cap }; }, [start, fps, sec]);
        let r = await run(2, 60, 20); assert.deepEqual([r.q, r.s], [2, 1], 'à 60 images/s, rien ne baisse'); r = await run(2, 45, 5); assert.ok(r.q === 2 && r.s < 1, 'd’abord la définition'); r = await run(null, 60, 90); assert.equal(r.s, 1, 'la définition remonte');
        r = await run(2, 40, 60); assert.equal(r.q, 0, 'puis le niveau'); assert.ok(r.half, 'en dernier recours, 30 images/s régulières'); r = await run(1, 30, 12); assert.ok(r.cap && r.q === 1 && r.s === 1, 'écran bridé à 30 : on ne dégrade pas'); assert.deepEqual(p.errs, []);
      },
    };
    for (const [n, f] of Object.entries(cases)) if (!only || only === n) try { await f(); console.log('ok  ', n); } catch (e) { failed++; console.log('ÉCHEC', n, e.message.split('\n').slice(0, 6).join(' | ')); }
  } finally { await browser?.close(); srv.kill(); } process.exit(failed ? 1 : 0);
})();
