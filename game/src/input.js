// input.js — keyboard and mouse state, plus the nav target.
// One job: turn raw DOM events into the game's control state. The game
// logic never reads `event` objects directly.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseWorldX: 0,
    mouseWorldY: 0,
    clicked: null, // {x, y} world coords of the last click, consumed by main
    navTarget: null, // { kind: 'planet'|'station', ref } or null
    // Edge-triggered actions, set on keydown/click and cleared by main.js
    // after it reads them each frame.
    pressed: new Set(),
  };

  const keyMap = {
    KeyW: 'thrust',
    ArrowUp: 'thrust',
    KeyS: 'brake',
    ArrowDown: 'brake',
    KeyA: 'turnLeft',
    ArrowLeft: 'turnLeft',
    KeyD: 'turnRight',
    ArrowRight: 'turnRight',
    KeyE: 'scan',
    KeyF: 'interact',
    KeyR: 'refuel',
    KeyM: 'mute',
    KeyP: 'pause',
    Enter: 'confirm',
    Space: 'confirm',
    Escape: 'pause',
  };

  window.addEventListener('keydown', (e) => {
    const action = keyMap[e.code];
    if (!action) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) {
      input.keys.add(action);
      input.pressed.add(action);
    }
  });
  window.addEventListener('keyup', (e) => {
    const action = keyMap[e.code];
    if (action) input.keys.delete(action);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * 1280;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * 720;
  });
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * 1280;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * 720;
    // Screen coords: main.js converts them with the live camera, so the
    // click always lands where the player pointed, never a stale position.
    input.clicked = { sx: input.mouseX, sy: input.mouseY };
    input.pressed.add('click');
  });

  return input;
}

// Held controls for this frame: { thrust, brake, turn }.
export function heldControls(input) {
  return {
    thrust: input.keys.has('thrust'),
    brake: input.keys.has('brake'),
    turn: (input.keys.has('turnRight') ? 1 : 0) - (input.keys.has('turnLeft') ? 1 : 0),
  };
}

// Was `action` pressed since the last frame? (main.js clears `pressed`
// at the end of each frame.)
export function wasPressed(input, action) {
  return input.pressed.has(action);
}

export function endFrame(input) {
  input.pressed.clear();
  input.clicked = null;
}
