import { createGame } from './model.mjs';
import { createView } from './view.mjs';

const KEY_ACTIONS = {
  KeyW: 'rotate',
  KeyA: 'left',
  KeyS: 'down',
  KeyD: 'right',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowDown: 'down',
  ArrowUp: 'rotate',
  Space: 'drop',
  KeyP: 'pause',
};

function mountGame(root) {
  const game = createGame();
  const view = createView(root);
  if (!view) {
    root.querySelector('#blocks-status').textContent = '当前浏览器无法开启 Canvas。';
    return;
  }

  let gravityTimer;
  let state = game.snapshot();

  function refresh() {
    state = game.snapshot();
    view.render(state);
  }

  function scheduleGravity() {
    clearTimeout(gravityTimer);
    if (state.phase !== 'playing') return;
    gravityTimer = setTimeout(() => {
      game.act('gravity');
      refresh();
      scheduleGravity();
    }, state.gravityDelay);
  }

  function perform(action) {
    if (action === 'pause') game.togglePause();
    else game.act(action);
    refresh();
    if (['drop', 'down', 'pause'].includes(action) || state.phase !== 'playing') {
      scheduleGravity();
    }
  }

  root.querySelector('#blocks-start').addEventListener('click', () => {
    game.start();
    refresh();
    scheduleGravity();
    view.focusBoard();
  });
  root.querySelector('#blocks-pause').addEventListener('click', () => {
    perform('pause');
    view.focusBoard();
  });

  for (const button of root.querySelectorAll('[data-move]')) {
    button.addEventListener('click', () => perform(button.dataset.move));
  }

  root.addEventListener('keydown', event => {
    const action = KEY_ACTIONS[event.code];
    const isBoard = event.target.id === 'blocks-board';
    if (!isBoard || !action || !['playing', 'paused'].includes(state.phase)) return;
    event.preventDefault();
    if (event.repeat && ['drop', 'rotate', 'pause'].includes(action)) return;
    perform(action);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.phase === 'playing') perform('pause');
  });

  view.render(state);
}

const root = document.querySelector('#blocks-game');
if (root) mountGame(root);
