// shots.js — deterministic states for the screenshots.
// One job: put the game into a real, playable state that shows it at its
// best, so `?shot=start|play|scan|end` renders the same frame every time.
// These are genuine game states (ship, log, stats) rendered by the same
// code path as live play — never composited images.

import { CONFIG } from './config.js';
import { addCargo } from './ship.js';

function planetById(world, id) {
  return world.planets.find((p) => p.id === id);
}

function logAt(game, t, text, kind) {
  game.log.push({ t, text, kind: kind || 'info' });
}

// Place the ship near a planet, aimed at it, drifting slowly.
function placeNear(game, planet, dist, speed) {
  const a = Math.atan2(planet.y - game.ship.y, planet.x - game.ship.x);
  game.ship.x = planet.x - Math.cos(a) * (planet.radius + dist);
  game.ship.y = planet.y - Math.sin(a) * (planet.radius + dist);
  game.ship.angle = a;
  game.ship.vx = Math.cos(a) * (speed || 18);
  game.ship.vy = Math.sin(a) * (speed || 18);
  game.ship.thrusting = true;
  game.camera.x = game.ship.x - CONFIG.viewWidth / 2;
  game.camera.y = game.ship.y - CONFIG.viewHeight / 2;
}

export function applyShot(game, shot) {
  const world = game.world;
  if (shot === 'start') {
    // Title screen over the sector, ship parked at the station.
    game.screen = 'title';
    game.ship.x = world.station.x + 90;
    game.ship.y = world.station.y + 40;
    game.ship.angle = -0.6;
    game.camera.x = game.ship.x - CONFIG.viewWidth / 2;
    // Nudged down 30px so Rusthold's label clears the bottom hint bar.
    game.camera.y = game.ship.y - CONFIG.viewHeight / 2 + 30;
    return;
  }

  if (shot === 'play') {
    // Mid-flight cover shot: the ship flies between Verdant Prime and
    // Rusthold with the star in frame — four points of interest on screen.
    game.screen = 'playing';
    const verdant = planetById(world, 'verdant');
    const rusthold = planetById(world, 'rusthold');
    const glacies = planetById(world, 'glacies');
    verdant.surveyed = true;
    verdant.richnessLeft = 2;
    rusthold.surveyed = true;
    rusthold.richnessLeft = 6;
    game.surveyedCount = 2;
    addCargo(game.ship, verdant, 4);
    addCargo(game.ship, rusthold, 4);
    game.credits = 340;
    game.clock = 312; // 05:12
    game.ship.fuel = 72;
    game.ship.hull = 88;
    game.ship.navTarget = { kind: 'planet', ref: glacies, x: glacies.x, y: glacies.y, label: 'Glacies' };
    logAt(game, '01:04', '01:04  Scanned Verdant Prime — Xenocrystals', 'find');
    logAt(game, '01:31', '01:31  Harvested 4u Xenocrystals (+960 cr)', 'find');
    logAt(game, '03:47', '03:47  Scanned Rusthold — Ferrite Ore', 'find');
    logAt(game, '04:12', '04:12  Harvested 4u Ferrite Ore (+360 cr)', 'find');
    logAt(game, '04:58', '04:58  Asteroid graze — hull 88', 'warn');
    logAt(game, '05:12', '05:12  NAV set: Glacies, Ice Water ahead', 'info');
    game.toast = { text: '✦ DISCOVERED: Rusthold — Ferrite Ore, 10 units', at: game.time - 0.4 };
    // Ship mid-frame between Verdant (-390,-182) and the station (282,-103),
    // nose toward Glacies, burning.
    game.ship.x = -54;
    game.ship.y = -40;
    game.ship.angle = 2.1;
    game.ship.vx = Math.cos(2.1) * 26;
    game.ship.vy = Math.sin(2.1) * 26;
    game.ship.thrusting = true;
    game.camera.x = game.ship.x - CONFIG.viewWidth / 2;
    game.camera.y = game.ship.y - CONFIG.viewHeight / 2;
    return;
  }

  if (shot === 'scan') {
    // A scan in progress on Glacies: ring + progress, log mid-story.
    game.screen = 'playing';
    const verdant = planetById(world, 'verdant');
    const glacies = planetById(world, 'glacies');
    verdant.surveyed = true;
    verdant.richnessLeft = 3;
    game.surveyedCount = 1;
    addCargo(game.ship, verdant, 3);
    game.credits = 180;
    game.clock = 148; // 02:28
    game.ship.fuel = 81;
    game.ship.hull = 100;
    logAt(game, '00:52', '00:52  Scanned Verdant Prime — Xenocrystals', 'find');
    logAt(game, '01:20', '01:20  Harvested 3u Xenocrystals (+720 cr)', 'find');
    logAt(game, '02:28', '02:28  Scanning Glacies…', 'info');
    game.scan = { x: glacies.x, y: glacies.y, radius: glacies.radius, label: 'Glacies', progress: 0.62, planet: glacies };
    game.nearPlanet = glacies;
    placeNear(game, glacies, 210, 8);
    game.ship.thrusting = false;
    return;
  }

  if (shot === 'end') {
    // Mission complete: all six surveyed, docked at the station, rank shown.
    game.screen = 'won';
    for (const p of world.planets) {
      p.surveyed = true;
      p.richnessLeft = 0;
    }
    game.surveyedCount = 6;
    game.credits = 2140;
    game.totalSold = 2140;
    game.clock = 1185; // 19:45
    game.rank = 'S — SECTOR MASTER';
    game.ship.fuel = 34;
    game.ship.hull = 76;
    game.ship.x = world.station.x + 70;
    game.ship.y = world.station.y + 30;
    game.ship.angle = -2.2;
    game.camera.x = game.ship.x - CONFIG.viewWidth / 2;
    game.camera.y = game.ship.y - CONFIG.viewHeight / 2 - 60;
    logAt(game, '16:02', '16:02  Scanned The Shard — Void Relic', 'find');
    logAt(game, '17:40', '17:40  Harvested 3u Void Relic (+1500 cr)', 'find');
    logAt(game, '19:45', '19:45  Docked at Port Kestrel — complete', 'find');
    game.toast = { text: '✦ SECTOR SURVEYED — all six worlds mapped', at: game.time - 0.4 };
  }
}
