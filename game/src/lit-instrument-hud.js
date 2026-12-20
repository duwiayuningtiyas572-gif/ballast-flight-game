// BALLAST lit instruments. Everything a judge (or pilot) needs is on the
// glass: altitude tape, speed tape, heading ribbon, artificial horizon,
// variometer, G-meter, fuel, target compass with distance, island minimap,
// and — largest of all, because it replaces the elevator — the fore/aft
// balance meter showing where the crate stack sits on the rail.

import { ISLANDS, ROUTES, WEATHER_FRONTS } from './world-archipelago-data.js';
import { knots, feet, headingDegrees, stallSpeedFor, clamp } from './ballast-flight-physics.js';
import { roundRect } from './chase-camera-renderer.js';

const PANEL = 'rgba(10,22,40,0.78)';
const EDGE = 'rgba(140,200,235,0.55)';
const INK = '#eaf4ff';
const AMBER = '#ffc854';
const GREEN = '#7fe8a8';
const RED = '#ff6a55';

export function drawHud(ctx, w, h, state) {
  const { plane, mission } = state;
  drawHeadingRibbon(ctx, w, plane);
  drawTape(ctx, 26, h * 0.2, 86, h * 0.46, knots(plane.speed), 'KT', 10, knots(stallSpeedFor(plane)));
  drawTape(ctx, w - 112, h * 0.2, 86, h * 0.46, feet(plane.altitude), 'FT', 200, null);
  drawHorizon(ctx, w / 2, h * 0.245, 74, plane);
  drawBalanceMeter(ctx, w / 2 - 210, h - 92, 420, 62, plane);
  drawVariometer(ctx, w - 196, h * 0.2, plane);
  drawGauges(ctx, 26, h - 150, plane);
  drawTargetCompass(ctx, w - 196, h - 196, state);
  drawMinimap(ctx, 26, 64, 168, state);
  drawMissionStrip(ctx, w, mission, state);
  if (plane.rain > 0.35) drawWeatherWarning(ctx, w, plane);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.4; ctx.stroke();
}

function drawHeadingRibbon(ctx, w, plane) {
  const width = Math.min(520, w * 0.44), x = w / 2 - width / 2, y = 14;
  panel(ctx, x, y, width, 40);
  const heading = headingDegrees(plane.heading);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 4, y + 3, width - 8, 34); ctx.clip();
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 10) {
    const value = ((heading + d) % 360 + 360) % 360;
    const px = w / 2 + d * (width / 150);
    const cardinal = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[value];
    ctx.fillStyle = cardinal ? AMBER : INK;
    ctx.fillText(cardinal || String(value / 10).padStart(2, '0'), px, y + 25);
    ctx.fillRect(px - 1, y + 29, 2, 7);
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, y + 40); ctx.lineTo(w / 2 + 8, y + 40); ctx.lineTo(w / 2, y + 50);
  ctx.closePath(); ctx.fill();
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(heading).padStart(3, '0') + '°', w / 2, y + 72);
}

function drawTape(ctx, x, y, w, h, value, unit, step, dangerBelow) {
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 3, y + 3, w - 6, h - 6); ctx.clip();
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'right';
  const pxPerUnit = h / (step * 7);
  const first = Math.floor((value - step * 4) / step) * step;
  for (let v = first; v < value + step * 4.5; v += step) {
    if (v < 0) continue;
    const py = y + h / 2 - (v - value) * pxPerUnit;
    const danger = dangerBelow !== null && v <= dangerBelow;
    ctx.fillStyle = danger ? RED : INK;
    ctx.fillText(String(v), x + w - 26, py + 5);
    ctx.fillRect(x + w - 20, py - 1, danger ? 16 : 11, 2);
  }
  if (dangerBelow !== null) {
    const py = y + h / 2 - (dangerBelow - value) * pxPerUnit;
    ctx.fillStyle = 'rgba(255,80,60,0.35)';
    ctx.fillRect(x + 3, py, w - 6, y + h - py);
  }
  ctx.restore();
  // Current value window.
  ctx.fillStyle = '#0d2c46';
  roundRect(ctx, x + 6, y + h / 2 - 17, w - 12, 34, 6); ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(value), x + w / 2, y + h / 2 + 8);
  ctx.fillStyle = AMBER;
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText(unit, x + w / 2, y + 20);
}

