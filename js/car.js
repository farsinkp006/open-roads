'use strict';
// ---------- player car: specs, arcade drift physics, collisions, drawing ----------
const CARS = [
  { id: 'comet', name: 'Comet GT', kind: 'sport', price: 0, maxSpeed: 720, accel: 560, brake: 950, grip: 9, steer: 3.1, mass: 1, offroad: 0.12, powerSlide: 0.55, blurb: 'Balanced street racer. Easy to drift, quick to recover.', colors: ['#e63946', '#ffb703', '#2b7de9', '#f1faee', '#16a085', '#1d1d22'] },
  { id: 'brute', name: 'Brute V8', kind: 'muscle', price: 250, maxSpeed: 700, accel: 650, brake: 820, grip: 7, steer: 2.8, mass: 1.35, offroad: 0.15, powerSlide: 0.32, blurb: 'Huge torque, loose rear end. Built for long smoky drifts.', colors: ['#1d1d22', '#ff6b1a', '#3a86ff', '#e9c46a', '#8d1c1c', '#f1faee'] },
  { id: 'dune', name: 'Dune Hopper', kind: 'buggy', price: 500, maxSpeed: 610, accel: 610, brake: 880, grip: 8.5, steer: 3.3, mass: 0.9, offroad: 0.85, powerSlide: 0.5, blurb: 'Light buggy that ignores grass, sand and snow. Loves ramps.', colors: ['#f4a261', '#2a9d8f', '#e76f51', '#ffd166', '#8ecae6', '#6a994e'] },
  { id: 'hauler', name: 'Hauler', kind: 'truck', price: 800, maxSpeed: 540, accel: 390, brake: 620, grip: 7.5, steer: 2.3, mass: 3.2, offroad: 0.45, powerSlide: 0.8, blurb: 'Slow, heavy and nearly unstoppable. Traffic just bounces off.', colors: ['#1f6feb', '#d62828', '#2b9348', '#f77f00', '#6c757d', '#f1faee'] },
  { id: 'volt', name: 'Volt X', kind: 'ev', price: 1500, maxSpeed: 830, accel: 830, brake: 1050, grip: 10, steer: 3.2, mass: 1.1, offroad: 0.2, powerSlide: 0.65, blurb: 'Silent electric hypercar. Instant torque, the fastest thing on the map.', colors: ['#e9ecef', '#00b4d8', '#7b2cbf', '#111318', '#ff006e', '#80ed99'] },
];

function applyImpulse(o, nx, ny, rx, ry, e, fr) {
  const vpx = o.vx - o.av * ry, vpy = o.vy + o.av * rx;
  const vn = vpx * nx + vpy * ny;
  if (vn >= 0) return 0;
  const invM = 1 / o.mass, invI = (12 / (o.mass * (o.len * o.len + o.wid * o.wid))) * 0.55;
  const rn = rx * ny - ry * nx;
  const j = (-(1 + e) * vn) / (invM + rn * rn * invI);
  o.vx += j * nx * invM; o.vy += j * ny * invM; o.av += rn * j * invI;
  const tx = -ny, ty = nx, vt = vpx * tx + vpy * ty, rt = rx * ty - ry * tx;
  const lim = j * fr;
  const jt = clamp(-vt / (invM + rt * rt * invI), -lim, lim);
  o.vx += jt * tx * invM; o.vy += jt * ty * invM; o.av += rt * jt * invI;
  return -vn;
}

// push a car-shaped body (3 circles) out of solid rects/circles; returns impact speed
function collideStatic(o, skipCircles) {
  const r = o.wid * 0.5, off = o.len / 2 - r, ca = Math.cos(o.a), sa = Math.sin(o.a);
  const bx0 = Math.floor(o.x / BLOCK), by0 = Math.floor(o.y / BLOCK);
  let hit = 0;
  for (let ci = -1; ci <= 1; ci++) {
    const ox = ca * off * ci, oy = sa * off * ci;
    let px = o.x + ox, py = o.y + oy;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const b = getBlock(bx0 + i, by0 + j);
      if (px < b.x0 - 50 || px > b.x0 + BLOCK + 50 || py < b.y0 - 50 || py > b.y0 + BLOCK + 50) continue;
      for (const R of b.rects) {
        const qx = clamp(px, R.x, R.x + R.w), qy = clamp(py, R.y, R.y + R.h);
        const dx = px - qx, dy = py - qy, d2 = dx * dx + dy * dy;
        if (d2 >= r * r) continue;
        let nx, ny, pen;
        if (d2 < 1e-6) {
          const l = px - R.x, rr = R.x + R.w - px, t = py - R.y, bb = R.y + R.h - py, m = Math.min(l, rr, t, bb);
          if (m === l) { nx = -1; ny = 0; pen = l + r; } else if (m === rr) { nx = 1; ny = 0; pen = rr + r; } else if (m === t) { nx = 0; ny = -1; pen = t + r; } else { nx = 0; ny = 1; pen = bb + r; }
        } else { const d = Math.sqrt(d2); nx = dx / d; ny = dy / d; pen = r - d; }
        o.x += nx * pen; o.y += ny * pen; px += nx * pen; py += ny * pen;
        hit = Math.max(hit, applyImpulse(o, nx, ny, ox - nx * r, oy - ny * r, 0.3, 0.25));
      }
      if (skipCircles) continue;
      for (const C of b.circles) {
        const dx = px - C.x, dy = py - C.y, rr = r + C.r, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 0.001, nx = dx / d, ny = dy / d, pen = rr - d;
        o.x += nx * pen; o.y += ny * pen; px += nx * pen; py += ny * pen;
        hit = Math.max(hit, applyImpulse(o, nx, ny, ox - nx * r, oy - ny * r, 0.35, 0.3));
      }
    }
  }
  return hit;
}

