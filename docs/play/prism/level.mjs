// Floor cells are dots. Each digit is a wall material.
export const MAP = [
  '111111111111',
  '1..........1',
  '1..22..3...1',
  '1..2...3...1',
  '1......3...1',
  '1.222......1',
  '1.....333..1',
  '1..2.......1',
  '1..2..333..1',
  '1..........1',
  '111111111111',
];

export const START = { x: 1.5, y: 1.5, angle: 0 };
export const TARGETS = [
  [5.5, 1.5], [9.5, 2.5], [5.5, 3.5], [8.5, 5.5],
  [2.5, 6.5], [5.5, 8.5], [10.5, 9.5],
];
export const TARGET_RADIUS = 0.22;

export function wallAt(column, row) {
  const cell = MAP[row]?.[column];
  return cell === '.' ? 0 : Number(cell ?? 1);
}
