import * as THREE from './vendor/three-0.160.1.min.mjs';

// Rest-pose dimensions sampled from the chin to the scalp.
const profile = [
  [0.993, 0.003, 0.004, -0.054], [1.01, 0.062, 0.08, -0.038],
  [1.041, 0.092, 0.107, -0.014], [1.08, 0.117, 0.122, -0.006],
  [1.115, 0.137, 0.128, 0], [1.152, 0.144, 0.128, 0.002],
  [1.193, 0.144, 0.124, 0.005], [1.23, 0.126, 0.113, 0.009],
  [1.268, 0.082, 0.08, 0.012], [1.292, 0.001, 0.001, 0.019],
];
const clamp = THREE.MathUtils.clamp;

function section(y) {
  const next = profile.findIndex(row => row[0] > y);
  if (next < 1) return (next === 0 ? profile[0] : profile.at(-1)).slice(1);
  const a = profile[next - 1], b = profile[next];
  const t = (y - a[0]) / (b[0] - a[0]);
  const previous = profile[next - 2] ?? a, following = profile[next + 1] ?? b;
  return a.slice(1).map((value, i) => {
    const col = i + 1;
    const slopeA = (b[col] - previous[col]) / (b[0] - previous[0]) * (b[0] - a[0]);
    const slopeB = (following[col] - a[col]) / (following[0] - a[0]) * (b[0] - a[0]);
    return THREE.MathUtils.lerp(value, b[col], t * t * (3 - 2 * t))
      + t * (1 - t) * ((1 - t) * slopeA - t * slopeB);
  });
}

function spot(x, y, centerX, centerY, width, height) {
  return Math.exp(-(((x - centerX) / width) ** 2 + ((y - centerY) / height) ** 2));
}

function relief(x, y) {
  return 0.022 * spot(x, y, 0.062, 1.137, 0.038, 0.027) // eye socket
    - 0.018 * spot(x, y, 0.076, 1.097, 0.046, 0.036)   // cheekbone
    - 0.033 * spot(x, y, 0, 1.119, 0.018, 0.052)       // bridge
    - 0.042 * spot(x, y, 0, 1.092, 0.023, 0.017)       // nose tip
    - 0.015 * spot(x, y, 0.022, 1.082, 0.012, 0.012)   // nostril wing
    - 0.013 * spot(x, y, 0, 1.053, 0.043, 0.024);      // mouth and chin
}

function frontDepth(x, y) {
  const [width, depth, center] = section(y);
  const cosine = Math.sqrt(Math.max(0, 1 - (x / width) ** 2));
  return center - depth * cosine + relief(Math.abs(x), y) * cosine;
}

function patch(columns, rows, sample, reverse = false) {
  const positions = [], colors = [], indices = [];
  for (let row = 0; row <= rows; row++) for (let col = 0; col <= columns; col++) {
    const { point, color } = sample(col / columns, row / rows);
    positions.push(...point);
    colors.push(color.r, color.g, color.b);
    if (row === rows || col === columns) continue;
    const a = row * (columns + 1) + col, b = a + columns + 1;
    indices.push(...(reverse ? [a,a+1,b,a+1,b+1,b] : [a,b,a+1,a+1,b,b+1]));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function sculptFace(face) {
  const base = new THREE.Color('#e5b09b');
  const blush = new THREE.Color('#b76968');
  const warmShadow = new THREE.Color('#9d6f68');
  const columns = 96, rings = 84;
  const skull = patch(columns, rings, (u, v) => {
    const y = THREE.MathUtils.lerp(profile[0][0], profile.at(-1)[0], v);
    const [width, depth, center] = section(y);
    const angle = u * 2 * Math.PI;
    const x = width * Math.sin(angle), c = Math.cos(angle);
    const z = c > 0 ? frontDepth(x, y) : center - depth * c;
    const cheek = spot(Math.abs(x), y, 0.081, 1.095, 0.043, 0.027);
    const painted = base.clone().lerp(blush, Math.max(0, c) * cheek * 0.32)
      .lerp(warmShadow, (1 - Math.max(0, c)) * 0.18 + (1 - v) * 0.09);
    return { point: [x,y,z], color: painted };
  });
  // Weld the lighting normals on the UV seam down the center of the face.
  const normals = skull.attributes.normal;
  const left = new THREE.Vector3(), right = new THREE.Vector3();
  for (let row = 0; row <= rings; row++) {
    const a = row * (columns + 1), b = a + columns;
    left.fromBufferAttribute(normals, a).add(right.fromBufferAttribute(normals, b)).normalize();
    normals.setXYZ(a, left.x, left.y, left.z);
    normals.setXYZ(b, left.x, left.y, left.z);
  }
  face(skull, 0, 0, 0, '#ffffff');

  const iris = new THREE.Color('#4e796e');
  const outerIris = new THREE.Color('#253e3a');
  const pupil = new THREE.Color('#131925');
  const sclera = new THREE.Color('#ded5c9');
  const lash = new THREE.Color('#38282d');
  const lip = new THREE.Color('#b77571');
  const seam = new THREE.Color('#7f454a');
  const brow = new THREE.Color('#382d2f');
  for (const side of [-1, 1]) {
    const eye = patch(36, 24, (u, v) => {
      const t = u * 2 - 1;
      const x = side * (0.063 + t * 0.034);
      const aperture = Math.sin(Math.PI * u) ** 0.8;
      const y = 1.136 + t * 0.005 + aperture * (v * 0.023 - 0.009);
      const radius = Math.hypot(t * 0.034 + 0.004, y - 1.138);
      const color = sclera.clone();
      if (radius < 0.012) color.copy(iris).lerp(outerIris, clamp((radius - 0.008) * 360, 0, 1));
      if (radius < 0.0056) color.copy(pupil);
      const catchlight = spot(t * 0.034, y, -0.007, 1.143, 0.003, 0.003);
      color.lerp(sclera, catchlight * 0.91);
      color.lerp(lash, Math.max(clamp((v - 0.82) * 7.4, 0, 1), clamp((0.115 - v) * 4, 0, 1)));
      return { point: [x, y, frontDepth(x, y) - 0.0025 - aperture * 0.006], color };
    }, side === -1);
    face(eye, 0, 0, 0, '#ffffff');

    face(patch(22, 3, (u, v) => {
      const x = side * THREE.MathUtils.lerp(0.029, 0.095, u);
      const arch = Math.sin(Math.PI * u);
      const y = 1.164 + 0.01 * arch + v * 0.007 * arch - 0.009 * u ** 3;
      return { point: [x,y,frontDepth(x,y)-0.0017], color: brow };
    }, side === -1), 0, 0, 0, '#ffffff');

    face(patch(12,8,(u,v)=>{
      const x = side * (0.019 + (u-.5)*0.017);
      const y = 1.0815 + Math.sin(Math.PI*u) * (v-.5) * 0.006;
      return { point:[x,y,frontDepth(x,y)-0.0011], color:warmShadow };
    }, side === -1),0,0,0,'#ffffff');
  }

  face(patch(36, 12, (u,v) => {
    const t = u * 2 - 1, x = t * 0.033;
    const fullness = Math.sin(Math.PI * u) ** 0.75;
    const y = 1.049 + 0.002 * t * t + fullness * ((v-0.45) * 0.014);
    const color = lip.clone().lerp(base, (1-fullness)*0.66);
    color.lerp(seam, Math.exp(-((v - 0.53) ** 2) * 260)*0.69);
    return { point: [x,y,frontDepth(x,y)-0.0018-fullness*0.002], color };
  }),0,0,0,'#ffffff');
}
