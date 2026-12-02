import { CAMP, isWalkable } from './world.mjs';

const wisp = { name: '潮灵', hp: 3, speed: 2.4, radius: 1.35, damage: 15, windup: 0.72 };
const guard = { name: '岩卫', hp: 5, speed: 1.6, radius: 1.95, damage: 25, windup: 1 };
export const encounters = [
  [wisp, 29, 28.8],
  [wisp, 18, 26],
  [guard, 13, 22],
  [wisp, 26, 13],
  [guard, 34, 13],
  [wisp, 40, 19],
  [wisp, 45, 24],
  [guard, 51, 22],
].map(([type, x, y]) => ({ ...type, x, y }));

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function clearPath(a, b) {
  const steps = Math.ceil(distance(a, b) * 12);
  for (let i = 1; i < steps; i++) {
    if (!isWalkable(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps)) return false;
  }
  return true;
}

export function createCombat(player, canStand, saved) {
  const enemies = encounters.map((home) => ({
    home,
    x: home.x,
    y: home.y,
    hp: home.hp,
    phase: 'idle',
    timer: 0,
    flash: 0,
  }));
  let health = Number.isInteger(saved.health) && saved.health > 0 && saved.health <= 100 ? saved.health : 100;
  let swing = 0,
    dodge = 0,
    cooldown = 0,
    hurt = 0,
    heading = 0;
  let notice = '',
    noticeTime = 0;

  function announce(text) {
    notice = text;
    noticeTime = 2;
  }

  function step(actor, dx, dy) {
    if (canStand(actor.x + dx, actor.y)) actor.x += dx;
    if (canStand(actor.x, actor.y + dy)) actor.y += dy;
  }

  function targets() {
    return enemies.filter((e) => e.hp && distance(player, e) <= 1.8 && clearPath(player, e));
  }

  function updateEnemy(e, dt, safe) {
    e.timer -= dt;
    e.flash = Math.max(0, e.flash - dt);
    if (!e.hp) {
      if (e.timer <= 0 && distance(player, e.home) > 5) {
        Object.assign(e, { x: e.home.x, y: e.home.y, hp: e.home.hp, phase: 'idle' });
      }
      return;
    }
    const range = distance(player, e);
    if (e.phase === 'charge') {
      if (e.timer > 0) return;
      if (!safe && !dodge && !hurt && range <= e.home.radius && clearPath(player, e)) {
        health -= e.home.damage;
        hurt = 0.55;
        announce(e.home.name + '命中  −' + e.home.damage);
      }
      e.phase = 'recover';
      e.timer = 0.95;
      return;
    }
    if (e.phase === 'recover' && e.timer > 0) return;
    const chase = !safe && range < 5 && distance(player, e.home) < 7 && clearPath(player, e);
    if (chase && range < e.home.radius * 0.82) {
      e.phase = 'charge';
      e.timer = e.home.windup;
      return;
    }
    e.phase = chase ? 'chase' : 'idle';
    const goal = chase ? player : e.home;
    const gap = distance(goal, e);
    if (gap < 0.02) return;
    const fraction = Math.min(1, (dt * e.home.speed) / gap);
    step(e, (goal.x - e.x) * fraction, (goal.y - e.y) * fraction);
  }

  return {
    attack(facing) {
      if (swing || dodge) return;
      const nearest = targets().sort((a, b) => distance(player, a) - distance(player, b))[0];
      heading = nearest ? Math.atan2(player.x - nearest.x, player.y - nearest.y) : facing;
      swing = 0.42;
    },
    evade(facing) {
      if (cooldown) return;
      swing = 0;
      heading = facing;
      dodge = 0.24;
      cooldown = 0.85;
    },
    heal() {
      health = 100;
      announce('营地休息 · 生命恢复');
    },
    get dodging() {
      return dodge > 0;
    },
    tick(dt) {
      if (dodge) {
        const travel = Math.min(dt, dodge) * 11;
        step(player, -Math.sin(heading) * travel, -Math.cos(heading) * travel);
      }
      if (swing > 0.28 && swing - dt <= 0.28) {
        for (const e of targets()) {
          const angle = Math.atan2(player.x - e.x, player.y - e.y);
          if (distance(player, e) > 0.35 && Math.cos(angle - heading) < 0.2) continue;
          e.flash = 0.24;
          if (--e.hp === 0) {
            e.timer = 45;
            announce('击败' + e.home.name);
          }
        }
      }
      swing = Math.max(0, swing - dt);
      cooldown = Math.max(0, cooldown - dt);
      hurt = Math.max(0, hurt - dt);
      noticeTime -= dt;
      const safe = distance(player, CAMP) <= 2;
      for (const e of enemies) updateEnemy(e, dt, safe);
      dodge = Math.max(0, dodge - dt);
      if (health > 0) return false;
      health = 100;
      swing = dodge = cooldown = 0;
      player.x = CAMP.x;
      player.y = CAMP.y;
      announce('你已倒下 · 在南湾营地复活');
      noticeTime = 4;
      return true;
    },
    snapshot() {
      return {
        health,
        heading,
        swing,
        dodge,
        cooldown,
        hurt,
        enemies: enemies.map((e) => ({ ...e })),
        notice: noticeTime > 0 ? notice : '',
      };
    },
  };
}
