'use strict';
// ---------- AI traffic: lane following, traffic lights, car-following, knock-backs ----------
const NPC_COLORS = ['#d9d9d9', '#3b3b3b', '#8a1f24', '#1f4e8a', '#e8e3d5', '#6b6f75', '#2e5e4e', '#b98a2f', '#5a3d6b', '#9fb6c9', '#c4572e', '#f0f0ec', '#24323f'];

function legPoints(ix, iy, d) {
  const cx = ix * BLOCK + ROAD / 2, cy = iy * BLOCK + ROAD / 2;
  const rx = -DY[d], ry = DX[d], nx = ix + DX[d], ny = iy + DY[d];
  const ncx = nx * BLOCK + ROAD / 2, ncy = ny * BLOCK + ROAD / 2;
  return [
    { x: cx + (DX[d] * ROAD) / 2 + rx * LANE, y: cy + (DY[d] * ROAD) / 2 + ry * LANE },
    { x: ncx - (DX[d] * ROAD) / 2 + rx * LANE, y: ncy - (DY[d] * ROAD) / 2 + ry * LANE, stop: { ix: nx, iy: ny, axis: d % 2 } },
  ];
}
function pickDir(ix, iy, d) {
  const opts = [];
  for (let k = 0; k < 4; k++) if (k !== (d + 2) % 4 && segDir(ix, iy, k)) opts.push(k);
  if (!opts.length) return (d + 2) % 4;
  if (opts.includes(d) && Math.random() < 0.55) return d;
  return opts[(Math.random() * opts.length) | 0];
}
function redFor(p, time) {
  if (!p.stop) return false;
  const b = getBlock(p.stop.ix, p.stop.iy);
  if (!b.light) return false;
  return lightState(p.stop.ix, p.stop.iy, p.stop.axis, time);
}

class Npc {
  constructor(ix, iy, dir, kind, color) {
    this.kind = kind; this.color = color; this.S = CAR_SHAPES[kind];
    this.len = this.S.len; this.wid = this.S.wid;
    this.mass = kind === 'bus' ? 4 : kind === 'van' || kind === 'pickup' ? 1.4 : 1;
    this.ix = ix; this.iy = iy; this.dir = dir; this.route = [];
    const p = legPoints(ix, iy, dir)[0];
    this.x = p.x; this.y = p.y; this.a = (dir * Math.PI) / 2;
    this.speed = 140; this.cruise = kind === 'bus' ? 175 : rand(210, 290);
    this.mode = 'drive'; this.vx = 0; this.vy = 0; this.av = 0; this.kt = 0;
    this.brake = false; this.signal = 0; this.nearT = 0; this.blockT = 0; this.wreck = false;
    this.extend();
  }
  extend() {
    while (this.route.length < 6) {
      const [s, e] = legPoints(this.ix, this.iy, this.dir);
      const nx = this.ix + DX[this.dir], ny = this.iy + DY[this.dir];
      const d2 = pickDir(nx, ny, this.dir), turn = (d2 - this.dir + 4) % 4;
      e.turn = turn === 1 ? 1 : turn === 3 ? -1 : 0;
      this.route.push(s, e);
      this.ix = nx; this.iy = ny; this.dir = d2;
    }
  }
  replan() {
    const n = nearestInter(this.x, this.y);
    this.route = [];
    if (!n) { this.wreck = true; return; }
    let best = -1, bd = Infinity;
    for (let d = 0; d < 4; d++) {
      if (!segDir(n[0], n[1], d)) continue;
      const s = legPoints(n[0], n[1], d)[0];
      const diff = Math.abs(angDiff(this.a, Math.atan2(s.y - this.y, s.x - this.x))) + Math.abs(angDiff(this.a, (d * Math.PI) / 2)) * 0.6;
      if (diff < bd) { bd = diff; best = d; }
    }
    if (best < 0) { this.wreck = true; return; }
    this.ix = n[0]; this.iy = n[1]; this.dir = best;
    this.extend();
  }
  update(dt, cars, player, time) {
    this.nearT -= dt;
    if (this.mode === 'knock') {
      this.kt -= dt;
      const k = Math.exp(-2.4 * dt);
      this.vx *= k; this.vy *= k; this.av *= Math.exp(-2.8 * dt);
      this.x += this.vx * dt; this.y += this.vy * dt; this.a += this.av * dt;
      collideStatic(this, false);
      if (this.kt <= 0 && Math.hypot(this.vx, this.vy) < 30) { this.mode = 'drive'; this.speed = 0; this.replan(); }
      return;
    }
    if (this.wreck) return;
    const ca = Math.cos(this.a), sa = Math.sin(this.a);
    const look = 22 + this.speed * 0.16;
    while (this.route.length > 1) {
      const p = this.route[0], dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy);
      const st = redFor(p, time);
      if ((st === 'r' || (st === 'y' && d > 45)) && d > 3) break;
      if (d < look || (dx * ca + dy * sa < 0 && d < 90)) this.route.shift(); else break;
    }
    if (this.route.length < 4) this.extend();
    const tgtP = this.route[0];
    const want = Math.atan2(tgtP.y - this.y, tgtP.x - this.x);
    const da = angDiff(this.a, want);
    const maxW = Math.min(3.4, this.speed / 24 + 0.2);
    this.a += clamp(da, -maxW * dt, maxW * dt);

