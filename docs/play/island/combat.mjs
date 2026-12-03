import { seal } from './voyage.mjs';
import { CAMP } from './world.mjs';

const wisp = { kind: 'rush', name: '潮灵', hp: 3, speed: 2.4, radius: 0.68, damage: 22, windup: 0.72 };
const guard = { kind: 'slam', name: '岩卫', hp: 5, speed: 1.6, radius: 1.95, damage: 25, windup: 1 };
export const encounters = [
  [wisp, 29, 28.8],
  [wisp, 18, 26],
  [guard, 13, 22],
  [wisp, 26, 13],
  [{ ...guard, keeper: true }, 34, 13],
  [wisp, 40, 19],
  [wisp, 45, 24],
  [guard, 51, 22],
].map(([type, x, y]) => ({ ...type, x, y }));

const attacks = [
  { duration: 0.36, contactAt: 0.12, range: 1.8, damage: 1 },
  { duration: 0.39, contactAt: 0.15, range: 1.9, damage: 1 },
  { duration: 0.57, contactAt: 0.23, range: 2.15, damage: 2 },
];
const counterWindow = 1.35;
const inputWindow = 0.18;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function clearPath(a, b, isWalkable) {
  const steps = Math.ceil(distance(a, b) * 12);
  for (let i = 1; i < steps; i++) {
    if (!isWalkable(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps)) return false;
  }
  return true;
}

