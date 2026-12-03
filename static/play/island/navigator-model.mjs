import * as THREE from './vendor/three-0.160.1.min.mjs';
import { sculptFace } from './navigator-face.mjs';

const navy = '#364e67', midnight = '#273447', teal = '#3d6465', mint = '#739d98';
const gold = '#c69a64', cream = '#c9b79b', leather = '#563b31';
const skin = '#e5b09b', hair = '#332936', hairLight = '#51404a';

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

  sculptFace(face);
  face(ellipsoid(0.064, 0.091, 0.068), 0, 0.998, 0.008, skin);
  for (const side of [-1, 1]) {
    face(ellipsoid(0.021, 0.034, 0.023).rotateX(-0.27), side * 0.137, 1.107, 0.004, skin);
    face(ellipsoid(0.008, 0.019, 0.015), side * 0.151, 1.111, -0.003, '#aa6865');
    face(new THREE.TorusGeometry(0.013, 0.0025, 8, 18).rotateY(side * .6),
      side * 0.15, 1.073, -0.004, gold);
  }

  face(ellipsoid(0.151, 0.149, 0.116), 0, 1.136, 0.066, hair);
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 0.021;
    const z = 0.147 - Math.abs(x) * 0.45;
    face(loft([
      [1.031 + Math.abs(x) * 0.31 + 0.015 * Math.sin(i * 2.6), 0.002, 0.003, x * 1.25, z + 0.024],
      [1.076, 0.017, 0.018, x * 1.23, z + 0.018],
      [1.156, 0.023, 0.033, x, z], [1.23, 0.02, 0.022, x * 0.8, 0.055],
    ], 12), 0, 0, 0, i % 3 === 0 ? hairLight : hair);
  }
  for (const [x, tip] of [[-0.142, 1.061], [-0.121, 1.11], [-0.099, 1.149],
    [-0.076, 1.181], [-0.054, 1.195], [-0.023, 1.193], [0.012, 1.177], [0.051, 1.151],
    [0.086, 1.145], [0.11, 1.112], [0.137, 1.086]]) {
    const z = -0.111 + Math.abs(x) * 0.33;
    const layers = Array.from({length: 12}, (_, i) => {
      const t = i / 11;
      const width = Math.sin(Math.PI * t ** 0.78) ** 0.78;
      return [
        THREE.MathUtils.lerp(tip,1.293,t), 0.001 + width * 0.024, 0.002 + width * 0.024,
        x + 0.035 - 0.082*t + 0.017 * Math.sin(t * Math.PI), z - 0.033 + 0.13*t*t,
      ];
    });
    face(loft(layers,16), 0, 0, 0, x < 0 ? hairLight : hair);
  }

  const brim = (geometry) => {
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      position.setY(i, position.getY(i) + 0.58 * x * x + 0.10 * z + 0.16 * x * z + 0.11 * z * z);
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  face(brim(loft([
    [1.26, 0.001, 0.001], [1.267, 0.307, 0.271], [1.283, 0.319, 0.282],
    [1.305, 0.23, 0.213], [1.317, 0.17, 0.152],
  ], 56)), 0, 0, 0, navy);
  face(brim(loft([
    [1.265, 0.298, 0.263], [1.269, 0.315, 0.279], [1.279, 0.321, 0.284],
    [1.286, 0.313, 0.276],
  ], 56)), 0, 0, 0, gold);
  face(loft([
    [1.30, 0.215, 0.185], [1.345, 0.202, 0.17, -0.006],
    [1.40, 0.178, 0.149, -0.016, 0.006], [1.443, 0.147, 0.126, -0.026, 0.011],
    [1.472, 0.103, 0.086, -0.047, 0.009], [1.477, 0.056, 0.047, -0.077, 0.018],
    [1.465, 0.002, 0.003, -0.092, 0.024],
  ]), 0, 0, 0, midnight);
  face(loft([[1.315, 0.217, 0.19], [1.333, 0.214, 0.185], [1.356, 0.2, 0.174, -0.009]]),
    0, 0, 0, leather);
  face(new THREE.TorusGeometry(0.026,0.004,6,20), -0.092, 1.34, -0.161, gold);
  face(gem(0.011, 0.019, 0.009).rotateZ(0.25), -0.092, 1.34, -0.162, mint);
  const quill = [[0.171, 1.33, 0.098], [0.219, 1.423, 0.089], [0.276, 1.503, 0.072]];
  face(thread(quill, 0.003), 0, 0, 0, cream);
  const feather = new THREE.Vector3();
  const stem = new THREE.CatmullRomCurve3(quill.map(point => new THREE.Vector3(...point)));
  for (let i = 0; i < 15; i++) {
    const t = 0.25 + i * 0.047;
    stem.getPoint(t, feather);
    const width = 0.039 * Math.sin(t * Math.PI);
    for (const sign of [-1, 1]) {
      face(thread([[feather.x, feather.y, feather.z],
        [feather.x + width * sign * .63, feather.y + width * .49, feather.z + .002],
        [feather.x + width * sign, feather.y + width * .94, feather.z + .005]], 0.0026),
      0, 0, 0, i % 3 ? cream : '#978778');
    }
  }

  outfit(loft([
    [0.52, 0.172, 0.104], [0.65, 0.140, 0.091], [0.77, 0.172, 0.112],
    [0.88, 0.191, 0.105], [0.925, 0.157, 0.086], [0.972, 0.069, 0.069],
  ]), 0, 0, 0, navy);
  outfit(loft([[0.88, 0.214, 0.124], [0.909, 0.207, 0.124], [0.939, 0.151, 0.097],
    [0.953, 0.093, 0.079], [0.973, 0.076, 0.072]]), 0, 0, 0, teal);
  outfit(loft([[0.875, 0.208, 0.121], [0.887, 0.216, 0.128], [0.901, 0.212, 0.129]]),
    0, 0, 0, gold);
  belt(loft([[0.55, 0.176, 0.117], [0.563, 0.182, 0.121], [0.6, 0.164, 0.112]]), 0, 0, 0, leather);
  outfit(gem(0.041, 0.044, 0.012), 0, 0.892, -0.126, gold);
  outfit(gem(0.023, 0.026, 0.011), 0, 0.892, -0.137, mint);
  belt(gem(0.034, 0.037, 0.017), 0, 0.578, -0.118, gold);
  belt(ellipsoid(0.060, 0.074, 0.035).rotateZ(-0.18), 0.152, 0.525, -0.062, leather);
  belt(gem(0.019, 0.026, 0.009), 0.149, 0.539, -0.097, cream);
  // The front closure wraps diagonally under the collar and anchors at the waist.
  outfit(thread([
    [-0.032,0.888,-0.125],[-0.053,0.824,-0.113],[-0.038,0.754,-0.115],
    [0.013,0.673,-0.099],[0.025,0.586,-0.113],
  ],0.0085),0,0,0,midnight);
  outfit(thread([
    [-0.023,0.886,-0.132],[-0.041,0.822,-0.119],[-0.027,0.752,-0.12],
    [0.023,0.67,-0.102],[0.034,0.584,-0.116],
  ],0.003),0,0,0,gold);
  for (const [x,y,z] of [[-0.053,0.8,-0.115],[-0.038,0.741,-0.112],[0,0.681,-0.1],[0.013,0.625,-0.097]]) {
    outfit(ellipsoid(0.009,0.006,0.009),x,y,z,gold);
  }
  const strap = thread([[0.144,0.906,-0.081],[0.132,0.829,-0.102],[0.108,0.735,-0.099],
    [0.094,0.654,-0.08],[0.089,0.583,-0.104]],0.014);
  outfit(strap,0,0,0,leather);

  // Embroidery and cloth use the same parametrization, so the hem's
  // skin weights deform the pattern and the fabric together.
  function drape(u, v, offset = 0) {
    const spread = 0.134 + 0.161 * v;
    return [
      u * spread,
      0.93 - 0.52 * v + 0.095 * u * u * v + 0.018 * Math.cos(u * Math.PI * 3) * v ** 2,
      0.157 + 0.095 * v - 0.106 * u * u + (0.012 + v * 0.023) * Math.cos(u * Math.PI * 4 + v * 0.7) + offset,
    ];
  }
  function cloth(geometry, tint) {
    geometry.userData.woven = true;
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
    strip(Array.from({length: 13}, (_, i) => [side * 0.99, i / 12]), 0.0035, gold);
    strip(Array.from({length: 13}, (_, i) => [side * 0.89, 0.23 + i / 16]), 0.003, mint);
  }
  for (const [height, width, tint] of [[1, 0.004, gold], [0.945, 0.0025, teal]]) {
    strip(Array.from({length: 21}, (_, i) => [i / 10 - 1, height]), width, tint);
  }
  // Compass embroidery follows the folds; the four long petals read at gameplay distance.
  strip(Array.from({length: 31}, (_, i) => {
    const angle = i * Math.PI / 15;
    return [0.365 * Math.sin(angle), 0.51 + 0.177 * Math.cos(angle)];
  }), 0.003, gold);
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const radius = i % 2 ? 0.47 : 1;
    strip([[0,0.51], [0.27 * Math.sin(angle) * radius, 0.51 + 0.142 * Math.cos(angle) * radius]],
      i % 2 ? 0.002 : 0.003, i % 2 ? mint : gold);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const t = i / 16 + 0.29;
      strip([[side * 0.935,t], [side * 0.96,t + 0.013]], 0.0025, cream);
    }
  }
}

