import {stones,seal,stoneRadius} from './voyage.mjs';
import { WORLD_WIDTH, WORLD_HEIGHT, CAMP, BEACONS, tileAt } from './world.mjs';

const TILE_SIZE = 32;
const COLORS = {
  sea: ['#275d79', '#2c6380'], lake: ['#4b8fa0', '#508fa2'],
  sand: ['#dec18b', '#e5c695'], grass: ['#7c9b6c', '#81a170'],
  forest: ['#59836a', '#61896d'], ruins: ['#948c82', '#a39a88'],
  wall: ['#6b6770', '#696775'], bridge: ['#a47851', '#af8058'],
};

function drawTree(ctx, x, y, variation) {
  ctx.fillStyle = '#436352';
  ctx.fillRect(x + 13, y + 19, 6, 8);
  ctx.fillStyle = variation ? '#376759' : '#31594e';
  ctx.beginPath();
  ctx.moveTo(x + 16, y + 3);
  ctx.lineTo(x + 28, y + 22);
  ctx.lineTo(x + 4, y + 22);
  ctx.fill();
}

function drawTile(ctx, kind, column, row, x, y) {
  const variation = (column * 37 + row * 19) % 7;
  ctx.fillStyle = COLORS[kind][variation < 3 ? 0 : 1];
  ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
  if ((kind === 'sea' || kind === 'lake') && variation === 3) {
    ctx.fillStyle = '#ddf8ec44';
    ctx.fillRect(x + 6, y + 13, 12, 2);
  }
  if (kind === 'forest' && variation < 3) drawTree(ctx, x, y, variation);
  if (kind === 'bridge') {
    ctx.fillStyle = '#d6ac78';
    ctx.fillRect(x, y + 3, TILE_SIZE, 3);
    ctx.fillRect(x, y + 26, TILE_SIZE, 3);
    ctx.fillStyle = '#745a46';
    ctx.fillRect(x, y + 6, 2, 20);
  }
  if (kind === 'wall') {
    ctx.fillStyle = '#aca2a0';
    ctx.fillRect(x + 2, y + 3, 28, 16);
    ctx.fillStyle = '#56545c';
    ctx.fillRect(x + 2, y + 19, 28, 7);
  }
}

