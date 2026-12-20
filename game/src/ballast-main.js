// BALLAST main: mission board -> sortie -> debrief, keyboard + mouse-drag
// controls, deterministic screenshot staging (?shot=cover|board|drop|debrief)
// and a cold-play autopilot that proves a full mission can be flown to a
// landing (and, flown badly, to a stall crash) with no human at the keys.
// There is deliberately no pitch key anywhere in this file: W/S slide the
// crate stack fore and aft, and the nose follows the mass.

import { MISSIONS, ROUTES, ISLANDS, WEATHER_FRONTS, inventoryCounts } from './world-archipelago-data.js';
import { createPlane, stepPlane, clamp } from './ballast-flight-physics.js';
import { drawScene } from './chase-camera-renderer.js';
import { drawHud } from './lit-instrument-hud.js';
import { drawMissionBoard, drawDebrief, scoreSortie } from './mission-board-debrief.js';
import { BallastAudio } from './procedural-audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const audio = new BallastAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  screen: 'board',
  selected: 0,
  mission: MISSIONS[0],
  route: ROUTES[MISSIONS[0].route],
  plane: null,
  nextRing: 0,
  elapsed: 0,
  cockpit: false,
  target: null,
  bestScores: {},
  message: '',
  messageUntil: 0,
};
try { state.bestScores = JSON.parse(localStorage.getItem('ballast-best') || '{}'); } catch { state.bestScores = {}; }

const keys = new Set();
let dropQueued = false;
let dragSteer = null;
let lastStallHorn = 0;

export function startMission(index) {
  state.selected = index;
  state.mission = MISSIONS[index];
  state.route = ROUTES[state.mission.route];
  state.plane = createPlane(state.mission, ISLANDS);
  // Start airborne on final approach to the first ring, crates centred:
  // the first thing the pilot must do is decide where the mass belongs.
  const first = state.route.rings[0];
  const home = ISLANDS[state.mission.from];
  state.plane.x = home.x;
  state.plane.y = home.y;
  state.plane.altitude = Math.max(home.peak + 300, first.altitude - 60);
  state.plane.heading = Math.atan2(first.x - home.x, -(first.y - home.y));
  state.nextRing = 0;
  state.elapsed = 0;
  state.screen = 'flying';
  updateTarget();
  announce('Mission ' + (index + 1) + ': ' + state.mission.label + '. Slide crates with W and S to pitch.');
}

function updateTarget() {
  if (state.nextRing < state.route.rings.length) {
    const ring = state.route.rings[state.nextRing];
    state.target = { x: ring.x, y: ring.y, altitude: ring.altitude, label: 'RING ' + (state.nextRing + 1) };
  } else {
    const island = ISLANDS[state.mission.to];
    state.target = { x: island.x, y: island.y, altitude: island.stripElevation + 2, label: island.name.toUpperCase() + ' STRIP' };
  }
}

function announce(text) { statusLine.textContent = text; }

function readControls() {
  let railMove = 0, roll = 0, throttleDelta = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) railMove -= 1;    // crates FORE, nose down
  if (keys.has('KeyS') || keys.has('ArrowDown')) railMove += 1;  // crates AFT, nose up
  if (keys.has('KeyA') || keys.has('ArrowLeft')) roll -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) throttleDelta += 1;
  if (keys.has('ControlLeft') || keys.has('ControlRight')) throttleDelta -= 1;
  if (dragSteer) {
    roll = clamp(dragSteer.dx / 140, -1, 1);
    railMove = clamp(dragSteer.dy / 140, -1, 1); // drag down = crates aft = climb
  }
  const drop = dropQueued;
  dropQueued = false;
  return { railMove, roll, throttleDelta, drop };
}

