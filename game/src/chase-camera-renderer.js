// BALLAST chase-camera renderer: hand-rolled pseudo-3D on a 2D canvas.
// One sunset style everywhere: layered island ridges over a glittering sea,
// ring gates and lit strips ahead, and the cargo plane large in frame with
// its open rail and sliding crate stack always visible, because the stack
// IS the pitch control and the pilot must see it move.

import { ISLANDS, WEATHER_FRONTS, seededRandom } from './world-archipelago-data.js';

const CRATE_COLOURS = ['#e8a33d', '#c95f38', '#7fa653', '#4f86a8', '#d9c26a', '#a85d7a'];

export function project(plane, w, h, x, y, altitude) {
  const dx = x - plane.x, dy = y - plane.y;
  const sin = Math.sin(plane.heading), cos = Math.cos(plane.heading);
  const forward = dx * sin - dy * cos;          // metres ahead of the nose
  const right = dx * cos + dy * sin;            // metres to starboard
  if (forward < 30) return null;
  const focal = h * 1.05;
  const horizon = h * 0.46 + plane.pitch * h * 0.55;
  const sx = w / 2 + (right / forward) * focal - plane.roll * w * 0.06;
  const sy = horizon - ((altitude - plane.altitude) / forward) * focal;
  return { x: sx, y: sy, scale: focal / forward, forward };
}

export function drawScene(ctx, w, h, state) {
  const { plane, mission } = state;
  const time = state.elapsed || 0;
  const night = mission.night;
  drawSky(ctx, w, h, plane, night, time);
  drawSea(ctx, w, h, plane, night, time);
  drawFronts(ctx, w, h, plane, time);
  drawIslands(ctx, w, h, plane, night);
  drawRunway(ctx, w, h, plane, state, night, time);
  drawRings(ctx, w, h, plane, state, time);
  drawDroppedCrates(ctx, w, h, plane);
  drawClouds(ctx, w, h, plane, night, time);
  if (plane.rain > 0.03) drawRain(ctx, w, h, plane, time);
  drawPlane(ctx, w, h, plane, time, state.cockpit);
  if (plane.buffet > 0.25 && plane.airborne) drawStallBuffet(ctx, w, h, plane, time);
}

