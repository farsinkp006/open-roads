'use strict';
// ---------- infinite procedural world: road grid, biomes, lots, buildings, props ----------
const BLOCK = 640, ROAD = 120, LANE = 30, LOT = BLOCK - ROAD, CS = 0.5, PAD = 4, CAM_H = 2300;
const NPX = Math.ceil((BLOCK + PAD) * CS);
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];

function urbanAt(x, y) { return fbm(x / 9000, y / 9000, 11, 3) + 0.42 * Math.exp(-(x * x + y * y) / 2.0e7); }
function tempAt(x, y) { return fbm(x / 15000 + 31.7, y / 15000 - 12.3, 23, 3); }
function waterVal(x, y) {
  const lake = fbm(x / 2800, y / 2800, 37, 4) - 0.665;
  const river = (0.016 - Math.abs(fbm(x / 8000 + 7.1, y / 8000 - 3.3, 51, 3) - 0.5)) * 1.7;
  return Math.max(lake, river) - 0.35 * Math.exp(-(x * x + y * y) / 9e6);
}
const biomeOf = t => (t > 0.6 ? 1 : t < 0.385 ? 2 : 0); // 0 temperate, 1 desert, 2 snow

const densCache = new Map();
function bkey(bx, by) { return (bx + 40000) * 80000 + (by + 40000); }
function density(bx, by) {
  const k = bkey(bx, by);
  let v = densCache.get(k);
  if (v === undefined) {
    const u = urbanAt((bx + 0.5) * BLOCK + ROAD / 2, (by + 0.5) * BLOCK + ROAD / 2);
    v = u > 0.6 ? 2 : u > 0.5 ? 1 : 0;
    if (densCache.size > 60000) densCache.clear();
    densCache.set(k, v);
  }
  return v;
}
function roadLevel(i) { const m = mod(i, 4); return m === 0 ? 0 : m === 2 ? 1 : 2; }
function vSeg(bx, by) { const l = roadLevel(bx); return l === 0 || Math.max(density(bx - 1, by), density(bx, by)) >= l; }
function hSeg(bx, by) { const l = roadLevel(by); return l === 0 || Math.max(density(bx, by - 1), density(bx, by)) >= l; }
function interAt(bx, by) { return vSeg(bx, by) || vSeg(bx, by - 1) || hSeg(bx, by) || hSeg(bx - 1, by); }
function segDir(ix, iy, d) { return d === 0 ? hSeg(ix, iy) : d === 1 ? vSeg(ix, iy) : d === 2 ? hSeg(ix - 1, iy) : vSeg(ix, iy - 1); }
function isRoadAt(x, y) {
  const bx = Math.floor(x / BLOCK), by = Math.floor(y / BLOCK), lx = x - bx * BLOCK, ly = y - by * BLOCK;
  if (lx < ROAD && ly < ROAD) return interAt(bx, by);
  if (lx < ROAD) return vSeg(bx, by);
  if (ly < ROAD) return hSeg(bx, by);
  return false;
}
function nearRoad(x, y, m) { return isRoadAt(x, y) || isRoadAt(x - m, y) || isRoadAt(x + m, y) || isRoadAt(x, y - m) || isRoadAt(x, y + m); }
function nearestInter(x, y) {
  const ix0 = Math.round((x - ROAD / 2) / BLOCK), iy0 = Math.round((y - ROAD / 2) / BLOCK);
  let best = null, bd = Infinity;
  for (let r = 0; r <= 3 && !best; r++) {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const ix = ix0 + i, iy = iy0 + j;
      if (!interAt(ix, iy)) continue;
      const d = dist2(x, y, ix * BLOCK + ROAD / 2, iy * BLOCK + ROAD / 2);
      if (d < bd) { bd = d; best = [ix, iy]; }
    }
  }
  return best;
}
function dist2(ax, ay, bx, by) { return (ax - bx) * (ax - bx) + (ay - by) * (ay - by); }

// traffic light phase per intersection (16s cycle with all-red gaps)
function lightState(ix, iy, axis, t) {
  const c = mod(t + hash2(ix, iy, 3) * 16, 16);
  if (axis === 1) return c < 6 ? 'g' : c < 7.3 ? 'y' : 'r';
  return c >= 8 && c < 14 ? 'g' : c >= 14 && c < 15.3 ? 'y' : 'r';
}

// ---------- palettes ----------
const CITY_PAL = [
  ['#c9c2b6', '#8f887c'], ['#a8b4c0', '#66778a'], ['#7f95ad', '#485b74'], ['#d8d2c4', '#a0988a'],
  ['#b0745a', '#7a4a37'], ['#8d8f95', '#5a5d64'], ['#e3ddd0', '#aea695'], ['#6b7c6e', '#455246'],
  ['#c49a6c', '#87653f'], ['#9aa7b8', '#5a687d'], ['#b9a38a', '#7d6a55'], ['#5d6b7a', '#3a4552'],
];
const HOUSE_ROOFS = ['#b5563b', '#6d6f78', '#8a5a3c', '#4e7672', '#a8463a', '#5a5f6e', '#9b6b4a', '#c2703f', '#3f5d7a'];
const HOUSE_WALLS = ['#efe6d6', '#e0d4bf', '#d7dde2', '#f2e3c9', '#d9c6b0', '#e8d9d0'];
const LAWN = [[108, 166, 82], [204, 182, 130], [226, 233, 238]];
const NAT = { oak: [18, 30, 70], pine: [16, 25, 95], spine: [16, 25, 95], bush: [10, 15, 14], rock: [10, 24, 16], srock: [10, 24, 16], cactus: [12, 16, 34], dry: [10, 15, 8], palm: [20, 27, 110], hay: [9, 11, 12] };

