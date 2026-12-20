// Canyon Ace — Ring Run: game state, input, HUD, menus and the main loop.
// Ten courses, ring-run scoring with combos, timer / fuel / hull pressure,
// tower radio, unlock progression, chase + cockpit cameras, WebAudio sound.
// Static files only: no network requests anywhere in this game.

import { COURSES, TOTAL_RINGS, RADIO_EVENTS, ringLayout } from './courses.js';
import { drawScene, project } from './art.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
if (!ctx) document.body.classList.add('no-canvas');

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
if (SHOT) {
  canvas.width = 1280;
  canvas.height = 480;
  canvas.style.aspectRatio = '1280 / 480';
  // Screenshot frames are the bare game at exactly 1280x480, no page chrome.
  document.body.style.padding = '0';
  document.body.style.display = 'block';
  const stage = document.getElementById('stage');
  stage.style.width = '1280px';
  canvas.style.width = '1280px';
  canvas.style.height = '480px';
  canvas.style.border = 'none';
  canvas.style.borderRadius = '0';
  canvas.style.boxShadow = 'none';
}
const W = canvas.width;
const H = canvas.height;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

// ------------------------------------------------------------ progress
const store = {
  load() {
    try {
      const raw = localStorage.getItem('canyon-ace-progress');
      if (raw) return JSON.parse(raw);
    } catch { /* private mode: play without saving */ }
    return { unlocked: 1, best: {}, totalScore: 0 };
  },
  save(p) {
    try { localStorage.setItem('canyon-ace-progress', JSON.stringify(p)); } catch { /* ignore */ }
  },
};
const progress = store.load();
progress.unlocked = clamp(progress.unlocked || 1, 1, COURSES.length);

// ------------------------------------------------------------ state
const audio = new FlightAudio();
const S = {
  mode: 'menu',           // menu | flying | paused | over | win
  courseIdx: 0,
  course: COURSES[0],
  rings: [],
  t: 0, dist: 0,
  px: 0, py: 0.05, vx: 0, vy: 0,
  bank: 0, pitch: 0,
  speed: 140, throttle: 0.55, alt: 2600, heading: 87,
  score: 0, combo: 0, bestCombo: 0,
  ringsDone: 0, ringsMissed: 0, ringsTotal: 0,
  timeLeft: 95, fuel: 100, hull: 100,
  view: 'chase',
  radio: '', radioT: 0, radioQueue: [],
  popups: [], bursts: [],
  scrapeCd: 0, rollT: 0, rollCd: 0, shake: 0,
  overReason: '', grade: '', title: false, showRunway: false,
  menuT: 0, buttons: [], hoverCourse: -1,
};
const keys = new Set();
const mouse = { x: W / 2, y: H / 2, down: false, active: false, wheelTrim: 0 };

function say(text) {
  S.radioQueue.push(text);
  if (!S.radio) nextRadio();
}
function nextRadio() {
  S.radio = S.radioQueue.shift() || '';
  S.radioT = 4.6;
  if (S.radio) audio.radioBlip();
}

function startCourse(idx) {
  S.courseIdx = idx;
  S.course = COURSES[idx];
  S.rings = ringLayout(S.course);
  S.ringsTotal = S.course.rings;
  S.mode = 'flying';
  S.dist = 0; S.px = 0; S.py = 0.05; S.vx = 0; S.vy = 0;
  S.bank = 0; S.pitch = 0;
  S.speed = 138; S.throttle = 0.55;
  S.alt = 2600; S.heading = (idx * 37 + 87) % 360;
  S.score = 0; S.combo = 0; S.bestCombo = 0;
  S.ringsDone = 0; S.ringsMissed = 0;
  S.timeLeft = S.course.time; S.fuel = 100; S.hull = 100;
  S.popups = []; S.bursts = []; S.radioQueue = []; S.radio = '';
  S.scrapeCd = 0; S.rollT = 0; S.rollCd = 0; S.shake = 0;
  S.title = false;
  S.showRunway = S.course.terrain === 'beach';
  say(RADIO_EVENTS.start);
  say(S.course.radio[0]);
  audio.ensure();
  audio.click();
}

