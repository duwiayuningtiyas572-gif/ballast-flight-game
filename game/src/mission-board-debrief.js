// BALLAST mission board and debrief. The board is the whole campaign on one
// screen: 24 missions (6 objective kinds x 4 weather tiers), each with its
// route, crate load and par time, plus the one rule stated where nobody can
// miss it. The debrief scores the sortie the same way the physics did:
// rings, drops, crates kept, touchdown quality, time against par.

import { MISSIONS, ISLANDS, inventoryCounts } from './world-archipelago-data.js';
import { roundRect } from './chase-camera-renderer.js';
import { knots, feet } from './ballast-flight-physics.js';

export function drawMissionBoard(ctx, w, h, selected, bestScores) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#16324f'); bg.addColorStop(0.55, '#274b66'); bg.addColorStop(1, '#7a4a34');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // Sunset sea band at the bottom with a parked plane silhouette.
  ctx.fillStyle = 'rgba(240,150,80,0.5)';
  ctx.fillRect(0, h * 0.86, w, 3);
  ctx.fillStyle = 'rgba(16,34,54,0.9)';
  ctx.fillRect(0, h * 0.865, w, h * 0.135);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = '900 ' + Math.round(h * 0.085) + 'px system-ui, sans-serif';
  ctx.fillText('BALLAST', w / 2, h * 0.115);
  ctx.fillStyle = '#fff';
  ctx.font = '800 ' + Math.round(h * 0.03) + 'px system-ui, sans-serif';
  ctx.fillText('NO ELEVATOR — PITCH BY SLIDING 48 CARGO CRATES FORE AND AFT', w / 2, h * 0.16);
  const counts = inventoryCounts();
  ctx.fillStyle = '#bfe6f5';
  ctx.font = '700 ' + Math.round(h * 0.024) + 'px system-ui, sans-serif';
  ctx.fillText(counts.rings + ' rings · ' + counts.routes + ' routes · ' + counts.islands + ' island strips · '
    + counts.missions + ' missions · ' + counts.fronts + ' weather fronts', w / 2, h * 0.195);

  // 24 mission cards: 6 columns (objective kinds) x 4 rows (weather tiers).
  const gridX = w * 0.045, gridY = h * 0.225, gridW = w * 0.91, gridH = h * 0.56;
  const cardW = gridW / 6 - 10, cardH = gridH / 4 - 10;
  MISSIONS.forEach((mission, i) => {
    const col = Math.floor(i / 4), row = i % 4;
    const x = gridX + col * (gridW / 6), y = gridY + row * (gridH / 4);
    const isSelected = i === selected;
    ctx.fillStyle = isSelected ? 'rgba(255,200,84,0.96)' : 'rgba(10,26,46,0.82)';
    roundRect(ctx, x, y, cardW, cardH, 10); ctx.fill();
    ctx.strokeStyle = isSelected ? '#fff' : 'rgba(140,200,235,0.5)';
    ctx.lineWidth = isSelected ? 3 : 1.4;
    ctx.stroke();
    const ink = isSelected ? '#26303c' : '#eaf4ff';
    const sub = isSelected ? '#5a4632' : '#9fc6dd';
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = '900 ' + Math.round(cardH * 0.17) + 'px system-ui, sans-serif';
    ctx.fillText((i + 1) + '. ' + mission.label, x + 12, y + cardH * 0.26);
    ctx.fillStyle = sub;
    ctx.font = '700 ' + Math.round(cardH * 0.135) + 'px system-ui, sans-serif';
    ctx.fillText(mission.weather, x + 12, y + cardH * 0.47);
    ctx.fillText(ISLANDS[mission.from].name + ' → ' + ISLANDS[mission.to].name, x + 12, y + cardH * 0.66);
    ctx.fillText(mission.startCrates + ' crates · par ' + Math.floor(mission.parSeconds / 60) + ':' + String(mission.parSeconds % 60).padStart(2, '0'), x + 12, y + cardH * 0.85);
    const best = bestScores[i];
    if (best) {
      ctx.fillStyle = isSelected ? '#7a4a12' : '#7fe8a8';
      ctx.font = '900 ' + Math.round(cardH * 0.14) + 'px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('★ ' + best, x + cardW - 10, y + cardH * 0.26);
    }
  });

  const mission = MISSIONS[selected];
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '800 ' + Math.round(h * 0.027) + 'px system-ui, sans-serif';
  ctx.fillText(mission.brief, w / 2, h * 0.825);
  ctx.fillStyle = '#ffd97a';
  ctx.font = '700 ' + Math.round(h * 0.023) + 'px system-ui, sans-serif';
  ctx.fillText('← → ↑ ↓ choose mission · ENTER fly · W/S slide crates fore/aft · A/D roll · SHIFT/CTRL throttle · SPACE drop crate · C camera', w / 2, h * 0.92);
  ctx.fillStyle = '#bfe6f5';
  ctx.fillText('Crates aft = climb (stall if slow) · crates fore = dive · dropping a crate jumps the balance', w / 2, h * 0.955);
}