export function createCombat(player, canStand, saved, walkable, breakSeal) {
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

  let attackIndex = -1;
  let nextStroke = 0;
  let swingId = 0;
  let bufferedFacing;
  let counter = 0;
  let counterSwing = false;
  let perfectDodge = 0;
  let freeze = 0;
  let impact = { id: 0, strength: 0, kind: '' };

  // A cleave can hit several targets. Play one accent for the strongest contact.
  function contact(kind, strength) {
    if (freeze && strength <= impact.strength) return;
    impact = { id: impact.id + 1, kind, strength };
    freeze = .03 + strength * .02;
  }

  function announce(text) {
    notice = text;
    noticeTime = 2;
  }

  function step(actor, dx, dy) {
    if (canStand(actor.x + dx, actor.y)) actor.x += dx;
    if (canStand(actor.x, actor.y + dy)) actor.y += dy;
  }

  function targets(range) {
    return enemies.filter((e) => e.hp && distance(player, e) <= range && clearPath(player, e, walkable));
  }

  function beginAttack(facing) {
    attackIndex = nextStroke ? (attackIndex + 1) % attacks.length : 0;
    const attack = attacks[attackIndex];
    const nearest = targets(attack.range).sort((a, b) => distance(player, a) - distance(player, b))[0];
    heading = nearest ? Math.atan2(player.x - nearest.x, player.y - nearest.y) : facing;
    swing = attack.duration;
    swingId++;
    nextStroke = 0;
    counterSwing = counter > 0;
    counter = 0;
    bufferedFacing = undefined;
  }

  function clearChain() {
    swing = nextStroke = 0;
    bufferedFacing = undefined;
  }

  function updateEnemy(e, dt, safe) {
    if (e.retired) return;
    e.timer -= dt;
    e.flash = Math.max(0, e.flash - dt);
    if (!e.hp) {
      if (e.timer <= 0 && distance(player, e.home) > 5) {
        Object.assign(e, { x: e.home.x, y: e.home.y, hp: e.home.hp, phase: 'idle' });
      }
      return;
    }
    const range = distance(player, e);
    const rushing = e.home.kind === 'rush';
    function strike() {
      if (safe || distance(player, e) > e.home.radius || !clearPath(player, e, walkable)) return;
      if (dodge) {
        if (!e.evaded) {
          e.evaded = true;
          counter = counterWindow;
          perfectDodge++;
          announce('极限闪避 · 接一剑反击');
        }
        return;
      }
      if (hurt) return;
      health -= e.home.damage;
      contact('hurt', 3);
      hurt = 0.55;
      clearChain();
      counter = 0;
      announce(e.home.name + '命中  −' + e.home.damage);
    }
    if (e.phase === 'charge') {
      if (e.timer > 0) return;
      if (rushing) {
        e.phase = 'rush';
        e.travel = 0;
        return;
      }
      strike();
      if (e.home.keeper && distance(e, seal) <= e.home.radius && breakSeal())
        announce('封印破碎 · 可点亮松林灯塔');
      e.phase = 'recover';
      e.timer = 1.65;
      return;
    }
    if (e.phase === 'rush') {
      strike();
      const amount = Math.min(e.length - e.travel, dt * 12);
      e.x += amount * e.dx;
      e.y += amount * e.dy;
      e.travel += amount;
      strike();
      if (e.travel >= e.length - 0.001) {
        e.phase = 'recover';
        e.timer = 1.05;
      }
      return;
    }
    if (e.phase === 'recover' && e.timer > 0) return;
    const chase = !safe && range < 5 && distance(player, e.home) < 7 && clearPath(player, e, walkable);
    if (chase && range < (rushing ? 2.85 : e.home.radius * 0.82)) {
      e.dx = range ? (player.x - e.x) / range : 0;
      e.dy = range ? (player.y - e.y) / range : 1;
      // Lock the telegraphed lane and shorten it at obstacles before the dash.
      e.length = 0;
      if (rushing)
        for (let i = 1; i <= 40; i++) {
          const travel = i * 0.1;
          if (!canStand(e.x + e.dx * travel, e.y + e.dy * travel)) break;
          e.length = travel;
        }
      e.phase = 'charge';
      e.evaded = false;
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
      if (hurt > 0.32) return;
      if (swing || dodge) {
        if (Math.max(swing, dodge) <= inputWindow) bufferedFacing = facing;
        return;
      }
      beginAttack(facing);
    },
    evade(facing) {
      if (cooldown) return;
      clearChain();
      heading = facing;
      dodge = 0.24;
      cooldown = 0.85;
    },
    retireKeeper() {
      clearChain();
      freeze = dodge = cooldown = hurt = noticeTime = counter = 0;
      for (const e of enemies)
        if (e.home.keeper) {
          e.hp = 0;
          e.retired = true;
        }
    },
    heal() {
      health = 100;
      announce('营地休息 · 生命恢复');
    },
    get dodging() {
      return dodge > 0;
    },
    advanceClock(seconds) {
      const paused = Math.min(seconds, freeze);
      freeze -= paused;
      return seconds - paused;
    },
    tick(dt) {
      if (!dt) return;
      if (dodge) {
        const travel = Math.min(dt, dodge) * 11;
        step(player, -Math.sin(heading) * travel, -Math.cos(heading) * travel);
      }
      const attack = attacks[attackIndex];
      const contactTime = attack && attack.duration - attack.contactAt;
      if (swing > 0 && swing > contactTime && swing - dt <= contactTime) {
        for (const e of targets(attack.range)) {
          const angle = Math.atan2(player.x - e.x, player.y - e.y);
          if (distance(player, e) > 0.35 && Math.cos(angle - heading) < 0.2) continue;
          e.flash = 0.24;
          let damage = Math.max(attack.damage, counterSwing ? 2 : 1);
          if (e.home.kind === 'slam') {
            if (e.phase !== 'recover') {
              e.hitPower = 0;
              contact('block', 1);
              announce('岩甲格挡 · 等砸地后反击');
              continue;
            }
            if ((player.x - e.x) * e.dx + (player.y - e.y) * e.dy < -0.1) {
              damage = 3;
              announce('背部弱点击破 ×3');
            }
          } else if (e.phase === 'recover') damage = 2;
          if (counterSwing) announce('闪避反击 ×' + damage);
          e.hitPower = damage;
          e.recoilAngle = angle;
          contact(damage > 1 ? 'critical' : 'hit', damage + 1);
          e.hp = Math.max(0, e.hp - damage);
          if (e.hp === 0) {
            e.timer = 45;
            announce(e.home.keeper && breakSeal() ? '击败岩卫 · 封印破碎' : '击败' + e.home.name);
          }
        }
      }
      nextStroke = Math.max(0, nextStroke - dt);
      counter = Math.max(0, counter - dt);
      if (swing > 0) {
        swing = Math.max(0, swing - dt);
        if (!swing) nextStroke = .48;
      }
      cooldown = Math.max(0, cooldown - dt);
      hurt = Math.max(0, hurt - dt);
      noticeTime -= dt;
      const safe = distance(player, CAMP) <= 2;
      for (const e of enemies) updateEnemy(e, dt, safe);
      dodge = Math.max(0, dodge - dt);
      if (health > 0) {
        if (!swing && !dodge && bufferedFacing !== undefined) beginAttack(bufferedFacing);
        return false;
      }
      health = 100;
      clearChain();
      dodge = cooldown = counter = 0;
      player.x = CAMP.x;
      player.y = CAMP.y;
      announce('你已倒下 · 在南湾营地复活');
      noticeTime = 4;
      return true;
    },
    snapshot() {
      return {
        health, impact: { ...impact }, freeze,
        heading,
        swing,
        swingId,
        stroke: swing ? attackIndex + 1 : 0,
        swingProgress: swing ? 1 - swing / attacks[attackIndex].duration : 0,
        counter, counterSwing: Boolean(swing && counterSwing), perfectDodge,
        dodge,
        cooldown,
        hurt,
        enemies: enemies.map((e) => ({ ...e })),
        notice: noticeTime > 0 ? notice : '',
      };
    },
  };
}