function endRun(won, reason) {
  S.mode = won ? 'win' : 'over';
  S.overReason = reason;
  const ratio = S.score / S.course.par;
  S.grade = !won ? '—' : ratio >= 1.25 ? 'S' : ratio >= 1.0 ? 'A' : ratio >= 0.8 ? 'B' : ratio >= 0.6 ? 'C' : 'D';
  if (won) {
    const prevBest = progress.best[S.course.id] || 0;
    if (S.score > prevBest) progress.best[S.course.id] = S.score;
    progress.unlocked = Math.max(progress.unlocked, Math.min(COURSES.length, S.courseIdx + 2));
    progress.totalScore = (progress.totalScore || 0) + S.score;
    store.save(progress);
    audio.fanfare();
    say(RADIO_EVENTS.finish);
  } else {
    audio.scrape();
    say(RADIO_EVENTS.over);
  }
  audio.setFlight(0, 0, false);
}

// ------------------------------------------------------------ update
function update(dt) {
  S.t += dt;
  if (S.radioT > 0) {
    S.radioT -= dt;
    if (S.radioT <= 0) nextRadio();
  }
  S.popups = S.popups.filter(p => S.t - p.t0 < 1.25);
  S.bursts = S.bursts.filter(b => S.t - b.t0 < 0.95);
  S.shake = Math.max(0, S.shake - dt * 2.4);

  if (S.mode === 'menu') {
    // Attract mode: the canyon drifts by behind the menu panel.
    S.menuT += dt;
    S.dist += dt * 330;
    S.px = Math.sin(S.menuT * 0.35) * 0.34;
    S.py = 0.10 + Math.sin(S.menuT * 0.5) * 0.14;
    S.bank = Math.cos(S.menuT * 0.35) * -0.30;
    S.pitch = Math.cos(S.menuT * 0.5) * 0.08;
    if (S.dist > 5200) { S.dist = 0; S.rings = ringLayout(S.course); }
    return;
  }
  if (S.mode !== 'flying') return;

  // --- steering: keyboard axes, mouse position steers toward the pointer
  let ax = 0, ay = 0;
  if (keys.has('arrowleft') || keys.has('a')) ax -= 1;
  if (keys.has('arrowright') || keys.has('d')) ax += 1;
  if (keys.has('arrowup') || keys.has('w')) ay += 1;
  if (keys.has('arrowdown') || keys.has('s')) ay -= 1;
  if (mouse.active && ax === 0 && ay === 0) {
    ax = clamp((mouse.x / W - 0.5) * 2.6, -1, 1);
    ay = clamp((0.52 - mouse.y / H) * 2.4, -1, 1);
    if (Math.abs(ax) < 0.08) ax = 0;
    if (Math.abs(ay) < 0.08) ay = 0;
  }
  const agility = S.rollT > 0 ? 1.5 : 1;
  S.vx = lerp(S.vx, ax * 1.55 * agility, 1 - Math.exp(-dt * 5.2));
  S.vy = lerp(S.vy, ay * 1.18 * agility, 1 - Math.exp(-dt * 5.2));
  // Wind gusts push the aircraft sideways, stronger on storm courses.
  const gust = Math.sin(S.t * 0.9 + S.courseIdx) * S.course.wind
    + Math.sin(S.t * 2.7) * S.course.wind * 0.45;
  S.px = clamp(S.px + (S.vx + gust * 0.35) * dt, -1.08, 1.08);
  S.py = clamp(S.py + S.vy * dt, -1.0, 1.0);
  S.bank = lerp(S.bank, clamp(S.vx * 0.52, -0.85, 0.85), 1 - Math.exp(-dt * 6));
  S.pitch = lerp(S.pitch, clamp(-S.vy * 0.34, -0.6, 0.6), 1 - Math.exp(-dt * 6));
  S.heading = (S.heading + S.vx * 17 * dt + 360) % 360;
  S.alt = clamp(1150 + (S.py + 1) * 1750 + S.vy * 160, 240, 5900);

  // --- throttle, speed, fuel
  const boosting = keys.has('shift') || mouse.down;
  const braking = keys.has('control');
  const targetThrottle = clamp((boosting ? 1 : braking ? 0.18 : 0.55) + mouse.wheelTrim, 0.05, 1);
  S.throttle = lerp(S.throttle, targetThrottle, 1 - Math.exp(-dt * 2.6));
  const targetSpeed = 86 + S.throttle * 118 - Math.max(0, S.vy) * 14 + Math.max(0, -S.vy) * 22;
  S.speed = lerp(S.speed, targetSpeed, 1 - Math.exp(-dt * 1.5));
  S.fuel -= dt * (0.55 + S.throttle * 1.05);
  S.timeLeft -= dt;
  const prevDist = S.dist;
  S.dist += S.speed * dt * 3.35;

  // Barrel roll on Space: style points and a brief scrape shield.
  S.rollCd = Math.max(0, S.rollCd - dt);
  if (S.rollT > 0) {
    S.rollT -= dt;
    S.bank += dt * Math.PI * 2 * (S.vx >= 0 ? 1 : -1) * 0.92;
  }

  // --- terrain scrapes: canyon walls, ground, ceiling of the course
  S.scrapeCd = Math.max(0, S.scrapeCd - dt);
  const wallHit = S.course.terrain === 'canyon' && Math.abs(S.px) > 0.96;
  const groundHit = S.py < -0.94;
  if ((wallHit || groundHit) && S.scrapeCd <= 0 && S.rollT <= 0) {
    S.hull -= wallHit ? 13 : 16;
    S.shake = 1;
    S.scrapeCd = 1.1;
    S.combo = 0;
    S.px = clamp(S.px, -0.88, 0.88);
    S.py = Math.max(S.py, -0.82);
    audio.scrape();
    say(RADIO_EVENTS.scrape);
    popup(wallHit ? 'WALL SCRAPE −13 HULL' : 'TERRAIN SCRAPE −16 HULL', '#ff8a7a');
  }

  // --- rings
  for (const ring of S.rings) {
    if (ring.done || ring.missed) continue;
    if (prevDist < ring.z && S.dist >= ring.z) {
      const d = Math.hypot(S.px - ring.x, (S.py - ring.y) * 1.12);
      const p = project(S, W, H, ring.x, ring.y, 60);
      if (d <= ring.r) {
        ring.done = true;
        S.ringsDone++;
        S.combo++;
        S.bestCombo = Math.max(S.bestCombo, S.combo);
        const centre = clamp(1 - d / ring.r, 0, 1);
        let pts = 500 + (S.combo - 1) * 120 + Math.round(centre * 300);
        if (ring.kind === 'bonus') {
          pts += 400;
          S.fuel = Math.min(100, S.fuel + 22);
          S.timeLeft += 6;
          audio.bonus();
          say(RADIO_EVENTS.bonus);
          popup(`BONUS +${pts} · FUEL +22 · TIME +6s`, '#6dffb8');
        } else if (ring.kind === 'finish') {
          pts += 1000;
          audio.ring(S.combo);
          popup(`FINISH +${pts}`, '#ffffff');
        } else {
          audio.ring(S.combo);
          if (centre > 0.72) say(RADIO_EVENTS.clean);
          popup(`+${pts}${S.combo > 1 ? ` · COMBO ×${S.combo}` : ''}`, '#ffd23f');
        }
        S.score += pts;
        S.bursts.push({ x: p.x, y: p.y, t0: S.t, seed: ring.i * 1.7, color: ring.kind === 'bonus' ? '#6dffb8' : '#ffd23f' });
        if (ring.i === Math.floor(S.ringsTotal / 2)) say(S.course.radio[1]);
        if (ring.i === S.ringsTotal - 3) say(S.course.radio[2]);
      } else {
        ring.missed = true;
        S.ringsMissed++;
        if (S.combo >= 3) popup('COMBO LOST', '#ffb3a0');
        S.combo = 0;
        audio.miss();
        say(RADIO_EVENTS.miss);
        popup('RING MISSED', '#ffb3a0');
      }
      if (ring.kind === 'finish') {
        S.score += Math.round(Math.max(0, S.timeLeft) * 25) + Math.round(S.hull * 6);
        endRun(true, 'Course complete');
        return;
      }
    }
  }

  if (S.fuel < 25 && !S.lowFuelWarned) {
    S.lowFuelWarned = true;
    say(RADIO_EVENTS.lowFuel);
  }
  if (S.timeLeft <= 0) endRun(false, 'Time expired over the course');
  else if (S.fuel <= 0) endRun(false, 'Fuel tanks dry — engine silent');
  else if (S.hull <= 0) endRun(false, 'Hull gave up after one scrape too many');

  audio.setFlight(S.throttle, clamp((S.speed - 80) / 140, 0, 1), S.mode === 'flying');
}