function drawSky(ctx, w, h, plane, night, time) {
  const horizon = h * 0.46 + plane.pitch * h * 0.55;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 4);
  if (night) { sky.addColorStop(0, '#060d24'); sky.addColorStop(0.65, '#12244d'); sky.addColorStop(1, '#2c3a63'); }
  else { sky.addColorStop(0, '#2e5f8a'); sky.addColorStop(0.45, '#7fb0c9'); sky.addColorStop(0.78, '#f2c078'); sky.addColorStop(1, '#f7a95c'); }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon + 4);
  // Sun low over the water (or a moon on night missions), glare included.
  const sunX = w * 0.72 - plane.roll * w * 0.1, sunY = horizon - h * 0.16;
  const glare = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, h * 0.42);
  glare.addColorStop(0, night ? 'rgba(220,232,255,0.85)' : 'rgba(255,236,180,0.95)');
  glare.addColorStop(0.25, night ? 'rgba(160,190,240,0.28)' : 'rgba(255,190,110,0.45)');
  glare.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = glare;
  ctx.fillRect(0, 0, w, horizon + 4);
  ctx.beginPath();
  ctx.arc(sunX, sunY, night ? 26 : 40, 0, Math.PI * 2);
  ctx.fillStyle = night ? '#e8efff' : '#fff3cf';
  ctx.fill();
  if (night) {
    const rng = seededRandom(4242);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 220; i++) {
      const sx = rng() * w, sy = rng() * horizon * 0.92;
      ctx.globalAlpha = 0.35 + rng() * 0.65;
      ctx.fillRect(sx, sy, rng() > 0.9 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  // Distant cloud banks, two parallax layers of lit cumulus.
  for (let layer = 0; layer < 2; layer++) {
    const rng = seededRandom(900 + layer * 77);
    for (let i = 0; i < 26; i++) {
      const cx = ((rng() * 1.6 - 0.3) * w - plane.heading * (60 + layer * 90) + time * (2 + layer * 3)) % (w * 1.3);
      const cy = horizon * (0.18 + rng() * 0.55);
      const cw = 90 + rng() * 230 * (1 + layer * 0.5);
      cloudPuff(ctx, cx < -200 ? cx + w * 1.3 : cx, cy, cw, night, layer);
    }
  }
}

function cloudPuff(ctx, x, y, width, night, layer) {
  const puffs = 7;
  for (let i = 0; i < puffs; i++) {
    const t = i / (puffs - 1);
    const px = x + (t - 0.5) * width;
    const py = y + Math.sin(t * Math.PI) * -width * 0.09 + (i % 2) * 5;
    const r = width * (0.13 + Math.sin(t * Math.PI) * 0.11);
    const g = ctx.createRadialGradient(px, py - r * 0.35, r * 0.1, px, py, r);
    if (night) { g.addColorStop(0, 'rgba(70,92,140,0.75)'); g.addColorStop(1, 'rgba(40,58,96,0)'); }
    else if (layer === 0) { g.addColorStop(0, 'rgba(255,240,220,0.88)'); g.addColorStop(0.7, 'rgba(250,205,170,0.55)'); g.addColorStop(1, 'rgba(250,190,150,0)'); }
    else { g.addColorStop(0, 'rgba(255,248,235,0.95)'); g.addColorStop(0.65, 'rgba(246,214,190,0.7)'); g.addColorStop(1, 'rgba(246,200,175,0)'); }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSea(ctx, w, h, plane, night, time) {
  const horizon = h * 0.46 + plane.pitch * h * 0.55;
  const sea = ctx.createLinearGradient(0, horizon, 0, h);
  if (night) { sea.addColorStop(0, '#16305c'); sea.addColorStop(0.4, '#0e2247'); sea.addColorStop(1, '#081633'); }
  else { sea.addColorStop(0, '#e8905a'); sea.addColorStop(0.14, '#4f8fa8'); sea.addColorStop(0.55, '#2c6d8c'); sea.addColorStop(1, '#1d4e6e'); }
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, w, h - horizon);
  // Sun glitter path and moving wave sparkle, denser near the camera.
  const rng = seededRandom(5150);
  for (let i = 0; i < 900; i++) {
    const depth = Math.pow(rng(), 1.7);
    const y = horizon + depth * (h - horizon);
    const spread = 0.08 + depth * 0.5;
    const x = w * 0.72 + (rng() - 0.5) * w * spread * 2 + Math.sin(time * 1.4 + i) * 6 * depth;
    const len = 3 + depth * 46 * rng();
    ctx.strokeStyle = night
      ? 'rgba(190,214,255,' + (0.12 + depth * 0.5) + ')'
      : 'rgba(255,' + Math.round(205 - depth * 60) + ',140,' + (0.16 + depth * 0.55) + ')';
    ctx.lineWidth = 1 + depth * 2.2;
    ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.lineTo(x + len / 2, y); ctx.stroke();
  }
  // Darker wave bands scrolling with speed so motion reads in a still frame.
  ctx.strokeStyle = night ? 'rgba(90,130,200,0.20)' : 'rgba(20,70,100,0.28)';
  for (let i = 0; i < 34; i++) {
    const t = ((i / 34) + (plane.time * plane.speed * 0.00055) % (1 / 34)) % 1;
    const y = horizon + Math.pow(t, 2.1) * (h - horizon);
    ctx.lineWidth = 1 + t * 5;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 48) ctx.lineTo(x, y + Math.sin(x * 0.012 + i * 2.1 + time) * (2 + t * 7));
    ctx.stroke();
  }
}

function drawFronts(ctx, w, h, plane, time) {
  for (const front of WEATHER_FRONTS) {
    const fx = front.x + Math.cos(front.driftHeading) * front.driftSpeed * time;
    const fy = front.y + Math.sin(front.driftHeading) * front.driftSpeed * time;
    const p = project(plane, w, h, fx, fy, 620);
    if (!p || p.forward > 16000) continue;
    const rw = front.radius * p.scale;
    if (rw < 26) continue;
    const g = ctx.createRadialGradient(p.x, p.y, rw * 0.08, p.x, p.y, rw);
    g.addColorStop(0, 'rgba(52,64,92,0.72)');
    g.addColorStop(0.62, 'rgba(66,80,112,0.48)');
    g.addColorStop(1, 'rgba(80,96,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rw, rw * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    // Rain veil under the front.
    ctx.fillStyle = 'rgba(120,150,190,0.16)';
    ctx.beginPath();
    ctx.moveTo(p.x - rw * 0.72, p.y + rw * 0.1);
    ctx.lineTo(p.x + rw * 0.72, p.y + rw * 0.1);
    ctx.lineTo(p.x + rw * 0.9, p.y + rw * 0.62);
    ctx.lineTo(p.x - rw * 0.55, p.y + rw * 0.62);
    ctx.closePath(); ctx.fill();
  }
}

function drawIslands(ctx, w, h, plane, night) {
  const sorted = ISLANDS
    .map((island) => ({ island, d: Math.hypot(island.x - plane.x, island.y - plane.y) }))
    .sort((a, b) => b.d - a.d);
  for (const { island, d } of sorted) {
    if (d > 21000) continue;
    const base = project(plane, w, h, island.x, island.y, 0);
    if (!base) continue;
    const halfWidth = island.radius * base.scale;
    if (halfWidth < 7) continue;
    const rng = seededRandom(island.ridgeSeed);
    const peaks = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const ridge = Math.sin(t * Math.PI) * (0.55 + rng() * 0.6);
      peaks.push({ x: base.x + (t - 0.5) * halfWidth * 2, hgt: ridge * island.peak * base.scale });
    }
    // Three shaded ridge layers: far haze, mid slope, near dark shore.
    const layers = night
      ? [['rgba(38,58,102,0.9)', 0.72], ['rgba(26,46,84,0.95)', 0.88], ['#14294f', 1]]
      : [['rgba(146,138,150,0.75)', 0.7], ['rgba(94,116,104,0.92)', 0.87], ['#3f6b4a', 1]];
    for (const [colour, shrink] of layers) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(base.x - halfWidth, base.y + 3);
      for (const peak of peaks) ctx.lineTo(base.x + (peak.x - base.x) * shrink, base.y - peak.hgt * shrink);
      ctx.lineTo(base.x + halfWidth, base.y + 3);
      ctx.closePath(); ctx.fill();
    }
    // Sandy shore ring and lit windows when close enough to read.
    ctx.strokeStyle = night ? 'rgba(240,210,140,0.55)' : 'rgba(244,222,168,0.9)';
    ctx.lineWidth = Math.max(1, halfWidth * 0.012);
    ctx.beginPath(); ctx.ellipse(base.x, base.y + 2, halfWidth * 0.99, Math.max(2, halfWidth * 0.07), 0, 0, Math.PI); ctx.stroke();
    if (halfWidth > 60) {
      const wrng = seededRandom(island.ridgeSeed + 5);
      for (let i = 0; i < island.houses; i++) {
        const hx = base.x + (wrng() - 0.5) * halfWidth * 1.15;
        const hy = base.y - wrng() * island.peak * base.scale * 0.34;
        ctx.fillStyle = night ? 'rgba(255,214,130,0.95)' : 'rgba(255,244,220,0.9)';
        const s = Math.max(1.6, halfWidth * 0.012);
        ctx.fillRect(hx, hy, s, s * 0.8);
      }
      // Palm silhouettes along the shore.
      ctx.strokeStyle = night ? 'rgba(10,26,40,0.9)' : 'rgba(28,66,44,0.9)';
      const prng = seededRandom(island.ridgeSeed + 9);
      for (let i = 0; i < Math.min(26, island.palms); i++) {
        const px = base.x + (prng() - 0.5) * halfWidth * 1.7;
        const ph = halfWidth * (0.035 + prng() * 0.05);
        ctx.lineWidth = Math.max(1, halfWidth * 0.006);
        ctx.beginPath(); ctx.moveTo(px, base.y); ctx.quadraticCurveTo(px + ph * 0.2, base.y - ph * 0.7, px + ph * 0.34, base.y - ph); ctx.stroke();
        for (let f = 0; f < 5; f++) {
          const a = -0.4 - f * 0.55;
          ctx.beginPath();
          ctx.moveTo(px + ph * 0.34, base.y - ph);
          ctx.quadraticCurveTo(px + ph * 0.34 + Math.cos(a) * ph * 0.4, base.y - ph + Math.sin(a) * ph * 0.4 - ph * 0.14,
            px + ph * 0.34 + Math.cos(a) * ph * 0.62, base.y - ph + Math.sin(a) * ph * 0.55);
          ctx.stroke();
        }
      }
    }
  }
}

