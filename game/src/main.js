// main.js — the game loop and the rules of the survey.
// One job: own the game state, step it every frame, and wire input,
// physics, audio and rendering together. Drawing lives in render.js.

import { CONFIG } from './config.js';
import { buildSector, nearestPlanet, distanceToStation } from './world.js';
import { createShip, stepShip, shipSpeed, hitAsteroid, addCargo, cargoValue } from './ship.js';
import { createInput, heldControls, wasPressed, endFrame } from './input.js';
import { createAudio } from './audio.js';
import { render } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = CONFIG.viewWidth * dpr;
  canvas.height = CONFIG.viewHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || CONFIG.defaultSeed);
const shot = params.get('shot');

const world = buildSector(seed);
const ship = createShip(world.station.x + 90, world.station.y + 40);
const input = createInput(canvas);
const audio = createAudio();

const game = {
  world,
  ship,
  input,
  screen: 'title', // title | playing | paused | won | lost
  time: 0, // wall-clock time for animation (seconds)
  clock: 0, // mission time (seconds, runs while playing)
  credits: 0,
  totalSold: 0,
  surveyedCount: 0,
  log: [], // { t, text, kind }
  toast: null, // { text, at }
  scan: null, // { x, y, radius, label, progress, planet }
  harvest: null, // { planet, progress }
  nearPlanet: null,
  nearStation: false,
  loseReason: null, // 'hull' | 'adrift'
  rank: null,
  muted: false,
  camera: { x: ship.x - CONFIG.viewWidth / 2, y: ship.y - CONFIG.viewHeight / 2 },
  adriftTimer: 0,
  lowFuelWarned: false,
};

// Exposed for automated play-testing (and the in-browser console):
// window.__game is the live game state. The game never reads it back.
window.__game = game;

function log(text, kind) {
  // Entries stay short on purpose: the log panel fits ~46 characters.
  game.log.push({ t: game.clock, text: `${fmtClock(game.clock)}  ${text}`, kind: kind || 'info' });
  if (game.log.length > 40) game.log.splice(0, game.log.length - 40);
}

function fmtClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function toast(text) {
  game.toast = { text, at: game.time };
}

function resetGame() {
  const fresh = buildSector(seed);
  game.world = fresh;
  const s = createShip(fresh.station.x + 90, fresh.station.y + 40);
  Object.assign(ship, s);
  ship.navTarget = null;
  game.credits = 0;
  game.totalSold = 0;
  game.surveyedCount = 0;
  game.log = [];
  game.toast = null;
  game.scan = null;
  game.harvest = null;
  game.clock = 0;
  game.loseReason = null;
  game.rank = null;
  game.adriftTimer = 0;
  game.lowFuelWarned = false;
  game.camera.x = ship.x - CONFIG.viewWidth / 2;
  game.camera.y = ship.y - CONFIG.viewHeight / 2;
  game.screen = 'playing';
  log('Launch from Port Kestrel — survey the sector.', 'info');
  log('Scan planets with E. Harvest with F. Sell at the station.', 'info');
}

function rankFor(clockSeconds, credits) {
  if (clockSeconds <= 900 && credits >= 2000) return 'S — SECTOR MASTER';
  if (clockSeconds <= 1200) return 'A — VETERAN SURVEYOR';
  if (clockSeconds <= 1800) return 'B — STEADY PROSPECTOR';
  return 'C — SURVEY COMPLETE';
}

function winGame() {
  game.screen = 'won';
  game.rank = rankFor(game.clock, game.credits);
  audio.win();
  audio.setThrust(false);
  log(`Survey complete — ${game.credits.toLocaleString('en-US')} credits banked.`, 'find');
  toast('✦ SECTOR SURVEYED — all six worlds mapped');
}

function loseGame(reason) {
  game.screen = 'lost';
  game.loseReason = reason;
  audio.lose();
  audio.setThrust(false);
}

// --- interactions ----------------------------------------------------------

function updateProximity() {
  game.nearPlanet = nearestPlanet(game.world, ship.x, ship.y, CONFIG.scanRange);
  game.nearStation = distanceToStation(game.world, ship.x, ship.y) < CONFIG.dockRange;
}

