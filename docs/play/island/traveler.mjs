import * as THREE from './vendor/three-0.160.1.min.mjs';
import { navigatorMaterial, surfaceKind } from './navigator-material.mjs';
import { buildNavigator, buildLimbs } from './navigator-model.mjs';

// Map the garment pattern to the taller silhouette before skinning. Rest
// joints and their vertices share this mapping, including the sword grip.
const proportions = [
  [0,0], [0.112,0.138], [0.29,0.442], [0.52,0.832],
  [0.74,1.075], [0.93,1.394], [0.993,1.515], [1.30,1.80], [1.7,2.15],
];
function heightScale(y) {
  let i = 1;
  while (i < proportions.length - 1 && y >= proportions[i][0]) i++;
  const [from, bottom] = proportions[i - 1];
  const [to, top] = proportions[i];
  const slope = (top - bottom) / (to - from);
  return { height: bottom + (y - from) * slope, slope };
}

// Limb vertices near an elbow or knee share weight between the adjacent bones.
export function createTraveler() {
  const bones = [];
  const positions = [], normals = [], colors = [], jointIndices = [], triangles = [], weights = [], finishes = [];
  const normalVector = new THREE.Vector3();
  function joint(name, parent, x, y, z = 0) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    parent?.add(bone);
    bones.push(bone);
    return bone;
  }
  const hips = joint('hips', null, 0, 0.52);
  const spine = joint('spine', hips, 0, 0.1);
  const hem = joint('cape', spine, 0, .28, .14);
  const head = joint('head', spine, 0, 0.42);

  function part(geometry, x, y, z, tint, main, end = main, bendY = 0, blend = 0.06) {
    const offset = positions.length / 3;
    const color = new THREE.Color(tint);
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const pigment = geometry.attributes.color;
    const isHead = main === head;
    const width = isHead ? 0.83 : 1;
    const depth = isHead ? 0.91 : 1;
    const finish = surfaceKind(tint, geometry);
    for (let i = 0; i < position.count; i++) {
      const height = position.getY(i) + y;
      const scaled = heightScale(height);
      positions.push((position.getX(i) + x) * width, scaled.height, (position.getZ(i) + z) * depth);
      normalVector.set(normal.getX(i) / width, normal.getY(i) / scaled.slope, normal.getZ(i) / depth).normalize();
      normals.push(normalVector.x, normalVector.y, normalVector.z);
      if (pigment) colors.push(pigment.getX(i), pigment.getY(i), pigment.getZ(i));
      else colors.push(color.r, color.g, color.b);
      finishes.push(finish);
      const lower = main === end ? 0 : THREE.MathUtils.smoothstep(bendY - height, -blend, blend);
      jointIndices.push(bones.indexOf(main), bones.indexOf(end), 0, 0);
      weights.push(1 - lower, lower, 0, 0);
    }
    const index = geometry.getIndex();
    if (index) {
      for (const vertex of index.array) triangles.push(offset + vertex);
    } else {
      for (let vertex = 0; vertex < position.count; vertex++) triangles.push(offset + vertex);
    }
    geometry.dispose();
  }
  buildNavigator(part, { hips, spine, hem, head });

  function limb(side) {
    const sign = side === 'left' ? -1 : 1;
    const armX = sign * 0.181, legX = sign * 0.10;
    const arm = joint(side + 'Shoulder', spine, armX, 0.31);
    const elbow = joint(side + 'Elbow', arm, 0, -0.19);
    const wrist = joint(side + 'Wrist', elbow, 0, -0.192);
    const thigh = joint(side + 'Hip', hips, legX, 0);
    const knee = joint(side + 'Knee', thigh, 0, -0.23);
    buildLimbs(part, { arm, elbow, wrist, thigh, knee, armX, legX });
    return { arm, elbow, wrist, thigh, knee, sign };
  }
  const limbs = [limb('left'), limb('right')];
  hips.updateMatrixWorld(true);
  const rest = new Map(bones.map(bone => [bone, heightScale(bone.getWorldPosition(new THREE.Vector3()).y).height]));
  for (const bone of bones) bone.position.y = rest.get(bone) - (rest.get(bone.parent) ?? 0);
  const hipHeight = hips.position.y;
  const geometry = new THREE.BufferGeometry();
  for (const [key, data] of [['position', positions], ['normal', normals], ['color', colors]]) {
    geometry.setAttribute(key, new THREE.Float32BufferAttribute(data, 3));
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(jointIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  geometry.setIndex(triangles);
  geometry.setAttribute('surfaceKind', new THREE.Float32BufferAttribute(finishes, 1));
  const body = new THREE.SkinnedMesh(geometry, navigatorMaterial());
  body.add(hips);
  body.bind(new THREE.Skeleton(bones));
  body.frustumCulled = false;

  let phase = 0, previousTime, stride = 0;
  let lastFacing = 0;
  function animate(time, speed, jumpHeight, combat = {}, facing = 0) {
    const dt = Math.max(0, Math.min(0.05, time - (previousTime ?? time)));
    previousTime = time;
    const turn = Math.atan2(Math.sin(facing-lastFacing),Math.cos(facing-lastFacing));
    lastFacing = facing;
    hem.rotation.z = THREE.MathUtils.damp(THREE.MathUtils.clamp(hem.rotation.z-turn*.28,-.32,.32),0,6,dt);
    const lift = Math.min(.65,speed*.061+jumpHeight*.25) + .045*Math.sin(time*5);
    hem.rotation.x = THREE.MathUtils.damp(hem.rotation.x,-lift,8,dt);
    const airborne = jumpHeight > 0.001;
    stride = THREE.MathUtils.damp(stride, airborne ? 0 : Math.min(speed / 7, 1.25), 14, dt);
    phase += speed * dt * 2.3;
    const idle = 1 - Math.min(1, stride);
    const sway = Math.sin(time * 0.85);
    hips.position.y = hipHeight - .012 * idle + .022 * stride * Math.abs(Math.sin(phase));
    // Shift the upper body off the rigid vertical line while the legs carry it.
    spine.rotation.z = (.032 + .014 * sway) * idle + Math.sin(phase) * .042 * stride;
    spine.rotation.x = -0.14 * stride + 0.023 * Math.sin(time * 2);
    if (combat.dodge) spine.rotation.x -= .55;
    const phaseOfSwing = combat.swingProgress ?? 0;
    const reach = Math.sin(Math.PI * phaseOfSwing);
    const direction = combat.stroke === 2 ? -1 : 1;
    const heavy = combat.stroke === 3 || combat.counterSwing;
    spine.rotation.y = -direction * (heavy ? .8 : .58) * Math.sin(2 * Math.PI * phaseOfSwing);
    if (heavy) spine.rotation.x += .22 * Math.sin(phaseOfSwing * Math.PI * 2);
    head.rotation.z = -spine.rotation.z * .63;
    head.rotation.y = Math.sin(time * .72) * .16 * idle * (1-reach);
    head.rotation.x = -.047 + sway * .029 * idle;
    for (const { arm, elbow, wrist, thigh, knee, sign } of limbs) {
      const swing = sign * Math.sin(phase) * stride;
      thigh.rotation.x = airborne ? sign * 0.30 : swing * 0.68 + idle * (sign > 0 ? -.073 : .09);
      knee.rotation.x = airborne ? -0.62 : -Math.max(0, -swing) * 0.83 - idle * .068;
      arm.rotation.x = airborne ? -0.26 : -swing * 0.66 + idle * (sign > 0 ? .12 : -.10);
      arm.rotation.z = sign * (airborne ? .55 : .15 + .042 * stride);
      elbow.rotation.x = .21 + .45 * stride;
      wrist.rotation.x = sign > 0 ? -.93 + reach * 1.23 : -.12;
      wrist.rotation.y = sign > 0 ? -.27 * (1 - reach) : .10;
      if (sign === 1) {
        arm.rotation.y = spine.rotation.y * .82;
        arm.rotation.z += direction * reach * .53;
        arm.rotation.x += (heavy ? 1.5 : .85) * reach;
        elbow.rotation.x -= .87 * reach;
      }
    }
  }
  return { body, animate };
}
