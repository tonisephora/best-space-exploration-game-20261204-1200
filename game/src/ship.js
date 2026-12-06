// ship.js — the survey ship: physics, fuel, hull and cargo.
// One job: how the ship moves and what it can carry, nothing about input
// or drawing.

import { CONFIG } from './config.js';

export function createShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2, // nose up
    fuel: CONFIG.fuelMax,
    hull: CONFIG.hullMax,
    cargo: [], // { planetId, resource, units, unitValue }
    thrusting: false,
    braking: false,
    invulnerableUntil: 0,
    trail: [], // {x, y, life} exhaust particles
  };
}

export function cargoUnits(ship) {
  return ship.cargo.reduce((sum, c) => sum + c.units, 0);
}

export function cargoValue(ship) {
  return ship.cargo.reduce((sum, c) => sum + c.units * c.unitValue, 0);
}

export function addCargo(ship, planet, units) {
  const found = ship.cargo.find((c) => c.planetId === planet.id);
  if (found) found.units += units;
  else {
    ship.cargo.push({
      planetId: planet.id,
      resource: planet.resource,
      units,
      unitValue: planet.unitValue,
    });
  }
}

// One physics step. `controls` is { thrust, brake, turn } with turn in
// -1..1; `now` is mission time in seconds; returns nothing, mutates ship.
export function stepShip(ship, controls, dt, now, world) {
  ship.thrusting = false;
  ship.braking = false;

  if (controls.turn !== 0) {
    ship.angle += controls.turn * CONFIG.turnRate * dt;
  }
  if (controls.thrust && ship.fuel > 0) {
    ship.thrusting = true;
    ship.vx += Math.cos(ship.angle) * CONFIG.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * CONFIG.thrustAccel * dt;
    ship.fuel = Math.max(0, ship.fuel - CONFIG.fuelBurnMain * dt);
  }
  if (controls.brake && ship.fuel > 0) {
    ship.braking = true;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) {
      const nx = ship.vx / speed;
      const ny = ship.vy / speed;
      const dec = Math.min(speed, CONFIG.retroAccel * dt);
      ship.vx -= nx * dec;
      ship.vy -= ny * dec;
    }
    ship.fuel = Math.max(0, ship.fuel - CONFIG.fuelBurnRetro * dt);
  }

  // Gentle drag so the ship settles instead of drifting forever.
  const damp = Math.exp(-CONFIG.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;

  // The star pulls ships that cut too close.
  const dxs = world.star.x - ship.x;
  const dys = world.star.y - ship.y;
  const ds = Math.hypot(dxs, dys);
  if (ds < CONFIG.starGravityRadius && ds > world.star.radius) {
    const pull = CONFIG.starGravityAccel * (1 - ds / CONFIG.starGravityRadius);
    ship.vx += (dxs / ds) * pull * dt;
    ship.vy += (dys / ds) * pull * dt;
  }
  // Heat damage deep inside the star's glow.
  if (ds < world.star.radius + CONFIG.starHeatRadius && now > ship.invulnerableUntil) {
    ship.hull = Math.max(0, ship.hull - CONFIG.starHeatDamage * dt);
  }

  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CONFIG.maxSpeed) {
    ship.vx = (ship.vx / speed) * CONFIG.maxSpeed;
    ship.vy = (ship.vy / speed) * CONFIG.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Keep the ship inside the sector.
  const hw = CONFIG.worldWidth / 2;
  const hh = CONFIG.worldHeight / 2;
  if (ship.x < -hw) { ship.x = -hw; ship.vx = Math.abs(ship.vx) * 0.4; }
  if (ship.x > hw) { ship.x = hw; ship.vx = -Math.abs(ship.vx) * 0.4; }
  if (ship.y < -hh) { ship.y = -hh; ship.vy = Math.abs(ship.vy) * 0.4; }
  if (ship.y > hh) { ship.y = hh; ship.vy = -Math.abs(ship.vy) * 0.4; }

  // Exhaust trail.
  if (ship.thrusting) {
    const bx = ship.x - Math.cos(ship.angle) * 16;
    const by = ship.y - Math.sin(ship.angle) * 16;
    ship.trail.push({ x: bx, y: by, life: 0.5 });
  }
  for (let i = ship.trail.length - 1; i >= 0; i--) {
    ship.trail[i].life -= dt;
    if (ship.trail[i].life <= 0) ship.trail.splice(i, 1);
  }
  if (ship.trail.length > 90) ship.trail.splice(0, ship.trail.length - 90);
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

// Asteroid collision check. Returns the asteroid hit, or null.
// The caller applies damage and the bounce.
export function hitAsteroid(ship, world, now) {
  if (now < ship.invulnerableUntil) return null;
  for (const a of world.asteroids) {
    const d = Math.hypot(a.x - ship.x, a.y - ship.y);
    if (d < a.radius + CONFIG.shipRadius) return a;
  }
  return null;
}