export function scoreSortie(state) {
  const { plane, mission, nextRing, elapsed } = state;
  const ringPoints = nextRing * 120;
  const dropPoints = plane.dropped.filter((c) => c.landed).length * 90;
  const cargoPoints = plane.crates * 14;
  const landingPoints = plane.touchdown ? plane.touchdown.total * 6 : 0;
  const timeBonus = plane.landed ? Math.max(0, Math.round((mission.parSeconds - elapsed) * 2)) : 0;
  const crashPenalty = plane.crashed ? -650 : 0;
  const total = Math.max(0, ringPoints + dropPoints + cargoPoints + landingPoints + timeBonus + crashPenalty);
  return { ringPoints, dropPoints, cargoPoints, landingPoints, timeBonus, crashPenalty, total };
}

export function drawDebrief(ctx, w, h, state) {
  const { plane, mission } = state;
  const score = scoreSortie(state);
  ctx.fillStyle = 'rgba(6,14,28,0.55)';
  ctx.fillRect(0, 0, w, h);
  const boxW = Math.min(640, w * 0.58), boxH = h * 0.78;
  const x = w / 2 - boxW / 2, y = h * 0.11;
  ctx.fillStyle = 'rgba(10,24,44,0.94)';
  roundRect(ctx, x, y, boxW, boxH, 16); ctx.fill();
  ctx.strokeStyle = plane.crashed ? '#ff6a55' : '#7fe8a8';
  ctx.lineWidth = 3; ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = plane.crashed ? '#ff8a75' : '#7fe8a8';
  ctx.font = '900 ' + Math.round(h * 0.052) + 'px system-ui, sans-serif';
  ctx.fillText(plane.crashed ? 'CRASHED' : 'LANDED — ' + (plane.touchdown ? plane.touchdown.grade : ''), w / 2, y + h * 0.075);
  ctx.fillStyle = '#eaf4ff';
  ctx.font = '700 ' + Math.round(h * 0.024) + 'px system-ui, sans-serif';
  const verdict = plane.crashed
    ? plane.crashReason
    : 'Mass accounting held: ' + plane.crates + ' crates still aboard, wing damage ' + Math.round(plane.damage * 100) + '%.';
  wrapText(ctx, verdict, w / 2, y + h * 0.115, boxW - 70, h * 0.032);

  const rows = [
    ['Mission', (mission.id + 1) + '/24 · ' + mission.label + ' · ' + mission.weather],
    ['Rings threaded', state.nextRing + ' / 12', '+' + score.ringPoints],
    ['Crates dropped on target', plane.dropped.filter((c) => c.landed).length + ' / ' + plane.dropped.length, '+' + score.dropPoints],
    ['Crates brought home', plane.crates + ' / ' + mission.startCrates, '+' + score.cargoPoints],
    ['Touchdown sink', plane.touchdown ? plane.touchdown.sink.toFixed(1) + ' m/s' : '—'],
    ['Touchdown speed', knots(plane.speed) + ' kt · altitude ' + feet(plane.altitude) + ' ft'],
    ['Landing quality', plane.touchdown ? plane.touchdown.total + ' / 100 (soft ' + plane.touchdown.softness + ' · align ' + plane.touchdown.alignment + ')' : '—', '+' + score.landingPoints],
    ['Time vs par', Math.floor(state.elapsed / 60) + ':' + String(Math.floor(state.elapsed % 60)).padStart(2, '0') + ' vs ' + Math.floor(mission.parSeconds / 60) + ':' + String(mission.parSeconds % 60).padStart(2, '0'), '+' + score.timeBonus],
  ];
  if (score.crashPenalty) rows.push(['Crash penalty', 'airframe written off', String(score.crashPenalty)]);
  ctx.font = '700 ' + Math.round(h * 0.026) + 'px system-ui, sans-serif';
  rows.forEach(([name, value, points], i) => {
    const ry = y + h * 0.2 + i * h * 0.052;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)';
    roundRect(ctx, x + 28, ry - h * 0.032, boxW - 56, h * 0.046, 7); ctx.fill();
    ctx.fillStyle = '#9fc6dd';
    ctx.textAlign = 'left';
    ctx.fillText(name, x + 44, ry);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'right';
    ctx.fillText(value + (points ? '   ' + points : ''), x + boxW - 44, ry);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = '900 ' + Math.round(h * 0.045) + 'px system-ui, sans-serif';
  ctx.fillText('SCORE ' + score.total, w / 2, y + boxH - h * 0.085);
  ctx.fillStyle = '#bfe6f5';
  ctx.font = '700 ' + Math.round(h * 0.023) + 'px system-ui, sans-serif';
  ctx.fillText('ENTER next mission · R refly this one · ESC mission board', w / 2, y + boxH - h * 0.035);
  return score;
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, y + lines * lineHeight);
      line = word; lines++;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, y + lines * lineHeight);
}
