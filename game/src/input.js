// Keyboard and mouse state. The game reads the `keys` set each frame; nothing
// here touches game state, so input can be swapped or replayed freely.

const keys = new Set();
const pressed = new Set(); // keys that went down since the last frame

const TRACKED = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'ShiftLeft', 'ShiftRight',
  'Enter', 'KeyP', 'KeyM',
]);

export const mouse = { x: 0.5, down: false };

export function initInput(canvas) {
  window.addEventListener('keydown', (event) => {
    if (TRACKED.has(event.code)) event.preventDefault();
    if (!keys.has(event.code)) pressed.add(event.code);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => keys.clear());
  if (canvas) {
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = (event.clientX - rect.left) / Math.max(1, rect.width);
    });
    canvas.addEventListener('mousedown', () => { mouse.down = true; });
    window.addEventListener('mouseup', () => { mouse.down = false; });
  }
}

export const held = (...codes) => codes.some((code) => keys.has(code));
export const justPressed = (...codes) => codes.some((code) => pressed.has(code));
export const clearPressed = () => pressed.clear();

export const steerInput = () => {
  let steer = 0;
  if (held('ArrowLeft', 'KeyA')) steer -= 1;
  if (held('ArrowRight', 'KeyD')) steer += 1;
  return steer;
};
export const throttleInput = () => held('ArrowUp', 'KeyW');
export const brakeInput = () => held('ArrowDown', 'KeyS');
export const boostInput = () => held('ShiftLeft', 'ShiftRight');
export const driftInput = () => held('Space');
