'use strict';
// ---------- missions (street races, deliveries), GPS routing ----------
class Heap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(key, pr) {
    const k = this.k, p = this.p; let i = k.length; k.push(key); p.push(pr);
    while (i > 0) { const j = (i - 1) >> 1; if (p[j] <= p[i]) break; [k[i], k[j]] = [k[j], k[i]]; [p[i], p[j]] = [p[j], p[i]]; i = j; }
  }
  pop() {
    const k = this.k, p = this.p, top = k[0], lk = k.pop(), lp = p.pop();
    if (k.length) {
      k[0] = lk; p[0] = lp; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < k.length && p[l] < p[m]) m = l;
        if (r < k.length && p[r] < p[m]) m = r;
        if (m === i) break;
        [k[i], k[m]] = [k[m], k[i]]; [p[i], p[m]] = [p[m], p[i]]; i = m;
      }
    }
    return top;
  }
}

function findRoute(a, b, limit = 9000) {
  const start = bkey(a[0], a[1]), goal = bkey(b[0], b[1]);
  if (start === goal) return [a];
  const open = new Heap(), g = new Map([[start, 0]]), from = new Map(), pos = new Map([[start, a]]), closed = new Set();
  open.push(start, 0);
  let n = 0;
  while (open.size && n++ < limit) {
    const cur = open.pop();
    if (cur === goal) break;
    if (closed.has(cur)) continue;
    closed.add(cur);
    const [cx, cy] = pos.get(cur), gc = g.get(cur);
    for (let d = 0; d < 4; d++) {
      if (!segDir(cx, cy, d)) continue;
      const nx = cx + DX[d], ny = cy + DY[d], k = bkey(nx, ny), ng = gc + 1;
      const old = g.get(k);
      if (old === undefined || ng < old) {
        g.set(k, ng); from.set(k, cur); pos.set(k, [nx, ny]);
        open.push(k, ng + Math.abs(nx - b[0]) + Math.abs(ny - b[1]));
      }
    }
  }
  if (!from.has(goal)) return null;
  const path = [];
  let k = goal;
  while (k !== undefined) { path.push(pos.get(k)); if (k === start) break; k = from.get(k); }
  return path.reverse();
}
const ic = (n) => ({ x: n[0] * BLOCK + ROAD / 2, y: n[1] * BLOCK + ROAD / 2 });

const MISSION_INFO = {
  race: { title: 'Street sprint', color: '#ffc93c', label: 'STREET SPRINT' },
  delivery: { title: 'Rush delivery', color: '#3ad1ff', label: 'RUSH DELIVERY' },
};