function updateScan(dt) {
  const p = game.nearPlanet;
  if (game.scan) {
    // Keep channeling while E is held and the planet stays in range.
    if (!input.keys.has('scan') || game.nearPlanet !== game.scan.planet) {
      game.scan = null;
      return;
    }
    game.scan.progress += dt / CONFIG.scanSeconds;
    if (game.scan.progress >= 1) {
      const planet = game.scan.planet;
      planet.surveyed = true;
      game.surveyedCount++;
      game.scan = null;
      audio.scanDone();
      audio.discovery();
      log(`Scanned ${planet.name} — ${planet.resource}`, 'find');
      toast(`✦ DISCOVERED: ${planet.name} — ${planet.resource}, ${planet.richnessLeft} units`);
    }
    return;
  }
  if (p && !p.surveyed && input.keys.has('scan')) {
    game.scan = { x: p.x, y: p.y, radius: p.radius, label: p.name, progress: 0, planet: p };
    audio.scanStart();
  }
}

function updateHarvest(dt) {
  const p = game.nearPlanet;
  if (game.harvest) {
    // Channeling tolerates some drift (the star's gravity tugs the ship),
    // but a hard knock or flying off still breaks it.
    const stillOk =
      game.nearPlanet === game.harvest.planet &&
      shipSpeed(ship) < CONFIG.harvestMaxSpeed + 60 &&
      game.harvest.planet.richnessLeft > 0;
    if (!stillOk) {
      game.harvest = null;
      return;
    }
    game.harvest.progress += dt / CONFIG.harvestSeconds;
    if (game.harvest.progress >= 1) {
      const planet = game.harvest.planet;
      const take = Math.min(2, planet.richnessLeft);
      planet.richnessLeft -= take;
      addCargo(ship, planet, take);
      game.harvest = null;
      audio.harvest();
      log(`Harvested ${take}u ${planet.resource} (+${(take * planet.unitValue).toLocaleString('en-US')} cr)`, 'find');
      if (planet.richnessLeft === 0) log(`${planet.name} depleted — move on.`, 'info');
    }
    return;
  }
  if (
    p &&
    p.surveyed &&
    p.richnessLeft > 0 &&
    shipSpeed(ship) < CONFIG.harvestMaxSpeed &&
    wasPressed(input, 'interact')
  ) {
    game.harvest = { planet: p, progress: 0 };
    audio.harvest();
  }
}

function updateDock() {
  if (!game.nearStation || shipSpeed(ship) >= CONFIG.dockMaxSpeed) return;
  if (wasPressed(input, 'interact')) {
    const value = cargoValue(ship);
    if (value > 0) {
      game.credits += value;
      game.totalSold += value;
      ship.cargo = [];
      audio.sell();
      log(`Sold cargo at Port Kestrel (+${value.toLocaleString('en-US')} cr)`, 'find');
      toast(`Sold cargo — +${value.toLocaleString('en-US')} credits`);
    } else {
      audio.dock();
      log('Docked at Port Kestrel — hold is empty.', 'info');
    }
    if (game.surveyedCount === 6 && game.credits >= CONFIG.winCredits) {
      winGame();
    }
  }
  if (wasPressed(input, 'refuel') && ship.fuel < CONFIG.fuelMax) {
    const missing = Math.ceil(CONFIG.fuelMax - ship.fuel);
    const cost = Math.min(game.credits, missing * CONFIG.refuelCostPerUnit);
    const units = Math.floor(cost / CONFIG.refuelCostPerUnit);
    if (units > 0) {
      game.credits -= units * CONFIG.refuelCostPerUnit;
      ship.fuel = Math.min(CONFIG.fuelMax, ship.fuel + units);
      audio.dock();
      log(`Refuelled ${units} units (−${units} cr)`, 'info');
    } else {
      log('Not enough credits to refuel.', 'warn');
    }
  }
}

function updateHazards(dt) {
  const asteroid = hitAsteroid(ship, game.world, game.time);
  if (asteroid) {
    ship.hull = Math.max(0, ship.hull - CONFIG.asteroidHitDamage);
    ship.invulnerableUntil = game.time + CONFIG.hitInvulnerableSeconds;
    // Bounce off the rock.
    const dx = ship.x - asteroid.x;
    const dy = ship.y - asteroid.y;
    const d = Math.hypot(dx, dy) || 1;
    ship.vx = (dx / d) * 120;
    ship.vy = (dy / d) * 120;
    audio.hit();
    log(`Asteroid impact — hull ${Math.ceil(ship.hull)}`, 'warn');
    if (ship.hull <= 0) loseGame('hull');
  }
  // Adrift: no fuel and barely moving.
  if (ship.fuel <= 0 && shipSpeed(ship) < 5) {
    game.adriftTimer += dt;
    if (game.adriftTimer > CONFIG.adriftSeconds) loseGame('adrift');
  } else {
    game.adriftTimer = 0;
  }
  // Low-fuel warning, once per crossing.
  if (ship.fuel < 25 && !game.lowFuelWarned) {
    game.lowFuelWarned = true;
    audio.alarm();
    log('WARNING: fuel below 25 — head for Port Kestrel.', 'warn');
  } else if (ship.fuel >= 30) {
    game.lowFuelWarned = false;
  }
}

