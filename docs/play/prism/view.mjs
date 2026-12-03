import { TARGET_RADIUS } from './level.mjs';
import { cameraAxes, castWall } from './raycast.mjs';

const WALL_COLORS = [null, [53, 75, 105], [73, 91, 143], [53, 113, 123]];
const STATUS = { ready: '准备开始', playing: '寻找发光靶球', paused: '已暂停', won: '全部靶球已命中' };
const HORIZONTAL_FOV = Math.PI / 2.6;

export function createView(canvas, root) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { width, height } = canvas;
  const focal = width / (2 * Math.tan(HORIZONTAL_FOV / 2));
  const horizon = height / 2;
  const wallDepth = new Float64Array(width);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#11172a');
  sky.addColorStop(1, '#20294a');
  const floor = ctx.createLinearGradient(0, horizon, 0, height);
  floor.addColorStop(0, '#172239');
  floor.addColorStop(1, '#0c1220');
  const count = root.querySelector('#prism-count');
  const time = root.querySelector('#prism-time');
  const shots = root.querySelector('#prism-shots');
  const status = root.querySelector('#prism-status');
  const start = root.querySelector('#prism-start');
  const pause = root.querySelector('#prism-pause');
  const mouse = root.querySelector('#prism-mouse');
  const controls = root.querySelectorAll('[data-prism-action]');

  function drawWalls(player, { forward, right }) {
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, horizon);
    ctx.fillStyle = floor;
    ctx.fillRect(0, horizon, width, horizon);
    for (let x = 0; x < width; x++) {
      const cameraX = (x + 0.5 - width / 2) / focal;
      const hit = castWall(player, {
        x: forward.x + right.x * cameraX,
        y: forward.y + right.y * cameraX,
      });
      // This direction has unit forward component, so t is camera-space depth.
      wallDepth[x] = hit.distance;
      const wallHeight = focal / Math.max(hit.distance, 0.02);
      const mortar = hit.stripe < 0.035 || hit.stripe > 0.965 ? 0.70 : 1;
      const light = Math.max(0.25, 1 / (1 + hit.distance * 0.16))
        * (hit.acrossX ? 1 : 0.82) * mortar;
      const [r, g, b] = WALL_COLORS[hit.material].map(channel => Math.round(channel * light));
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.fillRect(x, horizon - wallHeight / 2, 1, wallHeight);
      ctx.fillStyle = 'rgba(148, 233, 255, .17)';
      ctx.fillRect(x, horizon + wallHeight * 0.29, 1, Math.max(1, wallHeight * 0.028));
    }
  }

  function drawTargets(state, { forward, right }) {
    const projected = state.targets.filter(target => target.active).map(target => {
      const x = target.x - state.player.x;
      const y = target.y - state.player.y;
      return { depth: x * forward.x + y * forward.y, sideways: x * right.x + y * right.y };
    }).filter(target => target.depth > 0.06).sort((a, b) => b.depth - a.depth);

    for (const { depth, sideways } of projected) {
      const center = width / 2 + focal * sideways / depth;
      const radius = focal * TARGET_RADIUS / depth;
      const left = Math.max(0, Math.floor(center - radius));
      const rightEdge = Math.min(width, Math.ceil(center + radius));
      if (left >= rightEdge) continue;
      ctx.save();
      ctx.beginPath();
      for (let x = left; x < rightEdge; x++) {
        if (depth < wallDepth[x]) ctx.rect(x, 0, 1, height);
      }
      ctx.clip();
      const glow = ctx.createRadialGradient(center, horizon, 0, center, horizon, radius);
      glow.addColorStop(0, '#f4ffeb');
      glow.addColorStop(0.46, '#b5ffad');
      glow.addColorStop(0.70, '#62deb7');
      glow.addColorStop(1, 'rgba(63, 229, 171, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(center - radius, horizon - radius, radius * 2, radius * 2);
      ctx.restore();
    }
  }

  let lastPhase;
  return function render(state) {
    const axes = cameraAxes(state.player.angle);
    drawWalls(state.player, axes);
    drawTargets(state, axes);
    const cx = width / 2;
    ctx.fillStyle = state.flash > 0 ? '#9affc9' : '#eaf5ff';
    ctx.fillRect(cx - 8, horizon, 5, 1);
    ctx.fillRect(cx + 4, horizon, 5, 1);
    ctx.fillRect(cx, horizon - 8, 1, 5);
    ctx.fillRect(cx, horizon + 4, 1, 5);
    count.textContent = state.targets.filter(target => !target.active).length + ' / ' + state.targets.length;
    shots.textContent = state.shots;
    time.textContent = state.elapsed.toFixed(1) + ' 秒';
    if (state.phase === lastPhase) return;
    status.textContent = STATUS[state.phase];
    start.disabled = false;
    start.textContent = state.phase === 'ready' ? '开始挑战' : '重新开始';
    pause.disabled = !['playing', 'paused'].includes(state.phase);
    pause.textContent = state.phase === 'paused' ? '继续' : '暂停';
    mouse.disabled = state.phase !== 'playing' || !canvas.requestPointerLock;
    for (const control of controls) control.disabled = state.phase !== 'playing';
    lastPhase = state.phase;
  };
}
