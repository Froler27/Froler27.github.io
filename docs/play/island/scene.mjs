import { createEffects } from './effects.mjs';
import { createVoyageView, surfaceHeight } from './voyage-view.mjs';
import { createLandscape } from './landscape.mjs';
import * as THREE from './vendor/three-0.160.1.min.mjs';
import { createMaterialSystem } from './materials.mjs';
import { createSurfaceMaps } from './textures.mjs';
import { createCombatView } from './combat-view.mjs';
import { createTraveler } from './traveler.mjs';
import { createReflection, createWaterMaterial } from './water.mjs';
import { WORLD_WIDTH, WORLD_HEIGHT, CAMP, BEACONS, tileAt, elevationAt } from './world.mjs';

const TERRAIN = {
  sand: '#dcb887', grass: '#82b85d',
  forest: '#6c9274', ruins: '#a69a85', wall: '#a69a85', bridge: '#af8358',
};

function mesh(parent, geometry, material, x, y, z) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

const surfaceForTile = {
  grass: 'meadow', forest: 'meadow', sand: 'sand',
  ruins: 'stone', wall: 'stone', bridge: 'planks',
};

function makeGround(scene, maps) {
  const batches = new Map();
  const repeatSize = { meadow: 3.7, sand: 2, stone: 1.5, planks: 1 };

  const color = new THREE.Color();
  const palette = Object.fromEntries(Object.entries(TERRAIN).map(([kind, hex]) => [kind, new THREE.Color(hex)]));
  const natural = new Set(['grass', 'forest', 'sand']);
  const cornerColors = new Map();

  // Adjacent natural tiles share their corner tint, including along the shore.
  function groundColor(kind, x, z) {
    if (!natural.has(kind)) return palette[kind];
    const index = z * (WORLD_WIDTH + 1) + x;
    if (!cornerColors.has(index)) {
      const neighbors = [tileAt(x, z), tileAt(x - 1, z), tileAt(x, z - 1), tileAt(x - 1, z - 1)]
        .filter(tile => natural.has(tile));
      const sum = new THREE.Color(0);
      for (const tile of neighbors) sum.add(palette[tile]);
      cornerColors.set(index, sum.multiplyScalar(1 / neighbors.length));
    }
    return cornerColors.get(index);
  }

  for (let row = 0; row < WORLD_HEIGHT; row++) {
    for (let column = 0; column < WORLD_WIDTH; column++) {
      const kind = tileAt(column, row);
      if (kind === 'sea') continue;
      const corners = [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]];
      if (kind === 'lake') continue;
      const surface = surfaceForTile[kind];
      if (!batches.has(surface)) batches.set(surface, { positions: [], colors: [], uv: [] });
      const { positions, colors, uv } = batches.get(surface);
      for (const [dx, dz] of corners) {
        const x = column + dx;
        const z = row + dz;
        const height = elevationAt(x,z);
        const tint = 1 + .09 * Math.sin(x * .71 + z * .35) * Math.cos(z * .89);
        color.copy(groundColor(kind, x, z)).multiplyScalar(tint);
        uv.push(x / repeatSize[surface], z / repeatSize[surface]);
        positions.push(x, height, z);
        colors.push(color.r, color.g, color.b);
      }
    }
  }
  for (const [surface, { positions, colors, uv }] of batches) {
    const terrain = new THREE.BufferGeometry();
    terrain.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    terrain.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    terrain.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    terrain.computeVertexNormals();
    mesh(scene, terrain, new THREE.MeshStandardMaterial({ vertexColors: true, ...maps[surface] }), 0, 0, 0);
  }
  const seaMaterial = createWaterMaterial();
  const lakeMaterial = createWaterMaterial({ lake: true });
  const sea = mesh(scene, new THREE.PlaneGeometry(190, 190), seaMaterial, 32, 0, 22);
  sea.rotation.x = -Math.PI / 2;
  const lake = mesh(scene, new THREE.PlaneGeometry(16,16), lakeMaterial,31,.04,21);
  lake.rotation.x = -Math.PI / 2;
  return [sea, lake];
}

