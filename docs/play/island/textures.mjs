import * as THREE from './vendor/three-0.160.1.min.mjs';

const SIZE = 512;
const TAU = Math.PI * 2;

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Wrap the lattice before interpolation so both value and slope match at tile edges.
function noiseGrid(width, random) {
  const values = Float32Array.from({ length: width * width }, () => random() - 0.5);
  const at = (x, y) => values[(y % width) * width + x % width];
  const smooth = t => t * t * (3 - 2 * t);
  const mix = THREE.MathUtils.lerp;
  return (u, v) => {
    const x = Math.floor(u * width);
    const y = Math.floor(v * width);
    const blend = smooth(u * width - x);
    return mix(mix(at(x, y), at(x + 1, y), blend),
      mix(at(x, y + 1), at(x + 1, y + 1), blend), smooth(v * width - y));
  };
}

function edgeDistance(x) {
  return Math.abs(x - Math.round(x));
}

// Each sample returns brightness, relief and roughness (all in [0,1] after packing).
const patterns = {
  cloth(u, v, broad, fine, grit) {
    const weave = Math.sin(TAU * u * 128) * Math.sin(TAU * v * 96);
    const trim = Math.abs(v - .14) < .034 || Math.abs(v - .21) < .008;
    const seam = edgeDistance(u * 4) < .016;
    const light = seam ? .55 : trim ? .99 : .77 + broad * .1;
    return [light + weave * .03 + grit * .05, (seam ? .72 : .45) + weave * .15, .94 + fine * .08];
  },
  meadow(u, v, broad, fine, grit) {
    const mottling = broad * .19 + fine * .12 + grit * .09;
    return [.88 + mottling, .5 + fine * .42 + grit * .24, .95 + fine * .08];
  },
  sand(u, v, broad, fine, grit) {
    const ridge = Math.sin(TAU * (v * 13 + u * 3 + broad * 1.4));
    return [.94 + ridge * .025 + broad * .06 + grit * .11, .5 + ridge * .22 + grit * .13, .88 + grit * .2];
  },
  planks(u, v, broad, fine, grit) {
    const bevel = Math.min(1, edgeDistance(u * 6) * 21);
    const grain = Math.sin(TAU * (u * 76 + broad * 2 + fine * .22));
    const board = Math.sin(Math.floor(u * 6) * 19.8);
    return [.40 + bevel * .46 + board * .06 + grain * .045 + broad * .14 + grit * .06,
      .12 + bevel * .65 + grain * .05, .96 - bevel * .24 + fine * .16];
  },
  stone(u, v, broad, fine, grit) {
    const row = v * 5 + fine * .04;
    const column = u * 3 + (Math.floor(row + 5) % 5) * .45 + fine * .03;
    const bevel = Math.min(1, edgeDistance(row) * 17, edgeDistance(column) * 27);
    return [.56 + bevel * .32 + broad * .21 + fine * .13 + grit * .09,
      .15 + bevel * .56 + fine * .18 + grit * .06, .98 - bevel * .15 + fine * .2];
  },
};

function paintMeadow(ctx, random) {
  for (let i = 0; i < 2400; i++) {
    const x = random() * SIZE;
    const y = random() * SIZE;
    const length = 3 + random() * 8;
    const color = random() < .5 ? '#648a6955' : '#fff6b389';
    // Repeat strokes that cross a texture seam.
    for (const dx of [0, x < SIZE / 2 ? SIZE : -SIZE]) {
      for (const dy of [0, SIZE]) {
        const px = x + dx;
        const py = y + dy;
        if (px < -12 || px > SIZE + 12 || py > SIZE + 12) continue;
        ctx.fillStyle = color;
        for (const lean of [-.45, .1, .65]) {
          ctx.beginPath();
          ctx.moveTo(px - 1, py);
          ctx.lineTo(px + lean * length, py - length * (1 - Math.abs(lean) * .55));
          ctx.lineTo(px + 1, py);
          ctx.fill();
        }
      }
    }
  }
}

function makeMaps(kind, anisotropy) {
  const random = randomSequence(937);
  const broad = noiseGrid(6, random);
  const fine = noiseGrid(39, random);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const color = ctx.createImageData(SIZE, SIZE);
  const packed = new Uint8ClampedArray(SIZE * SIZE * 4);
  const sample = patterns[kind];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const patch = broad(u, v);
      const [light, height, roughness] = sample(u, v, patch, fine(u, v), random() - .5);
      const i = (y * SIZE + x) * 4;
      color.data[i] = 255 * (light + patch * .05);
      color.data[i + 1] = 255 * light;
      color.data[i + 2] = 255 * (light - patch * .09);
      color.data[i + 3] = 255;
      packed[i] = height * 255;
      packed[i + 1] = roughness * 255;
      packed[i + 3] = 255;
    }
  }
  ctx.putImageData(color, 0, 0);
  if (kind === 'meadow') paintMeadow(ctx, random);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  // Three reads bump from red and roughness from green, both in linear space.
  const detail = new THREE.DataTexture(new Uint8Array(packed.buffer), SIZE, SIZE);
  for (const texture of [map, detail]) {
    texture.flipY = false;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
  }
  const relief = { cloth: .16, meadow: .17, sand: .24, planks: .45, stone: .62 };
  return { map, bumpMap: detail, roughnessMap: detail, bumpScale: relief[kind] };
}

export function createSurfaceMaps(renderer) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
  return Object.fromEntries(Object.keys(patterns).map(kind => [kind, makeMaps(kind, anisotropy)]));
}
