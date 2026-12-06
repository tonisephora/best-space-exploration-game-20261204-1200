// test-game.mjs — local end-to-end test for Starfall Prospector.
// Serves game/ on :8080, drives it in Playwright Chromium (headless shell),
// checks the rules work, and takes the 4 submission screenshots.
// Usage: node test-game.mjs [--shots-only]
// Writes screenshots to ../screenshots/ as JPEG (quality 82).

import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const shotsDir = join(root, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const shotsOnly = process.argv.includes('--shots-only');
const exe = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';

const server = spawn('node', ['serve.ts', '--port', '8080'], { cwd: root, stdio: 'pipe' });
await new Promise((r) => setTimeout(r, 1200));

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures.push(name);
};

let browser;
try {
  browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('requestfailed', (r) => errors.push('request failed: ' + r.url()));

  // --- 1. Title screen loads with no errors -------------------------------
  await page.goto('http://localhost:8080/', { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  check('page loads without console/page/request errors', errors.length === 0, errors.join(' | '));
  const titleState = await page.evaluate(() => window.__game && window.__game.screen);
  check('title screen shows', titleState === 'title', `screen=${titleState}`);

  // --- 2. Launch + thrust --------------------------------------------------
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  check('Enter launches the game', (await page.evaluate(() => window.__game.screen)) === 'playing');
  const before = await page.evaluate(() => ({ x: window.__game.ship.x, y: window.__game.ship.y, fuel: window.__game.ship.fuel }));
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2000);
  await page.keyboard.up('KeyW');
  const after = await page.evaluate(() => ({ x: window.__game.ship.x, y: window.__game.ship.y, fuel: window.__game.ship.fuel }));
  const moved = Math.hypot(after.x - before.x, after.y - before.y);
  check('thrust moves the ship and burns fuel', moved > 50 && after.fuel < before.fuel, `moved=${moved.toFixed(0)}px fuel ${before.fuel.toFixed(1)}→${after.fuel.toFixed(1)}`);

  // --- 3. Scan a planet ----------------------------------------------------
  await page.evaluate(() => {
    const g = window.__game;
    const p = g.world.planets[0]; // Verdant Prime
    g.ship.x = p.x - (p.radius + 180);
    g.ship.y = p.y;
    g.ship.vx = 0; g.ship.vy = 0;
  });
  await page.waitForTimeout(300);
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(2000);
  await page.keyboard.up('KeyE');
  const scanned = await page.evaluate(() => {
    const g = window.__game;
    return { surveyed: g.world.planets[0].surveyed, count: g.surveyedCount, log: g.log.length };
  });
  check('scan surveys the planet and logs it', scanned.surveyed && scanned.count === 1 && scanned.log > 0, JSON.stringify(scanned));

  // --- 4. Harvest -----------------------------------------------------------
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(3200);
  const cargo = await page.evaluate(() => {
    const g = window.__game;
    return { units: g.ship.cargo.reduce((s, c) => s + c.units, 0), richness: g.world.planets[0].richnessLeft };
  });
  check('harvest adds cargo and depletes the planet', cargo.units > 0 && cargo.richness < 6, JSON.stringify(cargo));

  // --- 5. Dock + sell at the station ---------------------------------------
  await page.evaluate(() => {
    const g = window.__game;
    g.ship.x = g.world.station.x + 60;
    g.ship.y = g.world.station.y + 20;
    g.ship.vx = 0; g.ship.vy = 0;
  });
  await page.waitForTimeout(300);
  const creditsBefore = await page.evaluate(() => window.__game.credits);
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(400);
  const sold = await page.evaluate(() => ({ credits: window.__game.credits, cargo: window.__game.ship.cargo.length }));
  check('docking sells cargo for credits', sold.credits > creditsBefore && sold.cargo === 0, `credits ${creditsBefore}→${sold.credits}`);

  // --- 6. Refuel ------------------------------------------------------------
  await page.evaluate(() => { window.__game.ship.fuel = 40; });
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(300);
  const refuel = await page.evaluate(() => ({ fuel: window.__game.ship.fuel, credits: window.__game.credits }));
  check('refuel buys fuel with credits', refuel.fuel > 40, JSON.stringify(refuel));

  // --- 7. Mouse nav target (planet placed on-screen) ----------------------
  await page.evaluate(() => {
    const g = window.__game;
    const p = g.world.planets[0]; // Verdant Prime
    g.ship.x = p.x + 400;
    g.ship.y = p.y;
    g.ship.vx = 0; g.ship.vy = 0;
    g.camera.x = g.ship.x - 640;
    g.camera.y = g.ship.y - 360;
  });
  await page.waitForTimeout(300);
  await page.mouse.click(240, 360);
  await page.waitForTimeout(200);
  const nav = await page.evaluate(() => window.__game.ship.navTarget && window.__game.ship.navTarget.label);
  check('clicking a planet sets a nav target', nav === 'Verdant Prime', `nav=${nav}`);

  // --- 8. Win path (scripted) ----------------------------------------------
  const win = await page.evaluate(() => {
    const g = window.__game;
    for (const p of g.world.planets) { p.surveyed = true; p.richnessLeft = 0; }
    g.surveyedCount = 6;
    g.credits = 1600;
    g.ship.x = g.world.station.x + 60;
    g.ship.y = g.world.station.y + 20;
    g.ship.vx = 0; g.ship.vy = 0;
    return true;
  });
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(400);
  const endScreen = await page.evaluate(() => ({ screen: window.__game.screen, rank: window.__game.rank }));
  check('survey-all + dock with 1500+ cr wins the game', endScreen.screen === 'won' && !!endScreen.rank, JSON.stringify(endScreen));
  await page.screenshot({ path: '/tmp/playtest-won.png' });

  // --- 9. Submission screenshots (deterministic ?shot= states) -------------
  const shots = [
    ['1-cover.jpg', 'play'],
    ['2-start.jpg', 'start'],
    ['3-scan.jpg', 'scan'],
    ['4-end.jpg', 'end'],
  ];
  for (const [file, shot] of shots) {
    await page.goto(`http://localhost:8080/?shot=${shot}&seed=7`, { waitUntil: 'load' });
    await page.waitForTimeout(900);
    const path = join(shotsDir, file);
    await page.screenshot({ path, type: 'jpeg', quality: 82 });
    const size = statSync(path).size;
    check(`screenshot ${file} written (<=256KiB)`, size <= 262144, `${size} bytes`);
  }
  check('no errors during screenshot runs', errors.length === 0, errors.join(' | '));
} finally {
  if (browser) await browser.close();
  server.kill();
}

console.log(failures.length === 0 ? '\nALL CHECKS PASSED' : `\n${failures.length} CHECK(S) FAILED: ${failures.join(', ')}`);
process.exit(failures.length === 0 ? 0 : 1);
