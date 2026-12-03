// Square matrices keep each piece's pivot fixed while it rotates.
export const SHAPES = {
  I: [[0,0,0,0], [1,1,1,1], [0,0,0,0], [0,0,0,0]],
  O: [[1,1], [1,1]],
  T: [[0,1,0], [1,1,1], [0,0,0]],
  L: [[0,0,1], [1,1,1], [0,0,0]],
  J: [[1,0,0], [1,1,1], [0,0,0]],
  S: [[0,1,1], [1,1,0], [0,0,0]],
  Z: [[1,1,0], [0,1,1], [0,0,0]],
};

export function createPieceBag(random = Math.random) {
  let pieces = [];
  return function nextType() {
    if (pieces.length === 0) {
      pieces = Object.keys(SHAPES);
      for (let index = pieces.length - 1; index > 0; index--) {
        const swap = Math.floor(random() * (index + 1));
        [pieces[index], pieces[swap]] = [pieces[swap], pieces[index]];
      }
    }
    return pieces.pop();
  };
}

export function rotateClockwise(shape) {
  return shape.map((row, y) => row.map((_, x) => shape[shape.length - 1 - x][y]));
}

export function occupiedCells(piece) {
  return piece.shape.flatMap((row, y) => row.flatMap((filled, x) =>
    filled ? [{ x: piece.x + x, y: piece.y + y }] : []
  ));
}
