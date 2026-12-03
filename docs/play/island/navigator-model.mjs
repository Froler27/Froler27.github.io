import * as THREE from './vendor/three-0.160.1.min.mjs';

const navy = '#203a60', midnight = '#152747', teal = '#368e9d', mint = '#8bddd0';
const gold = '#e9b45e', cream = '#fcdfac', leather = '#513750';
const skin = '#e9ad8f', hair = '#26334c', hairLight = '#425878';

function ellipsoid(x, y, z) {
  return new THREE.SphereGeometry(1, 20, 12).scale(x, y, z);
}

function thread(points, thickness) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, Math.max(8, points.length * 3), thickness, 6, false);
}

// Loft horizontal cross sections with independent width, depth and center.
function loft(rows, sides = 32) {
  const vertices = [], faces = [];
  for (const [y, width, depth, cx = 0, cz = 0] of rows) {
    for (let i = 0; i < sides; i++) {
      const angle = i * Math.PI * 2 / sides;
      vertices.push(cx + width * Math.sin(angle), y, cz - depth * Math.cos(angle));
    }
  }
  for (let row = 1; row < rows.length; row++) {
    for (let i = 0; i < sides; i++) {
      const a = (row - 1) * sides + i;
      const b = (row - 1) * sides + (i + 1) % sides;
      faces.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  return surface(vertices, faces);
}

function surface(vertices, faces) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function gem(width, height, depth) {
  return new THREE.OctahedronGeometry(1).scale(width, height, depth);
}

export function buildNavigator(part, { hips, spine, hem, head }) {
  const on = bone => (geometry, x, y, z, color) => part(geometry, x, y, z, color, bone);
  const face = on(head);
  const outfit = on(spine);
  const belt = on(hips);

  // Jaw, cheekbones and brow define the profile before facial details are added.
  face(loft([
    [0.993, 0.002, 0.003, 0, -0.047], [1.014, 0.071, 0.085, 0, -0.037],
    [1.052, 0.111, 0.115, 0, -0.014], [1.101, 0.145, 0.133, 0, -0.007],
    [1.163, 0.15, 0.134], [1.219, 0.129, 0.111], [1.263, 0.068, 0.071],
    [1.279, 0.001, 0.001],
  ]), 0, 0, 0, skin);
  face(ellipsoid(0.065, 0.099, 0.066), 0, 1.002, 0, skin);
  face(ellipsoid(0.025, 0.028, 0.025), 0, 1.085, -0.139, skin);
  face(thread([[-0.025, 1.048, -0.137], [0, 1.043, -0.149], [0.024, 1.051, -0.139]], 0.0035),
    0, 0, 0, '#943f52');

  for (const side of [-1, 1]) {
    face(ellipsoid(0.028, 0.042, 0.035), side * 0.139, 1.09, 0.006, skin);
    face(gem(0.009, 0.024, 0.01), side * 0.154, 1.053, -0.014, gold);
    const eye = (width, height, depth, x, y, z, color) =>
      face(ellipsoid(width, height, depth).rotateY(-side * 0.32).rotateZ(side * 0.12), side * x, y, z, color);
    eye(0.035, 0.022, 0.012, 0.066, 1.132, -0.129, midnight);
    eye(0.030, 0.017, 0.010, 0.066, 1.128, -0.136, '#fff1dc');
    eye(0.015, 0.017, 0.008, 0.062, 1.128, -0.145, '#168891');
    eye(0.008, 0.014, 0.005, 0.062, 1.13, -0.152, midnight);
    eye(0.0045, 0.005, 0.004, 0.058, 1.136, -0.157, '#ffffff');
    eye(0.032, 0.005, 0.008, 0.067, 1.165, -0.122, hair);
  }

  face(ellipsoid(0.151, 0.149, 0.116), 0, 1.136, 0.066, hair);
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.031;
    const z = 0.147 - Math.abs(x) * 0.45;
    face(loft([
      [1.027 + Math.abs(x) * 0.28, 0.002, 0.003, x * 1.25, z + 0.024],
      [1.076, 0.025, 0.027, x * 1.23, z + 0.018],
      [1.156, 0.034, 0.038, x, z], [1.23, 0.02, 0.022, x * 0.8, 0.055],
    ], 12), 0, 0, 0, i % 3 === 0 ? hairLight : hair);
  }
  for (const [x, tip] of [[-0.136, 1.062], [-0.108, 1.156], [-0.062, 1.185], [-0.016, 1.191],
    [0.035, 1.164], [0.084, 1.145], [0.134, 1.068]]) {
    const z = -0.11 + Math.abs(x) * 0.32;
    face(loft([
      [tip, 0.002, 0.002, x + 0.024, z - 0.02],
      [(tip + 1.254) / 2, 0.033, 0.031, x + 0.009, z - 0.016],
      [1.245, 0.043, 0.028, x - 0.025, z + 0.009],
      [1.278, 0.006, 0.011, x - 0.03, 0],
    ], 14), 0, 0, 0, x < 0 ? hairLight : hair);
  }

  const brim = (geometry) => {
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      position.setY(i, position.getY(i) + 0.32 * x * x + 0.10 * z);
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  face(brim(loft([
    [1.26, 0.001, 0.001], [1.267, 0.33, 0.285], [1.283, 0.338, 0.293],
    [1.305, 0.23, 0.213], [1.317, 0.17, 0.152],
  ], 56)), 0, 0, 0, navy);
  face(brim(loft([
    [1.265, 0.322, 0.278], [1.269, 0.34, 0.296], [1.28, 0.342, 0.298],
    [1.286, 0.329, 0.287],
  ], 56)), 0, 0, 0, gold);
  face(loft([
    [1.30, 0.218, 0.189], [1.348, 0.185, 0.161, -0.004],
    [1.418, 0.138, 0.125, -0.022, 0.009], [1.493, 0.087, 0.078, -0.056, 0.021],
    [1.557, 0.048, 0.041, -0.095, 0.044], [1.592, 0.018, 0.020, -0.142, 0.058],
    [1.584, 0.001, 0.001, -0.169, 0.062],
  ]), 0, 0, 0, midnight);
  face(loft([[1.312, 0.214, 0.192], [1.334, 0.212, 0.185], [1.372, 0.174, 0.161, -0.012]]),
    0, 0, 0, teal);
  face(gem(0.043, 0.047, 0.015), 0.008, 1.347, -0.183, gold);
  face(gem(0.025, 0.031, 0.012), 0.008, 1.347, -0.197, mint);
  face(thread([[0.145, 1.33, 0.098], [0.22, 1.428, 0.084], [0.299, 1.517, 0.095]], 0.006),
    0, 0, 0, cream);
  for (const side of [-1, 1]) {
    face(ellipsoid(0.026, 0.097, 0.008).rotateZ(-0.66 + side * 0.26),
      0.246 + side * 0.018, 1.459 + side * 0.023, 0.094, side > 0 ? mint : cream);
  }

  outfit(loft([
    [0.52, 0.172, 0.104], [0.65, 0.140, 0.091], [0.77, 0.172, 0.112],
    [0.88, 0.191, 0.105], [0.925, 0.157, 0.086], [0.972, 0.069, 0.069],
  ]), 0, 0, 0, navy);
  outfit(loft([[0.88, 0.214, 0.124], [0.909, 0.206, 0.125], [0.976, 0.092, 0.087],
    [0.992, 0.075, 0.072]]), 0, 0, 0, teal);
  outfit(loft([[0.875, 0.208, 0.121], [0.887, 0.216, 0.128], [0.901, 0.212, 0.129]]),
    0, 0, 0, gold);
  belt(loft([[0.55, 0.176, 0.117], [0.563, 0.182, 0.121], [0.6, 0.164, 0.112]]), 0, 0, 0, leather);
  outfit(gem(0.041, 0.044, 0.012), 0, 0.892, -0.126, gold);
  outfit(gem(0.023, 0.026, 0.011), 0, 0.892, -0.137, mint);
  belt(gem(0.034, 0.037, 0.017), 0, 0.578, -0.118, gold);
  belt(ellipsoid(0.060, 0.074, 0.035).rotateZ(-0.18), 0.152, 0.525, -0.062, leather);
  belt(gem(0.019, 0.026, 0.009), 0.149, 0.539, -0.097, cream);
  for (const side of [-1, 1]) {
    outfit(thread([
      [side * 0.122, 0.878, -0.101], [side * 0.073, 0.764, -0.106],
      [side * 0.056, 0.662, -0.09], [side * 0.053, 0.586, -0.111],
    ], 0.006), 0, 0, 0, gold);
  }

  // Embroidery and cloth use the same parametrization, so the hem's
  // skin weights deform the pattern and the fabric together.
  function drape(u, v, offset = 0) {
    const spread = 0.134 + 0.161 * v;
    return [
      u * spread,
      0.93 - 0.574 * v + 0.046 * u * u * v + 0.018 * Math.cos(u * Math.PI * 3) * v ** 2,
      0.155 + 0.132 * v - 0.124 * u * u + 0.021 * Math.cos(u * Math.PI * 4 + v) * v + offset,
    ];
  }
  function cloth(geometry, tint) {
    part(geometry, 0, 0, 0, tint, spine, hem, 0.71, 0.20);
  }
  for (const offset of [0, -0.009]) {
    const vertices = [], triangles = [];
    const columns = 32, rows = 24;
    for (let y = 0; y <= rows; y++) for (let x = 0; x <= columns; x++) {
      vertices.push(...drape(x / columns * 2 - 1, y / rows, offset));
      if (y === rows || x === columns) continue;
      const a = y * (columns + 1) + x, below = a + columns + 1;
      triangles.push(...(offset ? [a,a+1,below, a+1,below+1,below] : [a,below,a+1, a+1,below,below+1]));
    }
    cloth(surface(vertices, triangles), offset ? '#476a7b' : navy);
  }
  const strip = (points, thickness, tint) =>
    cloth(thread(points.map(([u,v]) => drape(u, v, 0.004)), thickness), tint);
  for (const side of [-1, 1]) {
    strip(Array.from({length: 13}, (_, i) => [side * 0.99, i / 12]), 0.007, gold);
    strip(Array.from({length: 13}, (_, i) => [side * 0.89, 0.23 + i / 16]), 0.003, mint);
  }
  for (const [height, width, tint] of [[1, 0.008, gold], [0.945, 0.004, teal]]) {
    strip(Array.from({length: 21}, (_, i) => [i / 10 - 1, height]), width, tint);
  }
  for (const size of [1, 0.63]) {
    strip([[0,0.48-size*0.225], [size*0.42,0.48], [0,0.48+size*0.225], [-size*0.42,0.48],
      [0,0.48-size*0.225]].flatMap(([u,v], i, points) => i === points.length-1 ? [[u,v]] :
        [[u,v], [(u+points[i+1][0])/2,(v+points[i+1][1])/2]]), 0.006, size === 1 ? gold : mint);
  }
  for (const u of [-0.59, 0, 0.59]) {
    const [x,y,z] = drape(u, u ? 0.77 : 0.48, 0.011);
    part(gem(u ? 0.019 : 0.037, u ? 0.024 : 0.064, 0.009), x,y,z, u ? gold : mint,
      spine, hem, 0.71, 0.20);
  }
}

export function buildLimbs(part, { arm, elbow, thigh, knee, armX, legX }) {
  part(loft([[0.56, 0.043, 0.04], [0.689, 0.062, 0.058], [0.77, 0.073, 0.068],
    [0.86, 0.078, 0.068], [0.936, 0.034, 0.042]]), armX, 0, 0, cream, arm, elbow, 0.74);
  part(ellipsoid(0.091, 0.067, 0.085), armX, 0.873, 0.003, teal, arm);
  part(loft([[0.574, 0.052, 0.055], [0.59, 0.055, 0.055], [0.654, 0.059, 0.059]]),
    armX, 0, 0, midnight, elbow);
  part(loft([[0.644, 0.06, 0.061], [0.65, 0.061, 0.062], [0.659, 0.059, 0.06]]),
    armX, 0, 0, gold, elbow);
  part(ellipsoid(0.048, 0.055, 0.038), armX, 0.548, -0.005, leather, elbow);
  part(ellipsoid(0.018, 0.032, 0.023), armX * 0.9, 0.557, -0.036, leather, elbow);
  if (armX > 0) buildSword(part, elbow, armX);

  part(loft([[0.106, 0.052, 0.053], [0.222, 0.064, 0.061], [0.304, 0.069, 0.068],
    [0.403, 0.086, 0.075], [0.552, 0.085, 0.084]]),
    legX, 0, 0, midnight, thigh, knee, 0.29);
  part(loft([[0.029,0.062,0.105,0,-0.037], [0.045,0.074,0.119,0,-0.042],
    [0.084,0.074,0.115,0,-0.041], [0.12,0.059,0.074,0,-0.021],
    [0.203,0.062,0.060], [0.246,0.072,0.068]]), legX, 0, 0, leather, knee);
  part(loft([[0.014,0.061,0.106,0,-0.042],[0.023,0.075,0.121,0,-0.043],
    [0.04,0.075,0.122,0,-0.043]]), legX, 0, 0, midnight, knee);
  for (const y of [0.173,0.207]) {
    part(loft([[y-0.012,0.067,0.065],[y,0.071,0.071],[y+0.009,0.065,0.066]]),
      legX, 0, 0, navy, knee);
    part(gem(0.016,0.016,0.007), legX + Math.sign(legX)*0.026, y, -0.066, gold, knee);
  }
}


function buildSword(part, elbow, x) {
  const gripY = 0.548;
  const mount = (geometry, z, tint) => part(geometry, x, gripY, z, tint, elbow);
  mount(new THREE.CylinderGeometry(0.018,0.018,0.13,12).rotateX(Math.PI/2), -0.012, midnight);
  mount(gem(0.03,0.025,0.035), 0.069, gold);
  mount(thread([[-0.108,0.014,-0.12], [-0.063,0.004,-0.097], [0,0,-0.086],
    [0.063,0.004,-0.097], [0.108,0.014,-0.12]], 0.012), 0, gold);
  // Rotate a four-sided loft to give the blade a raised spine and beveled edges.
  mount(loft([[0.10,0.046,0.008], [0.18,0.064,0.014], [0.65,0.041,0.011],
    [0.82,0.001,0.001]], 4).rotateX(-Math.PI/2), 0, '#c5e7ee');
  mount(thread([[0,0.013,-0.18],[0,0.012,-0.52],[0,0.01,-0.65]],0.0045), 0, '#63c5c5');
  mount(gem(0.024,0.02,0.036), -0.106, mint);
}
