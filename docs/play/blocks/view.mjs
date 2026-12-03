import { BOARD_WIDTH, BOARD_HEIGHT } from './model.mjs';
import { SHAPES, occupiedCells } from './pieces.mjs';

const COLORS = {
  I: '#7bd8fa', O: '#f4c869', T: '#bfa9ff', L: '#ff9f80',
  J: '#7fafff', S: '#72dfbe', Z: '#f893bf',
};
const STATUS = { ready: '准备开始', playing: '进行中', paused: '已暂停', over: '游戏结束' };

function drawCell(context, x, y, size, color, ghost = false) {
  if (y < 0) return;
  const left = x * size + 1;
  const top = y * size + 1;
  context.strokeStyle = color;
  context.fillStyle = color;
  if (ghost) {
    context.strokeRect(left + 1, top + 1, size - 4, size - 4);
  } else {
    context.fillRect(left, top, size - 2, size - 2);
    context.fillStyle = '#ffffff44';
    context.fillRect(left + 2, top + 2, size - 6, 2);
  }
}

export function createView(root) {
  const find = name => root.querySelector('#blocks-' + name);
  const canvas = find('board');
  const board = canvas.getContext('2d');
  const preview = find('preview').getContext('2d');
  if (!board || !preview) return null;

  const cellSize = canvas.width / BOARD_WIDTH;
  const stats = ['score', 'lines', 'level', 'combo'].map(key => [key, find(key)]);
  const status = find('status');
  const start = find('start');
  const pause = find('pause');
  const controls = [...root.querySelectorAll('[data-move]')];
  let lastPhase;

  function drawBoard(state) {
    board.fillStyle = '#111b2d';
    board.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < BOARD_HEIGHT; y++) {
      for (let x = 0; x < BOARD_WIDTH; x++) {
        const type = state.board[y][x];
        drawCell(board, x, y, cellSize, type ? COLORS[type] : '#19263c');
      }
    }
    if (!state.active) return;
    const color = COLORS[state.active.type];
    for (const { x, y } of state.landing) drawCell(board, x, y, cellSize, color, true);
    for (const { x, y } of state.active.cells) drawCell(board, x, y, cellSize, color);
  }

  function drawPreview(type) {
    preview.fillStyle = '#111b2d';
    preview.fillRect(0, 0, preview.canvas.width, preview.canvas.height);
    const cells = occupiedCells({ shape: SHAPES[type], x: 0, y: 0 });
    const minX = Math.min(...cells.map(cell => cell.x));
    const minY = Math.min(...cells.map(cell => cell.y));
    const width = Math.max(...cells.map(cell => cell.x)) - minX + 1;
    const height = Math.max(...cells.map(cell => cell.y)) - minY + 1;
    const size = 18;
    for (const { x, y } of cells) {
      const insetX = (preview.canvas.width / size - width) / 2;
      const insetY = (preview.canvas.height / size - height) / 2;
      drawCell(preview, x - minX + insetX, y - minY + insetY, size, COLORS[type]);
    }
  }

  return {
    focusBoard: () => canvas.focus({ preventScroll: true }),
    render(state) {
      drawBoard(state);
      drawPreview(state.next);
      for (const [key, node] of stats) node.textContent = state[key];
      if (state.phase !== lastPhase) {
        status.textContent = STATUS[state.phase];
        start.disabled = false;
        start.textContent = state.phase === 'ready' ? '开始游戏' : '重新开始';
        pause.disabled = !['playing', 'paused'].includes(state.phase);
        pause.textContent = state.phase === 'paused' ? '继续' : '暂停';
        for (const control of controls) control.disabled = state.phase !== 'playing';
        lastPhase = state.phase;
      }
    },
  };
}
