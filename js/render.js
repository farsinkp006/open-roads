'use strict';
// ---------- world drawing passes ----------
const PLACEHOLDER = ['#6f9a58', '#d4b47c', '#e6ecf0'];

function visibleBlocks(cam, W, H, zoom, out) {
  out.length = 0;
  const hw = W / 2 / zoom, hh = H / 2 / zoom, m = 140 + Math.max(hw, hh) * 0.28;
  const bx0 = Math.floor((cam.x - hw - m) / BLOCK), bx1 = Math.floor((cam.x + hw + m) / BLOCK);
  const by0 = Math.floor((cam.y - hh - m) / BLOCK), by1 = Math.floor((cam.y + hh + m) / BLOCK);
  for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) out.push(getBlock(bx, by));
  return out;
}

function ensureCanvases(list, cam, budget) {
  const need = list.filter(b => !b.cv);
  if (!need.length) return;
  need.sort((a, b) => dist2(a.x0 + 320, a.y0 + 320, cam.x, cam.y) - dist2(b.x0 + 320, b.y0 + 320, cam.x, cam.y));
  const t0 = performance.now();
  for (let i = 0; i < need.length && i < budget; i++) {
    paintBlock(need[i]);
    if (performance.now() - t0 > 14) break;
  }
}

function drawGround(ctx, list) {
  const S = NPX / CS;
  for (const b of list) {
    if (b.cv) ctx.drawImage(b.cv, b.x0, b.y0, S, S);
    else { ctx.fillStyle = PLACEHOLDER[b.biome]; ctx.fillRect(b.x0, b.y0, BLOCK + 1, BLOCK + 1); }
  }
}