function makeLandmarks(scene, maps) {
  const stone = new THREE.MeshStandardMaterial({ color: '#eddbbc', ...maps.stone });
  const roof = new THREE.MeshStandardMaterial({ color: '#8d5149' });
  const masonry = new THREE.MeshStandardMaterial({ color: '#998f83', ...maps.stone });
  const wallShape = new THREE.BoxGeometry(1, 0.95, 1);
  for (let row = 0; row < WORLD_HEIGHT; row++) {
    for (let column = 0; column < WORLD_WIDTH; column++) {
      const kind = tileAt(column, row);
      const x = column + 0.5;
      const z = row + 0.5;
      const y = elevationAt(x, z);
      if (kind === 'wall') mesh(scene, wallShape, masonry, x, y + 0.39, z);

    }
  }

  const canvasCloth = new THREE.MeshStandardMaterial({ color: '#c86b44', ...maps.cloth });
  const tent = mesh(scene, new THREE.ConeGeometry(0.95, 1.1, 4), canvasCloth,
    CAMP.x - 2.7, elevationAt(CAMP.x - 2.7, CAMP.y + 2.55) + 0.55, CAMP.y + 2.55);
  tent.rotation.y = Math.PI / 4;

  return BEACONS.map(beacon => {
    const { x, y: z } = beacon;
    const y = elevationAt(x, z);
    const tower = new THREE.Group();
    scene.add(tower);
    mesh(tower, new THREE.CylinderGeometry(0.36, 0.52, 2.2, 8), stone, x, y + 1.1, z);
    mesh(tower, new THREE.ConeGeometry(0.52, 0.62, 8), roof, x, y + 2.75, z);
    const lantern = new THREE.MeshStandardMaterial({ color: '#ffeeaa', emissive: '#ffbd62' });
    const lamp = mesh(tower, new THREE.CylinderGeometry(0.30, 0.30, 0.36, 8), lantern, x, y + 2.28, z);
    const beaconLight = mesh(tower, new THREE.CylinderGeometry(0.10, 0.26, 3.5, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ffe0a3', transparent: true, opacity: 0.28, depthWrite: false }),
      x, y + 4.64, z);
    return { id: beacon.id, tower, lamp, beaconLight };
  });
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#aecbd0');
  scene.fog = new THREE.FogExp2('#a8dcff', 0.024);
  scene.add(new THREE.HemisphereLight('#f4fbff', '#8784b4', 1.85));
  const sun = new THREE.DirectionalLight('#fff0cb', 2.35);
  sun.target.position.set(32, 0, 22);
  sun.position.set(-3, 34, 28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 34, bottom: -34, near: 1, far: 100 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00015;
  scene.add(sun, sun.target);
  const maps = createSurfaceMaps(renderer);
  const water = makeGround(scene, maps);
  const beacons = makeLandmarks(scene, maps);

  const traveler = createTraveler();
  const player = traveler.body;
  scene.add(player);
  const drawCombat = createCombatView(scene, player);
  const effects = createEffects(scene,player);
  const voyage = createVoyageView(scene);
  const landscape = createLandscape(scene);
  const setStyle = createMaterialSystem(scene);
  setStyle('toon');
  let lastPosition;
  let lastTime;
  let combatLift = 0;

  const camera = new THREE.PerspectiveCamera(49, 5 / 3, 0.12, 105);
  camera.layers.enable(1);
  const reflect = createReflection(renderer,scene,water);
  const focus = new THREE.Vector3();
  const desired = new THREE.Vector3();

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let impactId = 0, impactTime = -1;

  function render(state, orbit, time) {
    const { x, y: z } = state.player;
    const elevation = surfaceHeight(x,z,state.lit.includes('forest'));
    const delta = time - (lastTime ?? time);
    const speed = delta > 0.0001 && lastPosition
      ? Math.hypot(x - lastPosition.x, z - lastPosition.y) / delta : 0;
    traveler.animate(time, speed, state.jumpHeight, state.combat, orbit.facing);
    lastPosition = state.player;
    lastTime = time;
    player.position.set(x, elevation + state.jumpHeight, z);
    player.rotation.y = orbit.facing;
    focus.set(x, elevation + 1.18 + state.jumpHeight * 0.55, z);
    const distance = orbit.distance;
    const engaged = state.combat.enemies.some(e => e.hp && Math.hypot(e.x - x, e.y - z) < 3);
    combatLift = THREE.MathUtils.damp(combatLift, engaged ? .56 : 0, 5, Math.max(0, delta));
    const pitch = Math.min(1.18, orbit.pitch + combatLift);
    const back = Math.cos(pitch) * distance;
    desired.set(x + Math.sin(orbit.yaw) * back, focus.y + Math.sin(pitch) * distance,
      z + Math.cos(orbit.yaw) * back);
    // Keep the camera above slopes and bring it in when a ruin wall blocks its view.
    camera.position.copy(desired);
    for (let t = 0.1; t <= 1; t += 0.1) {
      const sampleX = focus.x + (desired.x - focus.x) * t;
      const sampleY = focus.y + (desired.y - focus.y) * t;
      const sampleZ = focus.z + (desired.z - focus.z) * t;
      const wall = tileAt(Math.floor(sampleX), Math.floor(sampleZ)) === 'wall';
      if (sampleY < elevationAt(sampleX, sampleZ) + (wall ? 0.97 : 0.22)) {
        camera.position.lerpVectors(focus, desired, Math.max(0.08, t - 0.09));
        break;
      }
    }
    camera.lookAt(focus);
    const { impact } = state.combat;
    if (impact.id !== impactId) {
      impactId = impact.id;
      impactTime = time;
    }
    const age = time - impactTime;
    if (age < .22 && !reducedMotion.matches && !orbit.steady && !state.reveal) {
      const kick = impact.strength * Math.exp(-age * 19);
      camera.rotateZ(.004 * kick * Math.cos(age * 49));
      camera.rotateX(.003 * kick * Math.cos(age * 73));
    }
    const width = canvas.clientWidth || 640;
    const height = canvas.clientHeight || 384;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
    }
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    for (const { id, tower, lamp, beaconLight } of beacons) {
      // Hide a tower only while it lies between the traveler's shoulders and the lens.
      const dx = camera.position.x - x, dz = camera.position.z - z;
      const tx = lamp.position.x - x, tz = lamp.position.z - z;
      const t = (tx*dx + tz*dz) / Math.max(.001, dx*dx + dz*dz);
      tower.visible = Boolean(state.reveal) || t < -.05 || t > 1.1
        || Math.hypot(tx-t*dx, tz-t*dz) > .94
        || focus.y + t*(camera.position.y-focus.y) > lamp.position.y+1;
      const lit = state.lit.includes(id);
      lamp.material.emissiveIntensity = lit ? 1.3 : 0;
      lamp.material.color.set(lit ? '#ffdb8c' : '#677482');
      beaconLight.visible = lit;
    }
    const tilt = voyage(state,camera,time,camera.aspect);
    landscape(camera, time, tilt, state.reveal ? 0 : camera.position.distanceTo(focus));
    drawCombat(state, camera, time);
    effects(state,delta,canvas.height);
    reflect(camera,time,state);
    renderer.render(scene, camera);
  }

  return { render, setStyle };
}
