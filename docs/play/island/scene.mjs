import * as THREE from './vendor/three-0.160.1.min.mjs';
import { createWaterMaterial } from './water.mjs';
import { WORLD_WIDTH, WORLD_HEIGHT, CAMP, BEACONS, tileAt, elevationAt } from './world.mjs';

const TERRAIN = {
  sand: '#dcb887', grass: '#8dab76',
  forest: '#6c9274', ruins: '#a69a85', wall: '#a69a85', bridge: '#af8358',
};

function mesh(parent, geometry, material, x, y, z) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function makeGround(scene) {
  const positions = [];
  const colors = [];
  const lakeVertices = [];
  const color = new THREE.Color();
  for (let row = 0; row < WORLD_HEIGHT; row++) {
    for (let column = 0; column < WORLD_WIDTH; column++) {
      const kind = tileAt(column, row);
      if (kind === 'sea') continue;
      const corners = [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]];
      if (kind === 'lake') {
        for (const [dx, dz] of corners) lakeVertices.push(column + dx, 0.04, row + dz);
        continue;
      }
      const tint = 0.94 + ((column * 13 + row * 23) % 7) * 0.013;
      color.set(TERRAIN[kind]).multiplyScalar(tint);
      for (const [dx, dz] of corners) {
        const x = column + dx;
        const z = row + dz;
        const height = elevationAt(x, z);
        positions.push(x, height, z);
        colors.push(color.r, color.g, color.b);
      }
    }
  }
  const terrain = new THREE.BufferGeometry();
  terrain.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  terrain.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrain.computeVertexNormals();
  mesh(scene, terrain, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0, 0, 0);
  const seaMaterial = createWaterMaterial();
  const lakeMaterial = createWaterMaterial({ lake: true });
  const sea = mesh(scene, new THREE.PlaneGeometry(190, 190), seaMaterial, 32, 0, 22);
  sea.rotation.x = -Math.PI / 2;
  const lakeGeometry = new THREE.BufferGeometry();
  lakeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(lakeVertices, 3));
  mesh(scene, lakeGeometry, lakeMaterial, 0, 0, 0);
  return [seaMaterial, lakeMaterial];
}

function makeLandmarks(scene) {
  const stone = new THREE.MeshStandardMaterial({ color: '#e4cfab' });
  const roof = new THREE.MeshStandardMaterial({ color: '#8d5149' });
  const bark = new THREE.MeshStandardMaterial({ color: '#80634d' });
  const leaves = new THREE.MeshStandardMaterial({ color: '#426c55' });
  const masonry = new THREE.MeshStandardMaterial({ color: '#888588' });
  const trunkShape = new THREE.CylinderGeometry(0.085, 0.12, 0.72, 5);
  const treeShape = new THREE.ConeGeometry(0.56, 1.55, 6);
  const wallShape = new THREE.BoxGeometry(1, 0.95, 1);
  for (let row = 0; row < WORLD_HEIGHT; row++) {
    for (let column = 0; column < WORLD_WIDTH; column++) {
      const kind = tileAt(column, row);
      const x = column + 0.5;
      const z = row + 0.5;
      const y = elevationAt(x, z);
      if (kind === 'wall') mesh(scene, wallShape, masonry, x, y + 0.39, z);
      if (kind === 'forest' && (column * 17 + row * 41) % 11 < 3
          && BEACONS.every(beacon => Math.hypot(x - beacon.x, z - beacon.y) > 1.4)) {
        mesh(scene, trunkShape, bark, x, y + 0.31, z);
        mesh(scene, treeShape, leaves, x, y + 1.2, z);
      }
    }
  }

  const tent = mesh(scene, new THREE.ConeGeometry(0.95, 1.1, 4), roof,
    CAMP.x - 0.9, elevationAt(CAMP.x - 0.9, CAMP.y) + 0.55, CAMP.y);
  tent.rotation.y = Math.PI / 4;

  return BEACONS.map(beacon => {
    const { x, y: z } = beacon;
    const y = elevationAt(x, z);
    mesh(scene, new THREE.CylinderGeometry(0.36, 0.52, 2.2, 8), stone, x, y + 1.1, z);
    mesh(scene, new THREE.ConeGeometry(0.52, 0.62, 8), roof, x, y + 2.75, z);
    const lantern = new THREE.MeshStandardMaterial({ color: '#ffeeaa', emissive: '#ffbd62' });
    mesh(scene, new THREE.CylinderGeometry(0.30, 0.30, 0.36, 8), lantern, x, y + 2.28, z);
    const beaconLight = mesh(scene, new THREE.CylinderGeometry(0.10, 0.26, 3.5, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ffe0a3', transparent: true, opacity: 0.28, depthWrite: false }),
      x, y + 4.64, z);
    return { id: beacon.id, lantern, beaconLight };
  });
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#aecbd0');
  scene.fog = new THREE.FogExp2('#adc8ca', 0.034);
  scene.add(new THREE.HemisphereLight('#f4fbff', '#8e7956', 1.85));
  const sun = new THREE.DirectionalLight('#ffe0aa', 2.35);
  sun.position.set(-20, 30, -7);
  scene.add(sun);
  const water = makeGround(scene);
  const beacons = makeLandmarks(scene);

  const player = new THREE.Group();
  scene.add(player);
  const coat = new THREE.MeshStandardMaterial({ color: '#693c61' });
  const hat = new THREE.MeshStandardMaterial({ color: '#edc58a' });
  mesh(player, new THREE.CylinderGeometry(0.29, 0.38, 0.67, 7), coat, 0, 0.39, 0);
  mesh(player, new THREE.SphereGeometry(0.22, 10, 8), hat, 0, 0.89, 0);
  mesh(player, new THREE.CylinderGeometry(0.34, 0.34, 0.055, 12), hat, 0, 1.02, 0);
  mesh(player, new THREE.BoxGeometry(0.30, 0.35, 0.13), hat, 0, 0.49, 0.29);

  const camera = new THREE.PerspectiveCamera(57, 5 / 3, 0.12, 105);
  const focus = new THREE.Vector3();
  const desired = new THREE.Vector3();

  function render(state, orbit, time) {
    for (const material of water) material.uniforms.elapsed.value = time;
    const { x, y: z } = state.player;
    const elevation = elevationAt(x, z);
    player.position.set(x, elevation + state.jumpHeight, z);
    player.rotation.y = orbit.facing;
    focus.set(x, elevation + 0.88 + state.jumpHeight * 0.55, z);
    const distance = orbit.distance;
    const back = Math.cos(orbit.pitch) * distance;
    desired.set(x + Math.sin(orbit.yaw) * back, focus.y + Math.sin(orbit.pitch) * distance,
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
    const width = canvas.clientWidth || 640;
    const height = canvas.clientHeight || 384;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
    }
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    for (const { id, lantern, beaconLight } of beacons) {
      const lit = state.lit.includes(id);
      lantern.emissiveIntensity = lit ? 1.3 : 0;
      lantern.color.set(lit ? '#ffdb8c' : '#677482');
      beaconLight.visible = lit;
    }
    renderer.render(scene, camera);
  }

  return render;
}
