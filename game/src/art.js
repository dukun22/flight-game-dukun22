// Canyon Ace — Ring Run: Canvas 2D pseudo-3D renderer.
// Layered parallax terrain (sky, sun, far ridge, mid hills, perspective
// ground, canyon walls / volcano / city / runway), projected rings and
// props, a large detailed chase-view aircraft and a lit cockpit view.
// Everything is drawn from code: no image assets, no network.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Small deterministic hash so terrain props are stable frame to frame.
function hash(n) {
  let x = (n * 2654435761) >>> 0;
  x ^= x >> 13; x = (x * 1274126177) >>> 0; x ^= x >> 16;
  return x / 4294967296;
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

// Project a world point: x/y in ring-space (-1..1), z = distance ahead.
export function project(st, W, H, x, y, z) {
  const scale = 900 / (900 + Math.max(0, z));
  const horizon = H * 0.455 + st.py * H * 0.055;
  return {
    x: W / 2 + (x - st.px * 0.62) * W * 0.47 * scale,
    y: horizon - (y - st.py * 0.55) * H * 0.52 * scale,
    scale, horizon,
  };
}

// ---------------------------------------------------------------- sky
function drawSky(ctx, W, H, st) {
  const c = st.course;
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  g.addColorStop(0, c.sky[0]);
  g.addColorStop(0.42, c.sky[1]);
  g.addColorStop(0.74, c.sky[2]);
  g.addColorStop(1, c.sky[3]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const dark = ['beach', 'aurora', 'city'].includes(c.terrain);
  if (dark) {
    for (let i = 0; i < 150; i++) {
      const sx = hash(i * 3 + 11) * W;
      const sy = hash(i * 7 + 5) * H * 0.5;
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(st.t * 1.7 + i));
      ctx.globalAlpha = tw * (1 - sy / (H * 0.55));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, hash(i) > 0.92 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }

  // Sun or moon with a layered halo, drifting against the turn.
  const sunX = W * (0.5 - st.px * 0.10) + (c.terrain === 'beach' ? W * 0.17 : W * 0.06);
  const sunY = H * c.sunY;
  const sunR = H * (dark ? 0.055 : ['snow', 'storm'].includes(c.terrain) ? 0.048 : 0.085);
  const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 5.2);
  halo.addColorStop(0, dark ? 'rgba(230,240,255,.5)' : 'rgba(255,190,90,.55)');
  halo.addColorStop(0.4, dark ? 'rgba(160,190,235,.16)' : 'rgba(255,140,60,.22)');
  halo.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - sunR * 5.2, sunY - sunR * 5.2, sunR * 10.4, sunR * 10.4);
  ellipse(ctx, sunX, sunY, sunR, sunR, c.sun);
  if (dark) { // moon craters + terminator shade
    ellipse(ctx, sunX - sunR * 0.3, sunY - sunR * 0.2, sunR * 0.18, sunR * 0.18, 'rgba(170,180,200,.55)');
    ellipse(ctx, sunX + sunR * 0.25, sunY + sunR * 0.3, sunR * 0.13, sunR * 0.13, 'rgba(170,180,200,.5)');
    ellipse(ctx, sunX + sunR * 0.55, sunY - sunR * 0.1, sunR * 0.85, sunR * 0.95, 'rgba(10,20,45,.28)');
  }

  if (c.terrain === 'aurora') {
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const y = H * (0.10 + band * 0.07) + Math.sin(x * 0.006 + st.t * 0.5 + band * 1.8) * H * 0.045
          + Math.sin(x * 0.017 - st.t * 0.3) * H * 0.02;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = ['rgba(90,255,170,.5)', 'rgba(70,220,255,.34)', 'rgba(170,110,255,.26)'][band];
      ctx.lineWidth = H * (0.055 - band * 0.012);
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  // Clouds: soft stacked ellipses, two parallax depths.
  const wintry = ['snow', 'storm'].includes(c.terrain);
  const cloudTint = dark ? 'rgba(30,45,80,.85)' : wintry ? 'rgba(240,247,252,.92)' : 'rgba(255,240,225,.88)';
  const cloudShade = dark ? 'rgba(16,26,52,.9)' : wintry ? 'rgba(150,175,200,.55)' : 'rgba(240,170,150,.55)';
  for (let i = 0; i < 14; i++) {
    const depth = i % 2;
    const speed = depth ? 7 : 3.2;
    const cx = ((hash(i * 13 + 2) * (W + 420) - st.dist * speed * 0.012 - st.t * (2 + depth * 3)) % (W + 420) + W + 420) % (W + 420) - 210;
    const cy = H * (0.06 + hash(i * 17) * 0.30) + (depth ? H * 0.03 : 0);
    const s = (depth ? 1.0 : 0.65) * (0.7 + hash(i * 19) * 0.7);
    ctx.globalAlpha = depth ? 0.95 : 0.7;
    ellipse(ctx, cx, cy + 9 * s, 74 * s, 17 * s, cloudShade);
    ellipse(ctx, cx - 42 * s, cy + 3 * s, 46 * s, 15 * s, cloudTint);
    ellipse(ctx, cx + 8 * s, cy - 8 * s, 56 * s, 21 * s, cloudTint);
    ellipse(ctx, cx + 52 * s, cy + 4 * s, 42 * s, 14 * s, cloudTint);
  }
  ctx.globalAlpha = 1;

  // Distant birds, tiny chevrons riding the wind.
  if (!dark && c.terrain !== 'storm') {
    ctx.strokeStyle = 'rgba(40,25,35,.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const bx = ((hash(i * 23) * W + st.t * (14 + i * 2)) % (W + 80)) - 40;
      const by = H * (0.16 + hash(i * 29) * 0.16) + Math.sin(st.t * 2 + i * 2) * 5;
      const flap = Math.sin(st.t * 9 + i * 1.7) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by + flap);
      ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 3, bx + 8, by + flap);
      ctx.stroke();
    }
  }
}

// ------------------------------------------------------- far terrain
function ridge(ctx, W, baseY, amp, color, seed, offset, snowCaps) {
  ctx.beginPath();
  ctx.moveTo(-40, baseY + amp);
  const step = W / 26;
  const peaks = [];
  for (let i = 0; i <= 27; i++) {
    const h = hash(seed + i * 31) * amp + Math.sin(i * 1.3 + seed) * amp * 0.22;
    const x = i * step - (offset % step);
    peaks.push([x, baseY - h]);
    ctx.lineTo(x, baseY - h);
  }
  ctx.lineTo(W + 40, baseY + amp);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (snowCaps) {
    ctx.fillStyle = 'rgba(250,253,255,.92)';
    for (const [x, y] of peaks) {
      if (baseY - y > amp * 0.62) {
        poly(ctx, [[x - 17, y + 20], [x, y], [x + 17, y + 20], [x + 6, y + 13], [x, y + 19], [x - 7, y + 12]], 'rgba(250,253,255,.92)');
      }
    }
  }
}