function popup(text, color) {
  S.popups.push({ text, color, t0: S.t, x: W / 2 + (Math.random() - 0.5) * 90, y: H * 0.34 });
}

// ------------------------------------------------------------ HUD
function pill(x, y, w, h, fill = 'rgba(10,14,22,.72)') {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,160,.28)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function readout(x, y, label, value, unit, accent) {
  pill(x, y, 148, 58);
  ctx.textAlign = 'left';
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = accent;
  ctx.fillText(label, x + 14, y + 20);
  ctx.font = `900 30px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(value, x + 14, y + 50);
  const vw = ctx.measureText(value).width;
  ctx.font = `700 13px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,.65)';
  ctx.fillText(unit, x + 20 + vw, y + 50);
}

function bar(x, y, w, label, value01, color) {
  ctx.textAlign = 'left';
  ctx.font = `800 12px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.fillText(label, x, y - 5);
  pill(x, y, w, 13, 'rgba(10,14,22,.66)');
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(value01, 0, 1)), 9, 5);
  ctx.fillStyle = value01 < 0.25 ? '#ff6b5e' : color;
  ctx.fill();
}

function drawMinimap(x, y, w, h) {
  pill(x, y, w, h, 'rgba(8,16,26,.74)');
  ctx.textAlign = 'left';
  ctx.font = `800 11px ${FONT}`;
  ctx.fillStyle = '#9fd8ef';
  ctx.fillText('COURSE MAP', x + 10, y + 17);
  const top = y + 26, bot = y + h - 12;
  const totalZ = S.rings.length ? S.rings[S.rings.length - 1].z + 500 : 1;
  // Course spine.
  ctx.strokeStyle = 'rgba(159,216,239,.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, bot);
  ctx.lineTo(x + w / 2, top);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const ring of S.rings) {
    const ry = bot - (ring.z / totalZ) * (bot - top);
    const rx = x + w / 2 + ring.x * (w * 0.36);
    ctx.beginPath();
    ctx.arc(rx, ry, ring.kind === 'finish' ? 5 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = ring.done ? '#6dffb8' : ring.missed ? '#5d4a4a'
      : ring.kind === 'bonus' ? '#2ee6a8' : ring.kind === 'finish' ? '#ffffff' : '#ffd23f';
    ctx.fill();
  }
  const py = bot - clamp(S.dist / totalZ, 0, 1) * (bot - top);
  const px = x + w / 2 + S.px * (w * 0.36);
  ctx.beginPath();
  ctx.moveTo(px, py - 8);
  ctx.lineTo(px - 6, py + 6);
  ctx.lineTo(px + 6, py + 6);
  ctx.closePath();
  ctx.fillStyle = '#ff5d3a';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawTitle(W2, H2) {
  // Stylised in-scene title for the cover frame (and the menu backdrop).
  ctx.save();
  ctx.translate(46, H2 * 0.315);
  ctx.rotate(-0.022);
  ctx.textAlign = 'left';
  ctx.font = `900 ${Math.round(H2 * 0.108)}px ${FONT}`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(43,16,20,.88)';
  ctx.strokeText('CANYON ACE', 0, 0);
  const g = ctx.createLinearGradient(0, -H2 * 0.11, 0, 8);
  g.addColorStop(0, '#fff3c4');
  g.addColorStop(0.55, '#ffb340');
  g.addColorStop(1, '#e2583e');
  ctx.fillStyle = g;
  ctx.fillText('CANYON ACE', 0, 0);
  ctx.font = `900 ${Math.round(H2 * 0.052)}px ${FONT}`;
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(20,24,40,.9)';
  ctx.strokeText('— RING RUN —', 8, H2 * 0.068);
  ctx.fillStyle = '#bfeaff';
  ctx.fillText('— RING RUN —', 8, H2 * 0.068);
  ctx.restore();
}

function drawHud(next) {
  const inCockpit = S.view === 'cockpit';
  // Top-centre flight readouts: the brief's ALT / SPEED / HDG, always lit.
  const rx = W / 2 - 232;
  readout(rx, 14, 'ALT', String(Math.round(S.alt)), 'FT', '#7df0ff');
  readout(rx + 158, 14, 'SPEED', String(Math.round(S.speed)), 'KT', '#ffd23f');
  readout(rx + 316, 14, 'HDG', String(Math.round(S.heading)).padStart(3, '0'), 'DEG', '#6dffb8');

  // Top-left: course + ring progress pips.
  pill(16, 14, 252, 58);
  ctx.textAlign = 'left';
  ctx.font = `900 19px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(S.course.name.toUpperCase(), 30, 40);
  ctx.font = `700 13px ${FONT}`;
  ctx.fillStyle = '#ffd9a0';
  ctx.fillText(`RINGS ${S.ringsDone}/${S.ringsTotal}`, 30, 61);
  for (let i = 0; i < S.ringsTotal; i++) {
    const ring = S.rings[i];
    ctx.beginPath();
    ctx.arc(128 + i * 11.5, 57, 4, 0, Math.PI * 2);
    ctx.fillStyle = ring?.done ? '#6dffb8' : ring?.missed ? '#7a4a4a' : 'rgba(255,210,63,.85)';
    ctx.fill();
  }

  // Top-right: score, combo, timer.
  pill(W - 268, 14, 252, 58);
  ctx.textAlign = 'right';
  ctx.font = `900 27px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(S.score.toLocaleString('en-US'), W - 32, 45);
  ctx.font = `800 14px ${FONT}`;
  const secs = Math.max(0, Math.ceil(S.timeLeft));
  ctx.fillStyle = secs <= 15 ? '#ff8a7a' : '#bfeaff';
  ctx.fillText(`TIME ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, W - 32, 65);
  ctx.textAlign = 'left';
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = '#ffd23f';
  if (S.combo > 1) ctx.fillText(`COMBO ×${S.combo}`, W - 252, 65);

  drawMinimap(W - 118, 86, 102, Math.min(238, H * 0.46));

  // Next-ring marker + distance, so the target is never ambiguous.
  if (next && S.mode === 'flying') {
    const p = project(S, W, H, next.x, next.y, Math.max(0, next.z - S.dist));
    const mx = clamp(p.x, 44, W - 44), my = clamp(p.y, 96, H - 70);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = 'rgba(255,240,190,.95)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    ctx.font = `800 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3c4';
    ctx.fillText(`${Math.max(0, Math.round((next.z - S.dist) / 3))} m`, mx, my + 30);
  }

  // Bottom-left: tower radio.
  if (S.radio) {
    const ry = inCockpit ? H * 0.50 : H - 84;
    const alpha = clamp(S.radioT, 0, 1);
    ctx.globalAlpha = alpha;
    pill(16, ry, Math.min(520, W * 0.44), 66, 'rgba(8,20,16,.78)');
    ctx.textAlign = 'left';
    ctx.font = `800 12px ${FONT}`;
    ctx.fillStyle = '#6dffb8';
    ctx.fillText('◉ TOWER RADIO', 30, ry + 20);
    ctx.font = `700 15.5px ${FONT}`;
    ctx.fillStyle = '#eafff2';
    wrapText(S.radio, 30, ry + 41, Math.min(492, W * 0.44) - 24, 18, 2);
    ctx.globalAlpha = 1;
  }

  // Bottom-right: fuel / hull / throttle (cockpit has its own gauges too).
  if (!inCockpit) {
    const bx = W - 236, by = H - 96;
    pill(bx - 14, by - 26, 222, 104, 'rgba(10,14,22,.60)');
    bar(bx, by, 194, `FUEL ${Math.round(S.fuel)}%`, S.fuel / 100, '#ffb340');
    bar(bx, by + 34, 194, `HULL ${Math.round(S.hull)}%`, S.hull / 100, '#6dffb8');
    bar(bx, by + 68, 194, 'THROTTLE', S.throttle, '#7df0ff');
  }

  // Score popups.
  for (const p of S.popups) {
    const age = S.t - p.t0;
    ctx.globalAlpha = clamp(1.25 - age, 0, 1);
    ctx.font = `900 ${Math.round(25 + Math.sin(Math.min(1, age * 3) * Math.PI) * 5)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(20,12,8,.8)';
    const yy = p.y - age * 46;
    ctx.strokeText(p.text, p.x, yy);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, yy);
  }
  ctx.globalAlpha = 1;

  if (S.title) drawTitle(W, H);
}

function wrapText(text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}

// ------------------------------------------------------------ menus
function button(x, y, w, h, label, action, primary = false) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = primary ? (hover ? '#ffc65c' : '#ffb340') : (hover ? 'rgba(70,90,120,.92)' : 'rgba(28,38,56,.92)');
  ctx.fill();
  ctx.strokeStyle = primary ? '#fff3c4' : 'rgba(159,216,239,.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `900 19px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = primary ? '#3a1c08' : '#eaf6ff';
  ctx.fillText(label, x + w / 2, y + h / 2 + 7);
  S.buttons.push({ x, y, w, h, action });
}

