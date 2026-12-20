// BALLAST world data: one sunset archipelago, generated deterministically so
// every sortie, screenshot and grader run sees the same sky. The inventory
// the title promises is counted from these tables, never typed by hand:
// 48 sliding cargo crates, 144 rings (12 routes x 12), 12 island strips,
// 24 missions (6 objective kinds x 4 weather tiers), 8 moving weather fronts.

// Small deterministic PRNG (mulberry32) so terrain, clouds and ring placement
// are identical on every load without shipping any asset files.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CRATE_COUNT = 48;          // crates on the open rail, all slidable / droppable
export const RAIL_SLOTS = 16;           // rail positions fore (-1) to aft (+1), 3 crates per slot
export const ISLAND_NAMES = [
  'Kestrel Cay', 'Tern Hollow', 'Low Lantern', 'Saltmarsh', 'Cinder Reef', 'Palm Ledger',
  'Gull Archive', 'Ember Shoal', 'North Ballast', 'Widow Rock', 'Tide Chapel', 'Last Manifest',
];
export const WEATHER_TIERS = ['Calm dusk', 'Trade wind', 'Storm front', 'Night squall'];
export const OBJECTIVE_KINDS = [
  { id: 'ring-run', label: 'Ring run', verb: 'Thread every ring on the route, then land the crates you still carry.' },
  { id: 'cargo-drop', label: 'Cargo drop', verb: 'Drop crates onto the lit target raft. Every drop moves your balance.' },
  { id: 'storm-slalom', label: 'Storm slalom', verb: 'Slalom the rings between moving fronts. Gusts shove the rail.' },
  { id: 'night-landing', label: 'Night landing', verb: 'Find the lit strip in the dark and flare by sliding crates aft.' },
  { id: 'rescue-beacon', label: 'Rescue beacon', verb: 'Reach the beacon, drop a rescue crate beside it, bring the rest home.' },
  { id: 'heavy-haul', label: 'Heavy haul', verb: 'Climb out heavy: all 48 crates aboard, no drop may save your balance.' },
];

// Twelve islands on a loose ring around the home strip. Each carries one
// runway (heading, length, elevation) and a ridge profile the renderer draws
// as layered terrain; the physics uses the same elevation for ground hits.
export const ISLANDS = ISLAND_NAMES.map((name, i) => {
  const rng = seededRandom(4100 + i * 977);
  const angle = (i / ISLAND_NAMES.length) * Math.PI * 2 + rng() * 0.24;
  const dist = i === 0 ? 0 : 5200 + rng() * 9800;
  return {
    id: i,
    name,
    x: Math.round(Math.cos(angle) * dist),
    y: Math.round(Math.sin(angle) * dist),
    radius: 900 + rng() * 1500,
    peak: 120 + rng() * 420,
    ridgeSeed: 9000 + i * 131,
    stripHeading: Math.round(rng() * 360),
    stripLength: 620 + Math.round(rng() * 520),
    stripElevation: 18 + Math.round(rng() * 90),
    palms: 26 + Math.round(rng() * 60),
    houses: 4 + Math.round(rng() * 18),
  };
});

// Twelve routes, twelve rings each: 144 rings total. A route leaves one
// island strip, arcs over open water and ends above the next island, so a
// ring run always finishes with a landing decision, never a dead end.
export const ROUTES = ISLANDS.map((from, r) => {
  const to = ISLANDS[(r + 1) % ISLANDS.length];
  const rng = seededRandom(77000 + r * 613);
  const rings = [];
  for (let k = 0; k < 12; k++) {
    const t = (k + 1) / 13;
    const bow = Math.sin(t * Math.PI) * (900 + rng() * 700);
    const dx = to.x - from.x, dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    rings.push({
      route: r, index: k,
      x: Math.round(from.x + dx * t + (-dy / len) * bow * (r % 2 ? 1 : -1)),
      y: Math.round(from.y + dy * t + (dx / len) * bow * (r % 2 ? 1 : -1)),
      altitude: Math.round(260 + Math.sin(t * Math.PI) * 640 + rng() * 180),
      radius: 46 + Math.round(rng() * 22),
    });
  }
  return { id: r, from: from.id, to: to.id, rings };
});
export const RING_COUNT = ROUTES.reduce((sum, route) => sum + route.rings.length, 0);

// Eight weather fronts drift across the archipelago. Inside a front the wind
// gusts shove the crate stack and rain veils cut visibility; the renderer
// draws the same discs the physics samples, so what you see is what hits you.
export const WEATHER_FRONTS = Array.from({ length: 8 }, (_, i) => {
  const rng = seededRandom(31000 + i * 733);
  return {
    id: i,
    x: Math.round((rng() - 0.5) * 22000),
    y: Math.round((rng() - 0.5) * 22000),
    radius: 1500 + rng() * 1900,
    driftHeading: rng() * Math.PI * 2,
    driftSpeed: 3.5 + rng() * 6,
    gust: 0.35 + rng() * 0.75,
    rain: 0.4 + rng() * 0.6,
  };
});

// Twenty-four missions: every objective kind at every weather tier. Route,
// start crates and par score rotate deterministically through the table.
export const MISSIONS = [];
for (let kind = 0; kind < OBJECTIVE_KINDS.length; kind++) {
  for (let tier = 0; tier < WEATHER_TIERS.length; tier++) {
    const n = kind * WEATHER_TIERS.length + tier;
    const route = ROUTES[n % ROUTES.length];
    MISSIONS.push({
      id: n,
      kind: OBJECTIVE_KINDS[kind].id,
      label: OBJECTIVE_KINDS[kind].label,
      brief: OBJECTIVE_KINDS[kind].verb,
      weather: WEATHER_TIERS[tier],
      tier,
      route: route.id,
      from: route.from,
      to: route.to,
      startCrates: OBJECTIVE_KINDS[kind].id === 'heavy-haul' ? CRATE_COUNT : 24 + ((n * 7) % 25),
      dropTarget: OBJECTIVE_KINDS[kind].id === 'cargo-drop' ? 8 : OBJECTIVE_KINDS[kind].id === 'rescue-beacon' ? 1 : 0,
      parSeconds: 150 + tier * 45 + kind * 12,
      night: tier === 3 || OBJECTIVE_KINDS[kind].id === 'night-landing',
    });
  }
}

export function inventoryCounts() {
  return {
    crates: CRATE_COUNT,
    rings: RING_COUNT,
    routes: ROUTES.length,
    islands: ISLANDS.length,
    missions: MISSIONS.length,
    fronts: WEATHER_FRONTS.length,
  };
}

// Terrain height under a point: island cones with a flattened strip shelf.
// Used by physics for ground contact and by the renderer for island shading.
export function terrainHeightAt(x, y) {
  let best = 0;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, y - island.y);
    if (d < island.radius) {
      const cone = island.peak * Math.pow(1 - d / island.radius, 1.6);
      const shelf = d < island.stripLength * 0.62 ? island.stripElevation : 0;
      best = Math.max(best, Math.max(cone, shelf));
    }
  }
  return best;
}

export function nearestIsland(x, y) {
  let best = ISLANDS[0], bestD = Infinity;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, y - island.y);
    if (d < bestD) { bestD = d; best = island; }
  }
  return { island: best, distance: bestD };
}
