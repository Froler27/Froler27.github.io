export const WORLD_WIDTH = 64;
export const WORLD_HEIGHT = 44;

export const CAMP = {
  id: 'camp', name: '南湾营地', x: 32.5, y: 31.5,
};

export const BEACONS = [
  { id: 'coast', name: '西岸灯塔', x: 11.5, y: 24.5, region: '西岸',
    journal: '西岸灯塔亮了。岩礁之间那条狭窄水道重新有了航标。' },
  { id: 'forest', name: '松林灯塔', x: 33.5, y: 10.5, region: '北部松林',
    journal: '松林灯塔亮了。树冠上方的光点能引导船只避开北岬。' },
  { id: 'ruins', name: '遗迹灯塔', x: 51.5, y: 24.5, region: '东部遗迹',
    journal: '遗迹灯塔亮了。旧航图上缺失的最后一段海岸重新出现。' },
];

export function tileAt(column, row) {
  if (column < 0 || column >= WORLD_WIDTH || row < 0 || row >= WORLD_HEIGHT) return 'sea';
  const x = column + 0.5;
  const y = row + 0.5;
  const shore = Math.hypot((x - 32) / 28, (y - 22) / 19)
    + 0.065 * Math.sin(x * 0.52) * Math.cos(y * 0.4);
  if (shore > 1) return 'sea';
  if (shore > 0.89) return 'sand';

  const lake = Math.hypot((x - 31) / 6.7, (y - 21) / 6.2);
  if (lake < 1 && Math.abs(y - 21.5) < 0.6) return 'bridge';
  if (lake < 1) return 'lake';
  if (lake < 1.18) return 'sand';
  if (x > 44 && y > 15 && y < 31) {
    if ((column === 47 || column === 55) && row > 17 && row < 28 && row !== 23) return 'wall';
    if ((row === 18 || row === 28) && column > 47 && column < 55 && column !== 51) return 'wall';
    return 'ruins';
  }
  if (y < 17) return 'forest';
  return 'grass';
}

export function isWalkable(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return !['sea', 'lake', 'wall'].includes(tileAt(Math.floor(x), Math.floor(y)));
}

export function regionAt({ x, y }) {
  if (y < 17) return '北部松林';
  if (x > 44) return '东部遗迹';
  if (x < 19) return '西岸';
  if (y < 27) return '镜湖';
  return '南湾';
}

// The map's y coordinate is the scene's z axis. Elevation is independent of both.
function cornerHeight(x, y) {
  const adjacent = [tileAt(x,y),tileAt(x-1,y),tileAt(x,y-1),tileAt(x-1,y-1)];
  if (adjacent.includes('sea') || (adjacent.includes('lake') && !adjacent.includes('bridge'))) return -.04;
  const shore = Math.hypot((x - 32) / 28, (y - 22) / 19)
    + 0.065 * Math.sin(x * 0.52) * Math.cos(y * 0.4);
  const lake = Math.hypot((x - 31) / 6.7, (y - 21) / 6.2);
  const inland = Math.min(1, Math.max(0, (1 - shore) * 5), Math.max(0, (lake - 1) * 3));
  const hill = (cx, cy, width, height) => height * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / width ** 2);
  return 0.16 + inland * (0.3 + hill(32, 9, 8, 3.8) + hill(51, 23, 7, 2.6)
    + hill(16, 23, 7, 1.7) + 0.15 * Math.sin(x * 0.65) * Math.cos(y * 0.5));
}

// Interpolate along the same diagonal as the terrain triangles.
const heights = Array.from({ length: WORLD_HEIGHT + 1 }, (_, y) =>
  Array.from({ length: WORLD_WIDTH + 1 }, (_, x) => cornerHeight(x, y)));

export function elevationAt(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  if (i < 0 || i >= WORLD_WIDTH || j < 0 || j >= WORLD_HEIGHT) return -.04;
  const u = x-i, v = y-j;
  const middle = u > v ? heights[j][i+1] : heights[j+1][i];
  return heights[j][i]*(1-Math.max(u,v)) + middle*Math.abs(u-v) + heights[j+1][i+1]*Math.min(u,v);
}
