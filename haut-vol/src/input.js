// Commandes : manette flottante à gauche, trois boutons à droite. Chaque doigt est suivi séparément.
export class Input {
  constructor(stage, els, cb) {
    this.stage = stage; this.els = els; this.cb = cb; this.fingers = new Map(); this.x = 0; this.y = 0; this.keys = new Set(); this.enabled = false; this.rotated = false; this.aim = null; this.R = 58;
    const opt = { passive: false };
    stage.addEventListener('pointerdown', (e) => this.down(e), opt); addEventListener('pointermove', (e) => this.move(e), opt); addEventListener('pointerup', (e) => this.up(e, false), opt); addEventListener('pointercancel', (e) => this.up(e, true), opt);
    for (const t of ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu']) stage.addEventListener(t, (e) => { if (!e.target.closest('[data-ui]') && e.cancelable) e.preventDefault(); }, opt);
    addEventListener('keydown', (e) => this.key(e, true)); addEventListener('keyup', (e) => this.key(e, false)); addEventListener('blur', () => this.reset());
  }
  pt(e) {                          // coordonnées écran -> scène (pivotée d'un quart de tour si l'écran reste en portrait)
    return this.rotated ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
  }
  get size() { return this.rotated ? { w: innerHeight, h: innerWidth } : { w: innerWidth, h: innerHeight }; }
  down(e) {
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
  key(e, on) {
    if (!this.enabled) return; const k = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', KeyJ: 'a', KeyK: 'b', KeyL: 'c', Space: 'c', KeyE: 'scout', Escape: 'pause' }[e.code]; if (!k) return; e.preventDefault();
    if (on && e.repeat) return; const act = ['a', 'b', 'c', 'scout', 'pause'].includes(k);
    if (act) { if (on) this.press(k); else if (k === 'b') this.fire(false); return; } on ? this.keys.add(k) : this.keys.delete(k); const K = this.keys, x = K.has('r') - K.has('l'), y = K.has('u') - K.has('d');
    if (this.aim && this.keyAim) { this.keyAim = [x, y]; } this.x = x; this.y = y;
  }
  reset() { for (const f of this.fingers.values()) f.el?.classList.remove('on'); this.fingers.clear(); this.keys.clear(); this.x = this.y = 0; if (this.aim) { this.aim = null; this.cb.aimCancel(); } this.els.stick.classList.remove('on'); this.knob(0, 0); }
}
