'use strict';
// ---------- game state, loop, camera, lighting, weather, scoring ----------
const DAY_LEN = 720; // real seconds per in-game day

const Save = {
  d: { coins: 0, owned: ['comet'], car: 'comet', colors: {}, best: { drift: 0, speed: 0, air: 0, race: 0 }, muted: false },
  load() {
    try {
      const s = JSON.parse(localStorage.getItem('openroads.v1') || 'null');
      if (s) Object.assign(this.d, s, { best: Object.assign({}, this.d.best, s.best || {}), colors: s.colors || {}, owned: s.owned || ['comet'] });
    } catch (e) { /* storage unavailable */ }
    if (!this.d.owned.includes('comet')) this.d.owned.push('comet');
  },
  write() { try { localStorage.setItem('openroads.v1', JSON.stringify(this.d)); } catch (e) { /* ignore */ } },
  best(k, v, lower) {
    const b = this.d.best;
    if (!b[k] || (lower ? v < b[k] : v > b[k])) { b[k] = v; this.write(); return true; }
    return false;
  },
};

const Game = {
  state: 'title', overlay: null, freeze: false, time: 0, tod: 16.6,
  rain: 0, rainTarget: 0, weatherT: 170, flash: 0, shake: 0, gear: 'N', rpm: 0.2,
  cam: { x: 30, y: 400, zoom: 0.8 }, userZoom: 1, collected: new Set(), district: null, distT: 0,
  combo: { pts: 0, mult: 1, t: 0, idle: 0 }, attract: null, attractT: 0, repairing: false,

  addCoins(n) { Save.d.coins += n; Save.write(); },
  applyCar() {
    const spec = CARS.find(c => c.id === Save.d.car) || CARS[0];
    Player.setSpec(spec, Save.d.colors[spec.id] || spec.colors[0]);
    Sound.setKind(spec.kind);
  },
  start() {
    if (this.state === 'play') return;
    Sound.init();
    if (Save.d.muted && !Sound.muted) Sound.toggleMute();
    this.applyCar();
    this.state = 'play';
    $('title').classList.add('hide'); $('hud').classList.remove('hide');
    $('hint').classList.remove('hide');
    setTimeout(() => $('hint').classList.add('hide'), 14000);
  },
  onKey(code) {
    if (this.state === 'title') { if (code === 'Enter' || code === 'Space') this.start(); return; }
    if (code === 'Escape' || code === 'KeyP') { this.overlay ? this.closeOverlay() : this.openOverlay('pause'); return; }
    if (code === 'KeyM') { this.overlay === 'map' ? this.closeOverlay() : this.openOverlay('map'); return; }
    if (code === 'KeyG') { this.overlay === 'garage' ? this.closeOverlay() : this.openOverlay('garage'); return; }
    if (this.overlay) return;
    if (code === 'KeyR') { respawnPlayer(false, true); HUD.toast('Car reset'); }
    if (code === 'KeyH') Sound.horn(true);
    if (code === 'KeyX') Missions.abandon();
    if (code === 'KeyN') toggleSound();
    if (code === 'KeyC' || code === 'Equal' || code === 'Minus') {
      const steps = [0.7, 1, 1.35];
      let i = steps.indexOf(this.userZoom); if (i < 0) i = 1;
      i = code === 'Equal' ? Math.min(2, i + 1) : code === 'Minus' ? Math.max(0, i - 1) : (i + 1) % 3;
      this.userZoom = steps[i];
      HUD.toast(['Wide camera', 'Normal camera', 'Close camera'][i]);
    }
    if (code === 'Slash' || code === 'F1') $('hint').classList.toggle('hide');
  },
  openOverlay(name) {
    this.closeOverlay(true);
    this.overlay = name;
    Sound.horn(false);
    $(name === 'pause' ? 'pause' : name === 'map' ? 'mapScr' : 'garage').classList.remove('hide');
    if (name === 'map') HUD.openMap(Player);
    if (name === 'garage') Garage.render();
    if (name === 'pause') renderRecords();
  },
  closeOverlay(silent) {
    for (const id of ['pause', 'mapScr', 'garage']) $(id).classList.add('hide');
    this.overlay = null;
    if (!silent) Input.keys.clear();
  },
};