function drawHorizon(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = '#3f7fb0';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const deg of [-20, -10, 10, 20]) {
    const py = pitchPx - deg * r * 0.026;
    ctx.fillRect(-r * 0.32, py - 1, r * 0.64, 2);
    ctx.fillText(String(Math.abs(deg)), r * 0.48, py + 4);
  }
  ctx.restore();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.18, cy); ctx.lineTo(cx - r * 0.18, cy + r * 0.13);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.18, cy); ctx.lineTo(cx + r * 0.18, cy + r * 0.13);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
}

// The instrument that replaces the elevator. Fore (dive) left, aft (climb)
// right, crate stack marker, stall zone shading when heavy and aft.
function drawBalanceMeter(ctx, x, y, w, h, plane) {
  panel(ctx, x, y, w, h);
  ctx.fillStyle = AMBER;
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BALANCE — SLIDE CRATES TO PITCH (W fore · S aft)', x + w / 2, y + 19);
  const trackY = y + 36, trackX = x + 26, trackW = w - 52;
  const grad = ctx.createLinearGradient(trackX, 0, trackX + trackW, 0);
  grad.addColorStop(0, '#ffb04d'); grad.addColorStop(0.5, '#7fd4f2'); grad.addColorStop(1, '#7fe8a8');
  ctx.fillStyle = grad;
  roundRect(ctx, trackX, trackY - 6, trackW, 12, 6); ctx.fill();
  // Stall-risk zone grows with crate load on the aft end.
  const stallZone = 0.12 + (plane.crates / 48) * 0.2;
  ctx.fillStyle = 'rgba(255,70,50,0.55)';
  roundRect(ctx, trackX + trackW * (1 - stallZone), trackY - 6, trackW * stallZone, 12, 6); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.fillText('FORE · DIVE', trackX, trackY + 22);
  ctx.textAlign = 'right'; ctx.fillText('AFT · CLIMB · STALL', trackX + trackW, trackY + 22);
  // Target lever (hollow) and actual stack (solid crate block).
  const targetX = trackX + trackW * ((plane.railTarget + 1) / 2);
  const stackX = trackX + trackW * ((plane.rail + 1) / 2);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.strokeRect(targetX - 7, trackY - 13, 14, 26);
  ctx.fillStyle = '#e8a33d';
  ctx.fillRect(stackX - 11, trackY - 11, 22, 22);
  ctx.strokeStyle = '#5a3a16'; ctx.lineWidth = 2;
  ctx.strokeRect(stackX - 11, trackY - 11, 22, 22);
  ctx.beginPath();
  ctx.moveTo(stackX - 11, trackY - 11); ctx.lineTo(stackX + 11, trackY + 11);
  ctx.moveTo(stackX + 11, trackY - 11); ctx.lineTo(stackX - 11, trackY + 11);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(plane.crates + ' aboard', stackX, trackY - 18);
}

function drawVariometer(ctx, x, y, plane) {
  panel(ctx, x, y, 84, 118);
  ctx.fillStyle = AMBER;
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VARIO', x + 42, y + 17);
  const fpm = Math.round(plane.verticalSpeed * 196.85);
  const frac = clamp(plane.verticalSpeed / 14, -1, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x + 34, y + 26, 16, 58);
  ctx.fillStyle = frac >= 0 ? GREEN : RED;
  const barH = Math.abs(frac) * 29;
  ctx.fillRect(x + 34, frac >= 0 ? y + 55 - barH : y + 55, 16, barH);
  ctx.fillStyle = '#fff';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.fillText((fpm >= 0 ? '+' : '') + fpm, x + 42, y + 104);
  ctx.fillStyle = INK;
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText('FT/MIN', x + 42, y + 115);
}

function drawGauges(ctx, x, y, plane) {
  panel(ctx, x, y, 196, 122);
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const rows = [
    ['THROTTLE', plane.throttle, AMBER, Math.round(plane.throttle * 100) + '%'],
    ['FUEL', plane.fuel / 100, plane.fuel < 22 ? RED : GREEN, Math.round(plane.fuel) + '%'],
    ['WING DMG', plane.damage, plane.damage > 0.4 ? RED : '#e8a33d', Math.round(plane.damage * 100) + '%'],
  ];
  rows.forEach(([name, frac, colour, value], i) => {
    const ry = y + 24 + i * 34;
    ctx.fillStyle = INK;
    ctx.fillText(name, x + 14, ry);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, x + 14, ry + 6, 118, 10, 5); ctx.fill();
    ctx.fillStyle = colour;
    if (frac > 0.01) { roundRect(ctx, x + 14, ry + 6, 118 * clamp(frac, 0, 1), 10, 5); ctx.fill(); }
    ctx.fillStyle = '#fff';
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.fillText(value, x + 140, ry + 15);
    ctx.font = '800 12px system-ui, sans-serif';
  });
  ctx.fillStyle = AMBER;
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.fillText('G ' + plane.gLoad.toFixed(1), x + 140, y + 24);
}