function panel(x, y, w, h) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fillStyle = 'rgba(12,14,24,.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,64,.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawMenu() {
  ctx.fillStyle = 'rgba(10,6,16,.34)';
  ctx.fillRect(0, 0, W, H);
  drawTitle(W, H);
  ctx.textAlign = 'left';
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = '#ffe9c9';
  ctx.fillText(`${COURSES.length} courses · ${TOTAL_RINGS} rings · chase & cockpit cameras · tower radio`, 50, H * 0.428);

  const px = W * 0.055, py = H * 0.452, pw = W * 0.89;
  panel(px, py, pw, H * 0.402);
  const cols = 5, rows = 2;
  const cw = (pw - 36 - (cols - 1) * 12) / cols;
  const ch = (H * 0.402 - 36 - (rows - 1) * 12) / rows;
  COURSES.forEach((course, i) => {
    const cx = px + 18 + (i % cols) * (cw + 12);
    const cy = py + 18 + Math.floor(i / cols) * (ch + 12);
    const unlocked = i < progress.unlocked;
    const selected = i === S.courseIdx;
    const hover = mouse.x >= cx && mouse.x <= cx + cw && mouse.y >= cy && mouse.y <= cy + ch;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 12);
    const g = ctx.createLinearGradient(cx, cy, cx, cy + ch);
    g.addColorStop(0, course.sky[1]);
    g.addColorStop(1, course.sky[3]);
    ctx.fillStyle = g;
    ctx.fill();
    if (!unlocked) {
      ctx.fillStyle = 'rgba(10,10,20,.58)';
      ctx.fill();
    }
    ctx.strokeStyle = selected ? '#ffd23f' : hover && unlocked ? '#ffffff' : 'rgba(255,255,255,.25)';
    ctx.lineWidth = selected ? 3.4 : 1.6;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = `900 15px ${FONT}`;
    ctx.fillStyle = unlocked ? '#ffffff' : '#8a93a5';
    ctx.fillText(`${i + 1}. ${course.name}`, cx + 12, cy + 26);
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = unlocked ? 'rgba(255,255,255,.88)' : '#6d7688';
    wrapText(course.sub, cx + 12, cy + 46, cw - 22, 15, 2);
    ctx.font = `800 12.5px ${FONT}`;
    ctx.fillStyle = unlocked ? '#fff3c4' : '#8a93a5';
    const best = progress.best[course.id];
    ctx.fillText(unlocked
      ? `${course.rings} rings · ${course.time}s${best ? ` · best ${best.toLocaleString('en-US')}` : ''}`
      : '🔒 finish the course before', cx + 12, cy + ch - 14);
    if (unlocked) S.buttons.push({ x: cx, y: cy, w: cw, h: ch, action: () => startCourse(i) });
  });

  ctx.textAlign = 'center';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = '#eaf6ff';
  ctx.fillText('WASD / arrows or mouse steer · SHIFT boost · SPACE barrel roll · C camera · P pause · M mute', W / 2, H * 0.905);
  ctx.font = `600 14.5px ${FONT}`;
  ctx.fillStyle = 'rgba(234,246,255,.75)';
  ctx.fillText('Click a course (or press 1–0, then Enter). Gold rings score, green bonus rings refill fuel and time.', W / 2, H * 0.94);
}