function toggleSound() {
  const m = Sound.toggleMute();
  Save.d.muted = m; Save.write();
  $('sndBtn').textContent = m ? 'Sound: off' : 'Sound: on';
  HUD.toast(m ? 'Sound off' : 'Sound on');
}
function renderRecords() {
  const b = Save.d.best;
  const rows = [['Best drift', b.drift ? b.drift.toLocaleString() + ' pts' : '—'], ['Top speed trap', b.speed ? b.speed + ' km/h' : '—'], ['Longest jump', b.air ? b.air.toFixed(1) + ' s' : '—'], ['Fastest sprint', b.race ? b.race + ' s' : '—'], ['Coins', Save.d.coins.toLocaleString()], ['Missions done', String(Missions.done)]];
  $('records').innerHTML = rows.map(r => `<div><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  $('sndBtn').textContent = Sound.muted ? 'Sound: off' : 'Sound: on';
}

// ---------- events from physics ----------
function onImpact(strength, x, y) {
  const P = Player, s = clamp(strength / 650, 0, 1);
  Sound.crash(s);
  FX.sparks(x, y, 5 + Math.floor(s * 22), P.vx, P.vy);
  Game.shake = Math.max(Game.shake, 3 + s * 18);
  const dmg = Math.max(0, strength - 150) * 0.075 / Math.sqrt(P.mass);
  if (dmg > 0 && P.dead <= 0) {
    P.health -= dmg;
    if (strength > 220) loseCombo();
    if (P.health <= 0) {
      P.health = 0; P.dead = 2.4;
      FX.explode(P.x, P.y); Sound.boom(); Game.shake = 30;
      HUD.toast('Wrecked!', 'bad', true);
      loseCombo();
    }
  }
}
function onLand(airT, v) {
  if (v > 300) {
    Sound.land(clamp(v / 900, 0, 1));
    Game.shake = Math.max(Game.shake, v / 80);
    for (let i = 0; i < 8; i++) FX.dust(Player.x + rand(-20, 20), Player.y + rand(-20, 20), '#b9a27c');
  }
  if (airT > 0.5 && Game.state === 'play') {
    const c = Math.round(airT * 8);
    Game.addCoins(c);
    const rec = Save.best('air', +airT.toFixed(1));
    HUD.toast(`Big air ${airT.toFixed(1)}s  +${c}${rec ? ' · record' : ''}`, 'gold');
    if (Game.combo.pts > 0) Game.combo.pts += airT * 200;
  }
}
function onDrown() {
  Sound.splash(); FX.splash(Player.x, Player.y, 30);
  HUD.toast('Splash! Towed back to the road', 'bad');
  Player.health = Math.max(10, Player.health - 15);
  loseCombo();
  respawnPlayer(false);
}
function onNearMiss() {
  Game.addCoins(2);
  HUD.toast('Near miss  +2', 'cyan');
  Sound.near();
  if (Game.combo.pts > 0) Game.combo.pts += 80;
}
function respawnPlayer(full, nearest) {
  const P = Player;
  let s = !nearest && !full ? P.safe : null;
  if (!s) {
    const n = nearestInter(P.x, P.y) || [0, 0];
    let best = 1, bd = Infinity;
    for (let d = 0; d < 4; d++) { if (!segDir(n[0], n[1], d)) continue; const df = Math.abs(angDiff(P.a, (d * Math.PI) / 2)); if (df < bd) { bd = df; best = d; } }
    const p = legPoints(n[0], n[1], best)[0];
    s = { x: p.x + DX[best] * 20, y: p.y + DY[best] * 20, a: (best * Math.PI) / 2 };
  }
  P.place(s.x, s.y, s.a);
  if (full) { P.health = 100; P.nitro = 70; }
  P.dead = 0;
  fade();
}
function fade() { const f = $('fade'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }

// ---------- combos ----------
function updateCombo(dt) {
  const P = Player, C = Game.combo;
  const drifting = P.dead <= 0 && P.z < 1 && P.slip > 95 && P.speed > 170 && P.surf !== 'water';
  if (drifting) {
    C.t += dt; C.idle = 0; C.mult = Math.min(5, 1 + Math.floor(C.t / 1.6));
    C.pts += P.slip * dt * 0.5 * C.mult;
  } else if (C.pts > 0) {
    C.idle += dt;
    if (C.idle > 1.2) bankCombo();
  }
  HUD.combo(C);
}
function bankCombo() {
  const C = Game.combo, pts = Math.floor(C.pts), coins = Math.floor(pts / 60);
  if (coins > 0) {
    Game.addCoins(coins);
    const rec = Save.best('drift', pts);
    HUD.toast(`Drift ${pts.toLocaleString()}  +${coins}${rec ? ' · record' : ''}`, 'gold');
    Sound.tone(784, 0.1, 'square', 0.08); Sound.tone(1175, 0.18, 'square', 0.08, 0, 0.08);
  }
  C.pts = 0; C.t = 0; C.mult = 1; C.idle = 0;
}
function loseCombo() {
  const C = Game.combo;
  if (C.pts > 40) HUD.toast('Drift combo lost', 'bad');
  C.pts = 0; C.t = 0; C.mult = 1; C.idle = 0;
}

// ---------- world interactions: coins, ramps, boost pads, speed traps, gas stations ----------
function interactions(dt) {
  const P = Player;
  if (P.dead > 0) return;
  const bx = Math.floor(P.x / BLOCK), by = Math.floor(P.y / BLOCK);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const b = getBlock(bx + i, by + j);
    for (const c of b.coins) {
      if (Game.collected.has(c.id) || dist2(c.x, c.y, P.x, P.y) > 36 * 36) continue;
      Game.collected.add(c.id); Game.addCoins(1); Sound.coin();
      for (let k = 0; k < 6; k++) FX.add('conf', c.x, c.y, rand(-120, 120), rand(-120, 120), 0.5, 4, 0, '#ffd84a', 3);
    }
    for (const t of b.traps) { t.flash -= dt; t.cool = (t.cool || 0) - dt; }
  }
  const b = getBlock(bx, by);
  for (const r of b.ramps) {
    if (P.z >= 1) break;
    const cr = Math.cos(r.a), sr = Math.sin(r.a), dx = P.x - r.x, dy = P.y - r.y;
    const u = dx * cr + dy * sr, v = -dx * sr + dy * cr;
    if (Math.abs(u) < r.len / 2 && Math.abs(v) < r.wid / 2 + 4 && u > 0) {
      const along = P.vx * cr + P.vy * sr;
      if (along > 160) { P.vz = 170 + along * 0.6; P.z = 1; P.airT = 0; Sound.whoosh(); }
    }
  }
  for (const p of b.pads) {
    const cr = Math.cos(p.a), sr = Math.sin(p.a), dx = P.x - p.x, dy = P.y - p.y;
    if (Math.abs(dx * cr + dy * sr) < 32 && Math.abs(-dx * sr + dy * cr) < 24 && P.padT <= 0 && P.z < 5) {
      const along = P.vx * cr + P.vy * sr, add = clamp(980 - along, 0, 460);
      P.vx += cr * add; P.vy += sr * add; P.nitro = Math.min(100, P.nitro + 30); P.padT = 0.8;
      Sound.whoosh(); Game.shake = Math.max(Game.shake, 6); HUD.toast('Boost!', 'cyan');
    }
  }
  for (const t of b.traps) {
    const inside = t.axis === 1 ? Math.abs(P.y - t.y) < 26 && Math.abs(P.x - t.x) < ROAD / 2 + 6 : Math.abs(P.x - t.x) < 26 && Math.abs(P.y - t.y) < ROAD / 2 + 6;
    if (!inside || t.cool > 0) continue;
    t.cool = 4; t.flash = 0.5;
    const kmh = Math.round(P.speed * 0.36), reward = kmh >= 260 ? 25 : kmh >= 210 ? 12 : kmh >= 160 ? 5 : 0;
    const rec = Save.best('speed', kmh);
    HUD.toast(`Speed trap ${kmh} km/h${reward ? '  +' + reward : ''}${rec ? ' · record' : ''}`, reward ? 'gold' : '');
    if (reward) Game.addCoins(reward);
    Sound.tone(1500, 0.08, 'square', 0.1); Game.flash = Math.max(Game.flash, 0.3);
  }
  const s = b.station;
  if (s && P.x > s.x && P.x < s.x + s.w && P.y > s.y && P.y < s.y + s.h) {
    if (P.health < 100 || P.nitro < 100) {
      P.health = Math.min(100, P.health + 35 * dt); P.nitro = Math.min(100, P.nitro + 45 * dt);
      if (!Game.repairing) { Game.repairing = true; HUD.toast('Repairing and refuelling', 'good'); }
    }
  } else Game.repairing = false;
}

// ---------- time of day, weather ----------
const AMB_KEYS = [[0, [0.2, 0.25, 0.46]], [4.6, [0.2, 0.25, 0.46]], [6, [0.8, 0.66, 0.76]], [7.4, [1, 1, 1]], [16.9, [1, 1, 1]], [18.7, [1, 0.76, 0.56]], [20, [0.5, 0.42, 0.64]], [21, [0.2, 0.25, 0.46]], [24, [0.2, 0.25, 0.46]]];
function ambient() {
  const t = Game.tod;
  let i = 0; while (i < AMB_KEYS.length - 2 && t >= AMB_KEYS[i + 1][0]) i++;
  const [t0, a] = AMB_KEYS[i], [t1, b] = AMB_KEYS[i + 1], k = smooth01(clamp((t - t0) / (t1 - t0), 0, 1));
  const r = Game.rain * 0.22;
  return [lerp(a[0], b[0], k) * (1 - r), lerp(a[1], b[1], k) * (1 - r * 0.9), lerp(a[2], b[2], k) * (1 - r * 0.6)];
}
function sunInfo() {
  const p = (Game.tod - 6) / 13.5;
  if (p <= 0 || p >= 1) return { x: 0, y: 0, a: 0 };
  const ang = lerp(2.55, 0.6, p), len = 0.32 + 1.25 * (1 - Math.sin(p * Math.PI));
  return { x: Math.cos(ang) * len, y: Math.sin(ang) * len, a: 0.27 * Math.min(1, Math.sin(p * Math.PI) * 4) * (1 - Game.rain * 0.7) };
}
function updateWeather(dt) {
  Game.weatherT -= dt;
  if (Game.weatherT <= 0) {
    Game.rainTarget = Game.rainTarget > 0 ? 0 : 1;
    Game.weatherT = Game.rainTarget ? rand(55, 110) : rand(120, 240);
    if (Game.state === 'play' && Game.rainTarget) HUD.toast(blockAt(Player.x, Player.y).biome === 2 ? 'Snow is starting to fall' : 'Rain rolling in — roads get slippery', 'cyan');
  }
  Game.rain += clamp(Game.rainTarget - Game.rain, -dt * 0.07, dt * 0.07);
  if (Game.rain > 0.75 && blockAt(Game.cam.x, Game.cam.y).biome !== 2 && Math.random() < dt * 0.045) {
    Game.flash = 0.9;
    setTimeout(() => Sound.thunder(), rand(300, 1800));
  }
}
const DROPS = Array.from({ length: 300 }, () => ({ x: Math.random(), y: Math.random(), s: rand(0.6, 1.25), l: rand(10, 24) }));
function drawWeather(ctx, dt) {
  const r = Game.rain;
  if (r < 0.03) return;
  const snow = blockAt(Game.cam.x, Game.cam.y).biome === 2, n = Math.floor(DROPS.length * r);
  if (snow) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const d = DROPS[i];
      d.y = (d.y + dt * 0.07 * d.s) % 1; d.x = mod(d.x + dt * 0.02 * Math.sin(Game.time * 0.8 + i), 1);
      const x = d.x * W, y = d.y * H, rr = 1 + d.s * 1.4;
      ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, TAU);
    }
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(205,220,240,0.42)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const d = DROPS[i];
      d.y = (d.y + dt * 1.5 * d.s) % 1; d.x = mod(d.x + dt * 0.22 * d.s, 1);
      const x = d.x * W, y = d.y * H;
      ctx.moveTo(x, y); ctx.lineTo(x - d.l * 0.3, y - d.l);
    }
    ctx.stroke();
  }
}

// ---------- camera ----------
function updateCamera(dt) {
  const cam = Game.cam;
  let T = Player;
  if (Game.state === 'title') {
    Game.attractT -= dt;
    if (!Game.attract || !Traffic.cars.includes(Game.attract) || Game.attractT < 0) { Game.attract = Traffic.cars.length ? pick(Traffic.cars) : null; Game.attractT = 12; }
    if (Game.attract) T = Game.attract;
  }
  const tx = T.x + (T.vx || 0) * 0.32, ty = T.y + (T.vy || 0) * 0.32;
  const k = 1 - Math.exp(-(Game.state === 'title' ? 1.1 : 5) * dt);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  const base = clamp(Math.min(W, H) / 1000, 0.42, 1.25);
  const sp = clamp(Player.speed / 820, 0, 1);
  const zt = base * Game.userZoom * (Game.state === 'title' ? 0.8 : 1 - 0.3 * sp) * (Player.nitroOn ? 0.93 : 1);
  cam.zoom += (zt - cam.zoom) * (1 - Math.exp(-2 * dt));
  Game.shake *= Math.exp(-7 * dt);
}

// ---------- main loop ----------
let W = 1, H = 1, DPR = 1;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const LMAP = makeCanvas(2, 2), lctx = LMAP.getContext('2d');
const VIS = [];
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  LMAP.width = Math.ceil(W / 2); LMAP.height = Math.ceil(H / 2);
  HUD.dpr = Math.min(window.devicePixelRatio || 1, 2);
}

function step(dt) {
  frameNo++;
  const active = Game.state === 'play';
  if (frameNo % 90 === 0) pruneWorld();
  if (Game.overlay) {
    if (Game.overlay === 'map') HUD.drawBigMap(Player);
    Sound.update({ running: false, rpm: 0, throttle: 0, slip: 0, speedN: 0, rain: 0, nitro: false, water: false });
    return false;
  }
  Game.time += dt;
  Game.tod = (Game.tod + (dt * 24) / DAY_LEN) % 24;
  updateWeather(dt);
  let c = active ? Input.read(dt) : { throttle: 0, brake: 0, steer: 0, hand: false, nitro: false };
  if (Game.freeze) { c = { throttle: 0, brake: 0, steer: 0, hand: true, nitro: false }; const k = Math.exp(-dt * 6); Player.vx *= k; Player.vy *= k; Player.av *= k; }
  const n = dt > 1 / 45 ? 2 : 1;
  for (let i = 0; i < n; i++) Player.update(dt / n, c, { rain: Game.rain > 0.4 });
  if (active) interactions(dt);
  const viewR = Math.hypot(W, H) / 2 / Game.cam.zoom;
  Traffic.update(dt, Player, Game.cam, viewR, Game.time, active);
  if (active) { Missions.update(dt, Player); updateCombo(dt); }
  FX.update(dt);
  updateCamera(dt);
  // engine note
  const S = Player.spec, ratio = clamp(Math.abs(Player.vf) / S.maxSpeed, 0, 1.4);
  let rpm;
  if (S.kind === 'ev') { rpm = 0.08 + ratio * 0.9; Game.gear = Player.vf < -10 ? 'R' : 'D'; }
  else {
    const G = [0, 0.17, 0.34, 0.52, 0.72, 0.95, 1.6];
    let g = 0; while (g < 5 && ratio > G[g + 1]) g++;
    rpm = 0.22 + ((ratio - G[g]) / (G[g + 1] - G[g])) * 0.78;
    if (ratio < 0.02) rpm = 0.2 + c.throttle * 0.45;
    if (Player.z > 0.5 || (Player.slip > 140 && c.throttle)) rpm = Math.min(1, rpm + 0.25 * c.throttle);
    Game.gear = Player.vf < -10 ? 'R' : ratio < 0.02 ? 'N' : String(g + 1);
  }
  Game.rpm = lerp(Game.rpm, rpm, 1 - Math.exp(-12 * dt));
  const tr = SURF[Player.surf] ? SURF[Player.surf].track : 0;
  Sound.update({ running: active && Player.dead <= 0, rpm: Game.rpm, throttle: c.throttle, slip: Player.z > 0.5 || tr ? 0 : Player.slip, speedN: clamp(Player.speed / 800, 0, 1), offroad: tr > 0, rain: Game.rain, nitro: Player.nitroOn, water: Player.surf === 'water' && Player.z < 1 });
  if (active) {
    HUD.update(dt, Player);
    Game.distT -= dt;
    if (Game.distT <= 0) {
      Game.distT = 0.5;
      const d = districtAt(Player.x, Player.y);
      Game.distSeen = d.key === Game.distCand ? (Game.distSeen || 0) + 1 : 0;
      Game.distCand = d.key;
      if (d.key !== Game.district && (Game.district === null || Game.distSeen >= 2)) {
        const first = Game.district === null;
        Game.district = d.key; $('district').textContent = d.name;
        HUD.toast(first ? `Welcome to ${d.name}` : d.name, 'place', true);
      }
    }
  }
  return true;
}

function renderLighting(list, view, amb, night, cx, cy, z) {
  const lw = LMAP.width, lh = LMAP.height, s = lw / W;
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.globalCompositeOperation = 'source-over'; lctx.globalAlpha = 1;
  lctx.fillStyle = rgbStr([amb[0] * 255, amb[1] * 255, amb[2] * 255]);
  lctx.fillRect(0, 0, lw, lh);
  if (night > 0.04) {
    lctx.setTransform(s * z, 0, 0, s * z, s * (W / 2 - cx * z), s * (H / 2 - cy * z));
    lctx.globalCompositeOperation = 'lighter';
    lctx.globalAlpha = Math.min(1, night * 1.2);
    drawWorldLights(lctx, list, Game.time, night);
    Traffic.lights(lctx, view);
    if (Game.state === 'play' && Player.dead <= 0) drawCarLights(lctx, Player, Player.braking);
    FX.lights(lctx);
    lctx.globalAlpha = 1; lctx.globalCompositeOperation = 'source-over';
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(LMAP, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
}

function render(dt) {
  const cam = Game.cam, z = cam.zoom, play = Game.state === 'play';
  const cx = cam.x + ((Math.random() - 0.5) * Game.shake) / z, cy = cam.y + ((Math.random() - 0.5) * Game.shake) / z;
  const view = { x0: cx - W / 2 / z, x1: cx + W / 2 / z, y0: cy - H / 2 / z, y1: cy + H / 2 / z };
  const list = visibleBlocks({ x: cx, y: cy }, W, H, z, VIS);
  ensureCanvases(list, cam, 4);
  const world = () => ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (W / 2 - cx * z), DPR * (H / 2 - cy * z));
  world();
  drawGround(ctx, list);
  drawRoads(ctx, list);
  Skids.draw(ctx, view);
  drawProps(ctx, list, Game.time, Game.collected);
  if (play) Missions.drawGround(ctx, Game.time, z);
  drawShadows(ctx, list, sunInfo());
  FX.drawLow(ctx);
  Traffic.draw(ctx, Game.time, view);
  Player.draw(ctx, Game.time);
  FX.drawHigh(ctx);
  const amb = ambient(), night = clamp((0.86 - (amb[0] + amb[1] + amb[2]) / 3) / 0.5, 0, 1);
  if (Math.min(amb[0], amb[1], amb[2]) < 0.985) renderLighting(list, view, amb, night, cx, cy, z);
  world();
  if (night > 0.05) { ctx.globalCompositeOperation = 'lighter'; drawWorldGlows(ctx, list, night); ctx.globalCompositeOperation = 'source-over'; }
  drawUpper(ctx, list, cam, amb, night, Game.time, Player);
  if (play) Missions.drawLabels(ctx, z);
  // ---- screen space ----
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawWeather(ctx, dt);
  if (Player.nitroOn) {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU, r0 = Math.max(W, H) * rand(0.42, 0.55), r1 = r0 + rand(40, 140);
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0); ctx.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1);
    }
    ctx.stroke();
  }
  if (play) {
    const goal = Missions.goal();
    if (goal) {
      const gx = (goal.x - cx) * z + W / 2, gy = (goal.y - cy) * z + H / 2, m = 46;
      if (gx < m || gx > W - m || gy < m || gy > H - m) {
        const a = Math.atan2(gy - H / 2, gx - W / 2);
        const t = Math.min(Math.abs((W / 2 - m) / (Math.cos(a) || 1e-6)), Math.abs((H / 2 - m) / (Math.sin(a) || 1e-6)));
        const ex = W / 2 + Math.cos(a) * t, ey = H / 2 + Math.sin(a) * t;
        const col = Missions.active ? MISSION_INFO[Missions.active.type].color : '#ff5ca8';
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
        ctx.fillStyle = col; ctx.strokeStyle = 'rgba(10,12,18,0.85)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -13); ctx.lineTo(-4, 0); ctx.lineTo(-10, 13); ctx.closePath(); ctx.stroke(); ctx.fill();
        ctx.restore();
        const dist = Math.hypot(goal.x - Player.x, goal.y - Player.y) / 10;
        ctx.font = "600 13px Rubik, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 4;
        const txt = dist > 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m';
        ctx.strokeText(txt, ex - Math.cos(a) * 30, ey - Math.sin(a) * 30); ctx.fillText(txt, ex - Math.cos(a) * 30, ey - Math.sin(a) * 30);
      }
    }
  }
  if (Game.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Game.flash * 0.55})`; ctx.fillRect(0, 0, W, H); Game.flash -= dt * 2.5; }
  if (play) { HUD.drawSpeedo(Player); HUD.drawMinimap(Player, Traffic.cars); }
}

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  let moved = true;
  try { moved = step(dt); } catch (e) { console.error(e); }
  try { if (moved || !Game.overlay) render(dt); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}

