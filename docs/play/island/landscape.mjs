import * as T from './vendor/three-0.160.1.min.mjs';
import { BEACONS, elevationAt, tileAt } from './world.mjs';

// Collect transforms first so hundreds of trees share just a few draw calls.
function batch(scene, geometry, material = new T.MeshStandardMaterial()) {
  const items = [];
  const pose = new T.Object3D();
  return {
    add(x, y, z, w, h, d, tint, turn = 0, lean = 0) {
      pose.position.set(x, y, z);
      pose.rotation.set(0, turn, lean, 'YXZ');
      pose.scale.set(w, h, d);
      pose.updateMatrix();
      items.push([pose.matrix.clone(), new T.Color(tint)]);
    },
    finish() {
      const mesh = new T.InstancedMesh(geometry, material, items.length);
      items.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      scene.add(mesh);
      items.length = 0;
      return mesh;
    },
  };
}

// Split the meadow into patches so the renderer can cull those behind the camera.
function meadowPatches(scene, geometry, material) {
  const patches = new Map();
  return {
    add(x,y,z,...args) {
      const key = Math.floor(x/8) + 8*Math.floor(z/8);
      if (!patches.has(key)) patches.set(key,batch(scene,geometry,material));
      patches.get(key).add(x,y,z,...args);
    },
    finish(receiveShadow = false) {
      for (const patch of patches.values()) {
        const mesh = patch.finish();
        mesh.receiveShadow = receiveShadow;
        mesh.layers.set(1);
      }
    }
  };
}

