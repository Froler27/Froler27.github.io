import { START, TARGETS, TARGET_RADIUS, wallAt } from './level.mjs';
import { cameraAxes, castWall } from './raycast.mjs';

const PLAYER_RADIUS = 0.18;
const MOVE_SPEED = 2.7;

function canOccupy(x, y) {
  for (const dx of [-PLAYER_RADIUS, PLAYER_RADIUS]) {
    for (const dy of [-PLAYER_RADIUS, PLAYER_RADIUS]) {
      if (wallAt(Math.floor(x + dx), Math.floor(y + dy))) return false;
    }
  }
  return true;
}

export function createGame() {
  let player, targets, elapsed, shots, flash, phase;
  function reset(nextPhase) {
    player = { ...START };
    targets = TARGETS.map(([x, y]) => ({ x, y, active: true }));
    elapsed = shots = flash = 0;
    phase = nextPhase;
  }
  reset('ready');
  return {
    start: () => reset('playing'),
    pause() {
      if (phase === 'playing') phase = 'paused';
    },
    resume() {
      if (phase === 'paused') phase = 'playing';
    },
    update(seconds, forwardInput, strafeInput, turn) {
      if (phase !== 'playing') return;
      elapsed += seconds;
      flash = Math.max(0, flash - seconds);
      player.angle = (player.angle + turn) % (2 * Math.PI);
      const { forward, right } = cameraAxes(player.angle);
      const step = MOVE_SPEED * seconds / Math.max(1, Math.hypot(forwardInput, strafeInput));
      const nextX = player.x + (forward.x * forwardInput + right.x * strafeInput) * step;
      const nextY = player.y + (forward.y * forwardInput + right.y * strafeInput) * step;
      if (canOccupy(nextX, player.y)) player.x = nextX;
      if (canOccupy(player.x, nextY)) player.y = nextY;
    },
    shoot() {
      if (phase !== 'playing' || flash > 0) return;
      shots++;
      flash = 0.13;
      const { forward, right } = cameraAxes(player.angle);
      let closest = castWall(player, forward).distance;
      let hit;
      for (const target of targets) {
        if (!target.active) continue;
        const dx = target.x - player.x;
        const dy = target.y - player.y;
        const depth = dx * forward.x + dy * forward.y;
        const sideways = dx * right.x + dy * right.y;
        if (depth <= 0 || Math.abs(sideways) > TARGET_RADIUS) continue;
        const contact = Math.max(0, depth - Math.sqrt(TARGET_RADIUS ** 2 - sideways ** 2));
        if (contact < closest) {
          closest = contact;
          hit = target;
        }
      }
      if (!hit) return;
      hit.active = false;
      if (targets.every(target => !target.active)) phase = 'won';
    },
    snapshot() {
      return { player: { ...player }, targets: targets.map(target => ({ ...target })), elapsed, shots, flash, phase };
    },
  };
}
