import * as THREE from './vendor/three-0.160.1.min.mjs';

// Limb vertices near an elbow or knee share weight between the adjacent bones.
export function createTraveler() {
  const bones = [];
  const positions = [], normals = [], colors = [], indices = [], weights = [];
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
  const head = joint('head', spine, 0, 0.42);

  function part(geometry, x, y, z, tint, main, end = main, bendY = 0) {
    const surface = geometry.index ? geometry.toNonIndexed() : geometry;
    const color = new THREE.Color(tint);
    const position = surface.attributes.position;
    const normal = surface.attributes.normal;
    for (let i = 0; i < position.count; i++) {
      const height = position.getY(i) + y;
      positions.push(position.getX(i) + x, height, position.getZ(i) + z);
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colors.push(color.r, color.g, color.b);
      const lower = main === end ? 0 : THREE.MathUtils.smoothstep(bendY - height, -0.06, 0.06);
      indices.push(bones.indexOf(main), bones.indexOf(end), 0, 0);
      weights.push(1 - lower, lower, 0, 0);
    }
    if (surface !== geometry) surface.dispose();
    geometry.dispose();
  }
  part(new THREE.CylinderGeometry(0.18, 0.23, 0.46, 10), 0, 0.78, 0, '#845774', spine);
  part(new THREE.SphereGeometry(0.176, 12, 10), 0, 1.12, 0, '#e3b591', head);
  part(new THREE.CylinderGeometry(0.15, 0.27, 0.10, 12), 0, 1.26, 0, '#eacf91', head);
  part(new THREE.BoxGeometry(0.24, 0.24, 0.12), 0, 0.84, 0.17, '#755344', spine);

  function limb(side) {
    const sign = side === 'left' ? -1 : 1;
    const armX = sign * 0.22, legX = sign * 0.10;
    const arm = joint(side + 'Shoulder', spine, armX, 0.31);
    const elbow = joint(side + 'Elbow', arm, 0, -0.19);
    const thigh = joint(side + 'Hip', hips, legX, 0);
    const knee = joint(side + 'Knee', thigh, 0, -0.23);
    part(new THREE.CylinderGeometry(0.073, 0.055, 0.37, 7, 8), armX, 0.745, 0, '#91667b', arm, elbow, 0.74);
    part(new THREE.SphereGeometry(0.065, 8, 6), armX, 0.54, 0, '#e3b591', elbow);
    part(new THREE.CylinderGeometry(0.095, 0.063, 0.45, 8, 10), legX, 0.305, 0, '#42465a', thigh, knee, 0.29);
    part(new THREE.BoxGeometry(0.14, 0.12, 0.21), legX, 0.067, -0.035, '#61443e', knee);
    return { arm, elbow, thigh, knee, sign };
  }
  const limbs = [limb('left'), limb('right')];
  const geometry = new THREE.BufferGeometry();
  for (const [key, data] of [['position', positions], ['normal', normals], ['color', colors]]) {
    geometry.setAttribute(key, new THREE.Float32BufferAttribute(data, 3));
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const body = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.82,
  }));
  body.add(hips);
  body.bind(new THREE.Skeleton(bones));
  body.frustumCulled = false;

  let phase = 0, previousTime, stride = 0;
  function animate(time, speed, jumpHeight, combat = {}) {
    const dt = Math.max(0, Math.min(0.05, time - (previousTime ?? time)));
    previousTime = time;
    const airborne = jumpHeight > 0.001;
    stride = THREE.MathUtils.damp(stride, airborne ? 0 : Math.min(speed / 7, 1.25), 14, dt);
    phase += speed * dt * 2.3;
    hips.position.y = 0.52 + 0.019 * stride * Math.abs(Math.sin(phase));
    spine.rotation.x = -0.14 * stride + 0.023 * Math.sin(time * 2);
    if (combat.dodge) spine.rotation.x -= .55;
    const phaseOfSwing = combat.swing ? 1 - combat.swing / .42 : 0;
    const reach = Math.sin(Math.PI * phaseOfSwing);
    spine.rotation.y = -.58 * Math.sin(2 * Math.PI * phaseOfSwing);
    head.rotation.z = 0.018 * Math.sin(time * 1.4);
    for (const { arm, elbow, thigh, knee, sign } of limbs) {
      const swing = sign * Math.sin(phase) * stride;
      thigh.rotation.x = airborne ? sign * 0.30 : swing * 0.68;
      knee.rotation.x = airborne ? -0.62 : -Math.max(0, -swing) * 0.83;
      arm.rotation.x = airborne ? -0.26 : -swing * 0.66;
      arm.rotation.z = sign * (airborne ? 0.60 : 0.10);
      elbow.rotation.x = 0.15 + 0.45 * stride;
      if (sign === 1) {
        arm.rotation.y = spine.rotation.y;
        arm.rotation.x += .85 * reach;
        elbow.rotation.x -= .87 * reach;
      }
    }
  }
  return { body, animate };
}
