import { createAudio } from './audio.mjs';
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
  const mode = root.querySelector('#island-mode');
  let scene;
  // A failed WebGL context must not block the existing 2D canvas.
  const webglCanvas = canvas.cloneNode(true);
  try {
    const islandScene = createScene(webglCanvas);
    scene = islandScene.render;
    const style = root.querySelector('#island-style');
    style.disabled = false;
    islandScene.setStyle(style.value);
    style.addEventListener('change', () => { islandScene.setStyle(style.value); refresh(); });
    canvas.replaceWith(webglCanvas);
    canvas = webglCanvas;
  } catch {
    mode.textContent = '当前使用俯视地图模式';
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
  const orbit = { yaw: 0, pitch: 0.035, facing: 0, distance: 4.25 };
  const audio = createAudio(root, orbit);
  let drag;
  let evadePending = false;

  function refresh() {
    const previous = state;
    state = game.snapshot();
    audio.update(state, previous);
    if (!previous.unsealed && state.unsealed) saveProgress(state);
    if (previous.reveal && !state.reveal) {
      orbit.facing = orbit.yaw = Math.atan2(state.player.x-31.6,state.player.y-14.85);
      orbit.pitch = .32;
    }
    render(state, orbit, performance.now() / 1000);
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
    const yaw = scene ? orbit.yaw : 0;
    const worldX = dx * Math.cos(yaw) + dy * Math.sin(yaw);
    const worldY = dy * Math.cos(yaw) - dx * Math.sin(yaw);
    if (dx || dy) orbit.facing = Math.atan2(-worldX, -worldY);
    if (evadePending) {
      game.evade(dx || dy ? orbit.facing : orbit.facing + Math.PI);
      evadePending = false;
    }
    if (heldKeys.has('KeyJ') || heldKeys.has('MouseAttack')) game.attack(orbit.facing);
    game.move(worldX, worldY, seconds, heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight'));
    refresh();
    if (state.combat.swing) orbit.facing = state.combat.heading;
    scheduleMovement();
  }

  const journal = root.querySelector('.island-menu');
  journal.addEventListener('toggle', () => {
    if (journal.open) stopMovement();
    else scheduleMovement();
  });
  canvas.addEventListener('pointerdown', () => { journal.open = false; });

  function scheduleMovement() {
    if (document.hidden || journal.open) {
      previousTime = undefined;
      return;
    }
    audio.pause(false);
    frame ??= requestAnimationFrame(update);
  }

  function stopMovement() {
    audio.pause(true);
    heldKeys.clear();
    touches.clear();
    evadePending = false;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = previousTime = undefined;
  }

  function interact() {
    if (!game.interact()) return;
    refresh();
    saveProgress(state);
  }

  canvas.addEventListener('keydown', event => {
    if (event.code === 'KeyJ') {
      heldKeys.add(event.code);
      game.attack(orbit.facing);
    } else if (event.code === 'KeyK') {
      if (!event.repeat) evadePending = true;
    } else if (scene && ['KeyQ', 'KeyR'].includes(event.code)) {
      event.preventDefault();
      orbit.yaw += event.code === 'KeyQ' ? -0.17 : 0.17;
      refresh();
    } else if (scene && event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) game.jump();
    } else if (event.code === 'KeyF' || event.code === 'KeyE') {
      event.preventDefault();
      if (!event.repeat) interact();
    } else if (KEY_DIRECTIONS[event.code] || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      event.preventDefault();
      heldKeys.add(event.code);
      scheduleMovement();
    }
  });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('mousedown', event => {
    if (event.button === 2) evadePending = true;
    if (event.button === 0 && (!scene || document.pointerLockElement === canvas)) {
      heldKeys.add('MouseAttack');
      game.attack(orbit.facing);
    }
  });
  document.addEventListener('mouseup', event => {
    if (event.button === 0) heldKeys.delete('MouseAttack');
  });
  root.querySelector('#island-attack').onclick = () => {
    game.attack(orbit.facing);
    canvas.focus({ preventScroll: true });
  };
  root.querySelector('#island-dodge').onclick = () => {
    evadePending = true;
    canvas.focus({ preventScroll: true });
  };
  window.addEventListener('blur', stopMovement);
  window.addEventListener('focus', scheduleMovement);
  if (scene) {
    mode.textContent = '点击画面控制镜头';
    let allowPointerLock = typeof canvas.requestPointerLock === 'function';

    function turnCamera(dx, dy) {
      orbit.yaw = (orbit.yaw - dx * 0.004) % (Math.PI * 2);
      orbit.pitch = Math.max(-0.16, Math.min(1.05, orbit.pitch + dy * 0.004));
    }

    function useDragFallback() {
      allowPointerLock = false;
      mode.textContent = '拖动画面转动镜头';
    }

    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag || document.pointerLockElement === canvas) return;
      canvas.focus({ preventScroll: true });
      if (event.pointerType === 'mouse' && allowPointerLock) {
        try {
          canvas.requestPointerLock()?.catch(useDragFallback);
        } catch {
          useDragFallback();
        }
        return;
      }
      canvas.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      turnCamera(event.clientX - drag.x, event.clientY - drag.y);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    canvas.addEventListener('lostpointercapture', event => {
      if (drag?.id === event.pointerId) drag = undefined;
    });
    document.addEventListener('mousemove', event => {
      if (document.pointerLockElement === canvas) turnCamera(event.movementX, event.movementY);
    });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      if (!locked) heldKeys.clear();
      mode.textContent = locked ? 'Esc 释放鼠标' : '点击画面控制镜头';
    });
    document.addEventListener('pointerlockerror', useDragFallback);
    canvas.addEventListener('wheel', event => {
      if (document.pointerLockElement !== canvas) return;
      event.preventDefault();
      orbit.distance = Math.max(3.6, Math.min(9, orbit.distance + Math.sign(event.deltaY) * 0.45));
    }, { passive: false });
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
    else scheduleMovement();
  });
  window.addEventListener('pagehide', saveAndStop);
  window.addEventListener('pageshow', scheduleMovement);
  refresh();
  scheduleMovement();
}

const root = document.querySelector('#island-game');
if (root) mount(root);