function drawRunway(ctx, w, h, plane, state, night, time) {
  const island = ISLANDS[state.mission.to];
  const heading = island.stripHeading * Math.PI / 180;
  const half = island.stripLength / 2;
  const ends = [-1, 1].map((s) => project(plane, w, h,
    island.x + Math.sin(heading) * half * s,
    island.y - Math.cos(heading) * half * s,
    island.stripElevation));
  if (!ends[0] || !ends[1]) return;
  const widthNear = Math.max(3, 30 * Math.max(ends[0].scale, ends[1].scale));
  const widthFar = Math.max(1.5, 30 * Math.min(ends[0].scale, ends[1].scale));
  const dx = ends[1].x - ends[0].x, dy = ends[1].y - ends[0].y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  ctx.fillStyle = night ? '#1c2438' : '#3c4148';
  ctx.beginPath();
  ctx.moveTo(ends[0].x + nx * widthFar, ends[0].y + ny * widthFar);
  ctx.lineTo(ends[1].x + nx * widthNear, ends[1].y + ny * widthNear);
  ctx.lineTo(ends[1].x - nx * widthNear, ends[1].y - ny * widthNear);
  ctx.lineTo(ends[0].x - nx * widthFar, ends[0].y - ny * widthFar);
  ctx.closePath(); ctx.fill();
  // Centreline dashes and threshold bars.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.setLineDash([Math.max(4, len * 0.035), Math.max(4, len * 0.03)]);
  ctx.lineWidth = Math.max(1.4, widthNear * 0.09);
  ctx.beginPath(); ctx.moveTo(ends[0].x, ends[0].y); ctx.lineTo(ends[1].x, ends[1].y); ctx.stroke();
  ctx.setLineDash([]);
  // Edge lights: amber, pulsing in sequence toward the threshold.
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const ex = ends[0].x + dx * t, ey = ends[0].y + dy * t;
    const ew = widthFar + (widthNear - widthFar) * t;
    const pulse = 0.55 + 0.45 * Math.sin(time * 5 - i * 0.9);
    ctx.fillStyle = 'rgba(255,' + Math.round(180 + pulse * 60) + ',70,' + (0.55 + pulse * 0.45) + ')';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.arc(ex + nx * ew * s, ey + ny * ew * s, Math.max(1.6, ew * 0.11), 0, Math.PI * 2); ctx.fill();
    }
  }
  label(ctx, island.name.toUpperCase() + ' STRIP', (ends[0].x + ends[1].x) / 2, Math.min(ends[0].y, ends[1].y) - 16, night);
}