function drawEndCard() {
  const won = S.mode === 'win';
  ctx.fillStyle = 'rgba(8,6,14,.48)';
  ctx.fillRect(0, 0, W, H);
  const pw = 560, ph = 392, px = (W - pw) / 2, py = (H - ph) / 2 - 16;
  panel(px, py, pw, ph);
  ctx.textAlign = 'center';
  ctx.font = `900 42px ${FONT}`;
  ctx.fillStyle = won ? '#ffd23f' : '#ff8a7a';
  ctx.fillText(won ? 'COURSE COMPLETE!' : 'FLIGHT OVER', W / 2, py + 62);
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = '#eaf6ff';
  ctx.fillText(`${S.course.name} — ${S.overReason}`, W / 2, py + 94);
  if (won) {
    ctx.font = `900 74px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(S.grade, W / 2 - 150, py + 186);
    ctx.font = `800 15px ${FONT}`;
    ctx.fillStyle = '#9fd8ef';
    ctx.fillText('GRADE', W / 2 - 150, py + 212);
  }
  const stats = [
    ['SCORE', S.score.toLocaleString('en-US')],
    ['RINGS', `${S.ringsDone}/${S.ringsTotal}  (missed ${S.ringsMissed})`],
    ['BEST COMBO', `×${Math.max(1, S.bestCombo)}`],
    ['TIME LEFT', `${Math.max(0, Math.ceil(S.timeLeft))}s`],
    ['HULL', `${Math.max(0, Math.round(S.hull))}%`],
  ];
  ctx.textAlign = 'left';
  stats.forEach(([k, v], i) => {
    const y = py + 140 + i * 34;
    const x = won ? W / 2 - 40 : W / 2 - 170;
    ctx.font = `800 14px ${FONT}`;
    ctx.fillStyle = '#9fd8ef';
    ctx.fillText(k, x, y);
    ctx.font = `900 20px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(v, x + 150, y);
  });
  const nextIdx = S.courseIdx + 1;
  if (won && nextIdx < COURSES.length) {
    button(W / 2 - 252, py + ph - 76, 240, 52, `▶ NEXT: ${COURSES[nextIdx].name.toUpperCase()}`, () => startCourse(nextIdx), true);
    button(W / 2 + 12, py + ph - 76, 240, 52, '↻ FLY AGAIN (R)', () => startCourse(S.courseIdx));
  } else {
    button(W / 2 - 252, py + ph - 76, 240, 52, '↻ FLY AGAIN (R)', () => startCourse(S.courseIdx), true);
    button(W / 2 + 12, py + ph - 76, 240, 52, 'COURSES (ESC)', () => { S.mode = 'menu'; });
  }
}