// body vs body (player <-> traffic, traffic <-> traffic)
function collideBodies(A, B) {
  const reach = (A.len + B.len) * 0.5 + 4;
  if (dist2(A.x, A.y, B.x, B.y) > reach * reach) return 0;
  const ra = A.wid * 0.5, rb = B.wid * 0.5, oa = A.len / 2 - ra, ob = B.len / 2 - rb;
  const ca = Math.cos(A.a), sa = Math.sin(A.a), cb = Math.cos(B.a), sb = Math.sin(B.a);
  let best = null;
  const nb = B.len > 70 ? 2 : 1;
  for (let i = -1; i <= 1; i++) {
    const ax = A.x + ca * oa * i, ay = A.y + sa * oa * i;
    for (let j = -nb; j <= nb; j++) {
      const bx = B.x + cb * (ob / nb) * j, by = B.y + sb * (ob / nb) * j;
      const dx = ax - bx, dy = ay - by, d2 = dx * dx + dy * dy, rr = ra + rb;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 0.001, pen = rr - d;
      if (!best || pen > best.pen) best = { nx: dx / d, ny: dy / d, pen, ax: ax - A.x, ay: ay - A.y, bx: bx - B.x, by: by - B.y };
    }
  }
  if (!best) return 0;
  const { nx, ny, pen } = best, mt = A.mass + B.mass;
  A.x += nx * pen * (B.mass / mt); A.y += ny * pen * (B.mass / mt);
  B.x -= nx * pen * (A.mass / mt); B.y -= ny * pen * (A.mass / mt);
  const vrel = (A.vx - B.vx) * nx + (A.vy - B.vy) * ny;
  if (vrel >= 0) return 0.01;
  const j = (-(1 + 0.35) * vrel) / (1 / A.mass + 1 / B.mass);
  A.vx += (j * nx) / A.mass; A.vy += (j * ny) / A.mass;
  B.vx -= (j * nx) / B.mass; B.vy -= (j * ny) / B.mass;
  const ta = best.ax * ny - best.ay * nx, tb = best.bx * ny - best.by * nx;
  A.av += (ta * j) / (A.mass * 300) * 0.5;
  B.av -= (tb * j) / (B.mass * 300) * 0.8;
  return -vrel;
}