function drawRings(ctx, w, h, plane, state, time) {
  const route = state.route;
  route.rings.forEach((ring, i) => {
    const p = project(plane, w, h, ring.x, ring.y, ring.altitude);
    if (!p || p.forward > 15000) return;
    const r = Math.max(3, ring.radius * p.scale);
    const done = i < state.nextRing;
    const next = i === state.nextRing;
    ctx.save();
    ctx.globalAlpha = done ? 0.32 : 1;
    const glow = ctx.createRadialGradient(p.x, p.y, r * 0.72, p.x, p.y, r * 1.22);
    glow.addColorStop(0, 'rgba(255,190,80,0)');
    glow.addColorStop(0.78, next ? 'rgba(255,196,84,0.75)' : 'rgba(140,220,255,0.4)');
    glow.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.22, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = done ? '#8fd8a8' : next ? '#ffc854' : '#7fd4f2';
    ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1, r * 0.035);
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.9, 0, Math.PI * 2); ctx.stroke();
    // Chevron markers pointing through the gate.
    ctx.fillStyle = next ? '#ffd97a' : 'rgba(180,235,255,0.8)';
    for (let c = 0; c < 4; c++) {
      const a = c * Math.PI / 2 + time * (next ? 0.7 : 0.25);
      const cx = p.x + Math.cos(a) * r, cy = p.y + Math.sin(a) * r;
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.8, r * 0.07), 0, Math.PI * 2); ctx.fill();
    }
    if (next) label(ctx, 'RING ' + (i + 1) + ' / 12', p.x, p.y - r - 14, false);
    ctx.restore();
  });
}

