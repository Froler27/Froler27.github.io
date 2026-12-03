import * as THREE from './vendor/three-0.160.1.min.mjs';
import { sculptFace } from './navigator-face.mjs';

const navy = '#36565b', midnight = '#263943', teal = '#497779', mint = '#89b6aa';
const rust = '#aa5135', scarfLight = '#c76b44';
const gold = '#c69a64', cream = '#d7c3a7', leather = '#563b31';
const skin = '#e5b09b', hair = '#382623', hairLight = '#574139';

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
  part(loft([[0.918,0.061,0.06],[0.95,0.057,0.059],[0.981,0.055,0.062],
    [1.027,0.067,0.07]]), 0, 0, 0, skin, spine, head, 0.96, 0.045);
  for (const side of [-1, 1]) {
    face(ellipsoid(0.021, 0.034, 0.023).rotateX(-0.27), side * 0.137, 1.107, 0.004, skin);
    face(ellipsoid(0.008, 0.019, 0.015), side * 0.151, 1.111, -0.003, '#aa6865');
  }
  face(new THREE.TorusGeometry(0.012, 0.0023, 8, 18).rotateY(-0.6),
    -0.15, 1.073, -0.004, gold);

  // Sweep the entire cap to one side, with a continuous silhouette from the crown to the nape.
  const scalp = [], triangles = [];
  const sides = 96, rings = 28;
  for (let j = 0; j <= rings; j++) {
    for (let i = 0; i < sides; i++) {
      const t = j / rings;
      const angle = i * Math.PI * 2 / sides;
      const cos = Math.cos(angle);
      const phi = THREE.MathUtils.lerp(0.006, 1.86 - 0.56*cos, t);
      const wave = Math.sin(angle * 13 + t * 5.7) * 0.0035 * Math.sin(phi);
      const radius = Math.sin(phi);
      const x = (0.157 + wave)*radius*Math.sin(angle + 0.28*(1-t)) - 0.016*(1-t);
      const y = 1.151 + 0.172*Math.cos(phi) + 0.005*Math.sin(angle + t*5)*radius;
      const z = 0.015 - (0.146 + wave)*radius*cos;
      scalp.push(x,y,z);
      if (j === rings) continue;
      const a = j*sides+i, b = j*sides+(i+1)%sides;
      triangles.push(a,b,a+sides,b,b+sides,a+sides);
    }
  }
  face(surface(scalp,triangles), 0, 0, 0, hair);
  for (const [x, tip, bend] of [[-0.132,1.076,0.027],[-0.107,1.142,0.045],[-0.067,1.172,0.056],
    [-0.027,1.183,0.062],[0.016,1.167,0.061],[0.057,1.152,0.056],[0.084,1.155,0.049],
    [0.112,1.13,0.035],[0.142,1.086,0.017]]) {
    const z = -0.126 + Math.abs(x) * 0.52;
    const layers = Array.from({length: 13}, (_, i) => {
      const t = i / 12;
      const fullness = Math.sin(Math.PI * t ** 0.77) ** 0.82;
      return [THREE.MathUtils.lerp(tip, 1.3, t), .001 + .024*fullness, .002 + .026*fullness,
        x * (1 - .64*t*t) + bend*(1-t)**2, z - .041 + .128*t*t];
    });
    face(loft(layers,14),0,0,0,x < -0.065 || x > 0.08 ? hair : hairLight);
  }

  outfit(loft([
    [0.46, 0.187, 0.119], [0.535, 0.175, 0.119], [0.65, 0.141, 0.096],
    [0.745, 0.155, 0.111], [0.838, 0.178, 0.112], [0.888, 0.167, 0.100],
    [0.919, 0.132, 0.086], [0.95, 0.076, 0.067],
  ]), 0, 0, 0, navy);
  // Wrap across the collarbone with an uneven edge, gathered over one shoulder.
  const scarf = loft([[0.873,0.148,0.112],[0.894,0.139,0.113],[0.923,0.107,0.095],
    [0.956,0.079,0.079],[0.964,0.067,0.072]],48);
  const scarfPoints = scarf.attributes.position;
  for (let i=0;i<scarfPoints.count;i++) {
    const x=scarfPoints.getX(i), z=scarfPoints.getZ(i);
    const corrugation = 0.005*Math.sin(scarfPoints.getY(i)*248+x*24);
    scarfPoints.setXYZ(i,x,scarfPoints.getY(i)+x*0.18+z*0.053,z+Math.sign(z)*corrugation);
  }
  scarf.computeVertexNormals();
  outfit(scarf, 0, 0, 0, rust);
  outfit(ellipsoid(0.046,0.027,0.025).rotateZ(0.34), 0.109,0.925,-0.078,scarfLight);
  outfit(new THREE.TorusGeometry(0.019,0.003,8,24).rotateY(-0.36), 0.124,0.904,-0.101,gold);
  belt(loft([[0.549,0.175,0.121],[0.559,0.181,0.124],[0.581,0.170,0.119]]),0,0,0,leather);
  belt(new THREE.TorusGeometry(0.024,0.005,8,20).scale(1,0.76,1),0.032,0.565,-0.124,gold);
  belt(ellipsoid(0.046,0.064,0.025).rotateZ(-0.16),0.151,0.519,-0.064,leather);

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
    const spread = 0.122 + 0.135 * v;
    return [
      u * spread + 0.031 * (1-v) - 0.042*v,
      0.942 - 0.52 * v + 0.09 * u * u * v + 0.052 * u * v + 0.018 * Math.cos(u * Math.PI * 3) * v ** 2,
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
    cloth(surface(vertices, triangles), offset ? midnight : teal);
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
      strip([[side * 0.935,t], [side * 0.96,t + 0.013]], 0.0016, cream);
    }
  }

  // The scarf ends lie behind the shoulders and lift with the cloak.
  for (const side of [-1,1]) {
    const vertices = [], faces = [];
    for (let i=0;i<=16;i++) {
      const t=i/16;
      for (const edge of [-1,1]) vertices.push(
        .097 + .069*side*t + .019*edge*(1-.31*t),
        .938 - t*(side>0 ? .267 : .345) + edge*t*.011,
        .106 + .133*t - .028*t*t + .008*Math.sin(t*9+edge),
      );
      if (i<16) {
        const a=i*2;
        faces.push(a,a+2,a+1,a+1,a+2,a+3);
      }
    }
    // Give the reverse side separate vertices so the cloth normals stay valid.
    cloth(surface(vertices,faces),side>0 ? rust : scarfLight);
    cloth(surface(vertices,faces.slice().reverse()),'#893c2a');
  }
}

