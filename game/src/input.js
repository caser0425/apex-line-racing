// Keyboard state for the player car. Arrows or WASD drive, Space is the
// handbrake, R restarts, P pauses, M mutes. Also exposes one-shot key presses
// (for starting the race from the title screen) and a click target.

const held = new Set();
const pressed = new Set();

export function initInput(target) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!held.has(e.code)) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  if (target) target.addEventListener('pointerdown', () => pressed.add('Pointer'));
}

export function endFrameInput() {
  pressed.clear();
}

function any(codes) {
  return codes.some((c) => held.has(c));
}

function tapped(codes) {
  return codes.some((c) => pressed.has(c));
}

export function readControls() {
  return {
    throttle: any(['ArrowUp', 'KeyW']),
    brake: any(['ArrowDown', 'KeyS']),
    left: any(['ArrowLeft', 'KeyA']),
    right: any(['ArrowRight', 'KeyD']),
    handbrake: any(['Space']),
    startTap: tapped(['Enter', 'Space', 'Pointer']),
    restartTap: tapped(['KeyR']),
    pauseTap: tapped(['KeyP', 'Escape']),
    muteTap: tapped(['KeyM']),
  };
}
