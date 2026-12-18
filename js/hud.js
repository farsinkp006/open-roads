'use strict';
// ---------- HUD: toasts, mission card, speedometer, minimap, world map, garage ----------
const $ = id => document.getElementById(id);

const HUD = {
  t: 0, dpr: 1,
  init() {
    this.mini = $('mini'); this.speedo = $('speedo'); this.big = $('bigmap');
    this.map = { cx: 0, cy: 0, s: 26 / BLOCK, drag: null };
    const bm = this.big;
    bm.addEventListener('pointerdown', e => { this.map.drag = { x: e.clientX, y: e.clientY, cx: this.map.cx, cy: this.map.cy, moved: 0 }; bm.setPointerCapture(e.pointerId); });
    bm.addEventListener('pointermove', e => {
      const d = this.map.drag; if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.moved = Math.max(d.moved, Math.abs(dx) + Math.abs(dy));
      this.map.cx = d.cx - dx / this.map.s; this.map.cy = d.cy - dy / this.map.s;
    });
    bm.addEventListener('pointerup', e => {
      const d = this.map.drag; this.map.drag = null;
      if (!d || d.moved > 6) return;
      const r = bm.getBoundingClientRect();
      const wx = this.map.cx + (e.clientX - r.left - r.width / 2) / this.map.s, wy = this.map.cy + (e.clientY - r.top - r.height / 2) / this.map.s;
      const n = nearestInter(wx, wy);
      if (!n) return;
      if (Missions.mapTarget && dist2(Missions.mapTarget.x, Missions.mapTarget.y, wx, wy) < (40 / this.map.s) ** 2) { Missions.mapTarget = null; this.toast('Waypoint cleared'); return; }
      Missions.mapTarget = ic(n); Missions.routeT = 0;
      this.toast('Waypoint set — follow the blue dots', 'cyan');
    });
    bm.addEventListener('wheel', e => { e.preventDefault(); this.zoomMap(e.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });
  },
  zoomMap(f) { this.map.s = clamp(this.map.s * f, 16 / BLOCK, 64 / BLOCK); },

  toast(text, kind = '', big = false) {
    const box = $('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + kind + (big ? ' big' : '');
    el.textContent = text;
    box.prepend(el);
    while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => el.classList.add('out'), big ? 2600 : 1700);
    setTimeout(() => el.remove(), big ? 3100 : 2200);
  },
  countdown(text, last) {
    const el = $('count');
    if (el.textContent !== text) { el.textContent = text; el.classList.remove('hide', 'pop'); void el.offsetWidth; el.classList.add('pop'); }
    if (last) setTimeout(() => el.classList.add('hide'), 700);
  },
  combo(c) {
    const el = $('combo');
    if (c.pts < 1) { el.classList.add('hide'); return; }
    el.classList.remove('hide');
    el.innerHTML = `<small>DRIFT ×${c.mult}</small>${Math.floor(c.pts).toLocaleString()}`;
  },

  update(dt, P) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.1;
    $('coinN').textContent = Save.d.coins.toLocaleString();
    const h = Math.floor(Game.tod), m = Math.floor((Game.tod - h) * 60);
    $('clock').textContent = `${h < 10 ? '0' : ''}${h}:${m < 10 ? '0' : ''}${m}`;
    $('wx').textContent = Game.rain > 0.3 ? (blockAt(P.x, P.y).biome === 2 ? 'Snow' : 'Rain') : Game.tod > 20.5 || Game.tod < 5 ? 'Night' : 'Clear';
    const a = Missions.active, card = $('mission');
    if (!a) { card.classList.add('hide'); }
    else {
      card.classList.remove('hide');
      card.style.setProperty('--mc', MISSION_INFO[a.type].color);
      $('mTitle').textContent = MISSION_INFO[a.type].title;
      const goal = Missions.goal();
      const dist = goal ? Math.hypot(goal.x - P.x, goal.y - P.y) / 10 : 0;
      $('mLine').textContent = a.type === 'race' ? `Checkpoint ${Math.min(a.idx + 1, a.cps.length)} of ${a.cps.length} · ${(dist / 1000).toFixed(2)} km` : `Drop-off · ${(dist / 1000).toFixed(2)} km away`;
      $('mTime').textContent = fmtTime(a.time);
      $('mTime').classList.toggle('low', a.time < 8);
    }
  },

  sizeCanvas(c, w, h) {
    const d = this.dpr;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return g;
  },

  drawSpeedo(P) {
    const S = this.speedo.clientWidth || 170, g = this.sizeCanvas(this.speedo, S, S);
    g.clearRect(0, 0, S, S);
    const cx = S / 2, cy = S / 2, R = S / 2 - 8;
    g.fillStyle = 'rgba(13,16,24,0.84)'; g.beginPath(); g.arc(cx, cy, R + 6, 0, TAU); g.fill();
    const maxK = Math.ceil((P.spec.maxSpeed * 0.36 * 1.34) / 40) * 40;
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, kmh = P.speed * 0.36;
    g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,0.1)'; g.beginPath(); g.arc(cx, cy, R - 2, a0, a1); g.stroke();
    g.strokeStyle = '#ff4d5e'; g.beginPath(); g.arc(cx, cy, R - 2, a0 + (a1 - a0) * (P.spec.maxSpeed * 0.36 / maxK), a1); g.stroke();
    g.strokeStyle = '#f4f1ea'; g.fillStyle = 'rgba(244,241,234,0.75)'; g.font = `600 ${S * 0.065}px Rubik, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k <= maxK; k += 20) {
      const a = a0 + (a1 - a0) * (k / maxK), major = k % 40 === 0, ca = Math.cos(a), sa = Math.sin(a);
      g.lineWidth = major ? 2.2 : 1.2;
      g.beginPath(); g.moveTo(cx + ca * (R - (major ? 14 : 9)), cy + sa * (R - (major ? 14 : 9))); g.lineTo(cx + ca * (R - 4), cy + sa * (R - 4)); g.stroke();
      if (major && (k % 80 === 0 || maxK <= 240)) g.fillText(k, cx + ca * (R - 26), cy + sa * (R - 26));
    }
    // nitro arc
    g.lineWidth = 5; g.lineCap = 'round';
    g.strokeStyle = 'rgba(58,209,255,0.15)'; g.beginPath(); g.arc(cx, cy, R - 40, a0, a1); g.stroke();
    if (P.nitro > 0.5) { g.strokeStyle = P.nitroOn ? '#9ff0ff' : '#3ad1ff'; g.beginPath(); g.arc(cx, cy, R - 40, a0, a0 + (a1 - a0) * (P.nitro / 100)); g.stroke(); }
    g.lineCap = 'butt';
    // needle
    const na = a0 + (a1 - a0) * clamp(kmh / maxK, 0, 1);
    g.strokeStyle = '#ff7a2f'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10); g.lineTo(cx + Math.cos(na) * (R - 12), cy + Math.sin(na) * (R - 12)); g.stroke();
    g.lineCap = 'butt';
    g.fillStyle = '#ff7a2f'; g.beginPath(); g.arc(cx, cy, 5, 0, TAU); g.fill();
    // readouts
    g.fillStyle = '#fff'; g.font = `${S * 0.2}px 'Russo One', Rubik, sans-serif`;
    g.fillText(Math.round(kmh), cx, cy + S * 0.2);
    g.fillStyle = 'rgba(244,241,234,0.6)'; g.font = `600 ${S * 0.06}px Rubik, sans-serif`;
    g.fillText(`KM/H · ${Game.gear}`, cx, cy + S * 0.32);
    // health bar
    const hw = S * 0.34, hx = cx - hw / 2, hy = cy + S * 0.39, hp = P.health / 100;
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(hx, hy, hw, 4);
    g.fillStyle = hp > 0.5 ? '#6fe28a' : hp > 0.25 ? '#ffc93c' : '#ff4d5e'; g.fillRect(hx, hy, hw * hp, 4);
  },

  drawMinimap(P, cars) {
    const S = this.mini.clientWidth || 180, g = this.sizeCanvas(this.mini, S, S);
    const k = MINI / BLOCK, half = S / 2 / k;
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, TAU); g.clip();
    g.fillStyle = '#2b3a2a'; g.fillRect(0, 0, S, S);
    const bx0 = Math.floor((P.x - half) / BLOCK), bx1 = Math.floor((P.x + half) / BLOCK);
    const by0 = Math.floor((P.y - half) / BLOCK), by1 = Math.floor((P.y + half) / BLOCK);
    let made = 0;
    for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
      if (!minis.has(bkey(bx, by)) && made++ > 5) continue;
      g.drawImage(miniTile(bx, by), Math.floor((bx * BLOCK - P.x) * k + S / 2), Math.floor((by * BLOCK - P.y) * k + S / 2), MINI + 1, MINI + 1);
    }
    const tx = (x) => (x - P.x) * k + S / 2, ty = (y) => (y - P.y) * k + S / 2;
    if (Missions.route) {
      g.strokeStyle = '#3ad1ff'; g.lineWidth = 3.5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(S / 2, S / 2);
      for (const p of Missions.route) g.lineTo(tx(p.x), ty(p.y));
      g.stroke();
    }
    g.fillStyle = 'rgba(30,30,36,0.7)';
    for (const c of cars) { const x = tx(c.x), y = ty(c.y); if (x > -4 && x < S + 4 && y > -4 && y < S + 4) g.fillRect(x - 1.5, y - 1.5, 3, 3); }
    g.restore();
    const marker = (x, y, col, sq) => {
      let mx = tx(x) - S / 2, my = ty(y) - S / 2;
      const d = Math.hypot(mx, my), lim = S / 2 - 9;
      if (d > lim) { mx *= lim / d; my *= lim / d; }
      g.fillStyle = col; g.strokeStyle = '#111'; g.lineWidth = 1.5; g.beginPath();
      if (sq) g.rect(S / 2 + mx - 5, S / 2 + my - 5, 10, 10); else g.arc(S / 2 + mx, S / 2 + my, 5.5, 0, TAU);
      g.fill(); g.stroke();
    };
    if (!Missions.active) for (const o of Missions.offers) marker(o.x, o.y, MISSION_INFO[o.type].color, o.type === 'delivery');
    const goal = Missions.goal();
    if (goal) marker(goal.x, goal.y, Missions.active ? MISSION_INFO[Missions.active.type].color : '#ff5ca8');
    g.save(); g.translate(S / 2, S / 2); g.rotate(P.a);
    g.fillStyle = '#fff'; g.strokeStyle = '#ff7a2f'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, -6); g.lineTo(-3, 0); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke();
    g.restore();
    g.strokeStyle = 'rgba(13,16,24,0.9)'; g.lineWidth = 4; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, TAU); g.stroke();
    g.fillStyle = '#ff7a2f'; g.font = "13px 'Russo One', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', S / 2, 12);
  },

  openMap(P) { this.map.cx = P.x; this.map.cy = P.y; },
  drawBigMap(P) {
    const c = this.big, W = c.clientWidth, H = c.clientHeight;
    if (!W || !H) return;
    const g = this.sizeCanvas(c, W, H), M = this.map, s = M.s;
    g.fillStyle = '#22301f'; g.fillRect(0, 0, W, H);
    const halfW = W / 2 / s, halfH = H / 2 / s;
    const bx0 = Math.floor((M.cx - halfW) / BLOCK), bx1 = Math.floor((M.cx + halfW) / BLOCK);
    const by0 = Math.floor((M.cy - halfH) / BLOCK), by1 = Math.floor((M.cy + halfH) / BLOCK);
    const t0 = performance.now(), bs = BLOCK * s;
    g.imageSmoothingEnabled = true;
    // ready tiles first, then generate missing ones nearest the centre within a time budget
    const todo = [];
    for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
      if (minis.has(bkey(bx, by))) g.drawImage(miniTile(bx, by), Math.floor((bx * BLOCK - M.cx) * s + W / 2), Math.floor((by * BLOCK - M.cy) * s + H / 2), Math.ceil(bs) + 1, Math.ceil(bs) + 1);
      else todo.push([bx, by, (bx + 0.5 - M.cx / BLOCK) ** 2 + (by + 0.5 - M.cy / BLOCK) ** 2]);
    }
    todo.sort((a, b) => a[2] - b[2]);
    for (const [bx, by] of todo) {
      if (performance.now() - t0 > 12) break;
      g.drawImage(miniTile(bx, by), Math.floor((bx * BLOCK - M.cx) * s + W / 2), Math.floor((by * BLOCK - M.cy) * s + H / 2), Math.ceil(bs) + 1, Math.ceil(bs) + 1);
    }
    const tx = x => (x - M.cx) * s + W / 2, ty = y => (y - M.cy) * s + H / 2;
    // district labels (sparser when zoomed out so they never pile up)
    const S5 = BLOCK * 5, every = S5 * s < 150 ? 2 : 1;
    g.font = "14px 'Russo One', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,255,255,0.72)'; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 4;
    for (let dy = Math.round((M.cy - halfH) / S5) - 1; dy <= Math.round((M.cy + halfH) / S5) + 1; dy++) {
      for (let dx = Math.round((M.cx - halfW) / S5) - 1; dx <= Math.round((M.cx + halfW) / S5) + 1; dx++) {
        if (every > 1 && mod(dx + dy, 2)) continue;
        const cx = dx * S5, cy = dy * S5, d = districtAt(cx, cy);
        if (d.key === 'dt' && !(dx === 0 && dy === 0)) continue;
        if (!minis.has(bkey(Math.floor(cx / BLOCK), Math.floor(cy / BLOCK)))) continue;
        g.strokeText(d.name, tx(cx), ty(cy)); g.fillText(d.name, tx(cx), ty(cy));
      }
    }
    if (Missions.route) {
      g.strokeStyle = '#3ad1ff'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(tx(P.x), ty(P.y));
      for (const p of Missions.route) g.lineTo(tx(p.x), ty(p.y));
      g.stroke();
    }
    g.font = "600 13px Rubik, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    const placed = [];
    const pin = (x, y, col, text) => {
      g.fillStyle = col; g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.arc(tx(x), ty(y), 8, 0, TAU); g.fill(); g.stroke();
      if (!text) return;
      const w = g.measureText(text).width + 8;
      let ly = ty(y) - 18;
      if (placed.some(r => Math.abs(r.x - tx(x)) < (r.w + w) / 2 && Math.abs(r.y - ly) < 16)) ly = ty(y) + 20;
      placed.push({ x: tx(x), y: ly, w });
      g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 4; g.strokeText(text, tx(x), ly); g.fillText(text, tx(x), ly);
    };
    if (!Missions.active) for (const o of Missions.offers) pin(o.x, o.y, MISSION_INFO[o.type].color, MISSION_INFO[o.type].title);
    const goal = Missions.goal();
    if (goal) pin(goal.x, goal.y, Missions.active ? MISSION_INFO[Missions.active.type].color : '#ff5ca8', Missions.active ? 'Objective' : 'Waypoint');
    g.save(); g.translate(tx(P.x), ty(P.y)); g.rotate(P.a);
    g.fillStyle = '#fff'; g.strokeStyle = '#ff7a2f'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(13, 0); g.lineTo(-8, -8); g.lineTo(-4, 0); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke();
    g.restore();
  },
};

// ---------- garage ----------
const Garage = {
  sel: null,
  build() {
    const box = $('cars');
    box.innerHTML = CARS.map(c => `
      <article class="car" id="car-${c.id}">
        <canvas class="prev" width="300" height="140"></canvas>
        <div class="cbody">
          <h3>${c.name}</h3>
          <p>${c.blurb}</p>
          <div class="stats">
            ${[['Top speed', c.maxSpeed / 830], ['Acceleration', c.accel / 830], ['Grip', c.grip / 10], ['Off-road', c.offroad / 0.85]].map(([n, v]) => `<div class="stat"><span>${n}</span><i><b style="width:${Math.round(v * 100)}%"></b></i></div>`).join('')}
          </div>
          <div class="swatches">${c.colors.map(col => `<button class="sw" data-car="${c.id}" data-col="${col}" style="--c:${col}" aria-label="Paint ${col}"></button>`).join('')}</div>
          <button class="act" data-car="${c.id}"></button>
        </div>
      </article>`).join('');
    box.addEventListener('click', e => {
      const sw = e.target.closest('.sw'), act = e.target.closest('.act');
      if (sw) { Save.d.colors[sw.dataset.car] = sw.dataset.col; Save.write(); if (Save.d.car === sw.dataset.car) Game.applyCar(); this.render(); }
      if (act) {
        const c = CARS.find(q => q.id === act.dataset.car);
        if (Save.d.owned.includes(c.id)) { Save.d.car = c.id; Save.write(); Game.applyCar(); this.render(); HUD.toast(`${c.name} ready`, 'good'); }
        else if (Save.d.coins >= c.price) { Save.d.coins -= c.price; Save.d.owned.push(c.id); Save.d.car = c.id; Save.write(); Game.applyCar(); this.render(); Sound.success(); HUD.toast(`Bought the ${c.name}!`, 'gold', true); }
        else HUD.toast(`Need ${c.price - Save.d.coins} more coins`, 'bad');
      }
    });
  },
  render() {
    $('gCoins').textContent = Save.d.coins.toLocaleString();
    for (const c of CARS) {
      const el = $('car-' + c.id), owned = Save.d.owned.includes(c.id), col = Save.d.colors[c.id] || c.colors[0];
      el.classList.toggle('owned', owned); el.classList.toggle('on', Save.d.car === c.id);
      const btn = el.querySelector('.act');
      btn.textContent = Save.d.car === c.id ? 'Driving now' : owned ? 'Drive this' : `Buy · ${c.price} coins`;
      btn.disabled = Save.d.car === c.id;
      el.querySelectorAll('.sw').forEach(s => s.classList.toggle('on', s.dataset.col === col));
      const cv = el.querySelector('.prev'), g = cv.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 300, 140);
      const S = CAR_SHAPES[c.kind], k = Math.min(240 / S.len, 4.2);
      g.translate(150, 74); g.scale(k, k);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); roundRect(g, -S.len / 2 + 2, -S.wid / 2 + 4, S.len, S.wid, 6); g.fill();
      drawWheels(g, S, 0.25);
      const sp = carSprite(c.kind, col);
      g.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
    }
  },
};