const Missions = {
  offers: [], active: null, mapTarget: null, route: null, routeT: 0, done: 0,

  makeOffer(type, px, py) {
    for (let t = 0; t < 24; t++) {
      const ang = Math.random() * TAU, r = rand(750, 1700);
      const n = nearestInter(px + Math.cos(ang) * r, py + Math.sin(ang) * r);
      if (!n) continue;
      const p = ic(n);
      if (this.offers.some(o => dist2(o.x, o.y, p.x, p.y) < 1000 * 1000)) continue;
      return { type, ix: n[0], iy: n[1], x: p.x, y: p.y };
    }
    return null;
  },
  update(dt, P) {
    for (const type of ['race', 'delivery']) {
      const o = this.offers.find(q => q.type === type);
      if (!o || dist2(o.x, o.y, P.x, P.y) > 4400 * 4400) {
        if (o) this.offers.splice(this.offers.indexOf(o), 1);
        const n = this.makeOffer(type, P.x, P.y);
        if (n) this.offers.push(n);
      }
    }
    if (!this.active) {
      for (const o of this.offers) if (P.dead <= 0 && dist2(o.x, o.y, P.x, P.y) < 70 * 70) { this.start(o, P); break; }
    } else this.tick(dt, P);
    if (this.mapTarget && dist2(this.mapTarget.x, this.mapTarget.y, P.x, P.y) < 140 * 140) {
      this.mapTarget = null; HUD.toast('You have arrived', 'good');
    }
    this.routeT -= dt;
    const goal = this.goal();
    if (!goal) this.route = null;
    else if (this.routeT <= 0) {
      this.routeT = 0.7;
      const a = nearestInter(P.x, P.y), b = nearestInter(goal.x, goal.y);
      const path = a && b ? findRoute(a, b) : null;
      this.route = path ? path.map(ic) : null;
      if (this.route) this.route.push({ x: goal.x, y: goal.y });
    }
  },
  goal() {
    const a = this.active;
    if (a) return a.type === 'race' ? a.cps[a.idx] : a.target;
    return this.mapTarget;
  },
  start(o, P) {
    this.offers.splice(this.offers.indexOf(o), 1);
    if (o.type === 'race') {
      let ix = o.ix, iy = o.iy, d = -1, steps = 0;
      const cps = [], seen = new Set([bkey(ix, iy)]);
      for (let k = 0; k < 40 && cps.length < 6; k++) {
        let opts = [0, 1, 2, 3].filter(q => (d < 0 || q !== (d + 2) % 4) && segDir(ix, iy, q));
        const fresh = opts.filter(q => !seen.has(bkey(ix + DX[q], iy + DY[q])));
        if (fresh.length) opts = fresh;
        if (!opts.length) break;
        d = opts.includes(d) && Math.random() < 0.45 ? d : pick(opts);
        ix += DX[d]; iy += DY[d]; steps++; seen.add(bkey(ix, iy));
        if (steps % 2 === 0) cps.push(ic([ix, iy]));
      }
      if (cps.length < 3) { HUD.toast('No race route here — try another', 'bad'); return; }
      const time = steps * 1.95 + 7;
      this.active = { type: 'race', cps, idx: 0, time, total: time, count: 3.2, beep: 4, reward: 70 + cps.length * 18 };
      HUD.toast('Street sprint — hit every checkpoint!', 'gold', true);
      P.vx = P.vy = P.av = 0;
    } else {
      let target = null, path = null;
      for (let t = 0; t < 14 && !path; t++) {
        const ang = Math.random() * TAU, r = rand(2800, 5200);
        const n = nearestInter(o.x + Math.cos(ang) * r, o.y + Math.sin(ang) * r);
        if (!n) continue;
        path = findRoute([o.ix, o.iy], n, 12000);
        if (path) target = ic(n);
      }
      if (!target) { HUD.toast('Nobody needs a delivery right now', 'bad'); return; }
      const len = path.length - 1;
      const time = len * 1.75 + 12;
      this.active = { type: 'delivery', target, time, total: time, count: 0, hp: P.health, reward: 50 + len * 9 };
      HUD.toast('Rush delivery — get the parcel there fast!', 'cyan', true);
      Sound.whoosh();
    }
    this.routeT = 0;
  },
  tick(dt, P) {
    const a = this.active;
    if (a.count > 0) {
      Game.freeze = true;
      a.count -= dt;
      const c = Math.ceil(a.count);
      if (c < a.beep) { a.beep = c; Sound.beep(c <= 0); }
      HUD.countdown(c > 0 ? String(c) : 'GO!');
      if (a.count <= 0) { Game.freeze = false; HUD.countdown('GO!', true); }
      return;
    }
    a.time -= dt;
    if (P.dead > 0) { this.fail('Wrecked — mission failed'); return; }
    if (a.type === 'race') {
      const cp = a.cps[a.idx];
      if (dist2(P.x, P.y, cp.x, cp.y) < 80 * 80) {
        a.idx++;
        if (a.idx >= a.cps.length) {
          const bonus = Math.floor(a.time * 4);
          this.complete(a.reward + bonus, `Sprint won with ${a.time.toFixed(1)}s to spare`);
          Save.best('race', +(a.total - a.time).toFixed(1), true);
          return;
        }
        Sound.tone(880, 0.12, 'square', 0.1); Sound.tone(1175, 0.16, 'square', 0.1, 0, 0.08);
        HUD.toast(`Checkpoint ${a.idx}/${a.cps.length}`, 'gold');
        this.routeT = 0;
      }
    } else if (dist2(P.x, P.y, a.target.x, a.target.y) < 90 * 90) {
      const dmg = Math.max(0, a.hp - P.health);
      const pay = Math.max(20, Math.floor(a.reward + a.time * 3 - dmg * 0.8));
      this.complete(pay, dmg > 5 ? `Delivered — parcel a little dented` : 'Delivered in perfect shape');
      return;
    }
    if (a.time <= 0) this.fail('Out of time');
  },
  complete(coins, msg) {
    this.active = null; Game.freeze = false; this.done++;
    Game.addCoins(coins);
    HUD.toast(`${msg}  +${coins}`, 'gold', true);
    Sound.success();
    FX.confetti(Player.x, Player.y, 70);
  },
  fail(msg) {
    this.active = null; Game.freeze = false;
    HUD.toast(msg, 'bad', true); Sound.fail();
  },
  abandon() { if (this.active) this.fail('Mission abandoned'); },

  drawGround(ctx, time, zoom) {
    if (this.route && this.route.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(70,210,255,0.55)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.setLineDash([1, 26]); ctx.lineDashOffset = -time * 70;
      ctx.beginPath(); ctx.moveTo(Player.x, Player.y);
      for (const p of this.route) ctx.lineTo(p.x, p.y);
      ctx.stroke(); ctx.restore();
    }
    const ring = (x, y, r, col, w, alpha = 1) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = alpha * 0.18; ctx.fillStyle = col; ctx.fill(); ctx.globalAlpha = 1;
    };
    const pulse = 1 + Math.sin(time * 5) * 0.06;
    if (!this.active) {
      for (const o of this.offers) ring(o.x, o.y, 52 * pulse, MISSION_INFO[o.type].color, 7);
    } else if (this.active.type === 'race') {
      const a = this.active;
      for (let i = a.idx + 1; i < Math.min(a.cps.length, a.idx + 3); i++) ring(a.cps[i].x, a.cps[i].y, 62, '#ffc93c', 4, 0.35);
      const c = a.cps[a.idx];
      ring(c.x, c.y, 70 * pulse, a.idx === a.cps.length - 1 ? '#ffffff' : '#ffc93c', 9);
    } else ring(this.active.target.x, this.active.target.y, 70 * pulse, '#3ad1ff', 9);
    if (this.mapTarget) ring(this.mapTarget.x, this.mapTarget.y, 60 * pulse, '#ff5ca8', 7);
  },
  drawLabels(ctx, zoom) {
    const fs = 15 / zoom;
    ctx.font = `700 ${fs}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = (x, y, text, col) => {
      const w = ctx.measureText(text).width + fs * 1.4, h = fs * 1.8;
      ctx.fillStyle = 'rgba(14,17,24,0.82)'; ctx.beginPath(); roundRect(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
      ctx.fillStyle = col; ctx.fillText(text, x, y + fs * 0.05);
    };
    if (!this.active) for (const o of this.offers) label(o.x, o.y - 80, MISSION_INFO[o.type].label, MISSION_INFO[o.type].color);
    else if (this.active.type === 'race' && this.active.count <= 0) {
      const a = this.active, c = a.cps[a.idx];
      label(c.x, c.y - 96, a.idx === a.cps.length - 1 ? 'FINISH' : `CHECKPOINT ${a.idx + 1}`, '#ffc93c');
    } else if (this.active.type === 'delivery') label(this.active.target.x, this.active.target.y - 96, 'DROP-OFF', '#3ad1ff');
    if (this.mapTarget) label(this.mapTarget.x, this.mapTarget.y - 88, 'WAYPOINT', '#ff5ca8');
  },
};