function drawVolcano(ctx, W, H, st, horizon) {
  const c = st.course;
  const vx = W * (0.27 - st.px * 0.06);
  const vy = horizon + H * 0.02;
  const vw = W * 0.32, vh = H * 0.30;
  // Cone with a lit left face and shadowed right face.
  poly(ctx, [[vx - vw, vy], [vx - vw * 0.16, vy - vh], [vx, vy]], '#4a5a63');
  poly(ctx, [[vx, vy], [vx - vw * 0.16, vy - vh], [vx + vw * 0.14, vy - vh * 0.97], [vx + vw, vy]], '#33424c');
  // Snow-and-ash cap.
  poly(ctx, [[vx - vw * 0.30, vy - vh * 0.72], [vx - vw * 0.16, vy - vh], [vx + vw * 0.14, vy - vh * 0.97], [vx + vw * 0.26, vy - vh * 0.70], [vx, vy - vh * 0.80]], '#cfd8dc');
  // Lava streaks glowing down the shadow face.
  ctx.strokeStyle = 'rgba(255,110,40,.75)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const sx = vx + (i - 1) * vw * 0.07;
    ctx.beginPath();
    ctx.moveTo(sx, vy - vh * 0.94);
    ctx.quadraticCurveTo(sx + vw * 0.08, vy - vh * 0.68, sx + vw * (0.13 + i * 0.04), vy - vh * 0.40);
    ctx.stroke();
  }
  ellipse(ctx, vx, vy - vh * 0.985, vw * 0.10, vh * 0.028, '#ff7a2e');
  ellipse(ctx, vx, vy - vh * 0.985, vw * 0.06, vh * 0.018, '#ffd23f');
  // Smoke plume drifting with time.
  for (let i = 0; i < 9; i++) {
    const p = (st.t * 0.07 + i / 9) % 1;
    const sx = vx + p * W * 0.16 + Math.sin(st.t + i) * 6;
    const sy = vy - vh - p * H * 0.20;
    const r = 12 + p * 46;
    ctx.globalAlpha = 0.34 * (1 - p);
    ellipse(ctx, sx, sy, r * 1.35, r * 0.62, '#e8e2d8');
  }
  ctx.globalAlpha = 1;
  void c;
}

function drawCity(ctx, W, H, st, horizon) {
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 9; i++) {
      const z = 240 + i * 300 - (st.dist % 300);
      const scale = 900 / (900 + z);
      const bx = W / 2 + side * (W * 0.30 + hash(i * 7 + side) * W * 0.16) * (0.35 + scale);
      const bw = W * 0.075 * scale + 14;
      const bh = H * (0.20 + hash(i * 11 + side * 3) * 0.30) * scale + 20;
      const by = horizon + H * 0.06 + (1 - scale) * H * 0.10;
      ctx.fillStyle = i % 2 ? '#241c47' : '#2e2458';
      ctx.fillRect(bx - bw / 2, by - bh, bw, bh);
      ctx.fillStyle = '#171233';
      ctx.fillRect(bx - bw / 2, by - bh, bw, 5);
      // Lit windows.
      for (let wy = 0; wy < 7; wy++) {
        for (let wx = 0; wx < 3; wx++) {
          if (hash(i * 101 + wy * 17 + wx * 7 + side) > 0.45) {
            ctx.fillStyle = hash(wy * 3 + wx + i) > 0.8 ? '#4df3ff' : '#ffd98a';
            ctx.globalAlpha = 0.85;
            ctx.fillRect(bx - bw / 2 + 5 + wx * (bw / 3), by - bh + 10 + wy * (bh / 7.5), Math.max(2, bw / 9), Math.max(2, bh / 16));
          }
        }
      }
      ctx.globalAlpha = 1;
      // Rooftop beacon.
      if (Math.sin(st.t * 3 + i * 2) > 0.2) ellipse(ctx, bx, by - bh - 4, 3, 3, '#ff4d6d');
    }
  }
}

