// render.js — every pixel the game draws.
// One job: paint the sector, the ship, the HUD, the log and the screens
// onto the canvas. It reads game state, it never changes it.

import { CONFIG } from './config.js';
import { cargoUnits, cargoValue, shipSpeed } from './ship.js';

const FONT = '13px "DejaVu Sans Mono", "Liberation Mono", monospace';
const FONT_BIG = 'bold 15px "DejaVu Sans Mono", "Liberation Mono", monospace';
const FONT_TITLE = 'bold 54px "DejaVu Sans Mono", "Liberation Mono", monospace';
const FONT_SUB = 'bold 20px "DejaVu Sans Mono", "Liberation Mono", monospace';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function bar(ctx, x, y, w, h, frac, fill, bg) {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function text(ctx, str, x, y, opts = {}) {
  ctx.font = opts.font || FONT;
  ctx.fillStyle = opts.color || '#dfe9f2';
  ctx.textAlign = opts.align || 'left';
  ctx.textBaseline = opts.baseline || 'alphabetic';
  ctx.fillText(str, x, y);
}

function fmtClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function fmtCredits(n) {
  return n.toLocaleString('en-US');
}

// --- world ---------------------------------------------------------------

function drawBackground(ctx, cam, world, time) {
  // Deep space.
  const g = ctx.createLinearGradient(0, 0, 0, CONFIG.viewHeight);
  g.addColorStop(0, '#05070f');
  g.addColorStop(0.6, '#0a0d1f');
  g.addColorStop(1, '#120a24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);

  // Nebula blobs (world-anchored, drawn faint).
  for (const n of world.nebulas) {
    const sx = n.x - cam.x;
    const sy = n.y - cam.y;
    if (sx < -n.r || sx > CONFIG.viewWidth + n.r || sy < -n.r || sy > CONFIG.viewHeight + n.r) continue;
    const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    rg.addColorStop(0, `rgba(${n.color},0.20)`);
    rg.addColorStop(1, `rgba(${n.color},0)`);
    ctx.fillStyle = rg;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }

  // Parallax stars.
  for (const s of world.stars) {
    const par = [0.25, 0.5, 0.85][s.layer];
    const sx = ((s.x - cam.x * par) % 5200 + 5200) % 5200 - 2600 + CONFIG.viewWidth / 2;
    const sy = ((s.y - cam.y * par) % 3600 + 3600) % 3600 - 1800 + CONFIG.viewHeight / 2;
    if (sx < -4 || sx > CONFIG.viewWidth + 4 || sy < -4 || sy > CONFIG.viewHeight + 4) continue;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.7 + s.twinkle);
    ctx.globalAlpha = tw * (0.35 + s.layer * 0.25);
    ctx.fillStyle = s.layer === 2 ? '#cfe4ff' : '#ffffff';
    ctx.fillRect(sx, sy, s.size, s.size);
  }
  ctx.globalAlpha = 1;
}

function drawStar(ctx, cam, world, time) {
  const sx = world.star.x - cam.x;
  const sy = world.star.y - cam.y;
  const r = world.star.radius;
  if (sx < -r * 2 || sx > CONFIG.viewWidth + r * 2 || sy < -r * 2 || sy > CONFIG.viewHeight + r * 2) return;
  const glow = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 3.2);
  glow.addColorStop(0, 'rgba(255,190,80,0.55)');
  glow.addColorStop(0.35, 'rgba(255,140,40,0.18)');
  glow.addColorStop(1, 'rgba(255,120,30,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - r * 3.2, sy - r * 3.2, r * 6.4, r * 6.4);
  const body = ctx.createRadialGradient(sx - r * 0.25, sy - r * 0.25, r * 0.1, sx, sy, r);
  body.addColorStop(0, '#fff6c8');
  body.addColorStop(0.55, '#ffbe4d');
  body.addColorStop(1, '#e86a10');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  // Solar flares.
  ctx.strokeStyle = 'rgba(255,200,90,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const a = time * 0.25 + (i * Math.PI * 2) / 5;
    const x1 = sx + Math.cos(a) * r * 0.95;
    const y1 = sy + Math.sin(a) * r * 0.95;
    const x2 = sx + Math.cos(a) * r * (1.25 + 0.12 * Math.sin(time * 2 + i));
    const y2 = sy + Math.sin(a) * r * (1.25 + 0.12 * Math.sin(time * 2 + i));
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  // Label, clamped clear of the discovery-log panel on the right.
  text(ctx, 'KESTREL STAR', clamp(sx, 80, 830), sy + r + 18, { align: 'center', color: 'rgba(255,205,120,0.85)' });
}

function drawPlanet(ctx, cam, p, time, scanning) {
  const sx = p.x - cam.x;
  const sy = p.y - cam.y;
  const r = p.radius;
  // Skip entirely when the disc is off-screen, so no label of a planet
  // the player cannot see leaks in from an edge.
  if (sx < -r * 1.5 || sx > CONFIG.viewWidth + r * 1.5 || sy < -r * 1.5 || sy > CONFIG.viewHeight + r * 1.5) return;

  // Atmosphere glow.
  const glow = ctx.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 1.45);
  glow.addColorStop(0, p.accent + '44');
  glow.addColorStop(1, p.accent + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Ring (Thornwood).
  if (p.ring) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(p.ringTilt);
    ctx.strokeStyle = 'rgba(210,190,150,0.55)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(210,190,150,0.3)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.95, r * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Body.
  const body = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r);
  body.addColorStop(0, p.accent);
  body.addColorStop(0.45, p.base);
  body.addColorStop(1, p.deep);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();

  // Surface detail, clipped to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  for (const d of p.detail) {
    const dx = sx + Math.cos(d.a + time * p.spin) * d.r * r;
    const dy = sy + Math.sin(d.a + time * p.spin) * d.r * r;
    ctx.globalAlpha = 0.25 + d.shade * 0.3;
    ctx.beginPath();
    ctx.arc(dx, dy, Math.max(2, d.size * r), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (const b of p.bands) {
    ctx.fillRect(sx - r, sy + b.y * r - (b.h * r) / 2, r * 2, b.h * r);
  }
  // Night side.
  const night = ctx.createLinearGradient(sx - r, sy - r, sx + r, sy + r);
  night.addColorStop(0, 'rgba(0,0,10,0)');
  night.addColorStop(1, 'rgba(0,0,10,0.42)');
  ctx.fillStyle = night;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  ctx.restore();

  // Surveyed marker.
  if (p.surveyed) {
    ctx.strokeStyle = '#7dff9a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 7, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, '✓ SURVEYED', sx, sy - r - 12, { align: 'center', color: '#7dff9a', font: FONT_BIG });
  }

  // Label (hidden while the planet is being scanned: the scan banner
  // above it already names it, and the scan ring would cross the text).
  // Centres are clamped so a planet near a screen edge keeps its label
  // readable instead of running past the frame.
  if (!scanning) {
    const labelX = clamp(sx, 100, CONFIG.viewWidth - 100);
    const subX = clamp(sx, 95, CONFIG.viewWidth - 95);
    text(ctx, p.name.toUpperCase(), labelX, sy + r + 18, { align: 'center', font: FONT_BIG, color: '#eaf2fa' });
    const sub = p.surveyed
      ? `${p.resource} · ${p.richnessLeft} left`
      : 'UNSCANNED — press E in range';
    text(ctx, sub, subX, sy + r + 35, { align: 'center', color: p.surveyed ? '#ffd479' : 'rgba(223,233,242,0.75)' });
  }
}

function drawStation(ctx, cam, world, time, labels) {
  const s = world.station;
  const sx = s.x - cam.x;
  const sy = s.y - cam.y;
  const r = s.radius;
  if (sx < -r * 3 || sx > CONFIG.viewWidth + r * 3 || sy < -r * 3 || sy > CONFIG.viewHeight + r * 3) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(time * s.spin);
  ctx.strokeStyle = '#9fb6cc';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#d7e5f2';
  ctx.beginPath();
  ctx.arc(sx, sy, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd479';
  ctx.beginPath();
  ctx.arc(sx, sy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Labels stay off on the title/end screens: the card behind the text
  // would otherwise let the station's own label fight the screen's words.
  if (labels) {
    text(ctx, 'PORT KESTREL', sx, sy + r + 18, { align: 'center', font: FONT_BIG, color: '#eaf2fa' });
    text(ctx, 'sell cargo · refuel [R]', sx, sy + r + 35, { align: 'center', color: 'rgba(223,233,242,0.75)' });
  }
}

function drawAsteroids(ctx, cam, world, time) {
  for (const a of world.asteroids) {
    const sx = a.x - cam.x;
    const sy = a.y - cam.y;
    if (sx < -40 || sx > CONFIG.viewWidth + 40 || sy < -40 || sy > CONFIG.viewHeight + 40) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(a.rot + time * a.rotSpeed);
    ctx.fillStyle = `rgba(${Math.floor(120 + a.shade * 60)},${Math.floor(110 + a.shade * 50)},${Math.floor(100 + a.shade * 45)},1)`;
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    a.verts.forEach((v, i) => {
      const px = Math.cos(v.a) * v.r * a.radius;
      const py = Math.sin(v.a) * v.r * a.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawShip(ctx, cam, ship, time) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  // Exhaust trail.
  for (const t of ship.trail) {
    const tx = t.x - cam.x;
    const ty = t.y - cam.y;
    ctx.globalAlpha = (t.life / 0.5) * 0.7;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(tx, ty, 2.5 * (t.life / 0.5) + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const blink = ship.invulnerableUntil > time && Math.floor(time * 12) % 2 === 0;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  if (blink) ctx.globalAlpha = 0.35;
  // Engine flame.
  if (ship.thrusting) {
    const fl = 16 + Math.random() * 10;
    const fg = ctx.createLinearGradient(0, 10, 0, 10 + fl);
    fg.addColorStop(0, '#fff2a8');
    fg.addColorStop(0.5, '#ffb347');
    fg.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(0, 10 + fl);
    ctx.lineTo(5, 10);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a swept survey ship.
  ctx.fillStyle = '#e8eef4';
  ctx.strokeStyle = '#5a7086';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(11, 10);
  ctx.lineTo(5, 7);
  ctx.lineTo(0, 11);
  ctx.lineTo(-5, 7);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit + stripe.
  ctx.fillStyle = '#37c8e8';
  ctx.beginPath();
  ctx.arc(0, -6, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7a3d';
  ctx.fillRect(-7, 2, 14, 2.5);
  ctx.restore();

  // Nav target line.
  if (ship.navTarget) {
    const t = ship.navTarget;
    const tx = t.x - cam.x;
    const ty = t.y - cam.y;
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(125,255,154,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.restore();
    const dist = Math.round(Math.hypot(t.x - ship.x, t.y - ship.y));
    text(ctx, `NAV → ${t.label} · ${dist}m`, sx, sy - 26, { align: 'center', color: '#7dff9a', font: FONT_BIG });
  }
}

// --- overlays ------------------------------------------------------------

function drawScanRing(ctx, cam, scan) {
  if (!scan) return;
  const sx = scan.x - cam.x;
  const sy = scan.y - cam.y;
  const p = scan.progress;
  ctx.strokeStyle = '#37c8e8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sx, sy, scan.radius + 10 + p * 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(sx, sy, scan.radius + 18, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
  ctx.stroke();
  text(ctx, `SCANNING ${scan.label}… ${Math.round(p * 100)}%`, sx, sy - scan.radius - 26, {
    align: 'center',
    color: '#7dff9a',
    font: FONT_BIG,
  });
}

function drawToast(ctx, toast, time) {
  if (!toast) return;
  const age = time - toast.at;
  if (age > 3.2) return;
  const alpha = age < 0.2 ? age / 0.2 : age > 2.6 ? (3.2 - age) / 0.6 : 1;
  ctx.globalAlpha = alpha;
  const w = 520;
  const x = (CONFIG.viewWidth - w) / 2;
  const y = 66;
  ctx.fillStyle = 'rgba(8,20,34,0.88)';
  ctx.fillRect(x, y, w, 44);
  ctx.strokeStyle = '#7dff9a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w, 44);
  text(ctx, toast.text, CONFIG.viewWidth / 2, y + 28, { align: 'center', font: FONT_BIG, color: '#eaffef' });
  ctx.globalAlpha = 1;
}

// --- HUD -----------------------------------------------------------------

function drawHud(ctx, game) {
  const { ship, credits, surveyedCount, clock, log, muted } = game;
  // Top bar.
  ctx.fillStyle = 'rgba(5,10,20,0.72)';
  ctx.fillRect(0, 0, CONFIG.viewWidth, 56);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(0, 56.5);
  ctx.lineTo(CONFIG.viewWidth, 56.5);
  ctx.stroke();

  text(ctx, 'SS LUMEN', 16, 24, { font: FONT_BIG, color: '#9fd8ff' });
  text(ctx, 'KESTREL SECTOR', 16, 42, { color: 'rgba(223,233,242,0.7)' });

  // Fuel.
  text(ctx, 'FUEL', 150, 24, { color: '#ffd479' });
  bar(ctx, 150, 30, 150, 12, ship.fuel / CONFIG.fuelMax, ship.fuel < 25 ? '#ff5a4d' : '#ffb347', 'rgba(255,255,255,0.12)');
  text(ctx, `${Math.ceil(ship.fuel)}`, 306, 42, { color: ship.fuel < 25 ? '#ff5a4d' : '#ffd479' });

  // Hull.
  text(ctx, 'HULL', 340, 24, { color: '#7dff9a' });
  bar(ctx, 340, 30, 120, 12, ship.hull / CONFIG.hullMax, ship.hull < 30 ? '#ff5a4d' : '#7dff9a', 'rgba(255,255,255,0.12)');
  text(ctx, `${Math.ceil(ship.hull)}`, 466, 42, { color: ship.hull < 30 ? '#ff5a4d' : '#7dff9a' });

  // Credits / cargo — the resource figure.
  text(ctx, 'CREDITS', 510, 24, { color: '#ffd479' });
  text(ctx, `${fmtCredits(credits)} cr`, 510, 44, { font: FONT_BIG, color: '#ffe9a8' });
  text(ctx, `CARGO ${cargoUnits(ship)}u · ${fmtCredits(cargoValue(ship))} cr`, 640, 24, { color: '#dfe9f2' });
  text(ctx, `SURVEYED ${surveyedCount}/6`, 640, 44, { color: surveyedCount === 6 ? '#7dff9a' : '#dfe9f2' });

  // Clock + sound.
  text(ctx, `T+ ${fmtClock(clock)}`, 1050, 24, { align: 'right', color: '#dfe9f2' });
  text(ctx, muted ? 'SOUND OFF [M]' : 'SOUND ON [M]', 1050, 44, { align: 'right', color: 'rgba(223,233,242,0.7)' });
  text(ctx, `SPEED ${Math.round(shipSpeed(ship))}`, 1180, 24, { color: '#9fd8ff' });
  text(ctx, 'PAUSE [P]', 1180, 44, { color: 'rgba(223,233,242,0.7)' });

  // Discovery log panel (right side). Entries are kept short (see log())
  // and clipped to the panel, so no line ever runs past the screen edge.
  const lx = CONFIG.viewWidth - 372;
  const lw = 360;
  const ly = 66;
  const lh = 22;
  const rows = log.length === 0 ? 2 : Math.min(log.length, 8);
  ctx.fillStyle = 'rgba(5,10,20,0.72)';
  ctx.fillRect(lx, ly, lw, 30 + rows * lh + 8);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.strokeRect(lx + 0.5, ly + 0.5, lw, 30 + rows * lh + 8);
  text(ctx, '— DISCOVERY LOG —', lx + 12, ly + 20, { font: FONT_BIG, color: '#9fd8ff' });
  ctx.save();
  ctx.beginPath();
  ctx.rect(lx, ly, lw, 30 + rows * lh + 8);
  ctx.clip();
  log.slice(-8).forEach((entry, i) => {
    const y = ly + 30 + (i + 1) * lh - 6;
    const color = entry.kind === 'find' ? '#7dff9a' : entry.kind === 'warn' ? '#ff9a7a' : '#dfe9f2';
    text(ctx, entry.text, lx + 12, y, { color, font: '12px "DejaVu Sans Mono", "Liberation Mono", monospace' });
  });
  if (log.length === 0) {
    text(ctx, 'No discoveries yet.', lx + 12, ly + 30 + lh - 6, { color: 'rgba(223,233,242,0.6)', font: '12px "DejaVu Sans Mono", "Liberation Mono", monospace' });
    text(ctx, 'Fly to a planet, press E to scan.', lx + 12, ly + 30 + lh * 2 - 6, { color: 'rgba(223,233,242,0.6)', font: '12px "DejaVu Sans Mono", "Liberation Mono", monospace' });
  }
  ctx.restore();

  drawMinimap(ctx, game);
}

function drawMinimap(ctx, game) {
  const { world, ship } = game;
  const mw = 190;
  const mh = 126;
  const mx = 12;
  const my = CONFIG.viewHeight - mh - 12;
  const sx = mw / CONFIG.worldWidth;
  const sy = mh / CONFIG.worldHeight;
  ctx.fillStyle = 'rgba(5,10,20,0.72)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.strokeRect(mx + 0.5, my + 0.5, mw, mh);
  text(ctx, 'SECTOR MAP', mx + 8, my + 15, { color: '#9fd8ff' });
  const px = (wx) => mx + (wx + CONFIG.worldWidth / 2) * sx;
  const py = (wy) => my + (wy + CONFIG.worldHeight / 2) * sy;
  // Star.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(px(world.star.x), py(world.star.y), 4, 0, Math.PI * 2);
  ctx.fill();
  // Planets.
  for (const p of world.planets) {
    ctx.fillStyle = p.surveyed ? '#7dff9a' : p.base;
    ctx.beginPath();
    ctx.arc(px(p.x), py(p.y), p.surveyed ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Station.
  ctx.fillStyle = '#ffd479';
  ctx.fillRect(px(world.station.x) - 3, py(world.station.y) - 3, 6, 6);
  // Ship.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px(ship.x), py(ship.y), 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px(ship.x), py(ship.y), 6, 0, Math.PI * 2);
  ctx.stroke();
}

function drawHints(ctx, game) {
  const { ship } = game;
  const hints = [];
  if (game.nearPlanet && !game.nearPlanet.surveyed) hints.push('[E] SCAN ' + game.nearPlanet.name.toUpperCase());
  if (game.nearPlanet && game.nearPlanet.surveyed && game.nearPlanet.richnessLeft > 0 && shipSpeed(ship) < CONFIG.harvestMaxSpeed) {
    hints.push('[F] HARVEST ' + game.nearPlanet.resource.toUpperCase());
  }
  if (game.nearStation) {
    hints.push('[F] DOCK — SELL CARGO');
    if (ship.fuel < CONFIG.fuelMax) hints.push('[R] REFUEL');
  }
  if (hints.length === 0) {
    hints.push('WASD / ARROWS thrust · S brake · E scan · F harvest/dock · click a planet to set NAV');
  }
  const line = hints.join('    ');
  ctx.font = FONT;
  const tw = ctx.measureText(line).width + 24;
  ctx.fillStyle = 'rgba(5,10,20,0.72)';
  ctx.fillRect((CONFIG.viewWidth - tw) / 2, CONFIG.viewHeight - 34, tw, 24);
  text(ctx, line, CONFIG.viewWidth / 2, CONFIG.viewHeight - 17, { align: 'center', color: '#ffe9a8' });
}

// --- screens --------------------------------------------------------------

function dimScreen(ctx, alpha = 0.55) {
  ctx.fillStyle = `rgba(3,6,14,${alpha})`;
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
}

function drawTitle(ctx, game) {
  dimScreen(ctx, 0.5);
  // Card behind the text so the sector behind it never fights the words.
  ctx.fillStyle = 'rgba(4,8,18,0.72)';
  ctx.fillRect(120, 150, 1040, 440);
  ctx.strokeStyle = 'rgba(159,216,255,0.28)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(120.5, 150.5, 1040, 440);
  text(ctx, 'STARFALL', CONFIG.viewWidth / 2, 210, { align: 'center', font: FONT_TITLE, color: '#eaf2fa' });
  text(ctx, 'P R O S P E C T O R', CONFIG.viewWidth / 2, 252, { align: 'center', font: FONT_SUB, color: '#9fd8ff' });
  text(ctx, 'Survey the Kestrel Sector. Six worlds. One ship. Fuel is money.', CONFIG.viewWidth / 2, 300, {
    align: 'center',
    color: '#dfe9f2',
  });
  const lines = [
    'WASD / ARROWS — thrust & steer      S — retro-brake',
    'E — scan a planet in range      F — harvest / dock at the station',
    'R — refuel at Port Kestrel (1 credit per unit)      Click a planet — set NAV target',
    'Survey all 6 planets, then dock at Port Kestrel with 1,500 credits to complete the mission.',
    'Mind the asteroid belt — and the star pulls ships that fly too close.',
  ];
  lines.forEach((l, i) => {
    text(ctx, l, CONFIG.viewWidth / 2, 348 + i * 26, { align: 'center', color: 'rgba(223,233,242,0.9)' });
  });
  const pulse = 0.6 + 0.4 * Math.sin(game.time * 3);
  ctx.globalAlpha = pulse;
  text(ctx, '— PRESS ENTER OR CLICK TO LAUNCH —', CONFIG.viewWidth / 2, 520, {
    align: 'center',
    font: FONT_BIG,
    color: '#7dff9a',
  });
  ctx.globalAlpha = 1;
  text(ctx, 'An original game built for the make.fun space exploration bounty', CONFIG.viewWidth / 2, 560, {
    align: 'center',
    color: 'rgba(223,233,242,0.55)',
  });
}

function drawPaused(ctx) {
  dimScreen(ctx, 0.6);
  text(ctx, 'PAUSED', CONFIG.viewWidth / 2, 330, { align: 'center', font: FONT_TITLE, color: '#eaf2fa' });
  text(ctx, 'Press P or Esc to resume', CONFIG.viewWidth / 2, 380, { align: 'center', color: '#dfe9f2' });
}

function drawEnd(ctx, game) {
  dimScreen(ctx, 0.66);
  // Card behind the stats so the station label behind them stays quiet.
  ctx.fillStyle = 'rgba(4,8,18,0.72)';
  ctx.fillRect(300, 190, 680, 380);
  ctx.strokeStyle = 'rgba(159,216,255,0.28)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(300.5, 190.5, 680, 380);
  if (game.screen === 'won') {
    text(ctx, 'SECTOR SURVEYED', CONFIG.viewWidth / 2, 220, { align: 'center', font: FONT_TITLE, color: '#7dff9a' });
    text(ctx, 'All six worlds mapped. Port Kestrel pays out in full.', CONFIG.viewWidth / 2, 268, {
      align: 'center',
      color: '#dfe9f2',
    });
  } else {
    text(ctx, game.loseReason === 'adrift' ? 'ADRIFT IN THE DARK' : 'SHIP DESTROYED', CONFIG.viewWidth / 2, 220, {
      align: 'center',
      font: FONT_TITLE,
      color: '#ff7a6a',
    });
    text(ctx, game.loseReason === 'adrift'
      ? 'Out of fuel, out of luck — the rescue tug found an empty chair.'
      : 'The Lumen broke apart. The sector keeps its secrets.', CONFIG.viewWidth / 2, 268, {
      align: 'center',
      color: '#dfe9f2',
    });
  }
  const stats = [
    `CREDITS EARNED   ${fmtCredits(game.credits)} cr`,
    `PLANETS SURVEYED ${game.surveyedCount} / 6`,
    `CARGO SOLD VALUE ${fmtCredits(game.totalSold)} cr`,
    `MISSION TIME     ${fmtClock(game.clock)}`,
  ];
  if (game.screen === 'won') stats.push(`RANK  ${game.rank}`);
  stats.forEach((s, i) => {
    text(ctx, s, CONFIG.viewWidth / 2, 330 + i * 30, { align: 'center', font: FONT_BIG, color: '#ffe9a8' });
  });
  const pulse = 0.6 + 0.4 * Math.sin(game.time * 3);
  ctx.globalAlpha = pulse;
  text(ctx, '— PRESS ENTER OR CLICK TO FLY AGAIN —', CONFIG.viewWidth / 2, 520, {
    align: 'center',
    font: FONT_BIG,
    color: '#7dff9a',
  });
  ctx.globalAlpha = 1;
}

// --- main entry ------------------------------------------------------------

export function render(ctx, game) {
  const cam = game.camera;
  drawBackground(ctx, cam, game.world, game.time);
  drawStar(ctx, cam, game.world, game.time);
  drawAsteroids(ctx, cam, game.world, game.time);
  for (const p of game.world.planets) drawPlanet(ctx, cam, p, game.time, game.scan && game.scan.planet === p);
  drawStation(ctx, cam, game.world, game.time, game.screen === 'playing' || game.screen === 'paused');
  drawShip(ctx, cam, game.ship, game.time);
  drawScanRing(ctx, cam, game.scan);
  drawToast(ctx, game.toast, game.time);
  drawHud(ctx, game);
  drawHints(ctx, game);
  if (game.screen === 'title') drawTitle(ctx, game);
  else if (game.screen === 'paused') drawPaused(ctx);
  else if (game.screen === 'won' || game.screen === 'lost') drawEnd(ctx, game);
}
