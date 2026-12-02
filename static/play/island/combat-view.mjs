import * as THREE from './vendor/three-0.160.1.min.mjs';
import { encounters } from './combat.mjs';
import { surfaceHeight } from './voyage-view.mjs';

function piece(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  parent.add(mesh);
  mesh.position.set(x, y, z);
  return mesh;
}

const flat = (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });

function monster(scene, type) {
  const heavy = type.name === '岩卫';
  const shell = new THREE.MeshStandardMaterial({ color: heavy ? 0x705078 : 0x208ca5 });
  const glow = flat(heavy ? 0xffb452 : 0x84fff4);
  const body = new THREE.Group();
  scene.add(body);
  const core = piece(body, new THREE.IcosahedronGeometry(0.46, heavy ? 0 : 1), shell);
  piece(body, new THREE.SphereGeometry(0.35, 12, 8), flat(0x261e42), 0, 0, 0.26).scale.set(1, 0.61, 0.55);
  for (const sign of [-1, 1]) {
    piece(body, new THREE.SphereGeometry(0.045, 8, 6), glow, sign * 0.117, 0, 0.44).scale.y = 1.6;
    piece(body, new THREE.ConeGeometry(0.105, 0.33, 5), glow, sign * 0.25, 0.39).rotation.z = -sign * 0.38;
    piece(body, new THREE.DodecahedronGeometry(heavy ? 0.21 : 0.11), shell, sign * 0.51, -0.13);
  }
  const weak = heavy ? piece(body, new THREE.OctahedronGeometry(0.18), flat(0xffe570), 0, 0, -0.45) : null;
  const bar = new THREE.Group();
  scene.add(bar);
  piece(bar, new THREE.PlaneGeometry(0.94, 0.105), flat(0x291d33));
  const fill = piece(bar, new THREE.PlaneGeometry(0.89, 0.061), flat(0xff6457), 0, 0, 0.003);
  const ring = piece(scene, new THREE.RingGeometry(type.radius - 0.065, type.radius, 48), flat(0xff392a));
  ring.geometry.rotateX(-Math.PI / 2);
  const vertices = ring.geometry.attributes.position;
  const outline = vertices.array.slice();
  ring.material.depthTest = false;
  ring.material.depthWrite = false;
  ring.renderOrder = 2;
  ring.frustumCulled = false;

  return (e, player, camera, time, open) => {
    body.visible = bar.visible = e.hp > 0;
    const charging = e.phase === 'charge';
    const impact = e.phase === 'recover' && heavy && e.timer > 1.45;
    ring.visible = body.visible && (charging || impact);
    if (!body.visible) return;
    const ground = surfaceHeight(e.x, e.y, open);
    const scale = heavy ? 1.35 : 1;
    const lift = charging
      ? 0.38 * (1 - e.timer / type.windup)
      : impact
        ? -0.22
        : 0.08 * Math.sin(time * 5 + type.x);
    body.position.set(e.x, ground + 0.61 * scale + lift, e.y);
    body.rotation.y = ['charge', 'rush', 'recover'].includes(e.phase)
      ? Math.atan2(e.dx, e.dy)
      : Math.atan2(player.x - e.x, player.y - e.y);
    if (weak) weak.visible = e.phase === 'recover';
    body.scale.setScalar(scale);
    core.material.emissive.setHex(e.flash ? 0xffedbc : charging ? 0xa42714 : 0);
    bar.visible = Math.hypot(e.x - player.x, e.y - player.y) < 7;
    bar.position.copy(body.position);
    bar.position.y += 0.72 * scale;
    bar.quaternion.copy(camera.quaternion);
    fill.scale.x = e.hp / type.hp;
    fill.position.x = -0.445 * (1 - fill.scale.x);
    if (ring.visible) {
      ring.position.set(e.x, 0, e.y);
      for (let i = 0; i < vertices.count; i++) {
        let x = outline[i * 3],
          z = outline[i * 3 + 2];
        if (!heavy && x * e.dx + z * e.dy > 0) {
          x += e.length * e.dx;
          z += e.length * e.dy;
        }
        vertices.setXYZ(i, x, surfaceHeight(e.x + x, e.y + z, open) + 0.09, z);
      }
      vertices.needsUpdate = true;
      ring.material.color.setHex(impact ? 0xffe790 : 0xff392a);
    }
  };
}

export function createCombatView(scene, traveler) {
  const monsters = encounters.map((type) => monster(scene, type));
  const hand = traveler.skeleton.getBoneByName('rightElbow');
  piece(hand, new THREE.OctahedronGeometry(1), flat(0xbaffff), 0, -0.2, -0.47).scale.set(0.055, 0.024, 0.46);
  piece(hand, new THREE.BoxGeometry(0.25, 0.048, 0.05), flat(0xffca6a), 0, -0.2, -0.07);
  const trail = piece(
    traveler,
    new THREE.RingGeometry(1.49, 1.61, 40, 1, 0.2, 2.74),
    flat(0xc7ffff),
    0,
    0.63,
  );
  trail.rotation.x = -Math.PI / 2;
  trail.material.transparent = true;
  trail.material.depthWrite = false;
  return (state, camera, time) => {
    const c = state.combat;
    monsters.forEach((draw, i) =>
      draw(c.enemies[i], state.player, camera, time, state.lit.includes('forest')),
    );
    traveler.material.emissive.setHex(c.hurt ? 0xb22617 : c.dodge ? 0x157f94 : 0);
    if (c.swing || c.dodge) traveler.rotation.y = c.heading;
    trail.visible = c.swing > 0.07 && c.swing < 0.36;
    trail.geometry.setDrawRange(0, 6 * Math.min(40, Math.max(0, Math.floor((0.36 - c.swing) * 250))));
    trail.material.opacity = Math.min(1, c.swing * 4);
  };
}