function bsp(r, R, out, depth) {
  const big = Math.max(r.w, r.h);
  if (big < 170 || depth > 4 || (depth > 1 && big < 300 && R() < 0.22)) { out.push(r); return; }
  const g = 16;
  if (r.w >= r.h) {
    const s = Math.round(r.w * (0.35 + R() * 0.3));
    bsp({ x: r.x, y: r.y, w: s - g / 2, h: r.h }, R, out, depth + 1);
    bsp({ x: r.x + s + g / 2, y: r.y, w: r.w - s - g / 2, h: r.h }, R, out, depth + 1);
  } else {
    const s = Math.round(r.h * (0.35 + R() * 0.3));
    bsp({ x: r.x, y: r.y, w: r.w, h: s - g / 2 }, R, out, depth + 1);
    bsp({ x: r.x, y: r.y + s + g / 2, w: r.w, h: r.h - s - g / 2 }, R, out, depth + 1);
  }
}

// ---------- block generation ----------
const blocks = new Map();
let frameNo = 0;
function getBlock(bx, by) {
  const k = bkey(bx, by);
  let b = blocks.get(k);
  if (!b) { b = genBlock(bx, by); blocks.set(k, b); }
  b.seen = frameNo;
  return b;
}
function blockAt(x, y) { return getBlock(Math.floor(x / BLOCK), Math.floor(y / BLOCK)); }

