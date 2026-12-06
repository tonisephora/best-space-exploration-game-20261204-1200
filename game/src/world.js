// world.js — builds the Kestrel Sector from a seed.
// One job: turn the planet definitions + RNG into placed planets, the
// station, the asteroid belt, the star and the background stars.

import { CONFIG, PLANETS, STATION } from './config.js';
import { mulberry32, range, degToRad } from './random.js';

export function buildSector(seed) {
  const rng = mulberry32(seed);
  const cx = 0;
  const cy = 0;

  const planets = PLANETS.map((def, i) => {
    const angle = degToRad(def.angleDeg);
    const x = cx + Math.cos(angle) * def.distance;
    const y = cy + Math.sin(angle) * def.distance;
    // Procedural surface detail, fixed per planet by the seed.
    const detail = [];
    const detailCount = def.type === 'gas' ? 5 : 14;
    for (let d = 0; d < detailCount; d++) {
      detail.push({
        a: rng() * Math.PI * 2,
        r: range(rng, 0.15, 0.85),
        size: range(rng, 0.06, 0.22),
        shade: rng(),
      });
    }
    const bands = [];
    if (def.type === 'volcanic' || def.type === 'ice' || def.type === 'desert') {
      for (let b = 0; b < 4; b++) {
        bands.push({ y: range(rng, -0.7, 0.7), h: range(rng, 0.05, 0.16), shade: rng() });
      }
    }
    return {
      ...def,
      index: i,
      x,
      y,
      surveyed: false,
      richnessLeft: def.richness,
      detail,
      bands,
      ring: def.id === 'thornwood', // one ringed world, for the silhouette
      ringTilt: -0.42,
      spin: range(rng, 0.02, 0.08) * (rng() > 0.5 ? 1 : -1),
      phase: rng() * Math.PI * 2,
    };
  });

  const stationAngle = degToRad(STATION.angleDeg);
  const station = {
    ...STATION,
    x: cx + Math.cos(stationAngle) * STATION.distance,
    y: cy + Math.sin(stationAngle) * STATION.distance,
    spin: 0.35,
    phase: 0,
  };

  const asteroids = [];
  for (let i = 0; i < CONFIG.asteroidCount; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = range(rng, CONFIG.beltInnerRadius, CONFIG.beltOuterRadius);
    const verts = [];
    const n = 6 + Math.floor(rng() * 4);
    for (let v = 0; v < n; v++) {
      verts.push({ a: (v / n) * Math.PI * 2, r: range(rng, 0.7, 1.15) });
    }
    asteroids.push({
      x: cx + Math.cos(angle) * dist,
      y: cy + Math.sin(angle) * dist,
      radius: range(rng, 9, 22),
      vx: range(rng, -6, 6),
      vy: range(rng, -6, 6),
      rot: rng() * Math.PI * 2,
      rotSpeed: range(rng, -0.4, 0.4),
      verts,
      shade: range(rng, 0.35, 0.6),
    });
  }

  // Background stars in three parallax layers, spread over a field larger
  // than the sector so the camera never runs out of sky.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    const count = [150, 110, 70][layer];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: range(rng, -2600, 2600),
        y: range(rng, -1800, 1800),
        layer,
        size: range(rng, 0.6, layer === 0 ? 1.1 : 1.9),
        twinkle: range(rng, 0, Math.PI * 2),
      });
    }
  }

  const nebulas = [
    { x: -1500, y: -900, r: 620, color: '64, 40, 120' },
    { x: 1400, y: 800, r: 540, color: '20, 80, 110' },
    { x: 900, y: -1100, r: 420, color: '110, 40, 60' },
    { x: -1100, y: 1000, r: 460, color: '30, 90, 60' },
  ];

  return {
    seed,
    star: { x: cx, y: cy, radius: 110 },
    planets,
    station,
    asteroids,
    stars,
    nebulas,
  };
}

// Nearest planet within a distance, or null.
export function nearestPlanet(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const p of world.planets) {
    const d = Math.hypot(p.x - x, p.y - y) - p.radius;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function distanceToStation(world, x, y) {
  return Math.hypot(world.station.x - x, world.station.y - y) - world.station.radius;
}