const GRAVEL = ['#8d8573', '#b89d70', '#b7c0c6'];
function drawRoads(ctx, list) {
  // shoulders & curbs
  for (const b of list) {
    const { x0, y0 } = b;
    if (b.v) {
      const rural = b.vCity === 0;
      ctx.fillStyle = rural ? GRAVEL[b.biome] : '#9d988e';
      const s = rural ? 11 : 4;
      ctx.fillRect(x0 - s, y0 + ROAD, ROAD + s * 2, LOT);
    }
    if (b.h) {
      const rural = b.hCity === 0;
      ctx.fillStyle = rural ? GRAVEL[b.biome] : '#9d988e';
      const s = rural ? 11 : 4;
      ctx.fillRect(x0 + ROAD, y0 - s, LOT, ROAD + s * 2);
    }
    if (b.inter) { ctx.fillStyle = b.dens ? '#9d988e' : GRAVEL[b.biome]; ctx.fillRect(x0 - 4, y0 - 4, ROAD + 8, ROAD + 8); }
  }
  // bridge shadows on water
  ctx.fillStyle = 'rgba(8,30,52,0.38)';
  for (const b of list) {
    for (const [t0, t1] of b.bridgeV) ctx.fillRect(b.x0 + 18, b.y0 + t0 + 26, ROAD, t1 - t0);
    for (const [t0, t1] of b.bridgeH) ctx.fillRect(b.x0 + t0 + 18, b.y0 + 26, t1 - t0, ROAD);
  }
  // asphalt
  ctx.fillStyle = '#3c3f45';
  ctx.beginPath();
  for (const b of list) {
    const { x0, y0 } = b;
    if (b.v) ctx.rect(x0, y0 + ROAD - 1, ROAD, LOT + 2);
    if (b.h) ctx.rect(x0 + ROAD - 1, y0, LOT + 2, ROAD);
    if (b.inter) ctx.rect(x0, y0, ROAD, ROAD);
  }
  ctx.fill();
  // climate dusting
  for (const b of list) {
    if (b.biome === 0) continue;
    ctx.fillStyle = b.biome === 2 ? 'rgba(236,242,246,0.22)' : 'rgba(222,190,130,0.12)';
    const { x0, y0 } = b;
    if (b.v) ctx.fillRect(x0, y0 + ROAD, ROAD, LOT);
    if (b.h) ctx.fillRect(x0 + ROAD, y0, LOT, ROAD);
    if (b.inter) ctx.fillRect(x0, y0, ROAD, ROAD);
  }
  // dashed centre lines
  ctx.strokeStyle = 'rgba(255,255,255,0.82)'; ctx.lineWidth = 3; ctx.setLineDash([26, 22]);
  ctx.beginPath();
  for (const b of list) {
    const { x0, y0 } = b;
    if (b.v && !b.vHw) { ctx.moveTo(x0 + ROAD / 2, y0 + ROAD + 30); ctx.lineTo(x0 + ROAD / 2, y0 + BLOCK - 30); }
    if (b.h && !b.hHw) { ctx.moveTo(x0 + ROAD + 30, y0 + ROAD / 2); ctx.lineTo(x0 + BLOCK - 30, y0 + ROAD / 2); }
  }
  ctx.stroke(); ctx.setLineDash([]);
  // highway double yellow
  ctx.strokeStyle = '#f0c04a'; ctx.lineWidth = 2.6; ctx.beginPath();
  for (const b of list) {
    const { x0, y0 } = b;
    if (b.v && b.vHw) for (const o of [-3.5, 3.5]) { ctx.moveTo(x0 + ROAD / 2 + o, y0 + ROAD + 6); ctx.lineTo(x0 + ROAD / 2 + o, y0 + BLOCK - 6); }
    if (b.h && b.hHw) for (const o of [-3.5, 3.5]) { ctx.moveTo(x0 + ROAD + 6, y0 + ROAD / 2 + o); ctx.lineTo(x0 + BLOCK - 6, y0 + ROAD / 2 + o); }
  }
  ctx.stroke();
  // edge lines
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.2; ctx.beginPath();
  for (const b of list) {
    const { x0, y0 } = b;
    if (b.v && (b.vHw || b.vCity === 0)) for (const o of [7, ROAD - 7]) { ctx.moveTo(x0 + o, y0 + ROAD + 4); ctx.lineTo(x0 + o, y0 + BLOCK - 4); }
    if (b.h && (b.hHw || b.hCity === 0)) for (const o of [7, ROAD - 7]) { ctx.moveTo(x0 + ROAD + 4, y0 + o); ctx.lineTo(x0 + BLOCK - 4, y0 + o); }
  }
  ctx.stroke();
  // crosswalks in the city
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath();
  for (const b of list) {
    const { x0, y0 } = b;
    if (b.v && b.vCity === 2) for (let k = 0; k < 7; k++) { ctx.rect(x0 + 9 + k * 15.5, y0 + ROAD + 6, 8, 18); ctx.rect(x0 + 9 + k * 15.5, y0 + BLOCK - 24, 8, 18); }
    if (b.h && b.hCity === 2) for (let k = 0; k < 7; k++) { ctx.rect(x0 + ROAD + 6, y0 + 9 + k * 15.5, 18, 8); ctx.rect(x0 + BLOCK - 24, y0 + 9 + k * 15.5, 18, 8); }
  }
  ctx.fill();
  // bridge rails
  ctx.fillStyle = '#d7d2c6'; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const b of list) {
    for (const [t0, t1] of b.bridgeV) { ctx.rect(b.x0 - 6, b.y0 + t0, 6, t1 - t0); ctx.rect(b.x0 + ROAD, b.y0 + t0, 6, t1 - t0); }
    for (const [t0, t1] of b.bridgeH) { ctx.rect(b.x0 + t0, b.y0 - 6, t1 - t0, 6); ctx.rect(b.x0 + t0, b.y0 + ROAD, t1 - t0, 6); }
  }
  ctx.fill(); ctx.stroke();
}