function genBlock(bx, by) {
  const x0 = bx * BLOCK, y0 = by * BLOCK, lx = x0 + ROAD, ly = y0 + ROAD;
  const R = rng(Math.floor(hash2(bx, by, 99) * 4294967296));
  const ccx = lx + LOT / 2, ccy = ly + LOT / 2;
  const urban = urbanAt(ccx, ccy), temp = tempAt(ccx, ccy), biome = biomeOf(temp);
  const dens = density(bx, by);
  const b = {
    bx, by, x0, y0, lx, ly, dens, biome, urban, seen: 0,
    v: vSeg(bx, by), h: hSeg(bx, by), inter: interAt(bx, by),
    vHw: roadLevel(bx) === 0, hHw: roadLevel(by) === 0,
    vCity: Math.max(dens, density(bx - 1, by)), hCity: Math.max(dens, density(bx, by - 1)),
    south: hSeg(bx, by + 1), east: vSeg(bx + 1, by),
    kind: 'wild', lotCol: null, walk: false,
    buildings: [], trees: [], rects: [], circles: [], paint: [], parked: [], posts: [], pumps: [],
    coins: [], ramps: [], pads: [], traps: [], lamps: [], station: null,
    bridgeV: [], bridgeH: [], light: false, cv: null,
  };
  const wet = (x, y) => waterVal(x, y) > -0.014;
  const dry = (x, y, w, h) => !wet(x, y) && !wet(x + w, y) && !wet(x, y + h) && !wet(x + w, y + h) && !wet(x + w / 2, y + h / 2);
  const free = (x, y, d) => { for (const t of b.trees) if (dist2(x, y, t.x, t.y) < d * d) return false; return true; };
  const natural = (t, x, y, mul = 1) => {
    if (wet(x, y)) return;
    const n = NAT[t.startsWith('oak') ? 'oak' : t];
    const s = (n[0] + R() * (n[1] - n[0])) * mul;
    b.trees.push({ x, y, t, s, h: n[2] * (0.8 + R() * 0.4) * (mul < 1 ? 0.8 : 1) });
    if (t === 'bush' || t === 'dry') return;
    b.circles.push({ x, y, r: t === 'rock' || t === 'srock' ? s * 0.72 : t === 'hay' ? s * 0.85 : 6 });
  };
  const oak = () => 'oak' + (biome === 0 && urban < 0.45 && R() < 0.12 ? 3 : (R() * 3) | 0);
  const treeFor = () => biome === 2 ? (R() < 0.88 ? 'spine' : 'srock') : biome === 1 ? (R() < 0.5 ? 'cactus' : R() < 0.6 ? 'dry' : 'rock') : (R() < 0.7 ? oak() : 'pine');
  const addBuilding = (r, ht, pal, type = 'flat') => {
    const wall = hexRgb(pal[1]);
    const B = {
      type, x: r.x, y: r.y, w: r.w, h: r.h, ht, roof: hexRgb(pal[0]), wall,
      wc: [shadeRgb(wall, -0.12), shadeRgb(wall, -0.02), shadeRgb(wall, -0.32), shadeRgb(wall, 0.08)],
      floors: type === 'flat' ? clamp(Math.floor(ht / 26), 1, 18) : type === 'house' ? 2 : 0,
      dash: R() * 24, det: [], blink: -1,
    };
    if (type === 'flat') {
      const n = (R() * 4) | 0;
      for (let i = 0; i < n; i++) B.det.push(['ac', 0.12 + R() * 0.62, 0.12 + R() * 0.62, 0.07 + R() * 0.09]);
      if (ht > 240 && r.w > 110 && r.h > 110 && R() < 0.55) B.det.push(['heli']);
      else if (R() < 0.18) B.det.push(['garden', 0.2 + R() * 0.25, 0.2 + R() * 0.25]);
      if (ht > 190) B.blink = R() * 2;
    }
    b.buildings.push(B);
    if (type !== 'canopy') b.rects.push({ x: r.x, y: r.y, w: r.w, h: r.h });
    return B;
  };
  // usable area for rural scatter (whole block minus actual roads)
  const scatter = (n, fn, spacing) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + 10 + R() * (BLOCK - 20), y = y0 + 10 + R() * (BLOCK - 20);
      if (nearRoad(x, y, 26) || !free(x, y, spacing)) continue;
      fn(x, y);
    }
  };

  // ---- lot type ----
  const r0 = R();
  let kind;
  if (dens === 2) kind = r0 < 0.1 ? 'park' : r0 < 0.17 ? 'parking' : r0 < 0.21 ? 'station' : 'city';
  else if (dens === 1) kind = r0 < 0.1 ? 'park' : r0 < 0.16 ? 'station' : 'suburb';
  else if (biome === 1) kind = r0 < 0.6 ? 'desert' : r0 < 0.8 ? 'stunt' : 'mesa';
  else if (biome === 2) kind = r0 < 0.62 ? 'pines' : r0 < 0.8 ? 'stunt' : 'cabin';
  else kind = r0 < 0.38 ? 'farm' : r0 < 0.7 ? 'forest' : r0 < 0.86 ? 'meadow' : 'stunt';
  if (bx === 0 && by === 0) kind = 'city';
  if ((kind === 'station' || kind === 'parking') && !dry(lx + 20, ly + 20, LOT - 40, LOT - 40)) kind = 'park';
  b.kind = kind;

  if (kind === 'city') {
    b.lotCol = [176, 172, 164]; b.walk = true;
    const leaves = [];
    const tall = clamp((urban - 0.6) * 4.5, 0, 1.8);
    if (tall > 1 && R() < 0.22) leaves.push({ x: lx + 44, y: ly + 44, w: LOT - 88, h: LOT - 88 });
    else bsp({ x: lx + 26, y: ly + 26, w: LOT - 52, h: LOT - 52 }, R, leaves, 0);
    for (const r of leaves) {
      if (!dry(r.x, r.y, r.w, r.h)) continue;
      if (r.w * r.h < 9000 || R() < 0.07) {
        b.paint.push(['r', r.x, r.y, r.w, r.h, '#7fa05a']);
        natural(oak(), r.x + r.w / 2, r.y + r.h / 2, 0.8);
        continue;
      }
      const ht = Math.min(460, (55 + R() * 105) * (1 + tall * (0.4 + R() * 0.9)));
      addBuilding(r, ht, pick(CITY_PAL, R()));
    }
  } else if (kind === 'parking') {
    b.lotCol = [78, 80, 84]; b.walk = true;
    for (let row = 0; row < 4; row++) {
      const ry = ly + 50 + row * 118;
      for (let x = lx + 40; x <= lx + LOT - 74; x += 34) {
        b.paint.push(['r', x - 1, ry - 25, 2, 50, 'rgba(255,255,255,0.7)']);
        if (R() < 0.62) {
          const k2 = pick(['sedan', 'hatch', 'van', 'pickup', 'sedan', 'taxi'], R()), S = CAR_SHAPES[k2];
          const cx = x + 17;
          b.parked.push({ x: cx, y: ry, a: R() < 0.5 ? Math.PI / 2 : -Math.PI / 2, kind: k2, color: k2 === 'taxi' ? '#f2c230' : pick(NPC_COLORS, R()) });
          b.rects.push({ x: cx - S.wid / 2, y: ry - S.len / 2, w: S.wid, h: S.len });
        }
      }
      b.paint.push(['r', lx + 39 - 1, ry - 25, 2, 50, 'rgba(255,255,255,0.7)']);
    }
  } else if (kind === 'station') {
    b.lotCol = [170, 168, 162]; b.walk = true;
    const cx = lx + 110, cy = ly + 96;
    const can = addBuilding({ x: cx, y: cy, w: 300, h: 140 }, 64, ['#f3f1ec', '#c9c5bb'], 'canopy');
    can.stripe = true;
    for (const [px, py] of [[cx + 18, cy + 18], [cx + 282, cy + 18], [cx + 18, cy + 122], [cx + 282, cy + 122]]) { b.circles.push({ x: px, y: py, r: 5 }); b.posts.push([px, py, 5]); }
    for (const px of [cx + 50, cx + 180]) { b.rects.push({ x: px, y: cy + 62, w: 70, h: 16 }); b.pumps.push([px, cy + 62, 70, 16]); }
    addBuilding({ x: lx + 130, y: ly + 330, w: 260, h: 116 }, 58, ['#dcd6ca', '#a69e8f']);
    for (let x = lx + 130; x <= lx + 390; x += 37) b.paint.push(['r', x - 1, ly + 262, 2, 46, 'rgba(255,255,255,0.7)']);
    b.paint.push(['r', cx - 10, cy - 10, 320, 160, 'rgba(0,0,0,0.08)']);
    b.station = { x: cx, y: cy, w: 300, h: 140 };
  } else if (kind === 'park') {
    b.lotCol = LAWN[biome]; b.walk = true;
    const fx = lx + LOT / 2, fy = ly + LOT / 2, path = biome === 2 ? '#c9d2d8' : '#d8c9a3';
    b.paint.push(['l', fx, ly + 8, fx, ly + LOT - 8, 18, path], ['l', lx + 8, fy, lx + LOT - 8, fy, 18, path], ['ring', fx, fy, 84, 16, path]);
    if (!wet(fx, fy)) {
      b.paint.push(['c', fx, fy, 44, '#b9b2a2'], ['c', fx, fy, 36, '#5fb3d0'], ['c', fx, fy, 12, '#d7f0f8']);
      b.circles.push({ x: fx, y: fy, r: 44 }); b.fountain = [fx, fy];
    }
    b.paint.push(['dots', lx + 30, ly + 30, LOT - 60, LOT - 60, 40]);
    for (let i = 0; i < 34; i++) {
      const x = lx + 34 + R() * (LOT - 68), y = ly + 34 + R() * (LOT - 68);
      if (Math.abs(x - fx) < 30 || Math.abs(y - fy) < 30 || Math.hypot(x - fx, y - fy) < 120 || !free(x, y, 34)) continue;
      natural(biome === 2 ? 'spine' : biome === 1 ? (R() < 0.6 ? 'palm' : 'cactus') : (R() < 0.7 ? oak() : R() < 0.5 ? 'pine' : 'bush'), x, y);
    }
  } else if (kind === 'suburb') {
    b.lotCol = LAWN[biome]; b.walk = true;
    const P = LOT / 2;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const px = lx + i * P, py = ly + j * P;
      const sides = [];
      if (j === 0 && b.h) sides.push('n');
      if (j === 1 && b.south) sides.push('s');
      if (i === 0 && b.v) sides.push('w');
      if (i === 1 && b.east) sides.push('e');
      const f = sides.length ? sides[(R() * sides.length) | 0] : (j === 0 ? 'n' : 's');
      const hw = 92 + R() * 40, hh = 76 + R() * 28, jit = (R() - 0.5) * 30;
      let hx, hy;
      if (f === 'n') { hx = px + (P - hw) / 2 + jit; hy = py + 76; }
      else if (f === 's') { hx = px + (P - hw) / 2 + jit; hy = py + P - 76 - hh; }
      else if (f === 'w') { hx = px + 76; hy = py + (P - hh) / 2 + jit; }
      else { hx = px + P - 76 - hw; hy = py + (P - hh) / 2 + jit; }
      if (!dry(hx - 10, hy - 10, hw + 20, hh + 20)) { natural(treeFor(), px + P / 2, py + P / 2); continue; }
      const roof = biome === 2 ? '#eef3f6' : pick(HOUSE_ROOFS, R());
      addBuilding({ x: hx, y: hy, w: hw, h: hh }, 40 + R() * 14, [roof, pick(HOUSE_WALLS, R())], 'house');
      const dw = 24, drive = '#a9a69e';
      if (f === 'n' || f === 's') {
        const dx = R() < 0.5 ? hx + 8 : hx + hw - 8 - dw;
        if (f === 'n') b.paint.push(['r', dx, py, dw, hy - py, drive]); else b.paint.push(['r', dx, hy + hh, dw, py + P - hy - hh, drive]);
      } else {
        const dy = R() < 0.5 ? hy + 8 : hy + hh - 8 - dw;
        if (f === 'w') b.paint.push(['r', px, dy, hx - px, dw, drive]); else b.paint.push(['r', hx + hw, dy, px + P - hx - hw, dw, drive]);
      }
      let pool = null;
      if (R() < 0.4 && biome !== 2) {
        const pw = 54, ph = 30;
        const cxp = hx + hw / 2 - pw / 2, cyp = hy + hh / 2 - ph / 2;
        if (f === 'n') pool = [cxp, Math.min(hy + hh + 22, py + P - ph - 14)];
        else if (f === 's') pool = [cxp, Math.max(hy - ph - 22, py + 14)];
        else if (f === 'w') pool = [Math.min(hx + hw + 22, px + P - pw - 14), cyp];
        else pool = [Math.max(hx - pw - 22, px + 14), cyp];
        if (dry(pool[0], pool[1], pw, ph)) b.paint.push(['rr', pool[0], pool[1], pw, ph, 7, '#4fc3dc', '#eef3f5']); else pool = null;
      }
      for (let k = 0; k < 3; k++) {
        const x = px + 24 + R() * (P - 48), y = py + 24 + R() * (P - 48);
        if (x > hx - 26 && x < hx + hw + 26 && y > hy - 26 && y < hy + hh + 26) continue;
        if (pool && x > pool[0] - 24 && x < pool[0] + 78 && y > pool[1] - 24 && y < pool[1] + 54) continue;
        natural(biome === 2 ? 'spine' : biome === 1 ? (R() < 0.5 ? 'palm' : 'cactus') : (R() < 0.7 ? oak() : 'bush'), x, y, 0.85);
      }
    }
  } else if (kind === 'farm') {
    const crops = ['#d9c26a', '#86b34f', '#8a6a4a', '#b5cf6b', '#c9a24f', '#a491d1', '#6f9e45'];
    const fx0 = x0 + (b.v ? ROAD + 14 : 14), fy0 = y0 + (b.h ? ROAD + 14 : 14);
    const fw = x0 + BLOCK - 14 - fx0, fh = y0 + BLOCK - 14 - fy0;
    const sx = Math.round(fw * (0.35 + R() * 0.3));
    const halves = [[fx0, fy0, sx - 8, fh], [fx0 + sx + 8, fy0, fw - sx - 8, fh]];
    const fields = [];
    for (const [x, y, w, h] of halves) {
      if (R() < 0.6) { const sy = Math.round(h * (0.35 + R() * 0.3)); fields.push([x, y, w, sy - 8], [x, y + sy + 8, w, h - sy - 8]); }
      else fields.push([x, y, w, h]);
    }
    for (const f of fields) b.paint.push(['field', f[0], f[1], f[2], f[3], pick(crops, R()), R() < 0.5]);
    const barnF = fields[(R() * fields.length) | 0];
    if (R() < 0.6 && dry(barnF[0] + 20, barnF[1] + 20, 120, 80)) {
      addBuilding({ x: barnF[0] + 20, y: barnF[1] + 20, w: 120, h: 76 }, 50, ['#a8382c', '#e4d9c6'], 'house');
      b.paint.push(['r', barnF[0] + 10, barnF[1] + 10, 150, 100, '#9c8c6c']);
    }
    for (let i = 0; i < 6; i++) { const f = fields[(R() * fields.length) | 0]; const x = f[0] + 30 + R() * (f[2] - 60), y = f[1] + 30 + R() * (f[3] - 60); if (f[2] > 70 && f[3] > 70 && !b.buildings.some(B => x > B.x - 16 && x < B.x + B.w + 16 && y > B.y - 16 && y < B.y + B.h + 16)) natural('hay', x, y); }
    scatter(10, (x, y) => { if (fields.some(f => x > f[0] - 4 && x < f[0] + f[2] + 4 && y > f[1] - 4 && y < f[1] + f[3] + 4)) return; natural(oak(), x, y); }, 30);
  } else if (kind === 'forest' || kind === 'pines') {
    scatter(kind === 'pines' ? 70 : 62, (x, y) => natural(kind === 'pines' ? (R() < 0.9 ? 'spine' : 'srock') : (R() < 0.62 ? oak() : R() < 0.85 ? 'pine' : 'bush'), x, y), 32);
  } else if (kind === 'meadow') {
    b.paint.push(['dots', x0 + 20, y0 + 20, BLOCK - 40, BLOCK - 40, 90]);
    scatter(12, (x, y) => natural(R() < 0.6 ? oak() : 'bush', x, y), 40);
    scatter(5, (x, y) => natural('rock', x, y, 0.8), 40);
  } else if (kind === 'stunt') {
    const dirt = biome === 1 ? 'rgba(186,140,86,0.75)' : biome === 2 ? 'rgba(206,216,222,0.9)' : 'rgba(150,118,80,0.8)';
    b.paint.push(['c', ccx, ccy, 210, dirt]);
    const n = 2 + ((R() * 2) | 0);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = 30 + R() * 110, x = ccx + Math.cos(a) * d, y = ccy + Math.sin(a) * d, ra = Math.round(R() * 8) * Math.PI / 4;
      if (!dry(x - 50, y - 50, 100, 100) || b.ramps.some(r => dist2(r.x, r.y, x, y) < 110 * 110)) continue;
      b.ramps.push({ x, y, a: ra, len: 84, wid: 54 });
      for (let k = 0; k < 3; k++) b.coins.push({ x: x + Math.cos(ra) * (150 + k * 50), y: y + Math.sin(ra) * (150 + k * 50), air: true });
    }
    scatter(6, (x, y) => { if (Math.hypot(x - ccx, y - ccy) > 230) natural(biome === 2 ? 'srock' : 'rock', x, y); }, 40);
  } else if (kind === 'desert') {
    scatter(26, (x, y) => {
      const w = waterVal(x, y);
      natural(w > -0.08 ? 'palm' : R() < 0.45 ? 'cactus' : R() < 0.6 ? 'dry' : 'rock', x, y);
    }, 36);
  } else if (kind === 'mesa') {
    for (let i = 0; i < 3; i++) {
      const w = 110 + R() * 140, h = 100 + R() * 140, x = lx + 20 + R() * (LOT - 40 - w), y = ly + 20 + R() * (LOT - 40 - h);
      if (!dry(x, y, w, h) || b.buildings.some(B => x < B.x + B.w + 30 && x + w > B.x - 30 && y < B.y + B.h + 30 && y + h > B.y - 30)) continue;
      addBuilding({ x, y, w, h }, 60 + R() * 110, ['#c98a5a', '#9a5f3c'], 'rock');
    }
    scatter(10, (x, y) => { if (!b.rects.some(r => x > r.x - 20 && x < r.x + r.w + 20 && y > r.y - 20 && y < r.y + r.h + 20)) natural(R() < 0.5 ? 'dry' : 'cactus', x, y); }, 36);
  } else if (kind === 'cabin') {
    const cx = lx + 150 + R() * 200, cy = ly + 150 + R() * 200;
    if (dry(cx, cy, 110, 80)) {
      addBuilding({ x: cx, y: cy, w: 110, h: 80 }, 44, ['#eef3f6', '#7a5136'], 'house');
      b.paint.push(['r', cx - 16, cy - 16, 142, 112, '#d8dee2']);
    }
    scatter(40, (x, y) => { if (!(x > cx - 40 && x < cx + 150 && y > cy - 40 && y < cy + 120)) natural('spine', x, y); }, 34);
  } else {
    scatter(16, (x, y) => natural(treeFor(), x, y), 40);
  }

  // ---- street trees on sidewalks ----
  if (b.walk && kind !== 'parking') {
    const tt = biome === 2 ? 'spine' : biome === 1 ? 'palm' : 'oak0';
    for (let t = 52; t < LOT - 30; t += 94) {
      if (b.h) natural(tt === 'oak0' ? oak() : tt, lx + t, ly + 9, 0.62);
      if (b.v) natural(tt === 'oak0' ? oak() : tt, lx + 9, ly + t + 30, 0.62);
    }
  }

  // ---- road extras ----
  const laneV = (dirSouth) => x0 + ROAD / 2 + (dirSouth ? -LANE : LANE);
  const laneH = (dirEast) => y0 + ROAD / 2 + (dirEast ? LANE : -LANE);
  if ((b.v || b.h) && R() < 0.32) {
    const vert = b.v && (!b.h || R() < 0.5), lane = (R() < 0.5 ? -1 : 1) * LANE;
    for (let i = 0; i < 5; i++) {
      const t = ROAD + 140 + i * 56;
      b.coins.push(vert ? { x: x0 + ROAD / 2 + lane, y: y0 + t } : { x: x0 + t, y: y0 + ROAD / 2 + lane });
    }
  }
  if (dens === 0 && (b.v || b.h) && R() < 0.11) {
    const vert = b.v && (!b.h || R() < 0.5), fw = R() < 0.5;
    if (vert) b.ramps.push({ x: laneV(fw), y: y0 + ROAD + 200, a: fw ? Math.PI / 2 : -Math.PI / 2, len: 84, wid: 50 });
    else b.ramps.push({ x: x0 + ROAD + 200, y: laneH(fw), a: fw ? 0 : Math.PI, len: 84, wid: 50 });
  }
  if (((b.v && b.vHw) || (b.h && b.hHw)) && R() < 0.16) {
    const vert = b.v && b.vHw && (!(b.h && b.hHw) || R() < 0.5), fw = R() < 0.5;
    if (vert) b.pads.push({ x: laneV(fw), y: y0 + ROAD + 330, a: fw ? Math.PI / 2 : -Math.PI / 2 });
    else b.pads.push({ x: x0 + ROAD + 330, y: laneH(fw), a: fw ? 0 : Math.PI });
  }
  if (((b.v && b.vHw) || (b.h && b.hHw)) && R() < 0.09) {
    const vert = b.v && b.vHw && (!(b.h && b.hHw) || R() < 0.5);
    if (vert) b.traps.push({ x: x0 + ROAD / 2, y: y0 + ROAD + LOT / 2, axis: 1, px: x0 - 14, py: y0 + ROAD + LOT / 2, flash: 0 });
    else b.traps.push({ x: x0 + ROAD + LOT / 2, y: y0 + ROAD / 2, axis: 0, px: x0 + ROAD + LOT / 2, py: y0 - 14, flash: 0 });
  }
  if (dens >= 1 || b.vHw || b.hHw) {
    if (b.inter && dens >= 1) b.lamps.push([lx + 9, ly + 9]);
    if (b.v && (dens >= 1 || b.vHw)) b.lamps.push([lx + 9, ly + LOT / 2]);
    if (b.h && (dens >= 1 || b.hHw)) b.lamps.push([lx + LOT / 2, ly + 9]);
  }
  if (b.inter && dens >= 1) {
    const n = [hSeg(bx, by), vSeg(bx, by), hSeg(bx - 1, by), vSeg(bx, by - 1)].filter(Boolean).length;
    b.light = n >= 3;
  }
  const spanScan = (vert) => {
    const out = []; let s = -1;
    for (let t = ROAD - 8; t <= BLOCK + 8; t += 16) {
      let w = false;
      for (const o of [8, ROAD / 2, ROAD - 8]) {
        if (waterVal(vert ? x0 + o : x0 + t, vert ? y0 + t : y0 + o) > -0.012) { w = true; break; }
      }
      if (w && s < 0) s = t;
      if (!w && s >= 0) { out.push([Math.max(ROAD, s - 20), Math.min(BLOCK, t + 4)]); s = -1; }
    }
    if (s >= 0) out.push([Math.max(ROAD, s - 20), BLOCK]);
    return out.filter(o => o[1] - o[0] > 8);
  };
  if (b.v) { b.bridgeV = spanScan(true); for (const [t0, t1] of b.bridgeV) b.rects.push({ x: x0 - 6, y: y0 + t0, w: 6, h: t1 - t0 }, { x: x0 + ROAD, y: y0 + t0, w: 6, h: t1 - t0 }); }
  if (b.h) { b.bridgeH = spanScan(false); for (const [t0, t1] of b.bridgeH) b.rects.push({ x: x0 + t0, y: y0 - 6, w: t1 - t0, h: 6 }, { x: x0 + t0, y: y0 + ROAD, w: t1 - t0, h: 6 }); }
  b.coins = b.coins.filter(c => c.air || !wet(c.x, c.y) || isRoadAt(c.x, c.y));
  b.coins.forEach((c, i) => { c.id = bkey(bx, by) * 32 + i; });
  return b;
}