const Player = {
  x: 0, y: 0, a: 0, vx: 0, vy: 0, av: 0, z: 0, vz: 0, steerVis: 0, grip: 9, health: 100, nitro: 100,
  nitroOn: false, spec: CARS[0], S: CAR_SHAPES.sport, color: '#e63946', len: 46, wid: 22, mass: 1,
  surf: 'road', slip: 0, vf: 0, water: 0, airT: 0, safe: null, safeT: 0, hitT: 9, padT: 0, dead: 0,
  skidL: null, skidR: null, braking: false, reversing: false, speed: 0,

  setSpec(spec, color) {
    this.spec = spec; this.S = CAR_SHAPES[spec.kind]; this.color = color;
    this.len = this.S.len; this.wid = this.S.wid; this.mass = spec.mass; this.grip = spec.grip;
  },
  place(x, y, a) {
    this.x = x; this.y = y; this.a = a; this.vx = this.vy = this.av = 0; this.z = this.vz = 0;
    this.water = 0; this.skidL = this.skidR = null; this.airT = 0;
  },

  update(dt, c, env) {
    const s = this.spec, S = this.S;
    if (this.dead > 0) {
      this.dead -= dt;
      const k = Math.exp(-2.5 * dt); this.vx *= k; this.vy *= k; this.av *= k;
      this.x += this.vx * dt; this.y += this.vy * dt; this.a += this.av * dt;
      if (Math.random() < 0.5) FX.smoke(this.x + rand(-10, 10), this.y + rand(-10, 10), 12, '#2b2b2b');
      if (Math.random() < 0.4) FX.flame(this.x, this.y, 0, 0);
      if (this.dead <= 0) respawnPlayer(true);
      return;
    }
    this.steerVis = lerp(this.steerVis, c.steer * 0.55, 1 - Math.exp(-14 * dt));
    const air = this.z > 0.5;
    const sn = air ? this.surf : surfaceAt(this.x, this.y);
    this.surf = sn;
    const sf = SURF[sn];
    const ca = Math.cos(this.a), sa = Math.sin(this.a);
    let vf = this.vx * ca + this.vy * sa, vl = -this.vx * sa + this.vy * ca;
    const off = s.offroad;
    const maxMul = 1 - (1 - sf.max) * (1 - off), gripMul = 1 - (1 - sf.grip) * (1 - off * 0.7), dragAdd = sf.drag * (1 - off * 0.8);
    const nitroOn = c.nitro && this.nitro > 0 && c.throttle > 0 && !air && sn !== 'water';
    this.nitro = nitroOn ? Math.max(0, this.nitro - 24 * dt) : Math.min(100, this.nitro + 2.5 * dt);
    this.nitroOn = nitroOn;
    const vmax = s.maxSpeed * maxMul * (nitroOn ? 1.32 : 1) * (0.72 + (0.28 * this.health) / 100);
    this.braking = false; this.reversing = false;
    if (!air) {
      if (c.throttle > 0) {
        if (vf < -15) { vf += s.brake * c.throttle * dt; this.braking = true; }
        else if (vf < vmax) vf += s.accel * c.throttle * (1 - Math.pow(Math.max(0, vf) / vmax, 2) * 0.82) * (nitroOn ? 1.8 : 1) * dt;
      }
      if (c.brake > 0) {
        if (vf > 15) { vf -= s.brake * c.brake * dt; this.braking = true; }
        else if (vf > -vmax * 0.38) { vf -= s.accel * 0.65 * c.brake * dt; this.reversing = true; }
      }
      if (vf > vmax) vf = lerp(vf, vmax, 1 - Math.exp(-1.2 * dt));
      vf -= vf * (0.1 + dragAdd) * dt;
      if (!c.throttle && !c.brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 45 * dt);
      if (c.hand) { vf -= Math.sign(vf) * Math.min(Math.abs(vf), 240 * dt); this.braking = true; }
      let gt = s.grip * gripMul;
      if (c.hand) gt *= 0.16;
      else if (c.throttle > 0.5 && Math.abs(c.steer) > 0.5 && vf > vmax * 0.5) gt *= s.powerSlide;
      if (env.rain) gt *= 0.82;
      this.grip = lerp(this.grip, gt, 1 - Math.exp(-(gt > this.grip ? 2.2 : 14) * dt));
      vl *= Math.exp(-this.grip * dt);
      const spd = Math.abs(vf);
      const turnK = clamp(spd / 130, 0, 1) / (1 + spd / 950);
      let target = c.steer * s.steer * turnK * (vf < -5 ? -1 : 1);
      if (c.hand) target *= 1.4;
      this.av = lerp(this.av, target, 1 - Math.exp(-(c.hand ? 5 : 10) * dt));
    } else this.av *= Math.exp(-0.4 * dt);
    this.vx = ca * vf - sa * vl; this.vy = sa * vf + ca * vl;
    this.a += this.av * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.vf = vf; this.slip = Math.abs(vl);
    this.speed = Math.hypot(this.vx, this.vy);

    if (air || this.vz > 0) {
      this.airT += dt;
      this.vz -= 1500 * dt; this.z += this.vz * dt;
      if (this.z <= 0) { const v = -this.vz; this.z = 0; this.vz = 0; onLand(this.airT, v); this.airT = 0; }
    }

    // water
    if (sn === 'water' && !air) {
      this.water += dt;
      if (Math.random() < 0.7) FX.splash(this.x + rand(-14, 14), this.y + rand(-14, 14), 2);
      if (this.water > 1.2) { this.water = 0; onDrown(); return; }
    } else this.water = 0;
    if ((sn === 'road' || sn === 'snowroad') && !air && this.speed > 30) {
      this.safeT += dt;
      if (this.safeT > 0.8) { this.safeT = 0; this.safe = { x: this.x, y: this.y, a: this.a }; }
    }

    const hit = collideStatic(this, this.z > 40);
    if (hit > 70) onImpact(hit, this.x + Math.cos(this.a) * this.len * 0.4, this.y + Math.sin(this.a) * this.len * 0.4);
    this.hitT += dt; this.padT -= dt;

    // ----- effects -----
    const rearX = this.x + ca * S.rx, rearY = this.y + sa * S.rx, lx = -sa * S.wy, ly = ca * S.wy;
    const L = [rearX + lx, rearY + ly], Rw = [rearX - lx, rearY - ly];
    const spd = this.speed;
    const skidding = !air && spd > 40 && (this.slip > 75 || (c.hand && spd > 60) || (this.braking && c.brake && vf > 260));
    const tr = sf.track;
    if (!air && (skidding || (tr > 0 && spd > 25))) {
      const t = skidding && tr === 0 ? 0 : tr;
      if (!this.skidL) { this.skidL = L; this.skidR = Rw; }
      else if (dist2(L[0], L[1], this.skidL[0], this.skidL[1]) > 100) {
        Skids.add(this.skidL[0], this.skidL[1], L[0], L[1], t); Skids.add(this.skidR[0], this.skidR[1], Rw[0], Rw[1], t);
        this.skidL = L; this.skidR = Rw;
      }
    } else this.skidL = this.skidR = null;
    if (skidding && tr === 0 && Math.random() < 0.55) FX.smoke(Math.random() < 0.5 ? L[0] : Rw[0], Math.random() < 0.5 ? L[1] : Rw[1], 9, sn === 'ice' ? '#eef6fb' : '#dedede');
    if (!air && tr > 0 && spd > 110 && Math.random() < 0.45) FX.dust(rearX, rearY, tr === 1 ? '#9b7b52' : tr === 2 ? '#dcc290' : '#f4f8fa');
    if (nitroOn) {
      const ex = this.x - ca * this.len * 0.52, ey = this.y - sa * this.len * 0.52;
      for (let i = 0; i < 2; i++) FX.flame(ex, ey, -ca * 260 + this.vx * 0.6, -sa * 260 + this.vy * 0.6);
    }
    if (this.health < 45 && Math.random() < (45 - this.health) / 50) FX.smoke(this.x + ca * this.len * 0.35, this.y + sa * this.len * 0.35, 7, this.health < 25 ? '#2e2e2e' : '#8a8a8a');
    if (this.health < 20 && Math.random() < 0.3) FX.flame(this.x + ca * this.len * 0.35, this.y + sa * this.len * 0.35, rand(-20, 20), rand(-20, 20));
  },

  draw(ctx, time) {
    if (this.dead > 0 && this.dead < 1.2) return; // wreck cleared before respawn
    const S = this.S, sc = 1 + this.z / 260;
    const sx = this.x + 4 + this.z * 0.45, sy = this.y + 5 + this.z * 0.55;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(this.a);
    ctx.globalAlpha = 0.32 / (1 + this.z / 120);
    ctx.fillStyle = '#000'; ctx.beginPath(); roundRect(ctx, -S.len / 2, -S.wid / 2, S.len, S.wid, 6); ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(this.x, this.y - this.z * 0.15); ctx.rotate(this.a); ctx.scale(sc, sc);
    drawWheels(ctx, S, this.steerVis);
    const sp = carSprite(this.spec.kind, this.color);
    ctx.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
    if (this.dead > 0) { ctx.fillStyle = 'rgba(20,16,14,0.75)'; ctx.beginPath(); roundRect(ctx, -S.len / 2, -S.wid / 2, S.len, S.wid, 6); ctx.fill(); }
    if (this.braking || this.reversing) {
      ctx.globalCompositeOperation = 'lighter';
      const g = glowSprite(this.reversing ? '#ffffff' : '#ff2a2a');
      for (const yy of [-S.wid / 2 + 4, S.wid / 2 - 4]) ctx.drawImage(g, -S.len / 2 - 9, yy - 9, 18, 18);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  },
};

function drawCarLights(lc, o, braking, scale = 1) {
  lc.save(); lc.translate(o.x, o.y); lc.rotate(o.a);
  lc.globalAlpha = 0.85;
  lc.drawImage(CONE, o.len / 2 - 6, -95 * scale, 330 * scale, 190 * scale);
  lc.globalAlpha = 1;
  const w = glowSprite('#fff6dc');
  lc.drawImage(w, o.len / 2 - 16, -o.wid / 2 - 10, 32, 32); lc.drawImage(w, o.len / 2 - 16, o.wid / 2 - 22, 32, 32);
  const r = glowSprite('#ff2a2a'), rs = braking ? 46 : 26;
  lc.drawImage(r, -o.len / 2 - rs / 2, -o.wid / 2 + 4 - rs / 2, rs, rs); lc.drawImage(r, -o.len / 2 - rs / 2, o.wid / 2 - 4 - rs / 2, rs, rs);
  lc.restore();
}