function drawCanyonWalls(ctx, W, H, st, horizon) {
  const c = st.course;
  for (let side = -1; side <= 1; side += 2) {
    const edge = side < 0 ? 0 : W;
    const innerTop = W / 2 + side * W * 0.295;
    const innerBot = W / 2 + side * W * 0.565;
    const topY = horizon - H * (0.40 + (side < 0 ? 0.035 : 0));
    // Main wall mass.
    const g = ctx.createLinearGradient(edge, 0, innerBot, 0);
    if (side < 0) { g.addColorStop(0, '#6e2f22'); g.addColorStop(1, c.near); }
    else { g.addColorStop(0, c.near); g.addColorStop(1, '#5e281d'); }
    ctx.beginPath();
    ctx.moveTo(edge, H);
    ctx.lineTo(edge, topY + H * 0.10);
    // Jagged rim marching toward the vanishing point.
    const rim = 7;
    for (let i = 0; i <= rim; i++) {
      const p = i / rim;
      const x = lerp(edge, innerTop, p);
      const y = lerp(topY + H * 0.10, horizon - H * 0.035, p * p)
        - Math.abs(Math.sin(i * 2.3 + side)) * H * 0.045 * (1 - p);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(innerBot, H);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    // Strata bands following the wall slope.
    ctx.save();
    ctx.clip();
    const bands = ['rgba(255,190,120,.20)', 'rgba(90,35,25,.30)', 'rgba(255,140,80,.16)', 'rgba(70,25,20,.34)', 'rgba(255,210,150,.13)'];
    for (let b = 0; b < 9; b++) {
      ctx.beginPath();
      const y0 = topY + b * H * 0.085;
      ctx.moveTo(edge, y0 + H * 0.10);
      ctx.quadraticCurveTo(W / 2 + side * W * 0.30, y0 + H * 0.02, innerBot, y0 + H * 0.34);
      ctx.lineWidth = H * (0.020 + (b % 3) * 0.008);
      ctx.strokeStyle = bands[b % bands.length];
      ctx.stroke();
    }
    // Shadow cracks.
    ctx.strokeStyle = 'rgba(45,18,14,.5)';
    ctx.lineWidth = 2.4;
    for (let k = 0; k < 6; k++) {
      const x0 = lerp(edge, innerTop, 0.12 + k * 0.15);
      ctx.beginPath();
      ctx.moveTo(x0, topY + H * (0.08 + hash(k * 7 + side) * 0.1));
      ctx.lineTo(x0 + side * W * 0.03, topY + H * (0.34 + hash(k * 13) * 0.2));
      ctx.stroke();
    }
    ctx.restore();
    // Sunlit rim highlight.
    ctx.beginPath();
    ctx.moveTo(edge, topY + H * 0.10);
    for (let i = 0; i <= rim; i++) {
      const p = i / rim;
      const x = lerp(edge, innerTop, p);
      const y = lerp(topY + H * 0.10, horizon - H * 0.035, p * p)
        - Math.abs(Math.sin(i * 2.3 + side)) * H * 0.045 * (1 - p);
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,205,140,.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

// ---------------------------------------------------------- ground
function drawGround(ctx, W, H, st, horizon) {
  const c = st.course;
  const g = ctx.createLinearGradient(0, horizon, 0, H);
  g.addColorStop(0, c.ground2);
  g.addColorStop(0.35, c.ground);
  g.addColorStop(1, c.mid);
  ctx.fillStyle = g;
  ctx.fillRect(0, horizon, W, H - horizon);

  // Perspective bands rushing under the aircraft.
  const phase = (st.dist % 260) / 260;
  for (let i = 0; i < 13; i++) {
    const p = (i + phase) / 13;
    const y = horizon + Math.pow(p, 2.15) * (H - horizon);
    ctx.fillStyle = i % 2 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.04)';
    const nextP = (i + 1 + phase) / 13;
    const y2 = horizon + Math.pow(Math.min(1, nextP), 2.15) * (H - horizon);
    ctx.fillRect(0, y, W, Math.max(1, y2 - y));
  }
  // Converging ground lines toward the vanishing point.
  const vx = W / 2 - st.px * W * 0.05;
  ctx.strokeStyle = 'rgba(0,0,0,.05)';
  ctx.lineWidth = 1.6;
  for (let i = -8; i <= 8; i++) {
    if (i === 0) continue;
    ctx.beginPath();
    ctx.moveTo(vx + i * W * 0.018, horizon);
    ctx.lineTo(vx + i * W * 0.19, H);
    ctx.stroke();
  }

  const kind = c.terrain;
  if (kind === 'canyon' || kind === 'jungle' || kind === 'desert') {
    // Sinuous river / caravan track / jungle river down the middle.
    ctx.beginPath();
    const left = [], right = [];
    for (let i = 0; i <= 24; i++) {
      const p = i / 24;
      const y = horizon + Math.pow(p, 1.9) * (H - horizon);
      const sway = Math.sin(p * 5.2 + st.dist * 0.0016) * W * 0.10 * p;
      const half = 3 + p * p * W * 0.050;
      left.push([vx + sway - half, y]);
      right.push([vx + sway + half, y]);
    }
    ctx.moveTo(left[0][0], left[0][1]);
    for (const pt of left) ctx.lineTo(pt[0], pt[1]);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    const rg = ctx.createLinearGradient(0, horizon, 0, H);
    if (kind === 'desert') { rg.addColorStop(0, '#b98d4e'); rg.addColorStop(1, '#8a6535'); }
    else { rg.addColorStop(0, c.water); rg.addColorStop(1, '#1d5a73'); }
    ctx.fillStyle = rg;
    ctx.fill();
    if (kind !== 'desert') { // sun glitter on the water
      ctx.strokeStyle = 'rgba(255,240,200,.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        const p = 0.25 + hash(i * 7 + Math.floor(st.dist / 300)) * 0.7;
        const y = horizon + Math.pow(p, 1.9) * (H - horizon);
        const sway = Math.sin(p * 5.2 + st.dist * 0.0016) * W * 0.10 * p;
        ctx.beginPath();
        ctx.moveTo(vx + sway - p * 26, y);
        ctx.lineTo(vx + sway + p * 26, y);
        ctx.stroke();
      }
    }
  }

  if (kind === 'volcano' || kind === 'aurora' || kind === 'beach' || kind === 'storm' || kind === 'city') {
    // Water sheet: caldera lake, fjord channel, sea, harbour.
    const wy = horizon + (H - horizon) * (kind === 'beach' ? 0.16 : 0.05);
    const wg = ctx.createLinearGradient(0, wy, 0, H);
    wg.addColorStop(0, c.water);
    wg.addColorStop(1, '#0a2c44');
    ctx.beginPath();
    if (kind === 'beach') {
      // Sea on the left, sand and runway on the right.
      ctx.moveTo(0, wy);
      ctx.quadraticCurveTo(W * 0.34, wy + (H - wy) * 0.3, W * 0.30, H);
      ctx.lineTo(0, H);
    } else {
      ctx.moveTo(W * 0.06, wy);
      ctx.quadraticCurveTo(W * 0.5, wy - H * 0.03, W * 0.94, wy);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
    }
    ctx.closePath();
    ctx.fillStyle = wg;
    ctx.fill();
    // Moon / sun glitter path + wave flecks.
    const gx = kind === 'beach' ? W * 0.17 : W * 0.56;
    for (let i = 0; i < 26; i++) {
      const p = hash(i * 11 + Math.floor(st.dist / 220));
      const y = wy + 8 + p * (H - wy - 14);
      const spread = 14 + p * W * 0.10;
      const x = gx + (hash(i * 13) - 0.5) * spread * 2;
      ctx.strokeStyle = `rgba(255,246,215,${0.16 + p * 0.4})`;
      ctx.lineWidth = 1.6 + p * 2.2;
      ctx.beginPath();
      ctx.moveTo(x - (6 + p * 26), y);
      ctx.lineTo(x + (6 + p * 26), y);
      ctx.stroke();
    }
    if (kind === 'beach') { // foam edge
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, wy);
      ctx.quadraticCurveTo(W * 0.34, wy + (H - wy) * 0.3, W * 0.30, H);
      ctx.stroke();
    }
  }

  if (kind === 'beach' || st.showRunway) drawRunway(ctx, W, H, st, horizon);
  if (kind === 'jungle') drawWaterfall(ctx, W, H, st, horizon);
  if (kind === 'desert') {
    ctx.strokeStyle = 'rgba(150,105,55,.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      const y = horizon + (H - horizon) * (0.12 + i * 0.13);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(W * 0.3, y - H * 0.05, W * 0.65, y + H * 0.05, W, y - H * 0.02);
      ctx.stroke();
    }
  }
}

