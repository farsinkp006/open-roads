'use strict';
// ---------- procedurally drawn sprites: trees, cars, light glows ----------

// ===== trees / props (64x64 canvas, canopy radius 28) =====
const TREE_PALS = [
  ['#2f5f2c', '#3f7a35', '#5c9a45'],
  ['#2c5a35', '#3b7444', '#62a05a'],
  ['#4a5d23', '#64782d', '#8a9c3f'],
  ['#7a4a1e', '#a0622a', '#c98a3c'], // autumn
];
const TREE_SPR = {};

function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function starShape(g, cx, cy, n, r1, r2, rot) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = rot + (i * Math.PI) / n;
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath(); g.fill();
}

function makeTreeSprite(type) {
  const c = makeCanvas(64, 64), g = c.getContext('2d');
  const R = rng(type.length * 977 + type.charCodeAt(0));
  if (type.startsWith('oak')) {
    const pal = TREE_PALS[+type[3] || 0];
    g.fillStyle = pal[0]; circ(g, 32, 32, 28);
    g.fillStyle = pal[1];
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.3; circ(g, 32 + Math.cos(a) * 12, 32 + Math.sin(a) * 12, 13); }
    circ(g, 32, 32, 14);
    g.fillStyle = pal[2];
    for (let i = 0; i < 5; i++) { const a = -2.7 + i * 0.45; circ(g, 29 + Math.cos(a) * 12, 29 + Math.sin(a) * 12, 7.5); }
    circ(g, 26, 26, 7);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 9; i++) circ(g, 32 + (R() - 0.5) * 40, 32 + (R() - 0.5) * 40, 1.6);
  } else if (type === 'pine' || type === 'spine') {
    const snow = type === 'spine';
    g.fillStyle = '#1d4632'; starShape(g, 32, 32, 10, 28, 17, 0);
    g.fillStyle = snow ? '#e9f2f6' : '#2a5f43'; starShape(g, 32, 32, 9, 21, 12, 0.3);
    g.fillStyle = snow ? '#2d6146' : '#377552'; starShape(g, 32, 32, 8, 14, 8, 0.1);
    g.fillStyle = snow ? '#ffffff' : '#4c8f63'; starShape(g, 32, 32, 6, 7, 4, 0.5);
  } else if (type === 'cactus') {
    g.fillStyle = '#3f7434';
    circ(g, 15, 34, 7); circ(g, 49, 30, 7);
    g.fillRect(15, 31, 34, 6);
    g.fillStyle = '#4f8a3c'; circ(g, 32, 32, 13);
    g.strokeStyle = '#2f5d29'; g.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.beginPath(); g.moveTo(32, 32); g.lineTo(32 + Math.cos(a) * 12, 32 + Math.sin(a) * 12); g.stroke(); }
    g.fillStyle = '#7fbf5f'; circ(g, 29, 29, 4);
    g.fillStyle = '#ff6f91'; circ(g, 33, 31, 2.5);
  } else if (type === 'rock' || type === 'srock') {
    g.fillStyle = '#77736d';
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = 21 + R() * 7; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
    g.closePath(); g.fill();
    g.fillStyle = type === 'srock' ? '#f1f5f8' : '#9a958d';
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.4, r = 11 + R() * 6; g.lineTo(27 + Math.cos(a) * r, 27 + Math.sin(a) * r); }
    g.closePath(); g.fill();
  } else if (type === 'bush') {
    g.fillStyle = '#4a7a38';
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; circ(g, 32 + Math.cos(a) * 11, 32 + Math.sin(a) * 11, 12); }
    g.fillStyle = '#6a9e4c'; circ(g, 28, 28, 9);
    g.fillStyle = '#e46b8a'; for (let i = 0; i < 5; i++) circ(g, 32 + (R() - 0.5) * 34, 32 + (R() - 0.5) * 34, 2);
  } else if (type === 'dry') {
    g.strokeStyle = '#8b6b42'; g.lineWidth = 2.2; g.lineCap = 'round';
    for (let i = 0; i < 14; i++) { const a = R() * TAU, r = 12 + R() * 16; g.beginPath(); g.moveTo(32, 32); g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); g.stroke(); }
    g.fillStyle = '#a5834f'; circ(g, 32, 32, 6);
  } else if (type === 'palm') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      g.save(); g.translate(32, 32); g.rotate(a);
      const gr = g.createLinearGradient(0, 0, 30, 0); gr.addColorStop(0, '#2f6b2a'); gr.addColorStop(1, '#6db04a');
      g.fillStyle = gr; g.beginPath(); g.ellipse(15, 0, 16, 5.5, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(20,50,20,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(2, 0); g.lineTo(29, 0); g.stroke();
      g.restore();
    }
    g.fillStyle = '#7a5a34'; circ(g, 32, 32, 5);
  } else if (type === 'hay') {
    g.fillStyle = '#d9b55a'; circ(g, 32, 32, 26);
    g.strokeStyle = '#b28a3a'; g.lineWidth = 2;
    g.beginPath(); for (let a = 0; a < 18; a += 0.2) { const r = a * 1.35; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.stroke();
  }
  // night silhouette
  const s = makeCanvas(64, 64), sg = s.getContext('2d');
  sg.drawImage(c, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#080c1c'; sg.fillRect(0, 0, 64, 64);
  return { c, s };
}
function treeSprite(type) { return TREE_SPR[type] || (TREE_SPR[type] = makeTreeSprite(type)); }

// ===== cars =====
const CAR_SHAPES = {
  sport: { len: 46, wid: 22, wl: 9, ww: 5, fx: 14, rx: -13, wy: 9.5 },
  muscle: { len: 50, wid: 24, wl: 10, ww: 6, fx: 16, rx: -15, wy: 10.5 },
  buggy: { len: 40, wid: 24, wl: 11, ww: 7, fx: 13, rx: -12, wy: 12.5 },
  truck: { len: 64, wid: 28, wl: 11, ww: 6, fx: 23, rx: -21, wy: 12.5 },
  ev: { len: 47, wid: 23, wl: 9, ww: 5, fx: 15, rx: -14, wy: 10 },
  sedan: { len: 44, wid: 21, wl: 8, ww: 5, fx: 13, rx: -13, wy: 9 },
  hatch: { len: 38, wid: 20, wl: 8, ww: 5, fx: 11, rx: -11, wy: 8.5 },
  van: { len: 50, wid: 23, wl: 9, ww: 5, fx: 16, rx: -15, wy: 10 },
  taxi: { len: 44, wid: 21, wl: 8, ww: 5, fx: 13, rx: -13, wy: 9 },
  pickup: { len: 50, wid: 23, wl: 9, ww: 6, fx: 16, rx: -15, wy: 10 },
  bus: { len: 92, wid: 28, wl: 10, ww: 6, fx: 34, rx: -28, wy: 12 },
  police: { len: 46, wid: 22, wl: 8, ww: 5, fx: 14, rx: -14, wy: 9.5 },
};
const SPR = 3; // sprite pixels per world unit
const CAR_SPR = new Map();

function carSprite(kind, color) {
  const key = kind + color;
  let s = CAR_SPR.get(key);
  if (s) return s;
  const S = CAR_SHAPES[kind], pad = 6;
  const w = S.len + pad * 2, h = S.wid + pad * 2;
  const c = makeCanvas(w * SPR, h * SPR), g = c.getContext('2d');
  g.scale(SPR, SPR); g.translate(w / 2, h / 2);
  drawCarBody(g, kind, color, S);
  s = { c, w, h };
  CAR_SPR.set(key, s);
  return s;
}

function drawCarBody(g, kind, color, S) {
  const L = S.len, W = S.wid, c = hexRgb(color);
  const mid = rgbStr(c), light = rgbStr(shadeRgb(c, 0.3)), dark = rgbStr(shadeRgb(c, -0.38));
  const bodyG = g.createLinearGradient(0, -W / 2, 0, W / 2);
  bodyG.addColorStop(0, light); bodyG.addColorStop(0.42, mid); bodyG.addColorStop(1, dark);
  const glass = g.createLinearGradient(-L / 2, -W / 2, L / 2, W / 2);
  glass.addColorStop(0, '#1c2733'); glass.addColorStop(0.55, '#4f6b85'); glass.addColorStop(1, '#16202a');
  const roofC = rgbStr(shadeRgb(c, 0.12));
  const outline = 'rgba(0,0,0,0.45)';

  const shell = (r) => { g.beginPath(); roundRect(g, -L / 2, -W / 2, L, W, r); g.fillStyle = bodyG; g.fill(); g.strokeStyle = outline; g.lineWidth = 0.8; g.stroke(); };
  const cabin = (x0, x1, inset, roofA, roofB, rr = 3.5) => {
    g.beginPath(); roundRect(g, x0, -W / 2 + inset, x1 - x0, W - inset * 2, rr); g.fillStyle = glass; g.fill();
    g.beginPath(); roundRect(g, roofA, -W / 2 + inset + 1.6, roofB - roofA, W - inset * 2 - 3.2, 2.5); g.fillStyle = roofC; g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(roofB + 1, -W / 2 + inset + 2, 1.2, W - inset * 2 - 4);
  };
  const lightsF = (y = W / 2 - 4.5, w = 3, h = 4.5) => { g.fillStyle = '#fff4c2'; g.beginPath(); roundRect(g, L / 2 - w - 0.6, -y - h / 2, w, h, 1); roundRect(g, L / 2 - w - 0.6, y - h / 2, w, h, 1); g.fill(); };
  const lightsR = (y = W / 2 - 4.5, w = 2.4, h = 4.5) => { g.fillStyle = '#b0101f'; g.beginPath(); roundRect(g, -L / 2 + 0.5, -y - h / 2, w, h, 1); roundRect(g, -L / 2 + 0.5, y - h / 2, w, h, 1); g.fill(); };
  const mirrors = (x) => { g.fillStyle = dark; g.fillRect(x, -W / 2 - 1.6, 2.2, 2); g.fillRect(x, W / 2 - 0.4, 2.2, 2); };

  switch (kind) {
    case 'sport': {
      shell(W * 0.36);
      if (color !== '#f1faee') { g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(-L / 2 + 1, -3.4, L - 2, 2); g.fillRect(-L / 2 + 1, 1.4, L - 2, 2); }
      cabin(-L * 0.26, L * 0.18, 2.6, -L * 0.14, L * 0.04);
      if (color !== '#f1faee') { g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(-L * 0.14, -3.4, L * 0.18, 2); g.fillRect(-L * 0.14, 1.4, L * 0.18, 2); }
      g.fillStyle = '#18181c'; g.fillRect(-L / 2 + 0.8, -W / 2 + 1.5, 3, W - 3); g.fillRect(-L / 2 + 3, -W / 2 + 1.5, 2, 1.6); g.fillRect(-L / 2 + 3, W / 2 - 3.1, 2, 1.6);
      lightsF(W / 2 - 4, 3, 4); lightsR(W / 2 - 4); mirrors(L * 0.14);
      break;
    }
    case 'muscle': {
      shell(W * 0.22);
      g.fillStyle = 'rgba(15,15,18,0.9)'; g.fillRect(-L / 2 + 1, -4.5, L - 2, 3); g.fillRect(-L / 2 + 1, 1.5, L - 2, 3);
      cabin(-L * 0.3, L * 0.1, 2.4, -L * 0.2, -L * 0.02);
      g.fillStyle = 'rgba(15,15,18,0.9)'; g.fillRect(-L * 0.2, -4.5, L * 0.18, 3); g.fillRect(-L * 0.2, 1.5, L * 0.18, 3);
      g.fillStyle = '#222'; g.beginPath(); roundRect(g, L * 0.2, -3, 9, 6, 1.5); g.fill();
      g.fillStyle = '#555'; g.fillRect(L * 0.2 + 1.5, -1.8, 6, 3.6);
      lightsF(W / 2 - 4.2, 2.6, 5); lightsR(W / 2 - 4.5, 2.6, 6); mirrors(L * 0.07);
      break;
    }
    case 'buggy': {
      g.fillStyle = '#2b2b2b'; g.fillRect(-L / 2 + 3, -W / 2 + 4, L - 6, W - 8);
      g.beginPath(); roundRect(g, -L * 0.34, -W * 0.3, L * 0.72, W * 0.6, 4); g.fillStyle = bodyG; g.fill(); g.strokeStyle = outline; g.lineWidth = 0.8; g.stroke();
      g.beginPath(); g.moveTo(L * 0.38, -W * 0.3); g.lineTo(L / 2, -W * 0.18); g.lineTo(L / 2, W * 0.18); g.lineTo(L * 0.38, W * 0.3); g.closePath(); g.fillStyle = mid; g.fill();
      g.fillStyle = '#1a1a1a'; g.beginPath(); roundRect(g, -L * 0.14, -W * 0.24, 8, 5.5, 1.5); roundRect(g, -L * 0.14, W * 0.24 - 5.5, 8, 5.5, 1.5); g.fill();
      g.strokeStyle = '#d9d9d9'; g.lineWidth = 1.5; g.beginPath();
      g.rect(-L * 0.22, -W * 0.34, L * 0.38, W * 0.68); g.moveTo(-L * 0.22, -W * 0.34); g.lineTo(L * 0.16, W * 0.34); g.moveTo(-L * 0.22, W * 0.34); g.lineTo(L * 0.16, -W * 0.34); g.stroke();
      g.fillStyle = '#6b6b6b'; g.fillRect(-L / 2 + 1, -4, 6, 8);
      g.fillStyle = '#222'; circ(g, -L / 2 + 1, 0, 4.5); g.fillStyle = '#555'; circ(g, -L / 2 + 1, 0, 2);
      g.fillStyle = '#fff4c2'; circ(g, L / 2 - 1.5, -4, 1.8); circ(g, L / 2 - 1.5, 4, 1.8);
      break;
    }
    case 'truck': {
      g.beginPath(); roundRect(g, -L / 2, -W / 2 + 0.5, L * 0.64, W - 1, 2); g.fillStyle = '#e7e6df'; g.fill(); g.strokeStyle = outline; g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 0.8; g.beginPath();
      for (let x = -L / 2 + 4; x < -L / 2 + L * 0.64; x += 4) { g.moveTo(x, -W / 2 + 1.5); g.lineTo(x, W / 2 - 1.5); } g.stroke();
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(-L / 2, W / 2 - 4, L * 0.64, 3.5);
      g.save(); g.translate(L * 0.33, 0);
      g.beginPath(); roundRect(g, -L * 0.16, -W / 2, L * 0.33, W, 4); g.fillStyle = bodyG; g.fill(); g.strokeStyle = outline; g.stroke();
      g.beginPath(); roundRect(g, L * 0.04, -W / 2 + 2.5, L * 0.07, W - 5, 2); g.fillStyle = glass; g.fill();
      g.restore();
      lightsF(W / 2 - 4, 2.4, 5); lightsR(W / 2 - 3, 1.6, 4); mirrors(L * 0.32);
      break;
    }
    case 'ev': {
      shell(W * 0.5);
      g.beginPath(); roundRect(g, -L * 0.3, -W / 2 + 2.6, L * 0.52, W - 5.2, 6); g.fillStyle = glass; g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-L * 0.24, -W / 2 + 5); g.lineTo(L * 0.12, -W / 2 + 5); g.stroke();
      g.strokeStyle = '#8ff7ff'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(L / 2 - 1.4, -W / 2 + 5); g.lineTo(L / 2 - 1.4, W / 2 - 5); g.stroke();
      g.strokeStyle = '#ff2a3d'; g.beginPath(); g.moveTo(-L / 2 + 1.2, -W / 2 + 4); g.lineTo(-L / 2 + 1.2, W / 2 - 4); g.stroke();
      mirrors(L * 0.18);
      break;
    }
    case 'van': {
      shell(W * 0.2);
      g.beginPath(); roundRect(g, L * 0.1, -W / 2 + 2, L * 0.24, W - 4, 3); g.fillStyle = glass; g.fill();
      g.beginPath(); roundRect(g, -L / 2 + 2, -W / 2 + 2.5, L * 0.62, W - 5, 2); g.fillStyle = roofC; g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-L / 2 + 4, -W / 2 + 4.5); g.lineTo(L * 0.08, -W / 2 + 4.5); g.moveTo(-L / 2 + 4, W / 2 - 4.5); g.lineTo(L * 0.08, W / 2 - 4.5); g.stroke();
      lightsF(); lightsR(); mirrors(L * 0.26);
      break;
    }
    case 'pickup': {
      shell(W * 0.2);
      g.fillStyle = '#2a2a2a'; g.fillRect(-L / 2 + 2.5, -W / 2 + 2.5, L * 0.42, W - 5);
      g.fillStyle = 'rgba(255,255,255,0.08)'; for (let x = -L / 2 + 5; x < -L / 2 + L * 0.42; x += 5) g.fillRect(x, -W / 2 + 3, 1, W - 6);
      cabin(-L * 0.04, L * 0.24, 2.2, 0, L * 0.1);
      lightsF(); lightsR(); mirrors(L * 0.18);
      break;
    }
    case 'bus': {
      g.beginPath(); roundRect(g, -L / 2, -W / 2, L, W, 4); g.fillStyle = '#f1f0ea'; g.fill(); g.strokeStyle = outline; g.stroke();
      g.fillStyle = mid; g.fillRect(-L / 2 + 1, -W / 2 + 0.6, L - 2, 3); g.fillRect(-L / 2 + 1, W / 2 - 3.6, L - 2, 3);
      g.fillStyle = glass; g.fillRect(L / 2 - 4, -W / 2 + 2, 3, W - 4);
      g.fillStyle = '#b8bcc2'; g.fillRect(-L * 0.25, -6, 14, 12); g.fillRect(L * 0.08, -5, 10, 10);
      g.fillStyle = '#9aa0a8'; g.fillRect(-L * 0.25 + 2, -4, 10, 8);
      lightsR(W / 2 - 4, 2, 4);
      break;
    }
    case 'police': {
      shell(W * 0.32);
      g.fillStyle = '#f4f4f4'; g.fillRect(-L * 0.08, -W / 2 + 0.6, L * 0.3, W - 1.2);
      cabin(-L * 0.28, L * 0.18, 2.4, -L * 0.18, L * 0.04);
      g.fillStyle = '#ff2d3c'; g.fillRect(-L * 0.08, -W / 2 + 4, 3, W / 2 - 4);
      g.fillStyle = '#2d6bff'; g.fillRect(-L * 0.08, 0, 3, W / 2 - 4);
      lightsF(); lightsR(); mirrors(L * 0.14);
      break;
    }
    default: { // sedan, hatch, taxi
      shell(W * 0.3);
      if (kind === 'hatch') cabin(-L * 0.44, L * 0.16, 2.3, -L * 0.36, L * 0.02);
      else cabin(-L * 0.32, L * 0.2, 2.3, -L * 0.2, L * 0.06);
      if (kind === 'taxi') {
        g.fillStyle = '#fffbe0'; g.strokeStyle = '#333'; g.lineWidth = 0.6; g.beginPath(); roundRect(g, -L * 0.1, -3.5, 5, 7, 1); g.fill(); g.stroke();
        g.fillStyle = '#222'; for (let i = 0; i < 6; i++) { g.fillRect(-L * 0.36 + i * 3, -W / 2 + 0.3, 1.5, 1.2); g.fillRect(-L * 0.36 + i * 3 + 1.5, W / 2 - 1.5, 1.5, 1.2); }
      }
      lightsF(); lightsR(); mirrors(L * 0.18);
    }
  }
}