function pruneWorld() {
  if (blocks.size > 340) {
    const arr = [...blocks.values()].sort((a, b) => a.seen - b.seen);
    for (let i = 0; i < arr.length - 260; i++) blocks.delete(bkey(arr[i].bx, arr[i].by));
  }
  const withCv = [];
  for (const b of blocks.values()) if (b.cv) withCv.push(b);
  if (withCv.length > 110) {
    withCv.sort((a, b) => a.seen - b.seen);
    for (let i = 0; i < withCv.length - 90; i++) withCv[i].cv = null;
  }
  if (minis.size > 5200) { let n = 0; for (const k of minis.keys()) { minis.delete(k); if (++n > 1400) break; } }
}

// ---------- ground painting (cached per block, half resolution) ----------
const GRASS = [92, 148, 70], DRYGRASS = [128, 156, 76], DESERT = [220, 188, 126], SNOW = [234, 240, 245];
const SAND = [226, 206, 152], SNOWSHORE = [212, 224, 232];
const WATER_S = [86, 180, 202], WATER_D = [28, 92, 142], ICE_S = [200, 230, 243], ICE_D = [150, 196, 224];
const SCRATCH = makeCanvas(NPX, NPX);
const SCTX = SCRATCH.getContext('2d', { willReadFrequently: true });

