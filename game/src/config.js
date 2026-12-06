// config.js — tuning constants and planet definitions for Starfall Prospector.
// One job: every number the game balances on lives here, so tuning never
// means hunting through logic files.

export const CONFIG = {
  // Canvas (logical size; the page scales it to the window).
  viewWidth: 1280,
  viewHeight: 720,

  // Sector (world coordinates, centre 0,0 is the star).
  worldWidth: 3600,
  worldHeight: 2400,
  defaultSeed: 7,

  // Ship.
  shipRadius: 14,
  thrustAccel: 170, // px/s^2 while main engine burns
  retroAccel: 120, // px/s^2 while braking
  turnRate: 3.4, // rad/s
  drag: 0.10, // velocity damping per second
  maxSpeed: 330,
  fuelMax: 100,
  fuelBurnMain: 1.15, // fuel per second of main thrust
  fuelBurnRetro: 0.55, // fuel per second of retro burn
  hullMax: 100,
  asteroidHitDamage: 12,
  hitInvulnerableSeconds: 1.0,
  starGravityRadius: 760, // gravity pull fades beyond this
  starGravityAccel: 46, // px/s^2 at the star's edge
  starHeatRadius: 250, // hull damage inside this
  starHeatDamage: 3, // hull per second inside the heat radius

  // Scan / harvest / dock.
  scanRange: 270, // px from a planet's centre to scan it
  scanSeconds: 1.2, // channel time for a scan
  harvestRange: 150, // px from a planet's centre to harvest
  harvestMaxSpeed: 42, // must be slower than this to harvest
  harvestSeconds: 2.5, // channel time for one harvest
  dockRange: 170, // px from the station to dock
  dockMaxSpeed: 42,
  refuelCostPerUnit: 1, // credits per unit of fuel
  winCredits: 1500, // credits needed at the station to complete the survey

  // Asteroid belt (between the inner and outer planets).
  asteroidCount: 42,
  beltInnerRadius: 980,
  beltOuterRadius: 1280,

  // Mission clock.
  adriftSeconds: 10, // fuel 0 + near-still for this long = lost

  // Camera.
  cameraLerp: 5, // how fast the camera chases the ship
};

// The six survey targets. Distances are from the star at (0,0); richer
// worlds sit farther out, so the route itself is the decision.
export const PLANETS = [
  {
    id: 'verdant',
    name: 'Verdant Prime',
    type: 'jungle',
    distance: 430,
    angleDeg: 205,
    radius: 58,
    base: '#3fae62',
    deep: '#1d5c33',
    accent: '#8fe388',
    resource: 'Xenocrystals',
    unitValue: 240,
    richness: 6, // harvestable units
  },
  {
    id: 'rusthold',
    name: 'Rusthold',
    type: 'desert',
    distance: 560,
    angleDeg: 20,
    radius: 46,
    base: '#c97b3d',
    deep: '#7a3f16',
    accent: '#f2b06e',
    resource: 'Ferrite Ore',
    unitValue: 90,
    richness: 10,
  },
  {
    id: 'glacies',
    name: 'Glacies',
    type: 'ice',
    distance: 700,
    angleDeg: 130,
    radius: 50,
    base: '#a8d4e8',
    deep: '#4d7ea3',
    accent: '#eaf7ff',
    resource: 'Ice Water',
    unitValue: 120,
    richness: 9,
  },
  {
    id: 'ember',
    name: 'Ember-9',
    type: 'volcanic',
    distance: 880,
    angleDeg: 300,
    radius: 52,
    base: '#d84a2a',
    deep: '#5e1503',
    accent: '#ffb347',
    resource: 'Plasma Vents',
    unitValue: 300,
    richness: 5,
  },
  {
    id: 'thornwood',
    name: 'Thornwood',
    type: 'forest',
    distance: 1080,
    angleDeg: 75,
    radius: 60,
    base: '#4f8f4a',
    deep: '#244d24',
    accent: '#b5e39a',
    resource: 'Bio-spores',
    unitValue: 180,
    richness: 7,
  },
  {
    id: 'shard',
    name: 'The Shard',
    type: 'crystal',
    distance: 1420,
    angleDeg: 165,
    radius: 44,
    base: '#9a7fe8',
    deep: '#3c2a7a',
    accent: '#d9ccff',
    resource: 'Void Relic',
    unitValue: 500,
    richness: 3,
  },
];

export const STATION = {
  name: 'Port Kestrel',
  distance: 300,
  angleDeg: 340,
  radius: 34,
};
