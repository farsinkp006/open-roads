'use strict';
// ---------- particles + tyre marks ----------
const FX = {
  list: [],
  add(k, x, y, vx, vy, life, s, g, c, drag = 2) {
    if (this.list.length > 1100) return;
    this.list.push({ k, x, y, vx, vy, life, max: life, s, g, c, drag, r: Math.random() * TAU, vr: (Math.random() - 0.5) * 10 });
  },
  smoke(x, y, s = 10, c = '#d8d8d8') { this.add('smoke', x, y, rand(-20, 20), rand(-20, 20), rand(0.7, 1.3), s, 26, c, 1.5); },
  dust(x, y, c) { this.add('smoke', x, y, rand(-25, 25), rand(-25, 25), rand(0.5, 0.9), 8, 30, c, 2); },
  sparks(x, y, n, vx = 0, vy = 0) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = rand(120, 420); this.add('spark', x, y, vx * 0.4 + Math.cos(a) * s, vy * 0.4 + Math.sin(a) * s, rand(0.2, 0.5), 2, 0, '#ffd36b', 3); }
  },
  splash(x, y, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = rand(30, 160); this.add('splash', x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.4, 0.8), rand(3, 7), 8, '#e8f7ff', 3); } },
  flame(x, y, vx, vy) { this.add('flame', x, y, vx + rand(-30, 30), vy + rand(-30, 30), rand(0.12, 0.25), rand(5, 9), -14, '', 4); },
  confetti(x, y, n) {
    const cols = ['#ff4d5e', '#ffc93c', '#3ad1ff', '#6fe28a', '#c77dff', '#ffffff'];
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = rand(80, 380); this.add('conf', x, y, Math.cos(a) * s, Math.sin(a) * s, rand(1, 1.8), rand(3, 6), 0, pick(cols), 1.6); }
  },
  explode(x, y) {
    for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, s = rand(40, 260); this.add('flame', x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.3, 0.8), rand(8, 18), -10, '', 2.5); }
    for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, s = rand(20, 120); this.add('smoke', x, y, Math.cos(a) * s, Math.sin(a) * s, rand(1.2, 2.4), rand(12, 22), 30, '#3a3a3a', 1.2); }
    this.sparks(x, y, 30);
  },
  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.life -= dt;
      if (p.life <= 0) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.s = Math.max(0.5, p.s + p.g * dt); p.r += p.vr * dt;
    }
  },
  drawLow(ctx) {
    for (const p of this.list) {
      if (p.k === 'smoke') {
        ctx.globalAlpha = (p.life / p.max) * 0.45; ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill();
      } else if (p.k === 'splash') {
        ctx.globalAlpha = (p.life / p.max) * 0.8; ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  },
  drawHigh(ctx) {
    ctx.lineCap = 'round';
    for (const p of this.list) {
      if (p.k === 'spark') {
        ctx.globalAlpha = p.life / p.max; ctx.strokeStyle = p.c; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
      } else if (p.k === 'conf') {
        ctx.globalAlpha = Math.min(1, p.life / p.max * 2); ctx.fillStyle = p.c;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.list) {
      if (p.k !== 'flame') continue;
      const t = p.life / p.max;
      ctx.globalAlpha = t * 0.9;
      ctx.fillStyle = t > 0.6 ? '#fff1a8' : t > 0.3 ? '#ff9d2e' : '#d9331f';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  },
  lights(lc) {
    const fire = glowSprite('#ff8a2a');
    let n = 0;
    for (const p of this.list) {
      if (p.k !== 'flame' || (n++ & 3)) continue;
      lc.drawImage(fire, p.x - 60, p.y - 60, 120, 120);
    }
  },
};

const Skids = {
  N: 5000, buf: new Float32Array(5000 * 5), i: 0, count: 0,
  add(x1, y1, x2, y2, t) {
    if (dist2(x1, y1, x2, y2) > 1600) return;
    const o = this.i * 5, B = this.buf;
    B[o] = x1; B[o + 1] = y1; B[o + 2] = x2; B[o + 3] = y2; B[o + 4] = t;
    this.i = (this.i + 1) % this.N; this.count = Math.min(this.N, this.count + 1);
  },
  STYLE: [['rgba(16,16,18,0.32)', 5], ['rgba(70,52,30,0.33)', 6], ['rgba(140,108,62,0.33)', 7], ['rgba(130,148,166,0.42)', 7]],
  draw(ctx, view) {
    const B = this.buf;
    ctx.lineCap = 'round';
    for (let t = 0; t < 4; t++) {
      ctx.beginPath();
      let any = false;
      for (let k = 0; k < this.count; k++) {
        const o = k * 5;
        if (B[o + 4] !== t) continue;
        const x = B[o], y = B[o + 1];
        if (x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1) continue;
        ctx.moveTo(x, y); ctx.lineTo(B[o + 2], B[o + 3]); any = true;
      }
      if (any) { ctx.strokeStyle = this.STYLE[t][0]; ctx.lineWidth = this.STYLE[t][1]; ctx.stroke(); }
    }
  },
};