function boot(d) {
  d = d || {};
  Save.load();
  Sound.muted = !!Save.d.muted;
  HUD.init(); Input.init(); Garage.build();
  resize();
  addEventListener('resize', resize);
  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
  Game.applyCar();
  if (typeof d.x === 'number' && isFinite(d.x)) { Player.place(d.x, d.y, d.a || 0); if (typeof d.tod === 'number') Game.tod = d.tod; }
  else Player.place(ROAD / 2 - LANE, ROAD + 230, Math.PI / 2);
  Game.cam.x = Player.x; Game.cam.y = Player.y;
  $('startBtn').addEventListener('click', () => Game.start());
  $('resumeBtn').addEventListener('click', () => Game.closeOverlay());
  $('garageBtn').addEventListener('click', () => Game.openOverlay('garage'));
  $('mapBtn').addEventListener('click', () => Game.openOverlay('map'));
  $('sndBtn').addEventListener('click', () => { Sound.init(); toggleSound(); });
  $('resetBtn').addEventListener('click', () => { Game.closeOverlay(); respawnPlayer(false, true); });
  $('pauseBtn').addEventListener('click', () => Game.openOverlay('pause'));
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => Game.closeOverlay()));
  $('zin').addEventListener('click', () => HUD.zoomMap(1.25));
  $('zout').addEventListener('click', () => HUD.zoomMap(0.8));
  $('clearWp').addEventListener('click', () => { Missions.mapTarget = null; HUD.toast('Waypoint cleared'); });
  addEventListener('pointerdown', () => { if (Game.state === 'play') Sound.init(); }, { passive: true });
  addEventListener('keydown', () => { if (Game.state === 'play') Sound.init(); });
  $('tCoins').textContent = Save.d.coins.toLocaleString();
  $('tCar').textContent = (CARS.find(c => c.id === Save.d.car) || CARS[0]).name;
  if (d.play) Game.start();
  requestAnimationFrame(t => { lastT = t; frame(t); });
}

{
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ x: Player.x, y: Player.y, a: Player.a, tod: Game.tod, play: Game.state === 'play' }));
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
}