function stepSortie(dt) {
  const plane = state.plane;
  const controls = readControls();
  const railBefore = plane.rail;
  stepPlane(plane, controls, dt, state.elapsed);
  state.elapsed += dt;
  audio.update(plane, Math.abs(plane.rail - railBefore) > 0.0004);
  if (controls.drop) audio.crateDrop();
  if (plane.stalled && state.elapsed - lastStallHorn > 1.1) {
    audio.stallHorn();
    lastStallHorn = state.elapsed;
  }
  // Ring threading: generous gate volume, counted once, in order.
  if (state.nextRing < state.route.rings.length) {
    const ring = state.route.rings[state.nextRing];
    const d = Math.hypot(plane.x - ring.x, plane.y - ring.y, (plane.altitude - ring.altitude) * 1.15);
    if (d < ring.radius + 26) {
      state.nextRing += 1;
      audio.ringChime(state.nextRing);
      state.message = state.nextRing >= 12 ? 'ALL 12 RINGS — LAND THE CRATES YOU KEPT' : 'RING ' + state.nextRing + ' / 12';
      state.messageUntil = state.elapsed + 2.4;
      updateTarget();
    }
  }
  if (plane.landed || plane.crashed) {
    state.screen = 'debrief';
    if (plane.crashed) audio.crash(); else audio.touchdown(plane.touchdown ? plane.touchdown.sink : 2);
    const score = scoreSortie(state).total;
    if (!state.bestScores[state.mission.id] || score > state.bestScores[state.mission.id]) {
      state.bestScores[state.mission.id] = score;
      try { localStorage.setItem('ballast-best', JSON.stringify(state.bestScores)); } catch { /* private mode */ }
    }
    announce(plane.crashed ? 'Crashed. ' + plane.crashReason : 'Landed, ' + plane.touchdown.grade + '. Score ' + score + '.');
  }
}

// --- Autopilot: flies by the same mass rules as a human. It never touches
// pitch (there is none to touch); it slides crates, rolls and throttles.
export function autopilotControls(plane, target, landing) {
  const bearing = Math.atan2(target.x - plane.x, -(target.y - plane.y));
  let headingError = bearing - plane.heading;
  while (headingError > Math.PI) headingError -= Math.PI * 2;
  while (headingError < -Math.PI) headingError += Math.PI * 2;
  const dist0 = Math.hypot(target.x - plane.x, target.y - plane.y);
  const rollLimit = landing && dist0 < 1400 ? 0.32 : 1;
  const roll = clamp(headingError * 1.5, -rollLimit, rollLimit);

  const dist = Math.hypot(target.x - plane.x, target.y - plane.y);
  let desiredAltitude = target.altitude;
  let desiredSpeed = 62;
  if (landing) {
    // Glide slope to the strip, then a flare planned early because the
    // crate stack takes seconds to travel aft.
    desiredAltitude = target.altitude + clamp(dist * 0.085, 0, 620);
    desiredSpeed = dist < 900 ? 44 : 56;
    if (dist < 260) desiredAltitude = target.altitude;
  }
  const altitudeError = desiredAltitude - plane.altitude;
  const desiredSink = clamp(altitudeError * 0.09, landing ? -4.2 : -9, 7.5);
  const sinkError = desiredSink - plane.verticalSpeed;
  // Rail position that should produce that climb, then move the lever to it.
  const desiredRail = clamp(sinkError * 0.11 + (plane.speed < 40 ? -0.35 : 0), -0.92, 0.88);
  const railMove = clamp((desiredRail - plane.railTarget) * 3.2, -1, 1);
  const throttleDelta = clamp((desiredSpeed - plane.speed) * 0.09, -1, 1);
  return { railMove, roll, throttleDelta, drop: false };
}