    let tgt = this.cruise;
    if (this.route.length > 1) {
      const p0 = this.route[0], p1 = this.route[1];
      const turn = Math.abs(angDiff(this.a, Math.atan2(p1.y - p0.y, p1.x - p0.x)));
      const d0 = Math.hypot(p0.x - this.x, p0.y - this.y);
      if (turn > 0.6 && d0 < 150) tgt = Math.min(tgt, 90 + d0 * 0.7);
    }
    if (Math.abs(da) > 0.5) tgt = Math.min(tgt, 95);
    this.signal = 0;
    for (let i = 0; i < 3 && i < this.route.length; i++) {
      const p = this.route[i];
      if (!p.stop) continue;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d < 170) this.signal = p.turn;
      const st = redFor(p, time);
      if (st === 'r' || (st === 'y' && d > 45)) { if (d < 200) tgt = Math.min(tgt, Math.max(0, (d - 8) * 2.2)); }
      break;
    }
    let blockedByPlayer = false;
    const check = (o) => {
      const dx = o.x - this.x, dy = o.y - this.y;
      if (dx * dx + dy * dy > 230 * 230) return;
      const f = dx * ca + dy * sa;
      if (f <= 0) return;
      const l = Math.abs(-dx * sa + dy * ca);
      if (l < (this.wid + o.wid) * 0.5 + 8 && f < 70 + this.speed * 0.55) {
        const lim = Math.max(0, (f - (this.len + o.len) * 0.5 - 12) * 2.4);
        if (lim < tgt) { tgt = lim; blockedByPlayer = o === player; }
      }
    };
    for (const o of cars) if (o !== this && o.mode !== 'gone') check(o);
    if (player.dead <= 0 && player.z < 30 && Game.state === 'play') check(player);
    if (blockedByPlayer && this.speed < 20 && player.speed < 20) {
      this.blockT += dt;
      if (this.blockT > 1.6) { this.blockT = -3.5; Sound.honk(clamp(1 - Math.hypot(player.x - this.x, player.y - this.y) / 700, 0, 1)); }
    } else if (this.blockT > 0) this.blockT = 0;
    if (this.speed < tgt) this.speed = Math.min(tgt, this.speed + 170 * dt);
    else this.speed = Math.max(tgt, this.speed - 560 * dt);
    this.brake = tgt < this.speed - 4 || this.speed < 4;
    this.x += Math.cos(this.a) * this.speed * dt;
    this.y += Math.sin(this.a) * this.speed * dt;
    this.vx = Math.cos(this.a) * this.speed; this.vy = Math.sin(this.a) * this.speed; this.av = 0;
  }
  draw(ctx, time) {
    drawCarAt(ctx, this.kind, this.color, this.x, this.y, this.a, 0, true);
    const S = this.S;
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.a);
    if (this.mode === 'knock' || this.wreck) {
      ctx.fillStyle = 'rgba(30,25,20,0.25)'; ctx.beginPath(); roundRect(ctx, -S.len / 2, -S.wid / 2, S.len, S.wid, 5); ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    if (this.brake && this.mode === 'drive') {
      const g = glowSprite('#ff2a2a');
      ctx.drawImage(g, -S.len / 2 - 8, -S.wid / 2 + 4 - 8, 16, 16); ctx.drawImage(g, -S.len / 2 - 8, S.wid / 2 - 4 - 8, 16, 16);
    }
    if (this.signal && (time * 2.2) % 1 < 0.5) {
      const g = glowSprite('#ffb020'), yy = this.signal > 0 ? S.wid / 2 - 2 : -S.wid / 2 + 2;
      ctx.drawImage(g, S.len / 2 - 10, yy - 7, 14, 14); ctx.drawImage(g, -S.len / 2 - 4, yy - 7, 14, 14);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }
}