function drawDroppedCrates(ctx, w, h, plane) {
  for (const crate of plane.dropped) {
    const p = project(plane, w, h, crate.x, crate.y, crate.altitude);
    if (!p) continue;
    const s = Math.max(2, 2.6 * p.scale);
    if (crate.landed) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.75 - crate.splash * 0.55) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, s * (1.4 + crate.splash * 3.4), s * (0.5 + crate.splash * 1.1), 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#e8a33d';
    ctx.strokeStyle = 'rgba(70,42,16,0.9)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
    ctx.beginPath();
    ctx.moveTo(p.x - s / 2, p.y - s / 2); ctx.lineTo(p.x + s / 2, p.y + s / 2);
    ctx.moveTo(p.x + s / 2, p.y - s / 2); ctx.lineTo(p.x - s / 2, p.y + s / 2);
    ctx.stroke();
  }
}

function drawClouds(ctx, w, h, plane, night, time) {
  // Near clouds the plane actually flies past, seeded in world space.
  const rng = seededRandom(20260);
  for (let i = 0; i < 90; i++) {
    const cx = (rng() - 0.5) * 26000, cy = (rng() - 0.5) * 26000;
    const alt = 420 + rng() * 900;
    const p = project(plane, w, h, cx, cy, alt);
    if (!p || p.forward > 9000 || p.forward < 240) continue;
    cloudPuff(ctx, p.x, p.y, Math.min(560, 260 * p.scale), night, 1);
  }
}

function drawRain(ctx, w, h, plane, time) {
  ctx.strokeStyle = 'rgba(200,226,255,' + (0.25 + plane.rain * 0.45) + ')';
  ctx.lineWidth = 1.4;
  const rng = seededRandom(Math.floor(time * 24));
  ctx.beginPath();
  for (let i = 0; i < 260 * plane.rain; i++) {
    const x = rng() * w, y = rng() * h, len = 16 + rng() * 30;
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.32, y + len);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(30,48,80,' + plane.rain * 0.22 + ')';
  ctx.fillRect(0, 0, w, h);
}