function drawRunway(ctx, W, H, st, horizon) {
  // Landing strip ahead-right: trapezoid, threshold bars, edge lights,
  // centreline dashes and a PAPI-style light row. Grows as you approach.
  const cx = W * (0.60 - st.px * 0.04);
  const topY = horizon + H * 0.045;
  const botY = H * 1.02;
  const topHalf = W * 0.035, botHalf = W * 0.185;
  poly(ctx, [[cx - topHalf, topY], [cx + topHalf, topY], [cx + botHalf, botY], [cx - botHalf, botY]], '#23262e');
  poly(ctx, [[cx - topHalf, topY], [cx + topHalf, topY], [cx + botHalf, botY], [cx - botHalf, botY]], 'rgba(255,255,255,.03)');
  // Threshold piano keys.
  ctx.fillStyle = '#f2f4f6';
  for (let i = 0; i < 6; i++) {
    const p = i / 5 - 0.5;
    const x = cx + p * topHalf * 1.55;
    ctx.fillRect(x - 2.4, topY + 3, 4.8, H * 0.028);
  }
  // Centreline dashes in perspective.
  for (let i = 0; i < 8; i++) {
    const p = Math.pow((i + ((st.dist % 320) / 320)) / 8, 1.8);
    const y = lerp(topY + H * 0.05, botY, p);
    const wdt = lerp(2.5, 13, p), len = lerp(4, 44, p);
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.fillRect(cx - wdt / 2, y, wdt, len);
  }
  // Runway numbers, big and readable near the threshold.
  ctx.save();
  ctx.translate(cx, topY + H * 0.115);
  ctx.transform(1, 0, 0, 0.62, 0, 0);
  ctx.font = `900 ${Math.round(H * 0.075)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,.95)';
  ctx.fillText('27', 0, 0);
  ctx.restore();
  // Edge lights with halos, plus green threshold / red end lights.
  for (let i = 0; i <= 9; i++) {
    const p = Math.pow(i / 9, 1.55);
    const y = lerp(topY, botY - H * 0.06, p);
    const half = lerp(topHalf, botHalf, p) + 7 + p * 16;
    const r = lerp(2.2, 6.5, p);
    for (const side of [-1, 1]) {
      const x = cx + side * half;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4.2);
      const col = i === 0 ? '90,255,150' : '255,214,120';
      glow.addColorStop(0, `rgba(${col},.95)`);
      glow.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(x - r * 4.2, y - r * 4.2, r * 8.4, r * 8.4);
      ellipse(ctx, x, y, r, r, i === 0 ? '#7dffb0' : '#ffe9b0');
    }
  }
  // Approach light string leading in over the sand.
  for (let i = 1; i <= 5; i++) {
    const y = topY - i * H * 0.016;
    const r = 3.4 - i * 0.35;
    ellipse(ctx, cx, y, r, r, '#ffffff');
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(cx - 16 + i * 2, y); ctx.lineTo(cx + 16 - i * 2, y); ctx.stroke();
  }
}

function drawWaterfall(ctx, W, H, st, horizon) {
  const x = W * 0.80, top = horizon - H * 0.16, bot = horizon + H * 0.20;
  poly(ctx, [[x - W * 0.09, bot], [x - W * 0.055, top], [x + W * 0.07, top], [x + W * 0.10, bot]], '#1a5a44');
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, 'rgba(220,250,255,.95)');
  g.addColorStop(1, 'rgba(120,220,230,.75)');
  ctx.fillStyle = g;
  ctx.fillRect(x - W * 0.018, top + 4, W * 0.036, bot - top);
  ctx.strokeStyle = 'rgba(255,255,255,.8)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const lx = x - W * 0.014 + i * W * 0.007;
    const off = (st.t * 90 + i * 37) % 60;
    ctx.beginPath(); ctx.moveTo(lx, top + off); ctx.lineTo(lx, top + off + 34); ctx.stroke();
  }
  ellipse(ctx, x, bot + 6, W * 0.055, H * 0.028, 'rgba(230,252,255,.8)');
}

// ------------------------------------------------------------ props
function drawTree(ctx, x, y, s, dark, snow) {
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(x - 2 * s, y - 14 * s, 4 * s, 14 * s);
  const greens = snow ? ['#2c5a4a', '#37755e', '#448a6e'] : [dark, '#2e7a4a', '#3f9a5c'];
  for (let i = 0; i < 3; i++) {
    const w = (30 - i * 7) * s, top = y - (58 - i * 15) * s, base = y - (12 + i * 13) * s;
    poly(ctx, [[x - w / 2, base], [x, top], [x + w / 2, base]], greens[i]);
    if (snow) poly(ctx, [[x - w * 0.22, top + 13 * s], [x, top], [x + w * 0.22, top + 13 * s]], 'rgba(250,253,255,.9)');
  }
}

function drawProps(ctx, W, H, st, horizon) {
  const kind = st.course.terrain;
  const segLen = 300;
  const baseSeg = Math.floor(st.dist / segLen);
  const items = [];
  for (let i = 9; i >= 0; i--) {
    const seg = baseSeg + i;
    const z = (seg + 1) * segLen - st.dist;
    const scale = 900 / (900 + z);
    for (let k = 0; k < 3; k++) {
      const h = hash(seg * 17 + k * 41);
      if (h < 0.30) continue;
      const side = h > 0.65 ? 1 : -1;
      const xOff = side * (0.55 + hash(seg * 7 + k) * 0.95);
      const p = project(st, W, H, xOff, -0.98, z);
      items.push({ seg, k, x: p.x, y: Math.max(horizon + 4, p.y), s: scale * (H / 480), h });
    }
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) {
    const { x, y, s } = it;
    if (x < -90 || x > W + 90) continue;
    if (kind === 'snow' || kind === 'aurora' || kind === 'jungle' || kind === 'storm') {
      drawTree(ctx, x, y, s * 1.55, '#1d4a33', kind === 'snow' || kind === 'aurora');
    } else if (kind === 'canyon' || kind === 'dawn') {
      // Rock spire / hoodoo with a cap stone and shadow side.
      const hh = 95 * s, ww = 26 * s;
      poly(ctx, [[x - ww, y], [x - ww * 0.45, y - hh], [x + ww * 0.1, y - hh * 1.04], [x + ww * 0.55, y]], '#a8552f');
      poly(ctx, [[x + ww * 0.1, y - hh * 1.04], [x + ww * 0.55, y], [x + ww, y], [x + ww * 0.5, y - hh * 0.8]], '#7a3a24');
      ellipse(ctx, x, y - hh * 1.03, ww * 0.40, 5 * s, '#c97a45');
      ctx.strokeStyle = 'rgba(255,200,140,.4)';
      ctx.lineWidth = Math.max(1, 2.4 * s);
      for (let b = 1; b < 4; b++) {
        ctx.beginPath();
        ctx.moveTo(x - ww * 0.8, y - hh * b / 4);
        ctx.lineTo(x + ww * 0.7, y - hh * b / 4 - 4 * s);
        ctx.stroke();
      }
    } else if (kind === 'desert') {
      // Saguaro-ish cactus + boulder.
      ctx.strokeStyle = '#2e7a4a';
      ctx.lineWidth = Math.max(2, 9 * s);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 62 * s); ctx.stroke();
      ctx.lineWidth = Math.max(1.6, 6.5 * s);
      ctx.beginPath();
      ctx.moveTo(x, y - 38 * s); ctx.lineTo(x - 17 * s, y - 38 * s); ctx.lineTo(x - 17 * s, y - 54 * s);
      ctx.moveTo(x, y - 46 * s); ctx.lineTo(x + 17 * s, y - 46 * s); ctx.lineTo(x + 17 * s, y - 60 * s);
      ctx.stroke();
      ellipse(ctx, x + 30 * s, y - 5 * s, 17 * s, 9 * s, '#b98d5e');
    } else if (kind === 'volcano') {
      // Basalt columns by the lake.
      for (let b = 0; b < 3; b++) {
        const bw = 13 * s, bh = (34 + b * 13) * s;
        ctx.fillStyle = b % 2 ? '#3d4a52' : '#2e3a42';
        ctx.fillRect(x + (b - 1) * bw * 1.05 - bw / 2, y - bh, bw, bh);
        ellipse(ctx, x + (b - 1) * bw * 1.05, y - bh, bw / 2, 3.4 * s, '#5d6e78');
      }
    } else if (kind === 'beach') {
      // Palm silhouette + beach hut with a warm window.
      ctx.strokeStyle = '#17301f';
      ctx.lineWidth = Math.max(2, 6 * s);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 8 * s, y - 44 * s, x + 20 * s, y - 70 * s);
      ctx.stroke();
      ctx.lineWidth = Math.max(1.6, 4.4 * s);
      for (let f = 0; f < 6; f++) {
        const a = -0.4 - f * 0.42;
        ctx.beginPath();
        ctx.moveTo(x + 20 * s, y - 70 * s);
        ctx.quadraticCurveTo(x + 20 * s + Math.cos(a) * 30 * s, y - 70 * s + Math.sin(a) * 22 * s - 8 * s,
          x + 20 * s + Math.cos(a) * 46 * s, y - 70 * s + Math.sin(a) * 30 * s + 12 * s);
        ctx.stroke();
      }
    } else if (kind === 'city') {
      // Harbour crane silhouette.
      ctx.strokeStyle = '#1c173d';
      ctx.lineWidth = Math.max(2, 5 * s);
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x, y - 88 * s);
      ctx.lineTo(x + 64 * s, y - 88 * s);
      ctx.moveTo(x, y - 88 * s); ctx.lineTo(x - 30 * s, y - 88 * s);
      ctx.moveTo(x + 48 * s, y - 88 * s); ctx.lineTo(x + 48 * s, y - 52 * s);
      ctx.stroke();
      ctx.fillStyle = '#2e2458';
      ctx.fillRect(x + 38 * s, y - 52 * s, 20 * s, 13 * s);
      ellipse(ctx, x, y - 92 * s, 3 * s + 1, 3 * s + 1, '#ff4d6d');
    }
  }
}

// ------------------------------------------------------------ rings
function drawRing(ctx, W, H, st, ring, isNext) {
  const z = ring.z - st.dist;
  if (z < -140 || z > 3400) return;
  const p = project(st, W, H, ring.x, ring.y, Math.max(0, z));
  const R = ring.r * H * 0.94 * p.scale;
  if (R < 4) return;
  const colors = {
    gold: ['#ffd23f', '#ff9a2e', 'rgba(255,190,60,'],
    bonus: ['#6dffb8', '#22c98a', 'rgba(90,255,180,'],
    finish: ['#ffffff', '#ffd23f', 'rgba(255,255,255,'],
  }[ring.kind];
  const pulse = isNext ? 1 + Math.sin(st.t * 6) * 0.035 : 1;
  const r = R * pulse;
  ctx.save();
  ctx.translate(p.x, p.y);
  // Soft glow disc.
  const glow = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 1.55);
  glow.addColorStop(0, colors[2] + '0)');
  glow.addColorStop(0.72, colors[2] + (isNext ? '0.34)' : '0.16)'));
  glow.addColorStop(1, colors[2] + '0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-r * 1.55, -r * 1.55, r * 3.1, r * 3.1);
  // Torus body: outer dark rim, bright band, hot inner edge.
  ctx.lineWidth = Math.max(3, r * 0.17);
  ctx.strokeStyle = 'rgba(60,32,8,.85)';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
  const band = ctx.createLinearGradient(-r, -r, r, r);
  band.addColorStop(0, colors[0]);
  band.addColorStop(0.55, colors[1]);
  band.addColorStop(1, colors[0]);
  ctx.lineWidth = Math.max(2.4, r * 0.125);
  ctx.strokeStyle = band;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
  ctx.lineWidth = Math.max(1.2, r * 0.035);
  ctx.strokeStyle = 'rgba(255,255,240,.95)';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.925, 0, TAU); ctx.stroke();
  // Rotating chevron studs around the band.
  const studs = 12;
  for (let i = 0; i < studs; i++) {
    const a = (i / studs) * TAU + st.t * (isNext ? 0.9 : 0.35);
    const sx = Math.cos(a) * r, sy = Math.sin(a) * r;
    ellipse(ctx, sx, sy, Math.max(1.6, r * 0.045), Math.max(1.6, r * 0.045),
      i % 3 === 0 ? '#fff7d6' : colors[1]);
  }
  // Number badge at the top of the ring.
  if (r > 26) {
    const label = ring.kind === 'finish' ? 'FINISH' : String(ring.i + 1);
    ctx.font = `900 ${Math.round(clamp(r * 0.30, 13, 34))}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width + 18;
    roundRect(ctx, -tw / 2, -r - clamp(r * 0.30, 13, 34) * 0.95, tw, clamp(r * 0.30, 13, 34) * 1.25, 8, 'rgba(20,14,8,.78)');
    ctx.fillStyle = colors[0];
    ctx.fillText(label, 0, -r - clamp(r * 0.30, 13, 34) * 0.32);
  }
  ctx.restore();
}

