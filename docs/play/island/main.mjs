import { createGame } from './model.mjs';
import { createView } from './view.mjs';
import { loadProgress, saveProgress } from './storage.mjs';

const KEY_DIRECTIONS = {
  KeyW: 'north', ArrowUp: 'north',
  KeyS: 'south', ArrowDown: 'south',
  KeyA: 'west', ArrowLeft: 'west',
  KeyD: 'east', ArrowRight: 'east',
};

function mount(root) {
  const canvas = root.querySelector('#island-view');
  const render = createView(root);
  if (!render) {
    root.querySelector('#island-message').textContent = '当前浏览器无法开启 Canvas。';
    return;
  }
  const game = createGame(loadProgress());
  const heldKeys = new Set();
  const touches = new Map();
  let frame;
  let previousTime;
  let state = game.snapshot();

  function refresh() {
    state = game.snapshot();
    render(state);
  }

  function moving(direction) {
    return [...heldKeys].some(key => KEY_DIRECTIONS[key] === direction)
      || [...touches.values()].includes(direction);
  }

  function update(now) {
    frame = undefined;
    const seconds = previousTime === undefined ? 0 : (now - previousTime) / 1000;
    previousTime = now;
    const dx = Number(moving('east')) - Number(moving('west'));
    const dy = Number(moving('south')) - Number(moving('north'));
    if (dx || dy) {
      game.move(dx, dy, seconds);
      refresh();
    }
    scheduleMovement();
  }

  function scheduleMovement() {
    if (!heldKeys.size && !touches.size) {
      previousTime = undefined;
      return;
    }
    frame ??= requestAnimationFrame(update);
  }

  function stopMovement() {
    heldKeys.clear();
    touches.clear();
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = previousTime = undefined;
  }

  function interact() {
    if (!game.interact()) return;
    refresh();
    saveProgress(state);
  }

  canvas.addEventListener('keydown', event => {
    if (event.code === 'KeyE') {
      event.preventDefault();
      if (!event.repeat) interact();
    } else if (KEY_DIRECTIONS[event.code]) {
      event.preventDefault();
      heldKeys.add(event.code);
      scheduleMovement();
    }
  });
  document.addEventListener('keyup', event => heldKeys.delete(event.code));
  canvas.addEventListener('blur', () => heldKeys.clear());
  const action = root.querySelector('#island-interact');
  action.addEventListener('click', () => {
    interact();
    canvas.focus({ preventScroll: true });
  });

  for (const button of root.querySelectorAll('[data-island-direction]')) {
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      touches.set(event.pointerId, button.dataset.islandDirection);
      scheduleMovement();
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(event, pointer => touches.delete(pointer.pointerId));
    }
  }

  function saveAndStop() {
    stopMovement();
    saveProgress(state);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveAndStop();
  });
  window.addEventListener('pagehide', saveAndStop);
  refresh();
}

const root = document.querySelector('#island-game');
if (root) mount(root);