export function buildLimbs(part, { arm, elbow, wrist, thigh, knee, armX, legX }) {
  // The sleeve slopes inward to the collar and narrows at the forearm.
  const sign = Math.sign(armX);
  part(loft([[0.562,0.032,0.039],[0.62,0.042,0.047],[0.696,0.050,0.052],
    [0.752,0.056,0.056],[0.817,0.062,0.061],[0.866,0.061,0.063,-sign*.012],
    [0.902,0.046,0.051,-sign*.03],[0.926,0.001,0.01,-sign*.037]]),
    armX, 0, 0, navy, arm, elbow, 0.74);
  part(loft([[0.559,0.034,0.04],[0.571,0.038,0.042],[0.63,0.045,0.049]]),
    armX, 0, 0, leather, elbow);
  part(loft([[0.608,0.043,0.048],[0.615,0.046,0.049],[0.622,0.046,0.049]]),
    armX, 0, 0, cream, elbow);
  part(ellipsoid(0.031,0.032,0.021), armX,0.542,-0.008, leather,wrist);
  for (let i=0;i<4;i++) {
    const offset = (i-1.5)*0.015;
    part(ellipsoid(0.009,0.018-Math.abs(offset)*.18,0.010).rotateX(-0.65),
      armX+offset,0.518+Math.abs(offset)*.2,-0.018,leather,wrist);
  }
  part(ellipsoid(0.011,0.023,0.012).rotateZ(sign*.42), armX*0.88,0.54,-0.03,leather,wrist);
  if (sign > 0) buildSword(part,wrist,armX);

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


function buildSword(part, wrist, x) {
  const gripY = 0.526;
  const mount = (geometry, z, tint) => part(geometry, x, gripY, z, tint, wrist);
  mount(new THREE.CylinderGeometry(0.018,0.018,0.13,12).rotateX(Math.PI/2), -0.012, midnight);
  mount(gem(0.03,0.025,0.035), 0.069, gold);
  mount(thread([[-0.108,0.014,-0.12], [-0.063,0.004,-0.097], [0,0,-0.086],
    [0.063,0.004,-0.097], [0.108,0.014,-0.12]], 0.012), 0, gold);
  // Rotate a four-sided loft to give the blade a raised spine and beveled edges.
  mount(loft([[0.10,0.036,0.007], [0.17,0.045,0.011], [0.56,0.030,0.008],
    [0.71,0.001,0.001]], 4).rotateX(-Math.PI/2), 0, '#b7c6cc');
  mount(thread([[0,0.012,-0.17],[0,0.010,-0.44],[0,0.008,-0.55]],0.0026), 0, '#8aaba9');
  mount(gem(0.024,0.02,0.036), -0.106, mint);
}
