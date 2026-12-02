import { BEACONS, CAMP, isWalkable, regionAt } from './world.mjs';

import { createCombat } from './combat.mjs';

const PLAYER_RADIUS = 0.24;
const WALK_SPEED = 5.5;
const SPRINT_SPEED = 8.8;
const JUMP_SPEED = 5.2;
const GRAVITY = 16;
const INTERACTION_RADIUS = 1.75;
const LANDMARKS = [CAMP, ...BEACONS];

function canStand(x, y) {
  return [-PLAYER_RADIUS, PLAYER_RADIUS].every(dx =>
    [-PLAYER_RADIUS, PLAYER_RADIUS].every(dy => isWalkable(x + dx, y + dy))
  );
}

export function createGame(saved = {}) {
  const position = saved.player;
  const player = canStand(position?.x, position?.y)
    ? { x: position.x, y: position.y } : { x: CAMP.x, y: CAMP.y };
  const lit = new Set(BEACONS.filter(beacon => Array.isArray(saved.lit) && saved.lit.includes(beacon.id))
    .map(beacon => beacon.id));
  const combat = createCombat(player, canStand, saved);
  let jumpHeight = 0;
  let verticalSpeed = 0;
  let completed = saved.completed === true && lit.size === BEACONS.length;
  let message = completed ? '航路已经恢复。你仍然可以自由探索。' : '营地留言：岛上的三座灯塔熄灭了。你可以按任意顺序点亮它们。';

  function nearbyLandmark() {
    return LANDMARKS.find(({ x, y }) => Math.hypot(player.x - x, player.y - y) <= INTERACTION_RADIUS);
  }

  return {
    attack: combat.attack,
    evade: combat.evade,
    jump() {
      if (jumpHeight === 0 && verticalSpeed === 0) verticalSpeed = JUMP_SPEED;
    },
    move(dx, dy, seconds, sprint = false) {
      const delta = Math.min(0.05, Math.max(0, seconds));
      if (jumpHeight > 0 || verticalSpeed > 0) {
        jumpHeight += verticalSpeed * delta - 0.5 * GRAVITY * delta ** 2;
        verticalSpeed -= GRAVITY * delta;
        if (jumpHeight <= 0 && verticalSpeed < 0) jumpHeight = verticalSpeed = 0;
      }
      const speed = combat.dodging ? 0 : sprint ? SPRINT_SPEED : WALK_SPEED;
      const distance = speed * delta / Math.max(1, Math.hypot(dx, dy));
      const x = player.x + dx * distance;
      const y = player.y + dy * distance;
      if (canStand(x, player.y)) player.x = x;
      if (canStand(player.x, y)) player.y = y;
      if (combat.tick(delta)) jumpHeight = verticalSpeed = 0;
    },
    interact() {
      const nearby = nearbyLandmark();
      if (!nearby) return false;
      if (nearby.id === CAMP.id) {
        combat.heal();
        completed = lit.size === BEACONS.length;
        message = completed ? '三座灯塔连成航路。潮汐岛的夜航恢复了，你可以继续探索。'
          : '营地留言：参考小地图上的菱形标记，选择你想先去的灯塔。';
      } else {
        lit.add(nearby.id);
        message = nearby.journal;
        if (lit.size === BEACONS.length && !completed) message += ' 三座灯塔都亮了，回南湾营地交回航图。';
      }
      return true;
    },
    snapshot() {
      const nearby = nearbyLandmark();
      return {
        combat: combat.snapshot(), player: { ...player }, jumpHeight, lit: [...lit], completed, message,
        region: regionAt(player), nearby: nearby ? { id: nearby.id, name: nearby.name } : null,
      };
    },
  };
}
