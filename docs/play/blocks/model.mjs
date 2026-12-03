import { SHAPES, createPieceBag, occupiedCells, rotateClockwise } from './pieces.mjs';

export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 18;
const LINE_POINTS = [0, 100, 260, 480, 760];
const ROTATION_OFFSETS = [0, -1, 1, -2, 2];

function emptyRow() {
  return Array(BOARD_WIDTH).fill(null);
}

export function createGame(random = Math.random) {
  let board;
  let nextType;
  let upcoming;
  let active;
  let score;
  let lines;
  let combo;
  let phase;

  function reset() {
    board = Array.from({ length: BOARD_HEIGHT }, emptyRow);
    nextType = createPieceBag(random);
    upcoming = nextType();
    active = null;
    score = lines = combo = 0;
    phase = 'ready';
  }

  function fits(piece) {
    return occupiedCells(piece).every(({ x, y }) =>
      x >= 0 && x < BOARD_WIDTH && y < BOARD_HEIGHT && (y < 0 || board[y][x] === null)
    );
  }

  function spawn() {
    const type = upcoming;
    const shape = SHAPES[type];
    active = { type, shape, x: Math.floor((BOARD_WIDTH - shape.length) / 2), y: 0 };
    upcoming = nextType();
    if (!fits(active)) phase = 'over';
  }

  function level() {
    return Math.floor(lines / 8) + 1;
  }

  function lockPiece() {
    const cells = occupiedCells(active);
    if (cells.some(({ y }) => y < 0)) {
      phase = 'over';
      return;
    }
    for (const { x, y } of cells) board[y][x] = active.type;

    const remaining = board.filter(row => row.includes(null));
    const cleared = BOARD_HEIGHT - remaining.length;
    if (cleared > 0) {
      combo++;
      score += LINE_POINTS[cleared] * level() + 40 * (combo - 1);
      lines += cleared;
      board = [...Array.from({ length: cleared }, emptyRow), ...remaining];
    } else {
      combo = 0;
    }
    spawn();
  }

  function move(dx, dy) {
    const candidate = { ...active, x: active.x + dx, y: active.y + dy };
    if (!fits(candidate)) return false;
    active = candidate;
    return true;
  }

  function rotate() {
    const shape = rotateClockwise(active.shape);
    for (const dx of ROTATION_OFFSETS) {
      const candidate = { ...active, shape, x: active.x + dx };
      if (fits(candidate)) {
        active = candidate;
        return;
      }
    }
  }

  function landingPiece() {
    let landing = active;
    while (fits({ ...landing, y: landing.y + 1 })) {
      landing = { ...landing, y: landing.y + 1 };
    }
    return landing;
  }

  reset();
  return {
    start() {
      reset();
      phase = 'playing';
      spawn();
    },
    togglePause() {
      if (phase === 'playing') phase = 'paused';
      else if (phase === 'paused') phase = 'playing';
    },
    act(action) {
      if (phase !== 'playing') return;
      switch (action) {
        case 'left': move(-1, 0); break;
        case 'right': move(1, 0); break;
        case 'rotate': rotate(); break;
        case 'down':
        case 'gravity':
          if (move(0, 1)) {
            if (action === 'down') score++;
          } else {
            lockPiece();
          }
          break;
        case 'drop': {
          const landing = landingPiece();
          score += (landing.y - active.y) * 2;
          active = landing;
          lockPiece();
          break;
        }
      }
    },
    snapshot() {
      const visible = active && phase !== 'over';
      return {
        board: board.map(row => [...row]),
        active: visible ? { type: active.type, cells: occupiedCells(active) } : null,
        landing: visible ? occupiedCells(landingPiece()) : [],
        next: upcoming,
        phase, score, lines, combo,
        level: level(),
        gravityDelay: Math.max(100, 780 - (level() - 1) * 65),
      };
    },
  };
}
