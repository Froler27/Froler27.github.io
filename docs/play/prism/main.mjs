import { createGame } from './model.mjs';
import { createView } from './view.mjs';

const KEY_ACTIONS = {
  KeyW: 'forward', KeyS: 'back', KeyA: 'left', KeyD: 'right',
  ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight',
  Space: 'shoot', KeyP: 'pause', Escape: 'pause',
};

function mountGame(root) {
  const canvas = root.querySelector('#prism-view');
  const render = createView(canvas, root);
  if (!render) {
    root.querySelector('#prism-status').textContent = '此浏览器无法开启 Canvas。';
    return;
  }

  const game = createGame();
  const heldKeys = new Set();
  const touches = new Map();
  let frame;
  let phase = 'ready';
  let previousTime;
  let mouseTurn = 0;
  let mouseLocked = false;
  const focusBoard = () => canvas.focus({ preventScroll: true });

  function refresh() {
    const state = game.snapshot();
    phase = state.phase;
    render(state);
    if (phase === 'won') unlockMouse();
  }

  function unlockMouse() {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function clearInput() {
    heldKeys.clear();
    touches.clear();
    mouseTurn = 0;
  }

  function isHeld(action) {
    return [...heldKeys].some(key => KEY_ACTIONS[key] === action)
      || [...touches.values()].includes(action);
  }

  function update(now) {
    if (phase !== 'playing') return;
    const seconds = previousTime === undefined ? 0 : Math.min(0.05, (now - previousTime) / 1000);
    previousTime = now;
    const forward = Number(isHeld('forward')) - Number(isHeld('back'));
    const strafe = Number(isHeld('right')) - Number(isHeld('left'));
    const turn = Number(isHeld('turnRight')) - Number(isHeld('turnLeft'));
    game.update(seconds, forward, strafe, mouseTurn + turn * seconds * 2.1);
    mouseTurn = 0;
    refresh();
    if (phase === 'playing') frame = requestAnimationFrame(update);
  }

  function startLoop() {
    cancelAnimationFrame(frame);
    previousTime = undefined;
    refresh();
    focusBoard();
    frame = requestAnimationFrame(update);
  }

  function pauseGame() {
    if (phase !== 'playing') return;
    game.pause();
    cancelAnimationFrame(frame);
    clearInput();
    refresh();
    unlockMouse();
  }

  function togglePause() {
    if (phase === 'playing') pauseGame();
    else if (phase === 'paused') {
      game.resume();
      startLoop();
    }
  }

  function shoot() {
    if (phase !== 'playing') return;
    // Apply pending mouse input before testing the aim.
    game.update(0, 0, 0, mouseTurn);
    mouseTurn = 0;
    game.shoot();
    refresh();
  }

  root.querySelector('#prism-start').addEventListener('click', () => {
    clearInput();
    game.start();
    startLoop();
  });
  root.querySelector('#prism-pause').addEventListener('click', togglePause);
  root.querySelector('#prism-mouse').addEventListener('click', async () => {
    focusBoard();
    try {
      await canvas.requestPointerLock();
    } catch {
      root.querySelector('#prism-status').textContent = '鼠标锁定失败，可用左右方向键转向。';
    }
  });

  canvas.addEventListener('keydown', event => {
    const action = KEY_ACTIONS[event.code];
    if (!action || !['playing', 'paused'].includes(phase)) return;
    event.preventDefault();
    if (action === 'pause') {
      if (!event.repeat && (event.code !== 'Escape' || phase === 'playing')) togglePause();
    } else if (phase === 'playing') {
      if (action === 'shoot') {
        if (!event.repeat) shoot();
      } else {
        heldKeys.add(event.code);
      }
    }
  });
  document.addEventListener('keyup', event => heldKeys.delete(event.code));
  canvas.addEventListener('blur', clearInput);
  canvas.addEventListener('click', shoot);
  document.addEventListener('mousemove', event => {
    if (document.pointerLockElement === canvas) mouseTurn += event.movementX * 0.0025;
  });
  document.addEventListener('pointerlockchange', () => {
    const wasLocked = mouseLocked;
    mouseLocked = document.pointerLockElement === canvas;
    if (wasLocked && !mouseLocked) pauseGame();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseGame();
  });

  for (const button of root.querySelectorAll('[data-prism-action]')) {
    const action = button.dataset.prismAction;
    if (action === 'shoot') {
      button.addEventListener('click', shoot);
      continue;
    }
    button.addEventListener('pointerdown', event => {
      if (phase !== 'playing' || event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      touches.set(event.pointerId, action);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(event, pointer => touches.delete(pointer.pointerId));
    }
  }

  refresh();
}

const root = document.querySelector('#prism-game');
if (root) mountGame(root);