export function buildLimbs(part, { arm, elbow, thigh, knee, armX, legX }) {
  part(loft([[0.56, 0.043, 0.04], [0.689, 0.062, 0.058], [0.77, 0.073, 0.068],
    [0.86, 0.073, 0.063], [0.913, 0.034, 0.042]]), armX, 0, 0, cream, arm, elbow, 0.74);
  part(loft([[0.817,0.065,0.067],[0.837,0.073,0.073],[0.881,0.078,0.074],[0.910,0.064,0.063],[0.928,0.041,0.041],[0.941,0.001,0.001]]),
    armX, 0, 0, navy, arm);
  part(loft([[0.574, 0.052, 0.055], [0.59, 0.055, 0.055], [0.654, 0.059, 0.059]]),
    armX, 0, 0, midnight, elbow);
  part(loft([[0.644, 0.06, 0.061], [0.65, 0.061, 0.062], [0.659, 0.059, 0.06]]),
    armX, 0, 0, gold, elbow);
  part(ellipsoid(0.035, 0.035, 0.022), armX, 0.558, -0.008, leather, elbow);
  for (let i = 0; i < 4; i++) {
    const offset = (i - 1.5) * 0.018;
    part(ellipsoid(0.009, 0.021 - Math.abs(offset)*.16, 0.011).rotateX(-0.62),
      armX + offset, 0.524 + Math.abs(offset)*.24, -0.019, leather, elbow);
  }
  part(ellipsoid(0.011, 0.027, 0.012).rotateZ(Math.sign(armX) * .44),
    armX * 0.87, 0.55, -0.031, leather, elbow);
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