function drawRings(ctx, W, H, st) {
  const ahead = st.rings.filter(r => !r.done && !r.missed && r.z - st.dist > -140);
  // Dotted guide path through the next three rings.
  const guide = ahead.slice(0, 3);
  if (guide.length > 1 && st.view === 'chase') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,240,190,.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 13]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    guide.forEach((ring, i) => {
      const p = project(st, W, H, ring.x, ring.y, Math.max(0, ring.z - st.dist));
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();
  }
  const sorted = ahead.slice(0, 4).sort((a, b) => b.z - a.z);
  for (const ring of sorted) drawRing(ctx, W, H, st, ring, ring === ahead[0]);
  return ahead[0] || null;
}

// ------------------------------------------------------- the aircraft
// Large chase-view taildragger racer: red/cream paint, spinning prop blur,
// glass canopy, striped wings, nav lights, exhaust puffs and a soft shadow.
export function drawPlane(ctx, W, H, st) {
  const bob = Math.sin(st.t * 2.1) * H * 0.006;
  const cx = W / 2 + st.px * W * 0.155;
  const cy = H * 0.665 - st.py * H * 0.075 + bob;
  const S = (W / 1280) * (H / 480) ** 0.35 * 0.98;
  const bank = st.bank, pitch = st.pitch;

  // Ground shadow far below, shrinking with altitude.
  const shY = H * 0.965;
  const shScale = clamp(1.15 - st.py * 0.35, 0.45, 1.25);
  ctx.globalAlpha = 0.30 * shScale;
  ellipse(ctx, cx + W * 0.02, shY, 150 * S * shScale, 15 * S * shScale, '#140a06');
  ellipse(ctx, cx + W * 0.02, shY, 58 * S * shScale, 10 * S * shScale, '#140a06');
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank);
  ctx.scale(S, S * (1 - pitch * 0.10));
  ctx.translate(0, pitch * 26);

  // Exhaust puffs trailing from both stacks.
  for (let i = 0; i < 7; i++) {
    const p = ((st.t * 2.6 + i / 7) % 1);
    const ex = (i % 2 ? 34 : -34) + Math.sin(i * 4 + st.t * 6) * 5 - bank * 30 * p;
    const ey = 44 + p * 92;
    ctx.globalAlpha = 0.20 * (1 - p);
    ellipse(ctx, ex, ey, 9 + p * 24, 7 + p * 17, '#e8ded2');
  }
  ctx.globalAlpha = 1;

  const red = '#c92a2e', redDark = '#8f1d22', cream = '#f6ecd9', navy = '#1d3557';

  // Main wing (behind fuselage), slight dihedral, cream tips + stripes.
  const wing = (side) => {
    poly(ctx, [
      [side * 26, 6], [side * 238, -30 - pitch * 10], [side * 252, -12 - pitch * 10],
      [side * 236, 20], [side * 30, 34],
    ], red);
    poly(ctx, [
      [side * 196, -23 - pitch * 10], [side * 238, -30 - pitch * 10], [side * 252, -12 - pitch * 10],
      [side * 236, 20], [side * 198, 16],
    ], cream);
    poly(ctx, [
      [side * 150, -12], [side * 172, -16 - pitch * 6], [side * 174, 18], [side * 152, 24],
    ], navy);
    // Aileron hinge line + rib shading.
    ctx.strokeStyle = 'rgba(90,10,14,.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(side * 60, 22); ctx.lineTo(side * 232, 8);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.20)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * 40, -2); ctx.lineTo(side * 220, -22 - pitch * 10);
    ctx.stroke();
  };
  wing(-1); wing(1);

  // Horizontal tailplane.
  poly(ctx, [[-104, 78], [-18, 58], [18, 58], [104, 78], [96, 96], [-96, 96]], redDark);
  poly(ctx, [[-104, 78], [-72, 68], [-70, 92], [-96, 96]], cream);
  poly(ctx, [[104, 78], [72, 68], [70, 92], [96, 96]], cream);

  // Fuselage: tapered body from tail (near camera, low) to nose (far, high).
  const body = ctx.createLinearGradient(-52, 0, 52, 0);
  body.addColorStop(0, redDark);
  body.addColorStop(0.32, red);
  body.addColorStop(0.52, '#e8453f');
  body.addColorStop(0.75, red);
  body.addColorStop(1, redDark);
  ctx.beginPath();
  ctx.moveTo(-30, 96);
  ctx.bezierCurveTo(-54, 52, -50, -6, -34, -52);
  ctx.bezierCurveTo(-24, -82, -12, -98, 0, -100);
  ctx.bezierCurveTo(12, -98, 24, -82, 34, -52);
  ctx.bezierCurveTo(50, -6, 54, 52, 30, 96);
  ctx.bezierCurveTo(14, 108, -14, 108, -30, 96);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  // Cream cheatline sweeping along the body.
  ctx.beginPath();
  ctx.moveTo(-47, 30);
  ctx.bezierCurveTo(-20, 44, 20, 44, 47, 30);
  ctx.lineTo(44, 48);
  ctx.bezierCurveTo(18, 60, -18, 60, -44, 48);
  ctx.closePath();
  ctx.fillStyle = cream;
  ctx.fill();
  // Registration letters on the rear fuselage.
  ctx.font = '900 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = navy;
  ctx.fillText('ACE', -27, 79);
  ctx.fillText('27', 28, 79);

  // Vertical fin + rudder with a cream flash and number.
  poly(ctx, [[-7, 96], [-6, 6], [2, -16], [13, 2], [15, 96]], red);
  poly(ctx, [[-6, 40], [14, 34], [15, 58], [-6, 64]], cream);
  ctx.font = '900 21px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(4, 26);
  ctx.rotate(0.03);
  ctx.fillText('27', 0, 0);
  ctx.restore();
  ctx.strokeStyle = 'rgba(90,10,14,.6)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(9, 4); ctx.lineTo(11, 94); ctx.stroke();

  // Canopy: glass bubble with sky reflection and pilot silhouette.
  const glass = ctx.createLinearGradient(-26, -96, 26, -30);
  glass.addColorStop(0, '#bfe8ff');
  glass.addColorStop(0.45, '#4a7ea6');
  glass.addColorStop(1, '#1d3557');
  ctx.beginPath();
  ctx.moveTo(-25, -34);
  ctx.bezierCurveTo(-27, -74, -14, -96, 0, -97);
  ctx.bezierCurveTo(14, -96, 27, -74, 25, -34);
  ctx.bezierCurveTo(12, -26, -12, -26, -25, -34);
  ctx.closePath();
  ctx.fillStyle = glass;
  ctx.fill();
  ellipse(ctx, 0, -52, 11, 13, 'rgba(20,16,24,.85)');       // helmet
  ellipse(ctx, 0, -58, 11.5, 7, '#f2c14e');                  // helmet stripe
  ctx.beginPath();                                            // glass shine
  ctx.moveTo(-18, -88);
  ctx.quadraticCurveTo(-6, -70, -12, -40);
  ctx.lineTo(-4, -40);
  ctx.quadraticCurveTo(0, -68, -9, -90);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,20,30,.65)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-25, -34);
  ctx.bezierCurveTo(-27, -74, -14, -96, 0, -97);
  ctx.bezierCurveTo(14, -96, 27, -74, 25, -34);
  ctx.stroke();

  // Propeller blur disc ahead of the nose + spinner hint.
  ctx.globalAlpha = 0.16;
  ellipse(ctx, 0, -104, 74, 15, '#2b2b33');
  ctx.globalAlpha = 0.30;
  ellipse(ctx, 0, -104, 74, 4.5, '#15151c');
  ctx.globalAlpha = 1;
  const bladeA = st.t * 46;
  ctx.strokeStyle = 'rgba(30,28,34,.75)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeA) * -66, -104 + Math.sin(bladeA) * 12);
  ctx.lineTo(Math.cos(bladeA) * 66, -104 - Math.sin(bladeA) * 12);
  ctx.stroke();
  ellipse(ctx, 0, -104, 9, 7, '#f2c14e');

  // Landing gear legs + wheel spats (retracting racer look).
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#33333d';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(side * 30, 34);
    ctx.lineTo(side * 58, 82);
    ctx.stroke();
    ctx.save();
    ctx.translate(side * 60, 92);
    ctx.rotate(side * 0.1);
    ellipse(ctx, 0, 0, 13, 21, redDark);
    ellipse(ctx, 0, 2, 8, 15, '#1c1c22');
    ellipse(ctx, 0, 2, 3.4, 3.4, '#c8ccd4');
    ctx.restore();
  }

  // Navigation lights: red left, green right, white tail strobe.
  const strobe = Math.sin(st.t * 7) > 0.72;
  const nav = (x, y, col) => {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 26);
    glow.addColorStop(0, col);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 26, y - 26, 52, 52);
    ellipse(ctx, x, y, 4.6, 4.6, '#ffffff');
  };
  nav(-250, -6, 'rgba(255,60,60,.85)');
  nav(250, -6, 'rgba(60,255,140,.85)');
  if (strobe) nav(2, 100, 'rgba(255,255,255,.9)');

  ctx.restore();
  return { x: cx, y: cy - 100 * S };
}