function disc(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawBeacon(ctx, x, y, lit) {
  if (lit) disc(ctx, x, y - 11, 17, '#ffe3a763');
  ctx.fillStyle = '#384352';
  ctx.fillRect(x - 9, y + 5, 18, 5);
  ctx.fillStyle = '#e5dbbd';
  ctx.fillRect(x - 6, y - 9, 12, 15);
  ctx.fillStyle = lit ? '#ffdf82' : '#535d66';
  ctx.fillRect(x - 7, y - 14, 14, 6);
  ctx.fillStyle = '#643e47';
  ctx.fillRect(x - 9, y - 17, 18, 3);
}

function drawCamp(ctx, x, y) {
  ctx.fillStyle = '#d5906a';
  ctx.beginPath();
  ctx.moveTo(x, y - 15);
  ctx.lineTo(x + 18, y + 9);
  ctx.lineTo(x - 18, y + 9);
  ctx.fill();
  ctx.fillStyle = '#703f49';
  ctx.fillRect(x - 3, y + 1, 6, 8);
}

export function createView(root, renderScene) {
  const canvas = root.querySelector('#island-view');
  const mapCanvas = root.querySelector('#island-map');
  const ctx = renderScene ? null : canvas.getContext('2d');
  const map = mapCanvas.getContext('2d');
  if ((!renderScene && !ctx) || !map) return null;
  const region = root.querySelector('#island-region');
  const progress = root.querySelector('#island-progress');
  const message = root.querySelector('#island-message');
  const hint = root.querySelector('#island-hint');
  const action = root.querySelector('#island-interact');
  const mapScale = mapCanvas.width / WORLD_WIDTH;
  const mapTerrain = document.createElement('canvas');
  mapTerrain.width = mapCanvas.width;
  mapTerrain.height = mapCanvas.height;
  const mapBackground = mapTerrain.getContext('2d');
  for (let row = 0; row < WORLD_HEIGHT; row++) {
    for (let column = 0; column < WORLD_WIDTH; column++) {
      mapBackground.fillStyle = COLORS[tileAt(column, row)][0];
      mapBackground.fillRect(column * mapScale, row * mapScale, mapScale, mapScale);
    }
  }

  function drawOverhead(state) {
    // Snap camera pixels to avoid hairline gaps between Canvas tiles.
    const cameraX = Math.round(state.player.x * TILE_SIZE - canvas.width / 2);
    const cameraY = Math.round(state.player.y * TILE_SIZE - canvas.height / 2);
    const screenX = x => x * TILE_SIZE - cameraX;
    const screenY = y => y * TILE_SIZE - cameraY;
    const minColumn = Math.floor(cameraX / TILE_SIZE);
    const minRow = Math.floor(cameraY / TILE_SIZE);
    for (let row = minRow; row <= Math.floor((cameraY + canvas.height) / TILE_SIZE); row++) {
      for (let column = minColumn; column <= Math.floor((cameraX + canvas.width) / TILE_SIZE); column++) {
        drawTile(ctx, tileAt(column, row), column, row, screenX(column), screenY(row));
      }
    }

    if(state.lit.includes('forest')) for(const p of stones){
      disc(ctx,screenX(p.x),screenY(p.y),stoneRadius*TILE_SIZE,'#548899');
      disc(ctx,screenX(p.x),screenY(p.y),3,'#ffe99b');
    }
    if(!state.unsealed)disc(ctx,screenX(seal.x),screenY(seal.y),.65*TILE_SIZE,'#cd77ff');
    drawCamp(ctx, screenX(CAMP.x), screenY(CAMP.y));
    for (const beacon of BEACONS) {
      drawBeacon(ctx, screenX(beacon.x), screenY(beacon.y), state.lit.includes(beacon.id));
    }
    const x = screenX(state.player.x);
    const y = screenY(state.player.y);
    const combat = state.combat;
    for (const e of combat.enemies) {
      if (!e.hp) continue;
      const ex = screenX(e.x), ey = screenY(e.y);
      if (e.phase === 'charge') {
        ctx.save();
        ctx.strokeStyle='#ff331980';
        ctx.lineWidth=2*e.home.radius*TILE_SIZE;
        ctx.lineCap='round';
        ctx.beginPath();
        ctx.moveTo(ex,ey);
        ctx.lineTo(ex+e.dx*e.length*TILE_SIZE,ey+e.dy*e.length*TILE_SIZE);
        ctx.stroke();
        ctx.restore();
      }
      disc(ctx, ex, ey, e.home.hp + 6, e.flash ? '#fff' : e.home.hp === 3 ? '#226488' : '#663468');
      for (const side of [-1, 1]) disc(ctx, ex + side * 4, ey, 2, '#ffdb8c');
      if(e.phase==='recover' && e.home.kind==='slam') disc(ctx,ex-e.dx*10,ey-e.dy*10,4,'#ffe570');
      ctx.fillStyle = '#ef553d';
      ctx.fillRect(ex - 12, ey - 16, 24 * e.hp / e.home.hp, 3);
    }
    if (combat.swing) {
      const angle = -Math.PI / 2 - combat.heading;
      ctx.beginPath();
      const heavy = combat.stroke === 3 || combat.counterSwing;
      const sweep = Math.min(1, combat.swingProgress * 2);
      const direction = combat.stroke === 2 ? -1 : 1;
      const start = angle - direction * 1.37;
      ctx.arc(x, y, (heavy ? 2.1 : 1.8) * TILE_SIZE, start, start + direction * sweep * 2.74, direction < 0);
      ctx.strokeStyle = heavy ? '#ffd780' : '#c7ffff';
      ctx.stroke();
    }
    if (combat.dodge || combat.hurt) disc(ctx,x,y,14,combat.dodge ? '#84fff4' : '#ff6457');
    disc(ctx, x, y + 5, 9, '#23312760');
    ctx.fillStyle = '#713c68';
    ctx.fillRect(x - 6, y - 1, 12, 12);
    disc(ctx, x, y - 4, 6, '#f4c99d');
    ctx.fillStyle = '#f3e0a3';
    ctx.fillRect(x - 8, y - 8, 16, 4);

  }

  const health = root.querySelector('#island-health');
  const hp = root.querySelector('#island-hp');
  const notice = root.querySelector('#island-notice');
  const combo = root.querySelector('#island-combo');
  const dodge = root.querySelector('#island-dodge');
  let lastState;
  return function render(state, orbit, time) {
    if (renderScene) renderScene(state, orbit, time);
    if (state === lastState) return;
    const c = state.combat;
    if (lastState?.combat.health !== c.health) {
      health.value = c.health;
      hp.textContent = '生命 ' + c.health + '/100';
    }
    const cue = c.counter || c.counterSwing ? '闪避反击' : ['', '一段 · 横斩', '二段 · 回斩', '三段 · 重斩'][c.stroke];
    if (cue !== combo.textContent) {
      combo.textContent = cue;
      combo.hidden = !cue;
    }
    combo.classList.toggle('strong', Boolean(c.counter || c.counterSwing || c.stroke === 3));
    const threat = c.enemies.find(e => e.hp && e.phase === 'charge');
    const nearSeal = Math.hypot(state.player.x-seal.x,state.player.y-seal.y)<6;
    let alert = c.notice;
    if(!alert && nearSeal && !state.unsealed) alert='引岩卫砸中紫晶，或击败它';
    if(threat) alert=threat.home.kind==='rush' ? '潮灵扑击 · 向侧面闪避' : '岩卫砸地 · 闪到背后反击';
    if(state.reveal) alert=state.reveal>3.7 ? '松林灯塔 · 星环苏醒' : '镜湖石阶 · 通往东岸';
    if(Boolean(state.reveal)!==Boolean(lastState?.reveal)) root.classList.toggle('revealing',Boolean(state.reveal));
    if (notice.textContent !== alert) notice.textContent = alert;
    if (dodge.disabled !== Boolean(c.cooldown)) dodge.disabled = Boolean(c.cooldown);
    const previous = lastState;
    lastState = state;
    if (!renderScene) drawOverhead(state);
    map.drawImage(mapTerrain, 0, 0);
    if(state.lit.includes('forest')) for(const p of stones) disc(map,p.x*mapScale,p.y*mapScale,2,'#ffeb94');
    map.fillStyle = '#fff5dd';
    map.fillRect(CAMP.x * mapScale - 2, CAMP.y * mapScale - 2, 5, 5);
    for (const beacon of BEACONS) {
      map.save();
      map.translate(beacon.x * mapScale, beacon.y * mapScale);
      map.rotate(Math.PI / 4);
      map.fillStyle = state.lit.includes(beacon.id) ? '#ffd264' : '#342e4b';
      map.fillRect(-2.5, -2.5, 5, 5);
      map.restore();
    }
    for (const e of c.enemies) {
      if (e.hp) disc(map, e.x * mapScale, e.y * mapScale, 2.4, '#ce302f');
    }
    disc(map, state.player.x * mapScale, state.player.y * mapScale, 3, '#fff');

    if (previous?.region === state.region && previous.nearby?.id === state.nearby?.id
        && previous.message === state.message && previous.lit.length === state.lit.length
        && !!previous.reveal === !!state.reveal && previous.unsealed === state.unsealed && previous.completed === state.completed) return;
    region.textContent = state.region;
    progress.textContent = state.completed ? '航路已恢复' : state.lit.length + ' / ' + BEACONS.length + ' 座灯塔';
    if (message.textContent !== state.message) message.textContent = state.message;
    hint.textContent = state.nearby ? '附近：' + state.nearby.name : '靠近灯塔或营地可互动';
    if(state.nearby?.id==='forest'){
      hint.textContent = !state.unsealed ? '封印未解' : state.lit.includes('forest') ? '重看星环' : '点亮松林灯塔';
    }
    if(state.reveal) hint.textContent='跳过';
    action.disabled = !state.nearby;
  };
}
