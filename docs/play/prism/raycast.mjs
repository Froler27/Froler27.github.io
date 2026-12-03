import { wallAt } from './level.mjs';

// Visit grid boundaries in ray order. Distance is the parameter t in origin + direction * t.
export function castWall(origin, direction) {
  let column = Math.floor(origin.x);
  let row = Math.floor(origin.y);
  const stepX = Math.sign(direction.x);
  const stepY = Math.sign(direction.y);
  const deltaX = direction.x ? Math.abs(1 / direction.x) : Infinity;
  const deltaY = direction.y ? Math.abs(1 / direction.y) : Infinity;
  let nextX = direction.x ? (stepX > 0 ? column + 1 - origin.x : origin.x - column) * deltaX : Infinity;
  let nextY = direction.y ? (stepY > 0 ? row + 1 - origin.y : origin.y - row) * deltaY : Infinity;
  while (true) {
    const acrossX = nextX <= nextY;
    const distance = acrossX ? nextX : nextY;
    if (acrossX) {
      column += stepX;
      nextX += deltaX;
    } else {
      row += stepY;
      nextY += deltaY;
    }
    const material = wallAt(column, row);
    if (material) {
      const alongWall = acrossX ? origin.y + direction.y * distance : origin.x + direction.x * distance;
      return { distance, material, acrossX, stripe: alongWall - Math.floor(alongWall) };
    }
  }
}

export function cameraAxes(angle) {
  const forward = { x: Math.cos(angle), y: Math.sin(angle) };
  return { forward, right: { x: -forward.y, y: forward.x } };
}