// ---------------------------------------------------------- cockpit
function gauge(ctx, x, y, r, label, value01, text, accent) {
  ellipse(ctx, x, y, r + 5, r + 5, '#10141c');
  const face = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.2, x, y, r);
  face.addColorStop(0, '#2c3a4a');
  face.addColorStop(1, '#131c28');
  ellipse(ctx, x, y, r, r, face);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(x, y, r - 1.5, 0, TAU); ctx.stroke();
  // Tick marks.
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r * 0.72 : r * 0.82;
    ctx.strokeStyle = i >= 9 ? '#ff6b5e' : '#dfeaf2';
    ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  // Needle.
  const na = Math.PI * 0.75 + clamp(value01, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(na) * r * 0.18, y - Math.sin(na) * r * 0.18);
  ctx.lineTo(x + Math.cos(na) * r * 0.80, y + Math.sin(na) * r * 0.80);
  ctx.stroke();
  ellipse(ctx, x, y, r * 0.13, r * 0.13, '#e8eef4');
  ctx.font = `800 ${Math.round(r * 0.30)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fd8ef';
  ctx.fillText(label, x, y + r * 0.52);
  ctx.font = `900 ${Math.round(r * 0.34)}px "Trebuchet MS", sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y - r * 0.30);
  // Glass reflection.
  ctx.beginPath();
  ctx.ellipse(x - r * 0.34, y - r * 0.42, r * 0.42, r * 0.20, -0.6, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,.13)';
  ctx.fill();
}

