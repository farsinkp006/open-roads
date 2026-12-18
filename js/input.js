'use strict';
// ---------- keyboard, touch and gamepad ----------
const Input = {
  keys: new Set(), touch: {}, steer: 0, padPrev: [],
  init() {
    const block = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
    addEventListener('keydown', e => {
      if (block.has(e.code)) e.preventDefault();
      if (!e.repeat) Game.onKey(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); if (e.code === 'KeyH') Sound.horn(false); });
    addEventListener('blur', () => { this.keys.clear(); this.touch = {}; Sound.horn(false); });
    document.querySelectorAll('[data-t]').forEach(b => {
      const k = b.dataset.t;
      const on = e => { e.preventDefault(); this.touch[k] = 1; b.classList.add('on'); Sound.init(); };
      const off = e => { e.preventDefault(); this.touch[k] = 0; b.classList.remove('on'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
    });
  },
  read(dt) {
    const K = this.keys, T = this.touch;
    const has = (...c) => c.some(x => K.has(x));
    let throttle = has('KeyW', 'ArrowUp') || T.gas ? 1 : 0;
    let brake = has('KeyS', 'ArrowDown') || T.brake ? 1 : 0;
    const left = has('KeyA', 'ArrowLeft') || T.left, right = has('KeyD', 'ArrowRight') || T.right;
    let hand = has('Space') || !!T.drift, nitro = has('ShiftLeft', 'ShiftRight') || !!T.nitro;
    const tgt = (right ? 1 : 0) - (left ? 1 : 0);
    const rate = tgt === 0 ? 9 : Math.sign(tgt) !== Math.sign(this.steer) ? 12 : 6;
    this.steer += clamp(tgt - this.steer, -rate * dt, rate * dt);
    let steer = this.steer;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0;
      if (Math.abs(ax) > 0.14) steer = Math.sign(ax) * ((Math.abs(ax) - 0.14) / 0.86);
      const bt = i => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
      throttle = Math.max(throttle, bt(7));
      brake = Math.max(brake, bt(6));
      if (bt(0) > 0.5 || bt(5) > 0.5) hand = true;
      if (bt(1) > 0.5 || bt(4) > 0.5) nitro = true;
      const pressed = i => bt(i) > 0.5 && !this.padPrev[i];
      if (pressed(9)) Game.onKey('Escape');
      if (pressed(8)) Game.onKey('KeyM');
      if (pressed(3)) Game.onKey('KeyR');
      if (pressed(2)) Game.onKey('KeyG');
      this.padPrev = p.buttons.map(b => b.pressed);
      break;
    }
    return { throttle, brake, steer, hand, nitro };
  },
};
