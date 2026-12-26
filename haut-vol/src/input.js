// Commandes. Téléphone : manette flottante à gauche, trois boutons à droite, chaque doigt suivi séparément. PC : clavier, souris, manette de jeu.
export class Input {
  constructor(stage, els, cb) {
    this.stage = stage; this.els = els; this.cb = cb; this.fingers = new Map(); this.x = 0; this.y = 0; this.keys = new Set(); this.enabled = false; this.rotated = false; this.aim = null; this.R = 58;
    const opt = { passive: false };
    stage.addEventListener('pointerdown', (e) => this.down(e), opt); addEventListener('pointermove', (e) => this.move(e), opt); addEventListener('pointerup', (e) => this.up(e, false), opt); addEventListener('pointercancel', (e) => this.up(e, true), opt);
    for (const t of ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu']) stage.addEventListener(t, (e) => { if (!e.target.closest('[data-ui]') && e.cancelable) e.preventDefault(); }, opt);
    addEventListener('keydown', (e) => this.key(e, true)); addEventListener('keyup', (e) => this.key(e, false)); addEventListener('blur', () => this.reset());
    stage.addEventListener('mousedown', (e) => this.mouse(e, true)); addEventListener('mouseup', (e) => this.mouse(e, false)); addEventListener('mousemove', (e) => { if (this.mouseAim && this.aim) { this.aim.x += e.movementX * 0.55; this.aim.y += e.movementY * 0.55; this.hold(); } });
  }
  pt(e) {                          // coordonnées écran -> scène (pivotée d'un quart de tour si l'écran reste en portrait)
    return this.rotated ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
  }
  get size() { return this.rotated ? { w: innerHeight, h: innerWidth } : { w: innerWidth, h: innerHeight }; }
  down(e) {
    if (e.pointerType === 'mouse') return; this.cb.device?.('touch');
    if (!this.enabled || e.target.closest('[data-ui]')) return; e.preventDefault();
    const b = e.target.closest('[data-act]'), p = this.pt(e);
    if (b) {
      const act = b.dataset.act; for (const f of this.fingers.values()) if (f.act === act) return;
      b.classList.add('on'); this.fingers.set(e.pointerId, { act, el: b, x0: p.x, y0: p.y }); this.press(act); return;
    }
    if (p.x < this.size.w * 0.5 && ![...this.fingers.values()].some((f) => f.stick)) {
      this.fingers.set(e.pointerId, { stick: true, x0: p.x, y0: p.y }); const s = this.els.stick; s.style.left = p.x + 'px'; s.style.top = p.y + 'px'; s.classList.add('on'); this.knob(0, 0);
    }
  }
  move(e) {
    const f = this.fingers.get(e.pointerId); if (!f) return; if (e.cancelable) e.preventDefault(); const p = this.pt(e);
    if (f.stick) {
      let dx = p.x - f.x0, dy = p.y - f.y0; const l = Math.hypot(dx, dy); if (l > this.R) { if (l > this.R * 1.5) { f.x0 += dx * (1 - this.R * 1.5 / l); f.y0 += dy * (1 - this.R * 1.5 / l); this.els.stick.style.left = f.x0 + 'px'; this.els.stick.style.top = f.y0 + 'px'; } dx *= this.R / l; dy *= this.R / l; }
      const c = (v) => { const a = Math.abs(v) / this.R; return a < 0.1 ? 0 : Math.sign(v) * ((a - 0.1) / 0.9) ** 1.25; }; this.x = c(dx); this.y = -c(dy); this.knob(dx, dy);
    } else if (this.aim && f.act === 'b') { this.aim.x = p.x - f.x0; this.aim.y = p.y - f.y0; }
  }
  up(e, cancelled) {
    const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId);
    if (f.stick) { this.x = this.y = 0; this.els.stick.classList.remove('on'); this.knob(0, 0); return; }
    f.el.classList.remove('on'); if (f.act === 'b') this.fire(cancelled);
  }
  knob(x, y) { this.els.knob.style.transform = `translate(${x}px,${y}px)`; }
  press(act) { if (act === 'b') { if (this.cb.canAim()) { this.aim = { x: 0, y: 0 }; this.cb.aimStart(); } else this.cb.b(); } else this.cb[act](); }
  fire(cancelled) { if (!this.aim) return; const a = this.aim; this.aim = null; if (cancelled) this.cb.aimCancel(); else this.cb.shoot(a); }
  // Clavier : codes physiques, donc ZQSD en AZERTY et WASD en QWERTY. Les virages montent en douceur, voir tick().
  key(e, on) {
    if (on && !e.ctrlKey && !e.metaKey && !e.altKey) this.cb.device?.('pc');
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return; const k = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', KeyJ: 'a', KeyK: 'b', KeyL: 'c', Space: 'c', ShiftLeft: 'c', ShiftRight: 'c', KeyE: 'scout' }[e.code]; if (!k) return; e.preventDefault();
    if ('lrud'.includes(k)) { if (on) this.keys.add(k); else this.keys.delete(k); return; } if (on && e.repeat) return;
    if (on) { this.press(k); if (k === 'b') this.keyAim = !!this.aim; } else if (k === 'b' && this.keyAim) { this.keyAim = false; this.fire(false); }
  }
  // Souris : clic gauche = gros bouton (maintenir, viser, relâcher), clic droit = passe ou changement
  mouse(e, on) {
    if (on) { if (!this.enabled || e.target.closest('[data-ui]')) return; e.preventDefault(); this.cb.device?.('pc'); if (this.cb.busy?.()) return; const b = e.target.closest('[data-act]'), act = b ? b.dataset.act : e.button === 0 ? 'b' : e.button === 2 ? 'a' : ''; if (act) this.press(act); this.mouseAim = act === 'b' && !!this.aim; } else if (e.button === 0 && this.mouseAim) { this.mouseAim = false; this.fire(false); }
  }
  // Manette de jeu : stick gauche pour voler, stick droit pour viser
  pad(dt) {
    let g = null; try { g = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected && p.mapping === 'standard'); } catch { return; } if (!g) { this.padX = this.padY = 0; return; }
    const dz = (v) => (Math.abs(v) < 0.16 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.16) / 0.84) ** 1.3), B = (...n) => n.some((i) => g.buttons[i]?.pressed), now = { a: B(0), b: B(2, 7), c: B(1, 5, 6), scout: B(3), pause: B(9), prev: B(4), next: B(5) }, was = this.padWas || {}; this.padWas = now;
    if (Object.values(now).some(Boolean) || g.axes.some((v) => Math.abs(v) > 0.4)) this.cb.device?.('pad'); this.padX = dz(g.axes[0]) + (B(15) - B(14)); this.padY = -dz(g.axes[1]) + (B(12) - B(13));
    for (const k in now) if (now[k] && !was[k]) { if (k === 'prev' || k === 'next') { if (!this.enabled) this.cb.ui?.(k); } else if (k === 'pause' || !this.enabled || this.cb.busy?.()) this.cb.ui?.(k === 'pause' ? 'pause' : k === 'a' ? 'ok' : ''); else { this.press(k); if (k === 'b') this.padAim = !!this.aim; } }
    if (was.b && !now.b && this.padAim) { this.padAim = false; this.fire(false); } if (this.padAim && this.aim) { this.aim.x += dz(g.axes[2]) * 120 * dt; this.aim.y += dz(g.axes[3]) * 120 * dt; this.hold(); }
  }
  hold() { this.aim.x = Math.max(-160, Math.min(160, this.aim.x)); this.aim.y = Math.max(-170, Math.min(170, this.aim.y)); }
  tick(dt) {                       // clavier et manette ; ne touche à rien quand un pouce tient la manette tactile
    if ([...this.fingers.values()].some((f) => f.stick)) return; const K = this.keys; let x = K.has('r') - K.has('l'), y = K.has('u') - K.has('d');
    if (this.keyAim && this.aim) { this.aim.x += x * 105 * dt; this.aim.y -= y * 105 * dt; this.hold(); x = y = 0; }
    const go = (v, w) => { const s = dt * (w ? 6 : 10); return Math.abs(w - v) < s ? w : v + Math.sign(w - v) * s; }; this.kx = go(this.kx || 0, x); this.ky = go(this.ky || 0, y); const c = (v) => Math.max(-1, Math.min(1, v));
    if (this.enabled) { this.x = c(this.kx + (this.padX || 0)); this.y = c(this.ky + (this.padY || 0)); }
  }
  reset() { for (const f of this.fingers.values()) f.el?.classList.remove('on'); this.fingers.clear(); this.keys.clear(); this.x = this.y = this.kx = this.ky = 0; this.keyAim = this.mouseAim = this.padAim = false; if (this.aim) { this.aim = null; this.cb.aimCancel(); } this.els.stick.classList.remove('on'); this.knob(0, 0); }
}