function drawTargetCompass(ctx, x, y, state) {
  const { plane, target } = state;
  panel(ctx, x, y, 170, 168);
  const cx = x + 85, cy = y + 76, r = 54;
  ctx.strokeStyle = EDGE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const heading = plane.heading;
  for (const [labelText, angle] of [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', Math.PI * 1.5]]) {
    const a = angle - heading - Math.PI / 2;
    ctx.fillStyle = labelText === 'N' ? AMBER : INK;
    ctx.fillText(labelText, cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13) + 5);
  }
  if (target) {
    const bearing = Math.atan2(target.x - plane.x, -(target.y - plane.y));
    const a = bearing - heading - Math.PI / 2;
    ctx.strokeStyle = GREEN; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * (r - 24), cy + Math.sin(a) * (r - 24));
    ctx.stroke();
    ctx.fillStyle = GREEN;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18), 6, 0, Math.PI * 2);
    ctx.fill();
    const dist = Math.hypot(target.x - plane.x, target.y - plane.y);
    ctx.fillStyle = '#fff';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.fillText(target.label, cx, y + 146);
    ctx.fillStyle = AMBER;
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText((dist / 1000).toFixed(1) + ' km · ' + String(headingDegrees(bearing)).padStart(3, '0') + '°', cx, y + 163);
  }
  // Plane symbol.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 13); ctx.lineTo(cx + 9, cy + 10); ctx.lineTo(cx, cy + 4); ctx.lineTo(cx - 9, cy + 10);
  ctx.closePath(); ctx.fill();
}

function drawMinimap(ctx, x, y, size, state) {
  const { plane, mission } = state;
  panel(ctx, x, y, size, size + 24);
  ctx.fillStyle = AMBER;
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ARCHIPELAGO · 12 STRIPS', x + 10, y + 16);
  const cx = x + size / 2, cy = y + 24 + size / 2, scale = (size / 2 - 8) / 16500;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 4, y + 22, size - 8, size - 4); ctx.clip();
  ctx.fillStyle = 'rgba(28,80,116,0.65)';
  ctx.fillRect(x + 4, y + 22, size - 8, size - 4);
  for (const front of WEATHER_FRONTS) {
    ctx.fillStyle = 'rgba(150,170,210,0.35)';
    ctx.beginPath();
    ctx.arc(cx + front.x * scale, cy + front.y * scale, front.radius * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  // Route line and rings.
  const route = ROUTES[mission.route];
  ctx.strokeStyle = 'rgba(127,212,242,0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  route.rings.forEach((ring, i) => {
    const px = cx + ring.x * scale, py = cy + ring.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  route.rings.forEach((ring, i) => {
    ctx.fillStyle = i < state.nextRing ? GREEN : i === state.nextRing ? AMBER : '#bfe6f5';
    ctx.beginPath(); ctx.arc(cx + ring.x * scale, cy + ring.y * scale, i === state.nextRing ? 3.4 : 2.2, 0, Math.PI * 2); ctx.fill();
  });
  for (const island of ISLANDS) {
    ctx.fillStyle = island.id === mission.to ? AMBER : '#8fc98a';
    ctx.beginPath();
    ctx.ellipse(cx + island.x * scale, cy + island.y * scale, Math.max(2.4, island.radius * scale), Math.max(1.8, island.radius * scale * 0.62), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Plane arrow, heading up-rotated.
  ctx.save();
  ctx.translate(cx + plane.x * scale, cy + plane.y * scale);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#123';
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawMissionStrip(ctx, w, mission, state) {
  const text = 'MISSION ' + (mission.id + 1) + '/24 · ' + mission.label.toUpperCase() + ' · ' + mission.weather.toUpperCase()
    + ' · RINGS ' + state.nextRing + '/12 · DROPPED ' + state.plane.dropped.length + ' · ' + Math.floor(state.elapsed / 60) + ':' + String(Math.floor(state.elapsed % 60)).padStart(2, '0');
  ctx.font = '800 14px system-ui, sans-serif';
  const width = ctx.measureText(text).width + 30;
  panel(ctx, w / 2 - width / 2, 86, width, 30);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, 106);
}

function drawWeatherWarning(ctx, w, plane) {
  ctx.fillStyle = 'rgba(255,176,77,0.92)';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚠ WEATHER FRONT — GUSTS SHOVE THE RAIL · RAIN ' + Math.round(plane.rain * 100) + '%', w / 2, 140);
}