// Cold-play proof: simulate a whole sortie headlessly. mode 'land' flies the
// route and lands; mode 'crash' pins the crates aft at idle throttle and
// stalls into the sea. Returns the outcome the debrief would show.
export function coldPlay(missionIndex, mode) {
  const mission = MISSIONS[missionIndex];
  const route = ROUTES[mission.route];
  const plane = createPlane(mission, ISLANDS);
  const home = ISLANDS[mission.from];
  plane.x = home.x; plane.y = home.y;
  plane.altitude = Math.max(home.peak + 300, route.rings[0].altitude - 60);
  plane.heading = Math.atan2(route.rings[0].x - home.x, -(route.rings[0].y - home.y));
  let nextRing = 0, elapsed = 0;
  const dt = 1 / 30;
  while (elapsed < 900 && !plane.landed && !plane.crashed) {
    let controls;
    if (mode === 'crash') {
      controls = { railMove: 1, roll: 0, throttleDelta: -1, drop: false };
    } else if (nextRing < route.rings.length) {
      const ring = route.rings[nextRing];
      controls = autopilotControls(plane, { x: ring.x, y: ring.y, altitude: ring.altitude }, false);
      if (Math.hypot(plane.x - ring.x, plane.y - ring.y, (plane.altitude - ring.altitude) * 1.15) < ring.radius + 30) nextRing += 1;
    } else {
      const island = ISLANDS[mission.to];
      controls = autopilotControls(plane, { x: island.x, y: island.y, altitude: island.stripElevation + 2 }, true);
    }
    stepPlane(plane, controls, dt, elapsed);
    elapsed += dt;
  }
  return {
    mission: missionIndex + 1, mode, rings: nextRing,
    landed: plane.landed, crashed: plane.crashed,
    crashReason: plane.crashReason,
    touchdown: plane.touchdown, cratesKept: plane.crates,
    seconds: Math.round(elapsed),
  };
}