// The plane itself, large in frame: high wing, twin booms, open cargo rail
// down the spine with the crate stack slid to its true rail position.
function drawPlane(ctx, w, h, plane, time, cockpit) {
  const cx = w / 2, cy = h * (cockpit ? 0.86 : 0.7);
  const size = cockpit ? h * 0.62 : h * 0.46;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.55);
  const pitchSquash = 1 - Math.abs(plane.pitch) * 0.35;
  ctx.scale(1, pitchSquash);

  // Wing with dihedral, painted tips and aileron lines.
  const wing = ctx.createLinearGradient(-size * 0.78, 0, size * 0.78, 0);
  wing.addColorStop(0, '#b34a2e'); wing.addColorStop(0.5, '#e07a45'); wing.addColorStop(1, '#b34a2e');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-size * 0.8, size * 0.1);
  ctx.quadraticCurveTo(-size * 0.4, -size * 0.055, -size * 0.09, -size * 0.045);
  ctx.lineTo(size * 0.09, -size * 0.045);
  ctx.quadraticCurveTo(size * 0.4, -size * 0.055, size * 0.8, size * 0.1);
  ctx.lineTo(size * 0.76, size * 0.17);
  ctx.quadraticCurveTo(0, size * 0.075, -size * 0.76, size * 0.17);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(80,32,18,0.55)';
  ctx.lineWidth = 2;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * size * 0.34, -size * 0.03); ctx.lineTo(s * size * 0.36, size * 0.1);
    ctx.moveTo(s * size * 0.58, size * 0.005); ctx.lineTo(s * size * 0.6, size * 0.13);
    ctx.stroke();
    // Wing roundel + nav light.
    ctx.beginPath(); ctx.arc(s * size * 0.52, size * 0.045, size * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = '#f4e3c2'; ctx.fill();
    ctx.beginPath(); ctx.arc(s * size * 0.52, size * 0.045, size * 0.026, 0, Math.PI * 2);
    ctx.fillStyle = s < 0 ? '#c93b3b' : '#3ba55d'; ctx.fill();
    ctx.beginPath(); ctx.arc(s * size * 0.79, size * 0.12, size * 0.016, 0, Math.PI * 2);
    ctx.fillStyle = s < 0 ? '#ff5a4d' : '#54ff8a'; ctx.fill();
  }
  if (plane.damage > 0.05) {
    ctx.fillStyle = 'rgba(40,36,34,' + Math.min(0.75, plane.damage) + ')';
    ctx.beginPath(); ctx.ellipse(size * 0.44, size * 0.06, size * 0.13, size * 0.045, 0.2, 0, Math.PI * 2); ctx.fill();
  }

  // Fuselage: nose away from camera, spine rail running toward the viewer.
  const body = ctx.createLinearGradient(-size * 0.13, 0, size * 0.13, 0);
  body.addColorStop(0, '#8a4a30'); body.addColorStop(0.42, '#e8b07a'); body.addColorStop(0.58, '#f2c48d'); body.addColorStop(1, '#8a4a30');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.34);
  ctx.quadraticCurveTo(size * 0.105, -size * 0.2, size * 0.115, size * 0.02);
  ctx.quadraticCurveTo(size * 0.1, size * 0.3, size * 0.055, size * 0.42);
  ctx.lineTo(-size * 0.055, size * 0.42);
  ctx.quadraticCurveTo(-size * 0.1, size * 0.3, -size * 0.115, size * 0.02);
  ctx.quadraticCurveTo(-size * 0.105, -size * 0.2, 0, -size * 0.34);
  ctx.closePath(); ctx.fill();

  // Cockpit glass with sunset reflection.
  const glass = ctx.createLinearGradient(0, -size * 0.3, 0, -size * 0.13);
  glass.addColorStop(0, '#bfe6f5'); glass.addColorStop(0.55, '#3d6d8f'); glass.addColorStop(1, '#22455f');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.315);
  ctx.quadraticCurveTo(size * 0.075, -size * 0.24, size * 0.07, -size * 0.15);
  ctx.quadraticCurveTo(0, -size * 0.115, -size * 0.07, -size * 0.15);
  ctx.quadraticCurveTo(-size * 0.075, -size * 0.24, 0, -size * 0.315);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-size * 0.04, -size * 0.27); ctx.quadraticCurveTo(-size * 0.015, -size * 0.2, -size * 0.03, -size * 0.15); ctx.stroke();

  // Propeller blur disc at the nose.
  ctx.save();
  ctx.translate(0, -size * 0.345);
  ctx.scale(1, 0.32);
  const prop = ctx.createRadialGradient(0, 0, 2, 0, 0, size * 0.17);
  prop.addColorStop(0, 'rgba(60,48,40,0.12)');
  prop.addColorStop(0.8, 'rgba(60,48,40,' + (0.1 + plane.throttle * 0.22) + ')');
  prop.addColorStop(1, 'rgba(60,48,40,0)');
  ctx.fillStyle = prop;
  ctx.beginPath(); ctx.arc(0, 0, size * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#5a3a28';
  ctx.beginPath(); ctx.arc(0, -size * 0.345, size * 0.022, 0, Math.PI * 2); ctx.fill();

  // THE RAIL: open spine track from cockpit (fore) to tail (aft), with end
  // stops labelled, rollers, and the crate stack at its true position.
  const railTop = -size * 0.1, railBottom = size * 0.36;
  ctx.fillStyle = '#4a3428';
  ctx.fillRect(-size * 0.052, railTop, size * 0.104, railBottom - railTop);
  ctx.strokeStyle = '#c9c9c9';
  ctx.lineWidth = Math.max(2, size * 0.008);
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * size * 0.042, railTop); ctx.lineTo(s * size * 0.042, railBottom); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(230,230,230,0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= 16; i++) {
    const y = railTop + (railBottom - railTop) * (i / 16);
    ctx.beginPath(); ctx.moveTo(-size * 0.052, y); ctx.lineTo(size * 0.052, y); ctx.stroke();
  }
  ctx.fillStyle = '#ffd97a';
  ctx.font = '700 ' + Math.round(size * 0.032) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FORE · DIVE', 0, railTop - size * 0.018);
  ctx.fillText('AFT · CLIMB', 0, railBottom + size * 0.045);

  // Crate stack: up to 48 crates drawn as a loaded sled, count readable.
  const stackY = railTop + (railBottom - railTop) * ((plane.rail + 1) / 2);
  const rows = Math.ceil(plane.crates / 6);
  const crateW = size * 0.03, crateH = size * 0.026;
  ctx.fillStyle = '#6e4a2f';
  ctx.fillRect(-size * 0.062, stackY - rows * crateH * 0.5 - 4, size * 0.124, rows * crateH + 8);
  let drawn = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < 6 && drawn < plane.crates; col++, drawn++) {
      const x = -size * 0.055 + col * crateW * 0.62 + (row % 2) * 2;
      const y = stackY - rows * crateH * 0.5 + row * crateH;
      ctx.fillStyle = CRATE_COLOURS[(row * 6 + col) % CRATE_COLOURS.length];
      ctx.fillRect(x, y, crateW * 0.58, crateH * 0.88);
      ctx.strokeStyle = 'rgba(70,42,16,0.85)';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(x, y, crateW * 0.58, crateH * 0.88);
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + crateW * 0.58, y + crateH * 0.88);
      ctx.stroke();
    }
  }
  // Balance arrow beside the sled.
  ctx.fillStyle = plane.rail > 0.25 ? '#7fe8a8' : plane.rail < -0.25 ? '#ffb04d' : '#e8e8e8';
  ctx.font = '800 ' + Math.round(size * 0.04) + 'px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(plane.crates + ' crates', size * 0.085, stackY + size * 0.014);
  ctx.font = '700 ' + Math.round(size * 0.03) + 'px system-ui, sans-serif';
  ctx.fillText(plane.rail > 0.08 ? '▲ nose up' : plane.rail < -0.08 ? '▼ nose down' : '● balanced', size * 0.085, stackY + size * 0.052);

  // Tail: twin fins and a fixed stabiliser with NO elevator hinge line —
  // painted over and stencilled, because that absence is the whole game.
  ctx.fillStyle = '#c95f38';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * size * 0.045, size * 0.34);
    ctx.lineTo(s * size * 0.16, size * 0.44);
    ctx.lineTo(s * size * 0.16, size * 0.5);
    ctx.lineTo(s * size * 0.045, size * 0.44);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * size * 0.05, size * 0.4);
    ctx.quadraticCurveTo(s * size * 0.085, size * 0.3, s * size * 0.1, size * 0.4);
    ctx.lineTo(s * size * 0.1, size * 0.47);
    ctx.lineTo(s * size * 0.05, size * 0.47);
    ctx.closePath();
    ctx.fillStyle = '#a84a2e'; ctx.fill();
    ctx.fillStyle = '#c95f38';
  }
  ctx.fillStyle = 'rgba(255,244,220,0.92)';
  ctx.font = '800 ' + Math.round(size * 0.028) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NO ELEVATOR', 0, size * 0.475);

  // Exhaust wisps trailing with throttle.
  if (plane.throttle > 0.05 && plane.airborne) {
    const rng = seededRandom(Math.floor(time * 30));
    for (let i = 0; i < 14; i++) {
      const t = rng();
      ctx.fillStyle = 'rgba(240,240,240,' + (0.16 * (1 - t) * plane.throttle) + ')';
      ctx.beginPath();
      ctx.arc((rng() - 0.5) * size * 0.05, size * 0.44 + t * size * 0.3, size * (0.012 + t * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawStallBuffet(ctx, w, h, plane, time) {
  const shake = plane.buffet * 5;
  ctx.save();
  ctx.translate(Math.sin(time * 47) * shake, Math.cos(time * 53) * shake);
  ctx.fillStyle = 'rgba(255,70,50,' + (0.1 + plane.buffet * 0.16) + ')';
  ctx.fillRect(-8, -8, w + 16, 10);
  ctx.fillRect(-8, h - 2, w + 16, 10);
  ctx.restore();
  ctx.fillStyle = '#ff6a55';
  ctx.font = '900 ' + Math.round(h * 0.038) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (Math.floor(time * 3) % 2 === 0) ctx.fillText(plane.stalled ? 'STALL — SLIDE CRATES FORE' : 'BUFFET — SPEED DYING', w / 2, h * 0.16);
}

export function label(ctx, text, x, y, night) {
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const width = ctx.measureText(text).width + 18;
  ctx.fillStyle = night ? 'rgba(8,18,40,0.72)' : 'rgba(20,36,54,0.66)';
  roundRect(ctx, x - width / 2, y - 15, width, 24, 7);
  ctx.fill();
  ctx.fillStyle = '#ffe9b8';
  ctx.fillText(text, x, y + 2);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