const LIGHT_COL = { g: '#3dff7a', y: '#ffc93c', r: '#ff3b3b' };
function drawProps(ctx, list, time, collected) {
  for (const b of list) {
    const { x0, y0 } = b;
    // gas pumps & pillars
    for (const p of b.pumps) {
      ctx.fillStyle = '#d9d5cc'; ctx.fillRect(p[0], p[1], p[2], p[3]);
      ctx.fillStyle = '#e0473c'; for (let i = 0; i < 3; i++) ctx.fillRect(p[0] + 8 + i * 22, p[1] + 3, 10, 10);
    }
    ctx.fillStyle = '#6d6a64';
    for (const p of b.posts) { ctx.beginPath(); ctx.arc(p[0], p[1], p[2], 0, TAU); ctx.fill(); }
    // ramps
    for (const r of b.ramps) drawRamp(ctx, r);
    // boost pads
    for (const p of b.pads) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
      ctx.fillStyle = 'rgba(20,120,255,0.85)'; ctx.beginPath(); roundRect(ctx, -30, -22, 60, 44, 8); ctx.fill();
      ctx.strokeStyle = '#c5f6ff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      const off = (time * 50) % 16;
      ctx.beginPath();
      for (let i = -1; i < 3; i++) { const x = -22 + i * 16 + off; if (x < -24 || x > 22) continue; ctx.moveTo(x, -12); ctx.lineTo(x + 8, 0); ctx.lineTo(x, 12); }
      ctx.stroke(); ctx.restore();
    }
    // speed traps
    for (const t of b.traps) {
      ctx.fillStyle = '#4a4d52'; ctx.beginPath(); ctx.arc(t.px, t.py, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = t.flash > 0 ? '#fff' : '#f0c04a';
      ctx.fillRect(t.px - 6, t.py - 6, 12, 12);
      ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(t.px, t.py, 3, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
      ctx.beginPath();
      if (t.axis === 1) { ctx.moveTo(x0 + 4, t.y); ctx.lineTo(x0 + ROAD - 4, t.y); } else { ctx.moveTo(t.x, y0 + 4); ctx.lineTo(t.x, y0 + ROAD - 4); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    // street lamps
    for (const l of b.lamps) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(l[0] + 2, l[1] + 3, 4.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#55585e'; ctx.beginPath(); ctx.arc(l[0], l[1], 3.6, 0, TAU); ctx.fill();
    }
    // traffic lights
    if (b.light) {
      const ix = b.bx, iy = b.by;
      const sv = lightState(ix, iy, 1, time), sh = lightState(ix, iy, 0, time);
      for (const [px, py, s] of [[x0 + ROAD + 7, y0 - 7, sv], [x0 - 7, y0 + ROAD + 7, sv], [x0 - 7, y0 - 7, sh], [x0 + ROAD + 7, y0 + ROAD + 7, sh]]) {
        ctx.fillStyle = '#1f2125'; ctx.beginPath(); roundRect(ctx, px - 5, py - 5, 10, 10, 2.5); ctx.fill();
        ctx.fillStyle = LIGHT_COL[s]; ctx.beginPath(); ctx.arc(px, py, 3, 0, TAU); ctx.fill();
      }
    }
    // parked cars
    for (const p of b.parked) drawCarAt(ctx, p.kind, p.color, p.x, p.y, p.a, 0, false);
    // coins
    for (const c of b.coins) {
      if (collected.has(c.id)) continue;
      const s = Math.abs(Math.cos(time * 3 + c.id * 0.7));
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(c.x + 3, c.y + 5, 10, 5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e9a917'; ctx.beginPath(); ctx.ellipse(c.x, c.y, 2 + 9 * s, 11, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.ellipse(c.x, c.y, 1 + 6.5 * s, 8, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(c.x - 1.5 * s, c.y - 6, 2 * s + 0.5, 4);
    }
  }
}

function drawRamp(ctx, r) {
  ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a);
  const L = r.len, W = r.wid;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.moveTo(-L / 2, -W / 2); ctx.lineTo(L / 2 + 16, -W / 2 + 6); ctx.lineTo(L / 2 + 16, W / 2 + 6); ctx.lineTo(-L / 2, W / 2); ctx.fill();
  const g = ctx.createLinearGradient(-L / 2, 0, L / 2, 0); g.addColorStop(0, '#6e4522'); g.addColorStop(1, '#d9a45e');
  ctx.fillStyle = g; ctx.fillRect(-L / 2, -W / 2, L, W);
  ctx.strokeStyle = 'rgba(60,35,15,0.45)'; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let x = -L / 2 + 8; x < L / 2; x += 9) { ctx.moveTo(x, -W / 2); ctx.lineTo(x, W / 2); }
  ctx.stroke();
  for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#1d1d1d' : '#ffcc1f'; ctx.fillRect(L / 2 - 6, -W / 2 + (i * W) / 6, 6, W / 6); }
  ctx.fillStyle = '#4a3017'; ctx.fillRect(-L / 2, -W / 2 - 2, L, 3); ctx.fillRect(-L / 2, W / 2 - 1, L, 3);
  ctx.restore();
}

// shadows of buildings and trees as a single union path
function drawShadows(ctx, list, sun) {
  if (sun.a < 0.01) return;
  ctx.beginPath();
  for (const b of list) {
    for (const B of b.buildings) {
      const dx = sun.x * B.ht, dy = sun.y * B.ht, x2 = B.x + B.w, y2 = B.y + B.h;
      const p = hull([B.x, B.y, x2, B.y, x2, y2, B.x, y2, B.x + dx, B.y + dy, x2 + dx, B.y + dy, x2 + dx, y2 + dy, B.x + dx, y2 + dy]);
      ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
      ctx.closePath();
    }
    for (const T of b.trees) {
      const ox = T.x + sun.x * T.h * 0.75, oy = T.y + sun.y * T.h * 0.75, r = T.s * 0.85;
      ctx.moveTo(ox + r, oy); ctx.arc(ox, oy, r, 0, TAU);
    }
  }
  ctx.fillStyle = `rgba(16,22,42,${sun.a})`;
  ctx.fill();
}

// tall things (buildings, canopies, trees) with fake perspective, sorted far -> near
const UPPER = [];
function drawUpper(ctx, list, cam, amb, night, time, player) {
  UPPER.length = 0;
  for (const b of list) {
    for (const B of b.buildings) {
      const nx = clamp(cam.x, B.x, B.x + B.w), ny = clamp(cam.y, B.y, B.y + B.h);
      UPPER.push({ o: B, d: dist2(nx, ny, cam.x, cam.y), t: 0 });
    }
    for (const T of b.trees) UPPER.push({ o: T, d: dist2(T.x, T.y, cam.x, cam.y), t: 1 });
  }
  UPPER.sort((a, b) => b.d - a.d);
  const darkA = clamp(1 - (amb[0] + amb[1] + amb[2]) / 3, 0, 0.85) * 0.92;
  for (const u of UPPER) {
    if (u.t) drawTree(ctx, u.o, cam, darkA);
    else drawBuilding(ctx, u.o, cam, amb, night, time, player);
  }
}

function drawTree(ctx, T, cam, darkA) {
  const k = T.h / (CAM_H - T.h);
  const x = T.x + (T.x - cam.x) * k, y = T.y + (T.y - cam.y) * k, s = (T.s * (1 + k) * 32) / 28;
  const sp = treeSprite(T.t);
  ctx.drawImage(sp.c, x - s, y - s, s * 2, s * 2);
  if (darkA > 0.02) { ctx.globalAlpha = darkA; ctx.drawImage(sp.s, x - s, y - s, s * 2, s * 2); ctx.globalAlpha = 1; }
}

function drawBuilding(ctx, B, cam, amb, night, time, player) {
  const k = B.ht / (CAM_H - B.ht);
  const x1 = B.x, y1 = B.y, x2 = B.x + B.w, y2 = B.y + B.h;
  const X1 = x1 + (x1 - cam.x) * k, Y1 = y1 + (y1 - cam.y) * k, X2 = x2 + (x2 - cam.x) * k, Y2 = y2 + (y2 - cam.y) * k;
  if (B.type === 'canopy') {
    const under = player && player.x > x1 - 10 && player.x < x2 + 10 && player.y > y1 - 10 && player.y < y2 + 10;
    ctx.globalAlpha = under ? 0.35 : 0.96;
    ctx.fillStyle = tint(B.roof, amb); ctx.fillRect(X1, Y1, X2 - X1, Y2 - Y1);
    ctx.fillStyle = tint([214, 52, 44], amb);
    const e = 7 * (1 + k);
    ctx.fillRect(X1, Y1, X2 - X1, e); ctx.fillRect(X1, Y2 - e, X2 - X1, e);
    ctx.fillStyle = tint([40, 40, 46], amb); ctx.font = `bold ${22 * (1 + k)}px Rubik, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('FUEL · REPAIR', (X1 + X2) / 2, (Y1 + Y2) / 2);
    ctx.globalAlpha = 1;
    return;
  }
  const walls = [];
  if (cam.x < x1) walls.push([x1, y1, x1, y2, X1, Y2, X1, Y1, 0]);
  if (cam.x > x2) walls.push([x2, y1, x2, y2, X2, Y2, X2, Y1, 1]);
  if (cam.y < y1) walls.push([x1, y1, x2, y1, X2, Y1, X1, Y1, 2]);
  if (cam.y > y2) walls.push([x1, y2, x2, y2, X2, Y2, X1, Y2, 3]);
  for (const w of walls) {
    ctx.fillStyle = tint(B.wc[w[8]], amb);
    ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.lineTo(w[4], w[5]); ctx.lineTo(w[6], w[7]); ctx.closePath(); ctx.fill();
  }
  if (B.floors > 1 && walls.length) {
    ctx.beginPath();
    for (const w of walls) {
      for (let f = 1; f < B.floors; f++) {
        const t = f / B.floors;
        ctx.moveTo(w[0] + (w[6] - w[0]) * t, w[1] + (w[7] - w[1]) * t);
        ctx.lineTo(w[2] + (w[4] - w[2]) * t, w[3] + (w[5] - w[3]) * t);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.17)'; ctx.lineWidth = 1.6; ctx.stroke();
    if (night > 0.25) {
      ctx.setLineDash(B.type === 'house' ? [7, 16] : [5, 7]); ctx.lineDashOffset = B.dash;
      ctx.strokeStyle = `rgba(255,214,140,${(night - 0.25) * 1.2})`; ctx.lineWidth = B.type === 'house' ? 4 : 3;
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  const RW = X2 - X1, RH = Y2 - Y1;
  if (B.type === 'house') {
    const o = 4 * (1 + k);
    const lite = tint(shadeRgb(B.roof, 0.12), amb), dark = tint(shadeRgb(B.roof, -0.22), amb);
    if (RW >= RH) {
      ctx.fillStyle = lite; ctx.fillRect(X1 - o, Y1 - o, RW + o * 2, RH / 2 + o);
      ctx.fillStyle = dark; ctx.fillRect(X1 - o, Y1 + RH / 2, RW + o * 2, RH / 2 + o);
      ctx.strokeStyle = tint(shadeRgb(B.roof, -0.4), amb); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X1 - o, Y1 + RH / 2); ctx.lineTo(X2 + o, Y1 + RH / 2); ctx.stroke();
      ctx.fillStyle = tint([90, 70, 60], amb); ctx.fillRect(X1 + RW * 0.72, Y1 + RH * 0.18, 10 * (1 + k), 10 * (1 + k));
    } else {
      ctx.fillStyle = lite; ctx.fillRect(X1 - o, Y1 - o, RW / 2 + o, RH + o * 2);
      ctx.fillStyle = dark; ctx.fillRect(X1 + RW / 2, Y1 - o, RW / 2 + o, RH + o * 2);
      ctx.strokeStyle = tint(shadeRgb(B.roof, -0.4), amb); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X1 + RW / 2, Y1 - o); ctx.lineTo(X1 + RW / 2, Y2 + o); ctx.stroke();
      ctx.fillStyle = tint([90, 70, 60], amb); ctx.fillRect(X1 + RW * 0.18, Y1 + RH * 0.7, 10 * (1 + k), 10 * (1 + k));
    }
    return;
  }
  ctx.fillStyle = tint(B.roof, amb); ctx.fillRect(X1, Y1, RW, RH);
  if (B.type === 'rock') {
    ctx.fillStyle = tint(shadeRgb(B.roof, 0.1), amb); ctx.fillRect(X1 + RW * 0.12, Y1 + RH * 0.12, RW * 0.6, RH * 0.55);
    ctx.fillStyle = tint(shadeRgb(B.roof, -0.12), amb); ctx.fillRect(X1 + RW * 0.45, Y1 + RH * 0.5, RW * 0.45, RH * 0.4);
    return;
  }
  const e = 5 * (1 + k);
  ctx.strokeStyle = tint(shadeRgb(B.roof, -0.22), amb); ctx.lineWidth = e * 0.8; ctx.strokeRect(X1 + e / 2, Y1 + e / 2, RW - e, RH - e);
  for (const d of B.det) {
    if (d[0] === 'ac') {
      const s = d[3] * Math.min(RW, RH);
      ctx.fillStyle = tint([150, 155, 162], amb); ctx.fillRect(X1 + d[1] * RW, Y1 + d[2] * RH, s, s * 0.75);
      ctx.fillStyle = tint([70, 74, 80], amb); ctx.beginPath(); ctx.arc(X1 + d[1] * RW + s * 0.5, Y1 + d[2] * RH + s * 0.37, s * 0.25, 0, TAU); ctx.fill();
    } else if (d[0] === 'heli') {
      const cx = X1 + RW / 2, cy = Y1 + RH / 2, r = Math.min(RW, RH) * 0.32;
      ctx.fillStyle = tint([64, 68, 76], amb); ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = tint([240, 200, 60], amb); ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, 0, TAU); ctx.stroke();
      ctx.fillStyle = tint([245, 245, 245], amb);
      ctx.fillRect(cx - r * 0.35, cy - r * 0.45, r * 0.16, r * 0.9); ctx.fillRect(cx + r * 0.19, cy - r * 0.45, r * 0.16, r * 0.9); ctx.fillRect(cx - r * 0.35, cy - r * 0.08, r * 0.7, r * 0.16);
    } else if (d[0] === 'garden') {
      ctx.fillStyle = tint([96, 150, 74], amb); ctx.fillRect(X1 + d[1] * RW, Y1 + d[2] * RH, RW * 0.4, RH * 0.35);
    }
  }
  if (B.blink >= 0 && night > 0.3 && (time + B.blink) % 1.6 < 0.5) {
    ctx.fillStyle = '#ff2a2a';
    ctx.beginPath(); ctx.arc(X1 + e * 1.5, Y1 + e * 1.5, 4 * (1 + k), 0, TAU); ctx.arc(X2 - e * 1.5, Y2 - e * 1.5, 4 * (1 + k), 0, TAU); ctx.fill();
  }
}

// light sources for the night light-map (drawn additively)
function drawWorldLights(lc, list, time, night) {
  const warm = glowSprite('#ffc982'), white = glowSprite('#fff3dc');
  for (const b of list) {
    for (const l of b.lamps) lc.drawImage(warm, l[0] - 110, l[1] - 110, 220, 220);
    if (b.station) { const s = b.station; lc.drawImage(white, s.x - 60, s.y - 80, s.w + 120, s.h + 160); }
    if (b.light) {
      const sv = lightState(b.bx, b.by, 1, time), sh = lightState(b.bx, b.by, 0, time);
      const gs = s => glowSprite(LIGHT_COL[s]);
      lc.drawImage(gs(sv), b.x0 + ROAD + 7 - 18, b.y0 - 7 - 18, 36, 36);
      lc.drawImage(gs(sv), b.x0 - 7 - 18, b.y0 + ROAD + 7 - 18, 36, 36);
      lc.drawImage(gs(sh), b.x0 - 7 - 18, b.y0 - 7 - 18, 36, 36);
      lc.drawImage(gs(sh), b.x0 + ROAD + 7 - 18, b.y0 + ROAD + 7 - 18, 36, 36);
    }
    for (const p of b.pads) lc.drawImage(glowSprite('#4aa8ff'), p.x - 50, p.y - 50, 100, 100);
    if (b.fountain) lc.drawImage(glowSprite('#9fe6ff'), b.fountain[0] - 70, b.fountain[1] - 70, 140, 140);
  }
}

// small additive glows drawn on the main canvas at night (lamp heads etc.)
function drawWorldGlows(ctx, list, night) {
  const warm = glowSprite('#ffd9a0');
  ctx.globalAlpha = night;
  for (const b of list) for (const l of b.lamps) ctx.drawImage(warm, l[0] - 16, l[1] - 16, 32, 32);
  ctx.globalAlpha = 1;
}

function drawCarAt(ctx, kind, color, x, y, a, steer, shadow = true) {
  const S = CAR_SHAPES[kind], sp = carSprite(kind, color);
  ctx.save(); ctx.translate(x, y);
  if (shadow) {
    ctx.save(); ctx.translate(4, 5); ctx.rotate(a);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); roundRect(ctx, -S.len / 2, -S.wid / 2, S.len, S.wid, 6); ctx.fill();
    ctx.restore();
  }
  ctx.rotate(a);
  drawWheels(ctx, S, steer);
  ctx.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
  ctx.restore();
}
