// Shared by collision, the chart and the rising stones.
export const seal = { x: 33.5, y: 12 };
export const revealSeconds = 5.5;
export const stones = Array.from({ length: 14 }, (_, i) => ({
  x: 31.6 + i * 0.45,
  y: 14.85 + i * 0.5,
}));
export const stoneRadius = 0.83;
export function onStones(x, y) {
  return stones.some((p) => Math.hypot(x - p.x, y - p.y) < stoneRadius);
}