export function drawCockpit(ctx, W, H, st) {
  const dashY = H * 0.665;
  // Canopy frame struts.
  ctx.fillStyle = '#141a24';
  poly(ctx, [[0, H], [0, H * 0.30], [W * 0.055, H * 0.16], [W * 0.16, dashY], [W * 0.10, H]], '#141a24');
  poly(ctx, [[W, H], [W, H * 0.30], [W * 0.945, H * 0.16], [W * 0.84, dashY], [W * 0.90, H]], '#141a24');
  ctx.fillRect(0, 0, W, H * 0.045);
  ctx.strokeStyle = 'rgba(140,190,225,.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W * 0.055, H * 0.16); ctx.lineTo(W * 0.16, dashY);
  ctx.moveTo(W * 0.945, H * 0.16); ctx.lineTo(W * 0.84, dashY);
  ctx.stroke();
  // Nose cowling ahead, with prop blur.
  const nose = ctx.createLinearGradient(W * 0.42, 0, W * 0.58, 0);
  nose.addColorStop(0, '#8f1d22'); nose.addColorStop(0.5, '#d63a34'); nose.addColorStop(1, '#8f1d22');
  poly(ctx, [[W * 0.435, dashY + 6], [W * 0.475, H * 0.545], [W * 0.525, H * 0.545], [W * 0.565, dashY + 6]], nose);
  ctx.globalAlpha = 0.20;
  ellipse(ctx, W / 2, H * 0.545, W * 0.085, H * 0.020, '#1c1c22');
  ctx.globalAlpha = 1;
  ellipse(ctx, W / 2, H * 0.545, 8, 6, '#f2c14e');
  // Gunsight ring + crosshair.
  ctx.strokeStyle = 'rgba(125,240,255,.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.44, H * 0.052, 0, TAU); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - H * 0.085, H * 0.44); ctx.lineTo(W / 2 - H * 0.028, H * 0.44);
  ctx.moveTo(W / 2 + H * 0.028, H * 0.44); ctx.lineTo(W / 2 + H * 0.085, H * 0.44);
  ctx.moveTo(W / 2, H * 0.44 - H * 0.085); ctx.lineTo(W / 2, H * 0.44 - H * 0.028);
  ctx.moveTo(W / 2, H * 0.44 + H * 0.028); ctx.lineTo(W / 2, H * 0.44 + H * 0.085);
  ctx.stroke();
  ellipse(ctx, W / 2, H * 0.44, 3, 3, '#7df0ff');

  // Dashboard panel with a lit top edge.
  const panel = ctx.createLinearGradient(0, dashY, 0, H);
  panel.addColorStop(0, '#232d3c');
  panel.addColorStop(0.18, '#18212f');
  panel.addColorStop(1, '#0b1018');
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, dashY + H * 0.05);
  ctx.quadraticCurveTo(W * 0.5, dashY - H * 0.045, W, dashY + H * 0.05);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = panel;
  ctx.fill();
  ctx.strokeStyle = 'rgba(125,240,255,.45)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, dashY + H * 0.05);
  ctx.quadraticCurveTo(W * 0.5, dashY - H * 0.045, W, dashY + H * 0.05);
  ctx.stroke();
  // Rivets along the panel.
  ctx.fillStyle = '#3d4c61';
  for (let i = 0; i < 22; i++) {
    ellipse(ctx, W * 0.04 + i * W * 0.0435, dashY + H * 0.055 + Math.sin(i / 21 * Math.PI) * -H * 0.028, 2.6, 2.6, '#3d4c61');
  }

  const gy = dashY + H * 0.185;
  const gr = H * 0.105;
  gauge(ctx, W * 0.205, gy, gr, 'ALT FT', st.alt / 6000, String(Math.round(st.alt)), '#7df0ff');
  gauge(ctx, W * 0.345, gy, gr, 'SPEED KT', st.speed / 220, String(Math.round(st.speed)), '#ffd23f');
  gauge(ctx, W * 0.655, gy, gr, 'HDG DEG', (st.heading % 360) / 360, String(Math.round(st.heading)).padStart(3, '0'), '#6dffb8');
  gauge(ctx, W * 0.795, gy, gr, 'FUEL', st.fuel / 100, `${Math.round(st.fuel)}%`, st.fuel < 25 ? '#ff6b5e' : '#ffb340');

  // Centre stack: radio display, warning lamps, throttle quadrant.
  roundRect(ctx, W * 0.435, dashY + H * 0.075, W * 0.13, H * 0.105, 8, '#0a1410');
  ctx.strokeStyle = 'rgba(109,255,184,.6)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(W * 0.435, dashY + H * 0.075, W * 0.13, H * 0.105);
  ctx.font = `700 ${Math.round(H * 0.030)}px "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6dffb8';
  ctx.fillText('TOWER 118.70', W / 2, dashY + H * 0.118);
  ctx.fillStyle = '#b8ffd9';
  ctx.fillText(`RING ${st.ringsDone}/${st.ringsTotal}`, W / 2, dashY + H * 0.155);
  const lamps = [
    ['GEAR', '#6dffb8', true], ['FLAP', '#ffd23f', st.speed < 110],
    ['FUEL', '#ff6b5e', st.fuel < 25], ['HULL', '#ff6b5e', st.hull < 45],
  ];
  lamps.forEach(([label, col, on], i) => {
    const lx = W * 0.448 + i * W * 0.0325;
    const ly = dashY + H * 0.215;
    roundRect(ctx, lx - W * 0.0135, ly - H * 0.026, W * 0.027, H * 0.052, 5, on ? col : '#26313f');
    ctx.font = `800 ${Math.round(H * 0.021)}px "Trebuchet MS", sans-serif`;
    ctx.fillStyle = on ? '#10141c' : '#5d7186';
    ctx.fillText(label, lx, ly + H * 0.008);
  });
  // Yoke in front of the pilot, tilting with bank.
  ctx.save();
  ctx.translate(W / 2, H * 1.055);
  ctx.rotate(st.bank * 0.85);
  ctx.strokeStyle = '#0d1119';
  ctx.lineWidth = H * 0.030;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, -H * 0.13);
  ctx.moveTo(-W * 0.062, -H * 0.155);
  ctx.quadraticCurveTo(0, -H * 0.105, W * 0.062, -H * 0.155);
  ctx.stroke();
  ctx.strokeStyle = '#2c3a4a';
  ctx.lineWidth = H * 0.016;
  ctx.beginPath();
  ctx.moveTo(-W * 0.062, -H * 0.155);
  ctx.quadraticCurveTo(0, -H * 0.105, W * 0.062, -H * 0.155);
  ctx.stroke();
  ellipse(ctx, 0, -H * 0.128, H * 0.030, H * 0.030, '#c92a2e');
  ctx.font = `900 ${Math.round(H * 0.026)}px "Trebuchet MS", sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText('27', 0, -H * 0.118);
  ctx.restore();
  // Throttle lever on the right.
  const tx = W * 0.885, ty = dashY + H * 0.24;
  roundRect(ctx, tx - 9, ty - H * 0.11, 18, H * 0.20, 8, '#10161f');
  const leverY = ty + H * 0.07 - st.throttle * H * 0.16;
  ctx.strokeStyle = '#8a97a8';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(tx, ty + H * 0.08); ctx.lineTo(tx, leverY); ctx.stroke();
  ellipse(ctx, tx, leverY, 13, 13, '#c92a2e');
  ellipse(ctx, tx - 4, leverY - 4, 4.5, 4.5, 'rgba(255,255,255,.65)');
  ctx.font = `800 ${Math.round(H * 0.024)}px "Trebuchet MS", sans-serif`;
  ctx.fillStyle = '#9fd8ef';
  ctx.textAlign = 'center';
  ctx.fillText('THR', tx, ty + H * 0.125);
}

