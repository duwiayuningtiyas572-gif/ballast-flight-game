// BALLAST flight physics. The one reversed rule, enforced here and nowhere
// else: this cargo plane has NO elevator. Pitch is not a control surface, it
// is mass accounting. The pilot slides a stack of crates fore and aft on an
// open rail; the centre of mass moves, the nose follows with physical lag.
// Crates aft = climb, but stall-prone. Crates fore = fast dive, but the
// landing flare must be planned long before the strip. Dropping a crate
// lightens the plane and shifts the balance in the same instant, so a
// careless drop makes the nose jump. Throttle and roll still exist; pitch
// never does.

import { CRATE_COUNT, WEATHER_FRONTS, terrainHeightAt } from './world-archipelago-data.js';

export const STALL_SPEED = 26;        // m/s indicated, heavy and aft
export const MAX_SPEED = 118;
export const CRATE_MASS_KG = 42;

export function createPlane(mission, islands) {
  const home = islands[mission.from];
  return {
    x: home.x, y: home.y - 1400,
    altitude: home.stripElevation + 340,
    heading: 0,               // radians, 0 = north (-y), clockwise
    speed: 54,                // m/s
    pitch: 0,                 // radians, + nose up; an OUTPUT, never an input
    pitchRate: 0,
    roll: 0, rollRate: 0,
    throttle: 0.62,
    crates: mission.startCrates,
    rail: 0,                  // -1 fully fore (dive) .. +1 fully aft (climb)
    railTarget: 0,
    fuel: 100,
    damage: 0,                // 0..1, wing damage adds a permanent roll bias
    rollBias: 0,
    verticalSpeed: 0,
    gLoad: 1,
    stalled: false,
    buffet: 0,
    gust: 0,
    rain: 0,
    airborne: true,
    landed: false,
    crashed: false,
    crashReason: '',
    touchdown: null,
    dropped: [],              // crates in the air / on the water, for rendering + scoring
    time: 0,
  };
}

// Centre-of-mass offset the rail position produces. Fewer crates aboard means
// each remaining crate moves the balance further: a light plane is twitchy.
export function balanceMoment(plane) {
  const authority = 0.45 + (plane.crates / CRATE_COUNT) * 0.85;
  return plane.rail * authority;
}

// What the nose wants to do for the current mass distribution and speed.
// Aft mass pitches up until the wing stalls; fore mass pitches down and the
// dive feeds speed, which makes the fore moment stronger still.
export function targetPitch(plane) {
  const moment = balanceMoment(plane);
  const speedFactor = Math.min(1.25, plane.speed / 62);
  let pitch = moment * 0.34 * speedFactor - 0.015;
  if (plane.stalled) pitch = -0.42;               // nose drops through the stall
  return Math.max(-0.62, Math.min(0.5, pitch));
}

export function stallSpeedFor(plane) {
  const heavy = plane.crates / CRATE_COUNT;
  const aft = Math.max(0, plane.rail) * 7;
  return STALL_SPEED + heavy * 9 + aft + plane.damage * 5;
}

// Sample the eight drifting fronts at the plane: gust strength and rain.
export function weatherAt(plane, elapsed) {
  let gust = 0, rain = 0;
  for (const front of WEATHER_FRONTS) {
    const fx = front.x + Math.cos(front.driftHeading) * front.driftSpeed * elapsed;
    const fy = front.y + Math.sin(front.driftHeading) * front.driftSpeed * elapsed;
    const d = Math.hypot(plane.x - fx, plane.y - fy);
    if (d < front.radius) {
      const inside = 1 - d / front.radius;
      gust = Math.max(gust, front.gust * inside);
      rain = Math.max(rain, front.rain * inside);
    }
  }
  return { gust, rain };
}

// One fixed step. controls = { railMove -1..1, roll -1..1, throttleDelta,
// drop bool }. Note what is NOT in controls: there is no pitch input to pass.
export function stepPlane(plane, controls, dt, elapsed) {
  if (plane.crashed || plane.landed) return plane;
  plane.time += dt;

  // The rail winch moves the stack at a human pace; the mass lags the lever.
  plane.railTarget = clamp(plane.railTarget + controls.railMove * dt * 1.15, -1, 1);
  const railRate = 0.85; // rail units per second, creaking under load
  plane.rail += clamp(plane.railTarget - plane.rail, -railRate * dt, railRate * dt);

  if (controls.drop && plane.crates > 0) dropCrate(plane);

  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  plane.fuel = Math.max(0, plane.fuel - plane.throttle * dt * 0.55);

  const weather = weatherAt(plane, elapsed);
  plane.gust = weather.gust;
  plane.rain = weather.rain;
  const gustShake = Math.sin(elapsed * 7.3 + plane.x * 0.001) * weather.gust;

  // Stall state with hysteresis: buffet first, then the nose drops.
  const stallAt = stallSpeedFor(plane);
  plane.buffet = clamp((stallAt + 6 - plane.speed) / 6, 0, 1);
  if (!plane.stalled && plane.speed < stallAt) plane.stalled = true;
  if (plane.stalled && plane.speed > stallAt + 9) plane.stalled = false;

  // Pitch chases the mass moment with lag; this lag IS the game.
  const wanted = targetPitch(plane) + gustShake * 0.05;
  const pitchStiffness = plane.stalled ? 2.6 : 1.55;
  plane.pitchRate += ((wanted - plane.pitch) * pitchStiffness - plane.pitchRate * 1.15) * dt * 2.2;
  plane.pitch += plane.pitchRate * dt;

  // Roll is a real control surface, plus damage bias and gust shoves.
  const rollWanted = controls.roll * 0.85 + plane.rollBias + gustShake * 0.16;
  plane.rollRate += ((rollWanted - plane.roll) * 3.4 - plane.rollRate * 2.0) * dt * 2.4;
  plane.roll += plane.rollRate * dt;
  plane.heading += Math.sin(plane.roll) * (plane.speed / 68) * dt * 0.62;

  // Energy: throttle adds, drag and climbing spend, diving refunds.
  const massFactor = 1 + (plane.crates / CRATE_COUNT) * 0.55;
  const thrust = plane.throttle * 15.5 / massFactor;
  const drag = 0.0016 * plane.speed * plane.speed + (plane.stalled ? 4.5 : 0);
  const gravityAlongPath = Math.sin(plane.pitch) * 9.81;
  plane.speed = clamp(plane.speed + (thrust - drag - gravityAlongPath) * dt, 8, MAX_SPEED);

  plane.verticalSpeed = Math.sin(plane.pitch) * plane.speed
    - (plane.stalled ? 11 : 0)
    + groundEffect(plane) * 1.6;
  plane.gLoad = 1 + plane.pitchRate * plane.speed * 0.018 + Math.abs(Math.sin(plane.roll)) * 0.55;

  plane.x += Math.sin(plane.heading) * plane.speed * dt;
  plane.y -= Math.cos(plane.heading) * plane.speed * dt;
  plane.altitude += plane.verticalSpeed * dt;

  stepDroppedCrates(plane, dt);
  checkGround(plane);
  return plane;
}