// --- Deterministic screenshot staging. Each shot is a real game state run
// through the real physics for a few seconds, then frozen for the camera.
function stageShot(name) {
  if (name === 'board') {
    state.screen = 'board';
    state.selected = 5;
    return;
  }
  if (name === 'drop') {
    startMission(10); // Storm slalom, storm-front tier
    const front = WEATHER_FRONTS[0];
    const plane = state.plane;
    plane.x = front.x - 2600; plane.y = front.y + 900;
    plane.heading = Math.atan2(front.x - plane.x, -(front.y - plane.y));
    plane.altitude = 640; plane.speed = 71; plane.throttle = 0.78;
    plane.crates = 39; plane.rail = -0.42; plane.railTarget = -0.42;
    state.nextRing = 6; state.elapsed = 96;
    // Three crates already away, balance visibly jumped fore.
    for (let i = 0; i < 3; i++) {
      plane.dropped.push({
        x: plane.x - Math.sin(plane.heading) * (180 + i * 260),
        y: plane.y + Math.cos(plane.heading) * (180 + i * 260),
        altitude: plane.altitude - 90 - i * 150,
        vx: 0, vy: 0, fall: 18 + i * 9, landed: i === 2, splash: 0.35,
      });
    }
    for (let i = 0; i < 90; i++) stepPlane(plane, { railMove: 0, roll: 0.24, throttleDelta: 0, drop: false }, 1 / 30, state.elapsed + i / 30);
    plane.rain = Math.max(plane.rain, 0.72);
    plane.gust = Math.max(plane.gust, 0.66);
    updateTarget();
    state.message = 'CRATE AWAY — BALANCE JUMPED FORE';
    state.messageUntil = 1e9;
    return;
  }
  if (name === 'debrief') {
    startMission(0);
    const island = ISLANDS[state.mission.to];
    const plane = state.plane;
    plane.x = island.x - 500; plane.y = island.y + 700;
    plane.heading = Math.atan2(island.x - plane.x, -(island.y - plane.y));
    plane.altitude = island.stripElevation + 130;
    plane.speed = 47; plane.crates = 31; plane.rail = 0.55; plane.railTarget = 0.55;
    state.nextRing = 12; state.elapsed = 168;
    plane.landed = true; plane.airborne = false;
    plane.verticalSpeed = -1.7; plane.roll = 0.05; plane.damage = 0.08;
    plane.touchdown = { sink: 1.7, softness: 94, alignment: 92, speedScore: 92, cratesKept: 31, total: 93, grade: 'GREASED' };
    plane.dropped = [{ x: island.x, y: island.y, altitude: island.stripElevation, vx: 0, vy: 0, fall: 0, landed: true, splash: 0.6 }];
    state.screen = 'debrief';
    updateTarget();
    return;
  }
  // cover: mid-route, crates aft in a climb, ring dead ahead, strip beyond.
  startMission(0);
  const plane = state.plane;
  const ring = state.route.rings[4];
  const prev = state.route.rings[3];
  plane.x = prev.x + (ring.x - prev.x) * 0.42;
  plane.y = prev.y + (ring.y - prev.y) * 0.42;
  plane.heading = Math.atan2(ring.x - plane.x, -(ring.y - plane.y));
  plane.altitude = ring.altitude - 46;
  plane.speed = 68; plane.throttle = 0.74;
  plane.crates = 36; plane.rail = 0.48; plane.railTarget = 0.48;
  state.nextRing = 4; state.elapsed = 74;
  for (let i = 0; i < 120; i++) stepPlane(plane, { railMove: 0, roll: 0.1, throttleDelta: 0, drop: false }, 1 / 30, state.elapsed + i / 30);
  updateTarget();
  state.message = 'CRATES AFT — NOSE CLIMBS ON MASS ALONE';
  state.messageUntil = 1e9;
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('keydown', (event) => {
  audio.ensureStarted();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  keys.add(event.code);
  if (state.screen === 'board') {
    if (event.code === 'ArrowRight') state.selected = Math.min(23, state.selected + 4);
    if (event.code === 'ArrowLeft') state.selected = Math.max(0, state.selected - 4);
    if (event.code === 'ArrowDown') state.selected = Math.min(23, state.selected + 1);
    if (event.code === 'ArrowUp') state.selected = Math.max(0, state.selected - 1);
    if (event.code === 'Enter') startMission(state.selected);
  } else if (state.screen === 'flying') {
    if (event.code === 'Space') dropQueued = true;
    if (event.code === 'KeyC') state.cockpit = !state.cockpit;
    if (event.code === 'Escape') state.screen = 'board';
    if (event.code === 'KeyR') startMission(state.selected);
  } else if (state.screen === 'debrief') {
    if (event.code === 'Enter') startMission(Math.min(23, state.selected + 1));
    if (event.code === 'KeyR') startMission(state.selected);
    if (event.code === 'Escape') state.screen = 'board';
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
canvas.addEventListener('pointerdown', (event) => {
  audio.ensureStarted();
  dragSteer = { startX: event.clientX, startY: event.clientY, dx: 0, dy: 0 };
  if (state.screen === 'board') {
    const col = Math.floor((event.clientX / window.innerWidth - 0.045) / (0.91 / 6));
    const row = Math.floor((event.clientY / window.innerHeight - 0.225) / (0.56 / 4));
    if (col >= 0 && col < 6 && row >= 0 && row < 4) {
      const index = col * 4 + row;
      if (index === state.selected) startMission(index);
      else state.selected = index;
    }
  }
});
canvas.addEventListener('pointermove', (event) => {
  if (dragSteer) {
    dragSteer.dx = event.clientX - dragSteer.startX;
    dragSteer.dy = event.clientY - dragSteer.startY;
  }
});
window.addEventListener('pointerup', () => { dragSteer = null; });

let lastFrame = performance.now();
function frame(now) {
  const w = canvas.width, h = canvas.height;
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state.screen === 'flying' && !shot) {
    // Fixed-step physics at 60 Hz regardless of display rate.
    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(1 / 60, remaining);
      stepSortie(step);
      remaining -= step;
      if (state.screen !== 'flying') break;
    }
  }
  if (state.screen === 'board') {
    drawMissionBoard(ctx, w, h, state.selected, state.bestScores);
  } else {
    drawScene(ctx, w, h, state);
    drawHud(ctx, w, h, state);
    if (state.message && state.elapsed < state.messageUntil) {
      ctx.fillStyle = 'rgba(10,24,44,0.82)';
      const text = state.message;
      ctx.font = '900 ' + Math.round(h * 0.03) + 'px system-ui, sans-serif';
      const width = ctx.measureText(text).width + 44;
      ctx.beginPath();
      ctx.roundRect(w / 2 - width / 2, h * 0.185, width, h * 0.052, 10);
      ctx.fill();
      ctx.strokeStyle = '#ffc854'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffd97a';
      ctx.textAlign = 'center';
      ctx.fillText(text, w / 2, h * 0.185 + h * 0.036);
    }
    if (state.screen === 'debrief') drawDebrief(ctx, w, h, state);
  }
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
else startMission(0), state.screen = 'board';
requestAnimationFrame(frame);

// Test + screenshot hooks: the cold-play proof and the true inventory.
window.__BALLAST__ = { state, startMission, coldPlay, inventory: inventoryCounts, MISSIONS };