function drawWheels(g, S, steer) {
  g.fillStyle = '#121214';
  const hw = S.wl / 2, hh = S.ww / 2;
  for (const sx of [S.fx, S.rx]) {
    for (const sy of [-S.wy, S.wy]) {
      if (sx === S.fx && steer) {
        g.save(); g.translate(sx, sy); g.rotate(steer); g.fillRect(-hw, -hh, S.wl, S.ww); g.restore();
      } else g.fillRect(sx - hw, sy - hh, S.wl, S.ww);
    }
  }
}

// ===== light / glow sprites =====
const GLOW = {};
function glowSprite(col) {
  if (GLOW[col]) return GLOW[col];
  const c = makeCanvas(64, 64), g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  const rgb = hexRgb(col);
  gr.addColorStop(0, rgbStr(rgb, 1)); gr.addColorStop(0.25, rgbStr(rgb, 0.55)); gr.addColorStop(1, rgbStr(rgb, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (GLOW[col] = c);
}

const CONE = (() => {
  const c = makeCanvas(256, 160), g = c.getContext('2d');
  const gr = g.createRadialGradient(0, 80, 4, 0, 80, 256);
  gr.addColorStop(0, 'rgba(255,248,225,1)'); gr.addColorStop(0.35, 'rgba(255,240,205,0.55)'); gr.addColorStop(1, 'rgba(255,235,200,0)');
  g.fillStyle = gr;
  try { g.filter = 'blur(5px)'; } catch (e) { /* no filter support */ }
  g.beginPath(); g.moveTo(0, 74); g.lineTo(250, 10); g.lineTo(250, 150); g.lineTo(0, 86); g.closePath(); g.fill();
  return c;
})();