// -------------------------------------------------------- particles
function drawWeather(ctx, W, H, st) {
  const kind = st.course.terrain;
  if (kind === 'snow' || kind === 'aurora') {
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    for (let i = 0; i < 240; i++) {
      const fall = kind === 'snow' ? 260 : 90;
      const x = (hash(i * 3) * (W + 200) + st.t * (kind === 'snow' ? -190 : -40) + Math.sin(st.t * 2 + i) * 22) % (W + 200);
      const y = (hash(i * 7) * H + st.t * fall) % H;
      const r = 1 + hash(i * 11) * (kind === 'snow' ? 3.4 : 2.2);
      ctx.globalAlpha = 0.35 + hash(i * 13) * 0.6;
      ctx.beginPath(); ctx.arc(x < 0 ? x + W + 200 : x, y, r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (kind === 'storm') {
    ctx.strokeStyle = 'rgba(210,230,245,.55)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    for (let i = 0; i < 190; i++) {
      const x = (hash(i * 3) * (W + 160) - st.t * 420) % (W + 160);
      const y = (hash(i * 7) * H + st.t * 780) % H;
      ctx.moveTo(x < 0 ? x + W + 160 : x, y);
      ctx.lineTo((x < 0 ? x + W + 160 : x) - 9, y + 26);
    }
    ctx.stroke();
    // Occasional lightning wash, deterministic on the clock.
    const flash = Math.sin(st.t * 0.9) > 0.985 || Math.sin(st.t * 2.7 + 2) > 0.992;
    if (flash) {
      ctx.fillStyle = 'rgba(230,240,255,.28)';
      ctx.fillRect(0, 0, W, H);
    }
  }
  if (kind === 'canyon' || kind === 'desert' || kind === 'dawn') {
    // Warm dust motes streaming past.
    ctx.fillStyle = 'rgba(255,214,150,.8)';
    for (let i = 0; i < 90; i++) {
      const x = (hash(i * 5) * W - st.t * (60 + st.speed01 * 240)) % W;
      const y = (hash(i * 9) * H + Math.sin(st.t * 3 + i) * 12 + H) % H;
      ctx.globalAlpha = 0.16 + hash(i) * 0.4;
      ctx.beginPath(); ctx.arc(x < 0 ? x + W : x, y, 1 + hash(i * 3) * 2.2, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Speed streaks at the frame edges when fast.
  if (st.speed01 > 0.55) {
    ctx.strokeStyle = `rgba(255,255,255,${(st.speed01 - 0.55) * 0.55})`;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const a = hash(i * 17) * TAU;
      const r0 = Math.min(W, H) * (0.36 + hash(i * 19) * 0.30);
      const cx = W / 2 + Math.cos(a) * r0 * 1.5;
      const cy = H * 0.46 + Math.sin(a) * r0;
      const len = 26 + st.speed01 * 60 * hash(i * 23);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len * 0.6);
      ctx.stroke();
    }
  }
  // Ring burst particles.
  for (const b of st.bursts) {
    const age = st.t - b.t0;
    if (age < 0 || age > 0.9) continue;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + b.seed;
      const d = age * (150 + hash(i * 7 + b.seed) * 190);
      ctx.globalAlpha = 1 - age / 0.9;
      ellipse(ctx, b.x + Math.cos(a) * d, b.y + Math.sin(a) * d * 0.82,
        4.4 * (1 - age / 0.9) + 1, 4.4 * (1 - age / 0.9) + 1, b.color);
    }
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------ scene
export function drawScene(ctx, W, H, st) {
  const c = st.course;
  drawSky(ctx, W, H, st);
  const horizon = H * 0.455 + st.py * H * 0.055;
  const snowCaps = ['snow', 'aurora', 'dawn'].includes(c.terrain);
  ridge(ctx, W, horizon + H * 0.015, H * 0.30, c.far, 41, st.dist * 0.010 + st.heading * 0.6, snowCaps);
  if (c.terrain === 'volcano') drawVolcano(ctx, W, H, st, horizon);
  ridge(ctx, W, horizon + H * 0.035, H * 0.185, c.mid, 97, st.dist * 0.024 + st.heading * 1.1, snowCaps && c.terrain !== 'dawn');
  drawGround(ctx, W, H, st, horizon);
  if (c.terrain === 'city') drawCity(ctx, W, H, st, horizon);
  drawProps(ctx, W, H, st, horizon);
  if (c.terrain === 'canyon') drawCanyonWalls(ctx, W, H, st, horizon);
  // Haze band at the horizon for depth.
  const haze = ctx.createLinearGradient(0, horizon - H * 0.09, 0, horizon + H * 0.10);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(0.5, c.fog);
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - H * 0.09, W, H * 0.19);

  const next = drawRings(ctx, W, H, st);
  drawWeather(ctx, W, H, st);
  if (st.view === 'cockpit') drawCockpit(ctx, W, H, st);
  else drawPlane(ctx, W, H, st);

  // Vignette.
  const vg = ctx.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.42, W / 2, H * 0.5, Math.max(W, H) * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(8,4,10,.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  return next;
}