// Ground effect: a cushion in the last metres that rewards a planned flare
// and punishes arriving nose-heavy, because there is no elevator to save you.
export function groundEffect(plane) {
  const above = plane.altitude - terrainHeightAt(plane.x, plane.y);
  if (above > 26 || plane.verticalSpeed > 0) return 0;
  return clamp(1 - above / 26, 0, 1) * clamp(-plane.verticalSpeed / 9, 0, 1);
}

export function dropCrate(plane) {
  plane.crates -= 1;
  // The dropped crate leaves from wherever the stack sits, so the balance
  // jumps away from that end: drop from aft and the nose falls, drop from
  // fore and the nose leaps up. Timing a drop is a pitch decision.
  plane.pitchRate += -plane.rail * 0.16;
  plane.dropped.push({
    x: plane.x, y: plane.y, altitude: plane.altitude - 3,
    vx: Math.sin(plane.heading) * plane.speed * 0.92,
    vy: -Math.cos(plane.heading) * plane.speed * 0.92,
    fall: 0, landed: false, splash: 0,
  });
}

function stepDroppedCrates(plane, dt) {
  for (const crate of plane.dropped) {
    if (crate.landed) { crate.splash = Math.min(1, crate.splash + dt); continue; }
    crate.fall += 9.81 * dt;
    crate.altitude -= crate.fall * dt;
    crate.x += crate.vx * dt;
    crate.y += crate.vy * dt;
    const ground = terrainHeightAt(crate.x, crate.y);
    if (crate.altitude <= ground) { crate.altitude = ground; crate.landed = true; }
  }
}

// Touchdown is scored, not binary: vertical speed, alignment with the strip,
// touchdown point and crates still aboard. Arrive wrong and the same numbers
// describe the crash, so the debrief can say exactly what happened.
export function checkGround(plane) {
  const ground = terrainHeightAt(plane.x, plane.y);
  if (plane.altitude > ground + 2) return;
  plane.altitude = ground + 2;
  const sink = -plane.verticalSpeed;
  const bank = Math.abs(plane.roll);
  if (sink > 9.5 || bank > 0.62 || plane.speed > 96 || plane.stalled) {
    plane.crashed = true;
    plane.airborne = false;
    plane.crashReason = plane.stalled
      ? 'Stalled onto the ground: crates too far aft, speed too low, no elevator to argue with.'
      : sink > 9.5
        ? 'Flew into the ground at ' + sink.toFixed(1) + ' m/s sink: the flare was planned too late.'
        : bank > 0.62
          ? 'Wingtip first: bank ' + Math.round(bank * 57) + ' degrees at touchdown.'
          : 'Touched down at ' + Math.round(plane.speed * 1.94) + ' knots: too fast to stop.';
    plane.touchdown = scoreTouchdown(plane, sink);
    return;
  }
  plane.landed = true;
  plane.airborne = false;
  plane.damage = clamp(plane.damage + Math.max(0, sink - 3.2) * 0.09, 0, 1);
  if (plane.damage > 0.25) plane.rollBias = (plane.roll >= 0 ? 1 : -1) * plane.damage * 0.14;
  plane.touchdown = scoreTouchdown(plane, sink);
}

export function scoreTouchdown(plane, sink) {
  const softness = clamp(100 - Math.max(0, sink - 1.2) * 13, 0, 100);
  const alignment = clamp(100 - Math.abs(plane.roll) * 160, 0, 100);
  const speedScore = clamp(100 - Math.abs(plane.speed - 42) * 1.7, 0, 100);
  const cargoScore = plane.crates * 2;
  const total = Math.round(softness * 0.42 + alignment * 0.24 + speedScore * 0.24 + Math.min(10, cargoScore * 0.1));
  const grade = plane.crashed ? 'CRASH' : total >= 88 ? 'GREASED' : total >= 72 ? 'FIRM' : total >= 52 ? 'ROUGH' : 'HARD';
  return { sink, softness: Math.round(softness), alignment: Math.round(alignment), speedScore: Math.round(speedScore), cratesKept: plane.crates, total, grade };
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function knots(speed) { return Math.round(speed * 1.94384); }
export function feet(altitude) { return Math.round(altitude * 3.28084); }
export function headingDegrees(heading) {
  return ((Math.round(heading * 180 / Math.PI) % 360) + 360) % 360;
}
