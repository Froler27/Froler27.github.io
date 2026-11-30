import { createGame } from './model.mjs';
import { createView } from './view.mjs';
import { createScene } from './scene.mjs';
import { loadProgress, saveProgress } from './storage.mjs';

const KEY_DIRECTIONS = {
  KeyW: 'north', ArrowUp: 'north',
  KeyS: 'south', ArrowDown: 'south',
  KeyA: 'west', ArrowLeft: 'west',
  KeyD: 'east', ArrowRight: 'east',
};

function mount(root) {
  let canvas = root.querySelector('#island-view');
  let scene;
  // A failed WebGL context must not block the existing 2D canvas.
  const webglCanvas = canvas.cloneNode(true);
  try {
    scene = createScene(webglCanvas);
    canvas.replaceWith(webglCanvas);
    canvas = webglCanvas;
  } catch {
    root.querySelector('#island-mode').textContent = '当前使用俯视地图模式';
  }
  const render = createView(root, scene);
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
  const orbit = { yaw: 0, pitch: 0.38, facing: 0 };
  let drag;

  function refresh() {
    state = game.snapshot();
    render(state, orbit);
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
      const yaw = scene ? orbit.yaw : 0;
      const worldX = dx * Math.cos(yaw) + dy * Math.sin(yaw);
      const worldY = dy * Math.cos(yaw) - dx * Math.sin(yaw);
      orbit.facing = Math.atan2(-worldX, -worldY);
      game.move(worldX, worldY, seconds);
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
    if (scene && ['KeyQ', 'KeyR'].includes(event.code)) {
      event.preventDefault();
      orbit.yaw += event.code === 'KeyQ' ? -0.17 : 0.17;
      refresh();
    } else if (event.code === 'KeyE') {
      event.preventDefault();
      if (!event.repeat) interact();
    } else if (KEY_DIRECTIONS[event.code]) {
      event.preventDefault();
      heldKeys.add(event.code);
      scheduleMovement();
    }
  });
  if (scene) {
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      orbit.yaw -= (event.clientX - drag.x) * 0.009;
      orbit.pitch = Math.max(0.16, Math.min(1.05, orbit.pitch + (event.clientY - drag.y) * 0.008));
      drag.x = event.clientX;
      drag.y = event.clientY;
      refresh();
    });
    canvas.addEventListener('lostpointercapture', event => {
      if (drag?.id === event.pointerId) drag = undefined;
    });
    const resize = new ResizeObserver(refresh);
    resize.observe(canvas);
  }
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