function groundRGB(t) {
  if (t > 0.555) { const k = clamp((t - 0.555) / 0.045, 0, 1); return [lerp(DRYGRASS[0], DESERT[0], k), lerp(DRYGRASS[1], DESERT[1], k), lerp(DRYGRASS[2], DESERT[2], k)]; }
  if (t < 0.43) { const k = clamp((0.43 - t) / 0.045, 0, 1); return [lerp(GRASS[0], SNOW[0], k), lerp(GRASS[1], SNOW[1], k), lerp(GRASS[2], SNOW[2], k)]; }
  const k = clamp((t - 0.47) / 0.085, 0, 1);
  return [lerp(GRASS[0], DRYGRASS[0], k), lerp(GRASS[1], DRYGRASS[1], k), lerp(GRASS[2], DRYGRASS[2], k)];
}

function paintBlock(b) {
  const g = SCTX, N = NPX;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, N, N);
  g.setTransform(CS, 0, 0, CS, -b.x0 * CS, -b.y0 * CS);
  const R = rng(b.bx * 7919 + b.by * 104729);
  for (const op of b.paint) {
    switch (op[0]) {
      case 'r': g.fillStyle = op[5]; g.fillRect(op[1], op[2], op[3], op[4]); break;
      case 'rr': g.fillStyle = op[6]; g.beginPath(); roundRect(g, op[1], op[2], op[3], op[4], op[5]); g.fill(); if (op[7]) { g.strokeStyle = op[7]; g.lineWidth = 4; g.stroke(); } break;
      case 'c': g.fillStyle = op[4]; g.beginPath(); g.arc(op[1], op[2], op[3], 0, TAU); g.fill(); break;
      case 'l': g.strokeStyle = op[6]; g.lineWidth = op[5]; g.lineCap = 'round'; g.beginPath(); g.moveTo(op[1], op[2]); g.lineTo(op[3], op[4]); g.stroke(); break;
      case 'ring': g.strokeStyle = op[5]; g.lineWidth = op[4]; g.beginPath(); g.arc(op[1], op[2], op[3], 0, TAU); g.stroke(); break;
      case 'field': {
        const [, x, y, w, h, col, vert] = op;
        if (w < 10 || h < 10) break;
        g.fillStyle = col; g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(0,0,0,0.13)';
        if (vert) for (let xx = x + 4; xx < x + w; xx += 12) g.fillRect(xx, y, 4, h);
        else for (let yy = y + 4; yy < y + h; yy += 12) g.fillRect(x, yy, w, 4);
        g.strokeStyle = 'rgba(70,55,30,0.35)'; g.lineWidth = 3; g.strokeRect(x, y, w, h);
        break;
      }
      case 'dots': {
        const cols = ['#f5f0e1', '#f2c94c', '#e46b8a', '#b38bd9'];
        for (let i = 0; i < op[5]; i++) { g.fillStyle = cols[i % 4]; g.fillRect(op[1] + R() * op[3], op[2] + R() * op[4], 3, 3); }
        break;
      }
    }
  }
  const img = g.getImageData(0, 0, N, N), d = img.data;
  // coarse water/temperature grid, bilinearly interpolated
  const G = 16, M = Math.ceil((BLOCK + PAD) / G) + 2;
  const wv = new Float32Array(M * M), tv = new Float32Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    wv[j * M + i] = waterVal(b.x0 + i * G, b.y0 + j * G);
    tv[j * M + i] = tempAt(b.x0 + i * G, b.y0 + j * G);
  }
  const step = 1 / CS, snowy = b.biome === 2;
  const lot = b.lotCol, walk = b.walk;
  for (let py = 0; py < N; py++) {
    const wy = py * step, gy = wy / G, j0 = gy | 0, fy = gy - j0;
    for (let px = 0; px < N; px++) {
      const wx = px * step, gx = wx / G, i0 = gx | 0, fx = gx - i0;
      const a = j0 * M + i0;
      const w = (wv[a] * (1 - fx) + wv[a + 1] * fx) * (1 - fy) + (wv[a + M] * (1 - fx) + wv[a + M + 1] * fx) * fy;
      const det = DETAIL[((b.x0 + wx) & 255) | (((b.y0 + wy) & 255) << 8)];
      const o = (py * N + px) * 4;
      let r, gg, bb;
      if (w > 0) {
        const k = clamp(w / 0.07, 0, 1), S = snowy ? ICE_S : WATER_S, D = snowy ? ICE_D : WATER_D;
        r = lerp(S[0], D[0], k) + det * 7; gg = lerp(S[1], D[1], k) + det * 7; bb = lerp(S[2], D[2], k) + det * 9;
        if (!snowy && w < 0.006) { r += 30; gg += 30; bb += 25; }
        d[o] = r; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = 255;
        continue;
      }
      if (w > -0.009) {
        const S = snowy ? SNOWSHORE : SAND, wetk = w > -0.003 ? 0.82 : 1;
        d[o] = (S[0] + det * 10) * wetk; d[o + 1] = (S[1] + det * 10) * wetk; d[o + 2] = (S[2] + det * 8) * wetk; d[o + 3] = 255;
        continue;
      }
      const inLot = wx >= ROAD && wx < BLOCK && wy >= ROAD && wy < BLOCK;
      if (inLot && lot) {
        if (walk && (wx < ROAD + 16 || wx >= BLOCK - 16 || wy < ROAD + 16 || wy >= BLOCK - 16)) {
          const seam = (wx % 24 < 2 || wy % 24 < 2) ? -18 : 0;
          r = 204 + seam + det * 6; gg = 199 + seam + det * 6; bb = 189 + seam + det * 6;
        } else { r = lot[0] + det * 9; gg = lot[1] + det * 9; bb = lot[2] + det * 8; }
      } else {
        const t = (tv[a] * (1 - fx) + tv[a + 1] * fx) * (1 - fy) + (tv[a + M] * (1 - fx) + tv[a + M + 1] * fx) * fy;
        const c = groundRGB(t);
        r = c[0] + det * 16; gg = c[1] + det * 18; bb = c[2] + det * 12;
      }
      const al = d[o + 3];
      if (al) { const f = al / 255; r = d[o] * f + r * (1 - f); gg = d[o + 1] * f + gg * (1 - f); bb = d[o + 2] * f + bb * (1 - f); }
      d[o] = r; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = 255;
    }
  }
  const cv = makeCanvas(N, N);
  cv.getContext('2d').putImageData(img, 0, 0);
  b.cv = cv;
}