function updateCamera(dt) {
  const tx = ship.x - CONFIG.viewWidth / 2;
  const ty = ship.y - CONFIG.viewHeight / 2;
  const k = 1 - Math.exp(-CONFIG.cameraLerp * dt);
  game.camera.x += (tx - game.camera.x) * k;
  game.camera.y += (ty - game.camera.y) * k;
  // Keep the camera inside the sector.
  const hw = CONFIG.worldWidth / 2;
  const hh = CONFIG.worldHeight / 2;
  game.camera.x = Math.max(-hw - 200, Math.min(hw + 200 - CONFIG.viewWidth, game.camera.x));
  game.camera.y = Math.max(-hh - 200, Math.min(hh + 200 - CONFIG.viewHeight, game.camera.y));
}

// Mouse: click a planet or the station to set a nav target.
function updateClick(camera) {
  if (!input.clicked) return;
  const x = camera.x + input.clicked.sx;
  const y = camera.y + input.clicked.sy;
  for (const p of game.world.planets) {
    if (Math.hypot(p.x - x, p.y - y) < p.radius + 24) {
      ship.navTarget = { kind: 'planet', ref: p, x: p.x, y: p.y, label: p.name };
      audio.scanStart();
      return;
    }
  }
  const st = game.world.station;
  if (Math.hypot(st.x - x, st.y - y) < st.radius + 30) {
    ship.navTarget = { kind: 'station', ref: st, x: st.x, y: st.y, label: 'Port Kestrel' };
    audio.scanStart();
    return;
  }
  ship.navTarget = null;
}

// --- main loop ---------------------------------------------------------------

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;

  // Mouse world position (camera-relative) for click picking.
  input.mouseWorldX = game.camera.x + input.mouseX;
  input.mouseWorldY = game.camera.y + input.mouseY;

  if (wasPressed(input, 'mute')) {
    game.muted = audio.toggleMute();
  }

  if (game.screen === 'title') {
    if (wasPressed(input, 'confirm') || wasPressed(input, 'click')) {
      audio.unlock();
      resetGame();
    }
  } else if (game.screen === 'paused') {
    if (wasPressed(input, 'pause') || wasPressed(input, 'confirm')) {
      game.screen = 'playing';
    }
  } else if (game.screen === 'won' || game.screen === 'lost') {
    if (wasPressed(input, 'confirm') || wasPressed(input, 'click')) {
      resetGame();
    }
  } else if (game.screen === 'playing') {
    if (wasPressed(input, 'pause')) {
      game.screen = 'paused';
      audio.setThrust(false);
    } else {
      game.clock += dt;
      const controls = heldControls(input);
      stepShip(ship, controls, dt, game.time, game.world);
      audio.setThrust(ship.thrusting);
      // Asteroids drift.
      for (const a of game.world.asteroids) {
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        const d = Math.hypot(a.x, a.y);
        if (d > CONFIG.beltOuterRadius + 160) {
          const ang = Math.atan2(a.y, a.x);
          a.x = Math.cos(ang) * CONFIG.beltInnerRadius;
          a.y = Math.sin(ang) * CONFIG.beltInnerRadius;
        }
      }
      updateProximity();
      updateScan(dt);
      updateHarvest(dt);
      updateDock();
      updateHazards(dt);
      updateClick(game.camera);
      updateCamera(dt);
    }
  }

  render(ctx, game);
  endFrame(input);
  requestAnimationFrame(frame);
}

// Screenshot presets render a frozen state: apply the preset, settle the
// animation clock once, paint one frame, and stop. No loop runs, so the
// frame is identical every time it is captured.
if (shot) {
  applyShot(game, shot);
  game.time = 1.0;
  render(ctx, game);
} else {
  requestAnimationFrame(frame);
}