const Traffic = {
  cars: [],
  pickKind(dens) {
    const r = Math.random();
    if (dens === 2) return r < 0.42 ? 'sedan' : r < 0.6 ? 'hatch' : r < 0.74 ? 'taxi' : r < 0.84 ? 'van' : r < 0.93 ? 'pickup' : 'bus';
    if (dens === 1) return r < 0.45 ? 'sedan' : r < 0.68 ? 'hatch' : r < 0.84 ? 'pickup' : 'van';
    return r < 0.35 ? 'pickup' : r < 0.65 ? 'sedan' : r < 0.82 ? 'van' : 'hatch';
  },
  spawn(cam, viewR) {
    for (let tries = 0; tries < 6; tries++) {
      const ang = Math.random() * TAU, r = viewR + 60 + Math.random() * 520;
      const ix = Math.round((cam.x + Math.cos(ang) * r - ROAD / 2) / BLOCK), iy = Math.round((cam.y + Math.sin(ang) * r - ROAD / 2) / BLOCK);
      if (!interAt(ix, iy)) continue;
      const dirs = [0, 1, 2, 3].filter(d => segDir(ix, iy, d));
      if (!dirs.length) continue;
      const d = pick(dirs), s = legPoints(ix, iy, d)[0];
      if (this.cars.some(c => dist2(c.x, c.y, s.x, s.y) < 100 * 100)) continue;
      const dens = density(ix, iy);
      const kind = this.pickKind(dens);
      this.cars.push(new Npc(ix, iy, d, kind, kind === 'taxi' ? '#f2c230' : pick(NPC_COLORS)));
      return;
    }
  },
  update(dt, player, cam, viewR, time, active) {
    const pb = blockAt(player.x, player.y);
    const want = active ? [12, 22, 30][pb.dens] : 26;
    const far = (viewR + 950) * (viewR + 950);
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (dist2(c.x, c.y, cam.x, cam.y) > far) this.cars.splice(i, 1);
    }
    if (this.cars.length < want) this.spawn(cam, viewR);
    if (this.cars.length < want - 6) this.spawn(cam, viewR);
    for (const c of this.cars) c.update(dt, this.cars, player, time);
    if (!active) return;
    // player collisions + near misses
    const pAlive = player.dead <= 0 && player.z < 30;
    for (const c of this.cars) {
      if (!pAlive) break;
      const d2 = dist2(c.x, c.y, player.x, player.y);
      if (d2 > 130 * 130) continue;
      const hit = collideBodies(player, c);
      if (hit > 0.01) {
        if (c.mode === 'drive') {
          if (hit > 45 || player.mass > 2) { c.mode = 'knock'; c.kt = 2.6; c.signal = 0; }
          else c.speed = Math.max(0, c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a));
        }
        if (hit > 90) onImpact(hit * 0.65, (c.x + player.x) / 2, (c.y + player.y) / 2, true);
        player.hitT = 0;
      } else if (player.speed > 320 && c.nearT <= 0 && c.mode === 'drive' && d2 < 58 * 58 && player.hitT > 0.5) {
        c.nearT = 4;
        onNearMiss(c);
      }
    }
    // knocked cars shove other traffic
    for (const a of this.cars) {
      if (a.mode !== 'knock') continue;
      for (const b of this.cars) {
        if (a === b) continue;
        const h = collideBodies(a, b);
        if (h > 40 && b.mode === 'drive') { b.mode = 'knock'; b.kt = 2.2; }
      }
    }
  },
  draw(ctx, time, view) {
    for (const c of this.cars) {
      if (c.x < view.x0 - 60 || c.x > view.x1 + 60 || c.y < view.y0 - 60 || c.y > view.y1 + 60) continue;
      c.draw(ctx, time);
    }
  },
  lights(lc, view) {
    for (const c of this.cars) {
      if (c.x < view.x0 - 300 || c.x > view.x1 + 300 || c.y < view.y0 - 300 || c.y > view.y1 + 300) continue;
      if (c.mode === 'drive') drawCarLights(lc, c, c.brake, 0.85);
    }
  },
};
