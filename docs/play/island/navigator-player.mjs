import * as THREE from './vendor/three-0.160.1.min.mjs';
import { GLTFLoader } from './vendor/GLTFLoader-0.160.1.min.mjs';
import { createTraveler } from './traveler.mjs';

function broadsword(hand) {
  const sword = new THREE.Group();
  sword.position.set(0.004, -0.073, -0.014);
  hand.add(sword);
  const steel = new THREE.MeshStandardMaterial({ color: '#b7d7de', roughness: 0.28, metalness: 0.42 });
  const brass = new THREE.MeshStandardMaterial({ color: '#b98a53', roughness: 0.53 });
  const leather = new THREE.MeshStandardMaterial({ color: '#413433', roughness: 0.92 });
  const blade = new THREE.Mesh(
    new THREE.OctahedronGeometry(1).scale(0.038, 0.013, 0.32).translate(0, 0, -0.4),
    steel,
  );
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.017, 0.14, 10).rotateX(Math.PI / 2),
    leather,
  );
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.137, 0.026, 0.023), brass);
  guard.position.z = -0.079;
  sword.add(blade, grip, guard);
  return sword;
}

// The authoring rig uses bone-aligned axes. Rebind in character axes so the
// same world-forward and world-up conventions apply to every animation joint.
function orientJoints(asset, skin) {
  asset.updateMatrixWorld(true);
  const centers = new Map(
    skin.skeleton.bones.map((bone) => [bone, bone.getWorldPosition(new THREE.Vector3())]),
  );
  for (const [bone, center] of centers) {
    bone.position.copy(center);
    if (centers.has(bone.parent)) bone.position.sub(centers.get(bone.parent));
    bone.quaternion.identity();
    bone.scale.setScalar(1);
  }
  asset.updateMatrixWorld(true);
  skin.skeleton.calculateInverses();
}

function buildAnimation(asset, skin) {
  orientJoints(asset, skin);
  const find = (name) => {
    const bone = skin.skeleton.bones.find((joint) => joint.userData.name === name || joint.name === name);
    if (!bone) throw new Error('Navigator bone missing: ' + name);
    return bone;
  };
  const pelvis = find('pelvis'),
    spine = find('spine'),
    head = find('head'),
    cape = find('cape');
  const legs = ['L', 'R'].map((side) => ({
    sign: side === 'R' ? 1 : -1,
    thigh: find('thigh.' + side),
    shin: find('shin.' + side),
    foot: find('foot.' + side),
    upper: find('arm.' + side),
    elbow: find('forearm.' + side),
    hand: find('hand.' + side),
  }));
  const sword = broadsword(find('hand.R'));
  const grip = find('grip.R');
  grip.rotation.x = -0.38;
  const pelvisY = pelvis.position.y;
  let phase = 0,
    previousTime,
    stride = 0,
    lastFacing = 0;
  const { damp, clamp } = THREE.MathUtils;
  return (time, speed, jumpHeight, combat, facing) => {
    const dt = clamp(time - (previousTime ?? time), 0, 0.05);
    previousTime = time;
    if (combat.freeze) return;
    const airborne = jumpHeight > 0.01;
    stride = damp(stride, airborne ? 0 : clamp(speed * 0.154, 0, 1.23), 15, dt);
    phase += Math.min(speed, 9) * dt * 2.23;
    const idle = 1 - Math.min(1, stride);
    const breath = Math.sin(time * 1.65);
    const progress = combat.swingProgress ?? 0;
    const extension = Math.sin(Math.PI * progress);
    const side = combat.stroke === 2 ? -1 : 1;
    const heavy = combat.stroke === 3 || combat.counterSwing;
    const swing = Math.sin(progress * Math.PI * 2);
    const turn = Math.atan2(Math.sin(facing - lastFacing), Math.cos(facing - lastFacing));
    lastFacing = facing;

    pelvis.position.y = pelvisY - (combat.dodge ? 0.09 : 0.0) + 0.021 * stride * Math.abs(Math.sin(phase));
    pelvis.rotation.y = Math.sin(phase) * stride * 0.12;
    spine.rotation.set(
      -0.12 * stride - (combat.dodge ? 0.37 : 0) + breath * 0.019,
      -0.07 * idle - side * swing * (heavy ? 0.62 : 0.43),
      0.027 * idle - pelvis.rotation.y * 0.15,
    );
    head.rotation.set(
      -spine.rotation.x * 0.5,
      -spine.rotation.y * 0.34 + idle * Math.sin(time * 0.38) * 0.16,
      -spine.rotation.z * 0.6,
    );
    cape.rotation.x = damp(cape.rotation.x, -0.15 * Math.min(stride, 1) - 0.095 * jumpHeight, 7, dt);
    cape.rotation.z = damp(clamp(cape.rotation.z - turn * 0.11, -0.18, 0.18), breath * 0.022, 5, dt);
    for (const { sign, thigh, shin, foot, upper, elbow, hand } of legs) {
      const step = Math.sin(phase) * stride * sign;
      const kick = Math.max(0, -step);
      thigh.rotation.x = airborne ? 0.27 + 0.21 * sign : step * 0.51;
      shin.rotation.x = airborne ? -0.54 : -kick * 0.97;
      foot.rotation.x = -0.24 * (thigh.rotation.x + shin.rotation.x);
      upper.rotation.set(-step * 0.54 + (airborne ? 0.21 : 0.04 * sign), 0, -sign * 0.18);
      elbow.rotation.x = 0.1 + kick * 0.43;
      hand.rotation.set(0, 0, 0);
      if (sign > 0) {
        upper.rotation.x += (heavy ? 1.18 : 0.86) * extension;
        upper.rotation.y = side * 0.63 * swing;
        upper.rotation.z += side * 0.32 * extension;
        elbow.rotation.x += extension * 0.42;
        hand.rotation.y = -side * extension * 0.42;
      }
    }
    sword.rotation.x = -1.24 + extension * 0.97;
    sword.rotation.z = extension * 0.35 * side;
  };
}

export function createNavigator(materials) {
  const body = new THREE.Group();
  const fallback = createTraveler();
  body.add(fallback.body);
  const detachFallback = materials.add(fallback.body);
  let skin = fallback.body;
  let animate = fallback.animate;

  const path = new URL('./models/navigator.gltf', import.meta.url);
  new GLTFLoader()
    .loadAsync(path.href)
    .then(({ scene }) => {
      const model = scene.getObjectByProperty('isSkinnedMesh', true);
      if (!model) throw new Error('Navigator skin missing');
      const nextAnimation = buildAnimation(scene, model);
      model.frustumCulled = false;
      model.material.map.anisotropy = 4;
      const tones = Uint8Array.from([51, 73, 95, 116, 138, 157, 175, 193, 209, 224, 239, 252]);
      const ramp = new THREE.DataTexture(tones, tones.length, 1, THREE.RedFormat);
      ramp.needsUpdate = true;
      model.material.userData.gradientMap = ramp;
      materials.add(scene);
      detachFallback();
      body.remove(fallback.body);
      fallback.body.geometry.dispose();
      fallback.body.skeleton.dispose();
      body.add(scene);
      skin = model;
      animate = nextAnimation;
    })
    .catch((error) => console.warn('Navigator asset failed to load:', error));

  return {
    body,
    animate(time, speed, jumpHeight, combat, facing) {
      animate(time, speed, jumpHeight, combat, facing);
      skin.material.emissive.setHex(combat.hurt ? 0x772a1c : combat.dodge ? 0x125665 : 0);
    },
  };
}