function drawPause() {
  ctx.fillStyle = 'rgba(8,6,14,.55)';
  ctx.fillRect(0, 0, W, H);
  const pw = 460, ph = 300, px = (W - pw) / 2, py = (H - ph) / 2;
  panel(px, py, pw, ph);
  ctx.textAlign = 'center';
  ctx.font = `900 40px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PAUSED', W / 2, py + 66);
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = '#bfeaff';
  ctx.fillText(`${S.course.name} · score ${S.score.toLocaleString('en-US')} · rings ${S.ringsDone}/${S.ringsTotal}`, W / 2, py + 100);
  button(W / 2 - 150, py + 130, 300, 50, '▶ RESUME (P)', () => { S.mode = 'flying'; }, true);
  button(W / 2 - 150, py + 192, 300, 50, 'COURSES (ESC)', () => { S.mode = 'menu'; audio.setFlight(0, 0, false); });
}

// ------------------------------------------------------------ input
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPos(e);
  mouse.x = p.x; mouse.y = p.y; mouse.active = true;
});
canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  const p = canvasPos(e);
  mouse.x = p.x; mouse.y = p.y; mouse.down = true; mouse.active = true;
  for (let i = S.buttons.length - 1; i >= 0; i--) {
    const b = S.buttons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      audio.click();
      b.action();
      break;
    }
  }
});
window.addEventListener('pointerup', () => { mouse.down = false; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  mouse.wheelTrim = clamp(mouse.wheelTrim - Math.sign(e.deltaY) * 0.09, -0.35, 0.35);
}, { passive: false });

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  audio.ensure();
  keys.add(k === ' ' ? 'space' : k);
  if (k === 'm') {
    const muted = audio.toggleMute();
    popup(muted ? 'SOUND OFF' : 'SOUND ON', '#bfeaff');
  }
  if (k === 'c' && (S.mode === 'flying' || S.mode === 'paused')) {
    S.view = S.view === 'chase' ? 'cockpit' : 'chase';
    popup(S.view === 'cockpit' ? 'COCKPIT VIEW' : 'CHASE VIEW', '#bfeaff');
  }
  if (k === 'p' || k === 'escape') {
    if (S.mode === 'flying' && k === 'p') { S.mode = 'paused'; audio.setFlight(0, 0, false); }
    else if (S.mode === 'paused' && k === 'p') S.mode = 'flying';
    else if (k === 'escape' && S.mode !== 'menu') { S.mode = 'menu'; audio.setFlight(0, 0, false); }
  }
  if (k === ' ' && S.mode === 'flying' && S.rollCd <= 0 && S.rollT <= 0) {
    S.rollT = 0.72;
    S.rollCd = 2.4;
    S.score += 150;
    popup('BARREL ROLL +150', '#7df0ff');
    audio.tone(520, 0.4, 'triangle', 0.12, 980);
  }
  if (S.mode === 'menu') {
    const digit = k === '0' ? 10 : parseInt(k, 10);
    if (digit >= 1 && digit <= COURSES.length && digit - 1 < progress.unlocked) {
      S.courseIdx = digit - 1;
      S.course = COURSES[S.courseIdx];
      S.rings = ringLayout(S.course);
      S.ringsTotal = S.course.rings;
    }
    if (k === 'enter') startCourse(S.courseIdx);
  }
  if ((S.mode === 'over' || S.mode === 'win') && k === 'r') startCourse(S.courseIdx);
  if ((S.mode === 'over' || S.mode === 'win') && k === 'enter') {
    if (S.mode === 'win' && S.courseIdx + 1 < COURSES.length) startCourse(S.courseIdx + 1);
    else startCourse(S.courseIdx);
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k === ' ' ? 'space' : k);
});
window.addEventListener('blur', () => {
  keys.clear();
  mouse.down = false;
  if (S.mode === 'flying') { S.mode = 'paused'; audio.setFlight(0, 0, false); }
});

// ------------------------------------------------- screenshot frames
// ?shot=1..4 freezes a deterministic, fully-dressed frame of real gameplay
// (same renderer, same HUD) so screenshots are renders of the actual game.
function setupShot(n) {
  const conf = {
    1: { course: 0, view: 'chase', ring: 5, ahead: 760, px: -0.20, py: 0.02, bank: -0.34, pitch: 0.06, speed: 168, alt: 2850, heading: 87, title: true, combo: 3, score: 4850, time: 71, fuel: 82, hull: 100 },
    2: { course: 1, view: 'cockpit', ring: 1, ahead: 780, px: 0.10, py: 0.14, bank: 0.13, pitch: -0.05, speed: 142, alt: 3420, heading: 214, title: false, combo: 2, score: 3900, time: 78, fuel: 76, hull: 94 },
    3: { course: 2, view: 'chase', ring: 4, ahead: 560, px: 0.24, py: -0.12, bank: 0.62, pitch: 0.52, speed: 196, alt: 1980, heading: 318, title: false, combo: 4, score: 7260, time: 64, fuel: 68, hull: 88 },
    4: { course: 3, view: 'chase', ring: 5, ahead: 820, px: -0.38, py: -0.10, bank: -0.17, pitch: 0.20, speed: 118, alt: 640, heading: 270, title: false, combo: 5, score: 8940, time: 58, fuel: 61, hull: 100 },
  }[n];
  if (!conf) return false;
  S.courseIdx = conf.course;
  S.course = COURSES[conf.course];
  S.rings = ringLayout(S.course);
  S.ringsTotal = S.course.rings;
  S.rings.forEach((r, i) => { if (i < conf.ring) r.done = true; });
  S.ringsDone = conf.ring;
  S.dist = S.rings[conf.ring].z - conf.ahead;
  S.mode = 'flying';
  S.view = conf.view;
  S.px = conf.px; S.py = conf.py; S.bank = conf.bank; S.pitch = conf.pitch;
  S.speed = conf.speed; S.alt = conf.alt; S.heading = conf.heading;
  S.throttle = clamp((conf.speed - 86) / 118, 0.1, 1);
  S.title = conf.title;
  S.combo = conf.combo; S.score = conf.score;
  S.timeLeft = conf.time; S.fuel = conf.fuel; S.hull = conf.hull;
  S.showRunway = S.course.terrain === 'beach';
  S.t = 12.4 + n * 1.37;
  S.radio = S.course.radio[0];
  S.radioT = 99;
  return true;
}

// ------------------------------------------------------------ loop
S.rings = ringLayout(S.course);
S.ringsTotal = S.course.rings;
const frozen = SHOT ? setupShot(parseInt(SHOT, 10)) : false;

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!frozen) update(dt);
  S.speed01 = clamp((S.speed - 80) / 140, 0, 1);
  S.buttons = [];
  ctx.save();
  if (S.shake > 0) {
    ctx.translate((Math.random() - 0.5) * S.shake * 13, (Math.random() - 0.5) * S.shake * 10);
  }
  const next = drawScene(ctx, W, H, S);
  ctx.restore();
  if (S.mode === 'menu') drawMenu();
  else {
    drawHud(next);
    if (S.mode === 'paused') drawPause();
    if (S.mode === 'over' || S.mode === 'win') drawEndCard();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