function skyDome(scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(90, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { panorama: { value: null } },
      vertexShader: `varying vec3 ray;
      void main(){ ray=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); }`,
      fragmentShader: `uniform sampler2D panorama;
      varying vec3 ray;
      void main(){
        vec3 direction=normalize(ray);
        float u=.5+atan(direction.x,-direction.z)*.63661977;
        float v=.12+asin(direction.y)*1.48;
        vec3 color=texture2D(panorama,vec2(u,clamp(v,0.,1.))).rgb;
        color=mix(color,vec3(.025,.26,.64),smoothstep(.85,1.18,v));
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.renderOrder = -10;
  new T.TextureLoader().load(new URL('./sky.webp', import.meta.url).href, (texture) => {
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = T.MirroredRepeatWrapping;
    sky.material.uniforms.panorama.value = texture;
    scene.add(sky);
  });
  return sky;
}

export function createLandscape(scene) {
  let seed = 917;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const sky = skyDome(scene);
  const branches = batch(scene, new T.CylinderGeometry(0.55, 1, 1, 7));
  const clusters = batch(scene, new T.IcosahedronGeometry(1, 0));
  const pink = ['#ffb5c8', '#ee7faa', '#ffd3cf', '#d65b92'];
  const green = ['#128579', '#399962', '#79b956', '#277863'];
  function tree(x, z, height, palette) {
    const y = elevationAt(x, z);
    branches.add(x, y + height * 0.25, z, height * 0.055, height * 0.6, height * 0.055, 0x623d51);
    for (let i = 0; i < 6; i++) {
      const angle = i * 2.4;
      const span = height * (0.14 + random() * 0.13);
      const dx = Math.cos(angle) * span,
        dz = -Math.sin(angle) * span;
      const rise = height * (0.23 + random() * 0.28);
      branches.add(
        x + dx / 2,
        y + height * 0.35 + rise / 2,
        z + dz / 2,
        height * 0.029,
        Math.hypot(span, rise),
        height * 0.029,
        0x604052,
        angle,
        -Math.atan2(span, rise),
      );
      const crown = y + height * 0.35 + rise;
      const size = height * 0.23;
      clusters.add(x + dx, crown, z + dz, size * 1.35, size * 0.8, size, pick(palette), angle);
      for (let j = 0; j < 18; j++) {
        const a = random() * 6.28,
          r = size * Math.sqrt(random());
        const tuft = size * (0.22 + random() * 0.36);
        clusters.add(
          x + dx + Math.cos(a) * r,
          crown + (random() - 0.4) * size,
          z + dz + Math.sin(a) * r,
          tuft * 1.4,
          tuft * 0.73,
          tuft,
          pick(palette),
          a,
        );
      }
    }
  }
  tree(28.1, 31, 5.5, pink);
  tree(37.6, 29, 4.9, pink);
  for (let i = 0; i < 230; i++) {
    const x = random() * 64,
      z = random() * 44;
    const kind = tileAt(x | 0, z | 0);
    if (kind !== 'forest' && !(kind === 'grass' && random() < 0.26)) continue;
    if (Math.abs(x - 33) < 5 && z > 10 && z < 38) continue;
    if (BEACONS.some((b) => Math.hypot(x - b.x, z - b.y) < 2)) continue;
    tree(x, z, 1.9 + random() * 2.6, random() < 0.19 ? pink : green);
  }
  // Scattered stones break up straight shoreline edges.
  for (let i = 0; i < 2600; i++) {
    const x = random() * 64,
      z = random() * 44;
    if (tileAt(x | 0, z | 0) !== 'sand') continue;
    const r = 0.06 + random() ** 3 * 0.54;
    clusters.add(
      x,
      elevationAt(x, z),
      z,
      r * 1.5,
      r * 0.86,
      r,
      pick([0x748689, 0xa8adb0, 0xc1b39a]),
      random() * 6,
    );
  }
  // Dither only foreground foliage in the sightline. Keep shadows and reflections intact.
  const sightline = { value: 0 };
  for (const mesh of [branches.finish(), clusters.finish()]) {
    mesh.material.onBeforeCompile = shader => {
      shader.uniforms.sightline = sightline;
      shader.fragmentShader = 'uniform float sightline;\n' + shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>', `
        #include <clipping_planes_fragment>
        if (sightline > 0. && cameraPosition.y > .08) {
          float depth = vViewPosition.z;
          float radius = .55 + .31 * depth;
          float fade = (1. - smoothstep(radius, radius + .38, length(vViewPosition.xy)))
                     * (1. - smoothstep(sightline, sightline + .35, depth));
          float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
          if (noise < fade) discard;
        }`
      );
    };
  }

  const clock = { value: 0 };
  const grassMaterial = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    emissive: 0x264c27,
  });
  grassMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = clock;
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      transformed.x += position.y*.21*sin(windTime*2.6+instanceMatrix[3].x*2.+instanceMatrix[3].z);
    `,
      );
  };
  const blades = new T.BufferGeometry();
  const points = [],
    colors = [],
    normals = [];
  for (let i = -2; i <= 2; i++) {
    points.push(0.12 * i - 0.08, 0, 0, 0.12 * i + 0.08, 0, 0, 0.32 * i, 1 - 0.14 * Math.abs(i), 0.12);
    colors.push(0.36, 0.56, 0.38, 0.36, 0.56, 0.38, 1, 1, 1);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  for (const [key, data] of Object.entries({ position: points, color: colors, normal: normals }))
    blades.setAttribute(key, new T.Float32BufferAttribute(data, 3));
  const grass = meadowPatches(scene, blades, grassMaterial);
  const bloom = new T.BufferGeometry();
  const petalsXYZ = [],
    petalColors = [];
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    petalsXYZ.push(
      0,
      0,
      0,
      Math.cos(angle - 0.48),
      0.48,
      Math.sin(angle - 0.48),
      Math.cos(angle + 0.48),
      0.48,
      Math.sin(angle + 0.48),
    );
    petalColors.push(1, 0.58, 0.06, 1, 1, 1, 1, 1, 1);
  }
  bloom.setAttribute('position', new T.Float32BufferAttribute(petalsXYZ, 3));
  bloom.setAttribute('color', new T.Float32BufferAttribute(petalColors, 3));
  const flowers = meadowPatches(scene, bloom, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  for (let i = 0; i < 52000; i++) {
    const x = random() * 62,
      z = random() * 42;
    if (!['grass', 'forest'].includes(tileAt(x | 0, z | 0))) continue;
    const y = elevationAt(x, z) - 0.032,
      h = 0.1 + random() * 0.18;
    grass.add(x, y, z, h, h, h, pick([0xc5dc65, 0x96ce62, 0x76bf68]), random() * 6);
    const patch = Math.sin(x * 1.84 + Math.sin(z * 2)) + Math.cos(z * 2.9);
    if (Math.abs(patch) < 1.17) continue;
    flowers.add(
      x,
      y + h * 0.85,
      z,
      0.047,
      0.035,
      0.048,
      patch > 0 ? pick([0xffed99, 0xfffaf0]) : pick([0xaf99ff, 0xf1bfff]),
      random() * 6,
      random() * 0.8,
    );
  }
  grass.finish(true);
  flowers.finish();

  const halo = new T.Group();
  halo.position.set(33.5, 7.8, 8);
  scene.add(halo);
  const gold = new T.MeshBasicMaterial({ color: 0xffedab, fog: false });
  for (const radius of [3.1, 3.24, 3.72])
    halo.add(new T.Mesh(new T.TorusGeometry(radius, 0.023, 5, 112), gold));
  const stars = batch(halo, new T.OctahedronGeometry(1), gold);
  for (let i = 0; i < 48; i++) {
    const angle = (i * Math.PI) / 24;
    stars.add(
      -3.49 * Math.sin(angle),
      3.49 * Math.cos(angle),
      0,
      i % 6 ? 0.033 : 0.12,
      i % 6 ? 0.09 : 0.56,
      0.05,
      0xffffff,
      0,
      angle,
    );
  }
  stars.add(0, 0, 0, 0.28, 0.93, 0.28, 0xffffff);
  stars.finish();
  const petals = batch(scene, new T.OctahedronGeometry(1), new T.MeshBasicMaterial());
  for (let i = 0; i < 2100; i++)
    petals.add(
      random() * 58,
      random() * 5,
      random() * 40,
      0.034,
      0.014,
      0.02,
      pick([0xffcbdc, 0xffecaa]),
      random() * 6,
      random() * 6,
    );
  const breeze = petals.finish();
  return (camera, time, tilt, distance) => {
    sightline.value = distance;
    sky.position.copy(camera.position);
    clock.value = time;
    halo.rotation.x = -Math.PI * .5 * tilt;
    halo.rotation.z = time * 0.035;
    breeze.position.set(Math.sin(time * 0.29) * 2, Math.cos(time * 0.61) * 0.39, Math.sin(time * 0.44));
  };
}