// ---------- minimap tiles (cheap, independent of full block generation) ----------
const MINI = 32;
const minis = new Map();
function miniTile(bx, by) {
  const k = bkey(bx, by);
  let m = minis.get(k);
  if (m) return m;
  m = makeCanvas(MINI, MINI);
  const g = m.getContext('2d'), img = g.createImageData(MINI, MINI), d = img.data;
  const dens = density(bx, by);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    const wx = bx * BLOCK + (i + 0.5) * 40, wy = by * BLOCK + (j + 0.5) * 40;
    const w = waterVal(wx, wy), t = tempAt(wx, wy);
    let c;
    if (w > 0) c = biomeOf(t) === 2 ? [186, 218, 236] : [64, 146, 194];
    else if (w > -0.009) c = [222, 204, 150];
    else {
      const lot = i * 40 >= ROAD && j * 40 >= ROAD;
      if (lot && dens === 2) c = [154, 152, 150];
      else if (lot && dens === 1) c = [150, 176, 132];
      else c = groundRGB(t);
    }
    for (let yy = 0; yy < 2; yy++) for (let xx = 0; xx < 2; xx++) {
      const o = ((j * 2 + yy) * MINI + i * 2 + xx) * 4;
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const r = (ROAD / BLOCK) * MINI;
  const hwV = roadLevel(bx) === 0, hwH = roadLevel(by) === 0;
  g.fillStyle = '#f7f3ea';
  if (interAt(bx, by)) g.fillRect(0, 0, r, r);
  if (vSeg(bx, by)) { g.fillStyle = hwV ? '#ffd36b' : '#f7f3ea'; g.fillRect(0, r - 0.5, r, MINI - r + 0.5); }
  if (hSeg(bx, by)) { g.fillStyle = hwH ? '#ffd36b' : '#f7f3ea'; g.fillRect(r - 0.5, 0, MINI - r + 0.5, r); }
  minis.set(k, m);
  return m;
}

// ---------- district names ----------
const NAME_A = ['Amber', 'Cedar', 'Copper', 'Maple', 'Willow', 'Harbor', 'Sunset', 'Raven', 'Echo', 'Juniper', 'Marlow', 'Ashford', 'Bramble', 'Falcon', 'Granite', 'Hollow', 'Ivory', 'Kestrel', 'Larkspur', 'Mistral', 'Nova', 'Opal', 'Pioneer', 'Quarry', 'Rosewood', 'Silver', 'Thistle', 'Umber', 'Velvet', 'Wren', 'Linden', 'Saffron', 'Coral', 'Briar', 'Elm', 'Foxglove'];
const NAME_B = {
  city: ['District', 'Heights', 'Center', 'Square', 'Quarter'], suburb: ['Grove', 'Park', 'Hills', 'Gardens', 'Village'],
  rural: ['Fields', 'Valley', 'Woods', 'Meadows', 'Farms'], desert: ['Dunes', 'Mesa', 'Flats', 'Canyon', 'Basin'],
  snow: ['Peaks', 'Ridge', 'Tundra', 'Pass', 'Glacier'], lake: ['Lake', 'Bay', 'Shores'],
};
function districtAt(x, y) {
  const S = BLOCK * 5, o = S / 2, dx = Math.floor((x + o) / S), dy = Math.floor((y + o) / S);
  const cx = dx * S, cy = dy * S;
  if (Math.hypot(cx, cy) < 2600) return { key: 'dt', name: 'Downtown' };
  const u = urbanAt(cx, cy), t = tempAt(cx, cy), w = waterVal(cx, cy);
  const type = w > 0 ? 'lake' : u > 0.6 ? 'city' : u > 0.5 ? 'suburb' : t > 0.6 ? 'desert' : t < 0.385 ? 'snow' : 'rural';
  const B = NAME_B[type];
  return { key: dx + ',' + dy, name: NAME_A[Math.floor(hash2(dx, dy, 77) * NAME_A.length)] + ' ' + B[Math.floor(hash2(dx, dy, 78) * B.length)] };
}

// ---------- surfaces (for car physics) ----------
const SURF = {
  road: { grip: 1, drag: 0, max: 1, track: 0 },
  concrete: { grip: 0.95, drag: 0.05, max: 0.95, track: 0 },
  grass: { grip: 0.62, drag: 0.5, max: 0.62, track: 1 },
  dirt: { grip: 0.7, drag: 0.3, max: 0.78, track: 1 },
  sand: { grip: 0.55, drag: 0.65, max: 0.56, track: 2 },
  snow: { grip: 0.45, drag: 0.35, max: 0.72, track: 3 },
  ice: { grip: 0.12, drag: 0.02, max: 1, track: 0 },
  water: { grip: 0.3, drag: 3.2, max: 0.2, track: 0 },
  snowroad: { grip: 0.78, drag: 0, max: 1, track: 0 },
};
function surfaceAt(x, y) {
  const b = blockAt(x, y), lx = x - b.x0, ly = y - b.y0;
  const road = lx < ROAD && ly < ROAD ? b.inter : lx < ROAD ? b.v : ly < ROAD ? b.h : false;
  if (road) return b.biome === 2 ? 'snowroad' : 'road';
  const w = waterVal(x, y);
  const snowy = biomeOf(tempAt(x, y)) === 2;
  if (w > 0) return snowy ? 'ice' : 'water';
  if (w > -0.009) return snowy ? 'snow' : 'sand';
  if (lx >= ROAD && ly >= ROAD && b.lotCol) {
    if (b.walk && (lx < ROAD + 16 || lx >= BLOCK - 16 || ly < ROAD + 16 || ly >= BLOCK - 16)) return 'concrete';
    if (b.kind === 'city' || b.kind === 'parking' || b.kind === 'station') return 'concrete';
  }
  if (b.kind === 'stunt' && Math.hypot(x - b.lx - LOT / 2, y - b.ly - LOT / 2) < 210) return b.biome === 2 ? 'snow' : 'dirt';
  const bi = biomeOf(tempAt(x, y));
  return bi === 1 ? 'sand' : bi === 2 ? 'snow' : 'grass';
}
