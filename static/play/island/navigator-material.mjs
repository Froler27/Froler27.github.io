import * as THREE from './vendor/three-0.160.1.min.mjs';

// Kept in a single skinned draw. Each vertex records the surface of its garment piece.
const cloth = 0, polished = 1, hide = 2, skin = 3, hair = 4;
const surfaces = new Map([
  ['#c69a64', polished], ['#c5e7ee', polished],
  ['#563b31', hide], ['#e5b09b', skin], ['#ffffff', skin], ['#aa6865', skin],
  ['#332936', hair], ['#51404a', hair],
]);

export function surfaceKind(tint, geometry) {
  return geometry.userData.woven ? cloth : surfaces.get(tint) ?? cloth;
}

export function navigatorMaterial() {
  const material = new THREE.MeshStandardMaterial({vertexColors: true});
  // Small steps retain the painted look while allowing facial planes to read.
  const bands = Uint8Array.from([42,58,75,93,111,129,148,166,181,195,208,217,226,235,244,253]);
  const ramp = new THREE.DataTexture(bands, bands.length, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  material.userData.gradientMap = ramp;
  material.onBeforeCompile = shader => {
    const varyings = 'varying vec3 garmentPosition; varying float garmentKind;\n';
    shader.vertexShader = 'attribute float surfaceKind;\n' + varyings + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n garmentPosition = position; garmentKind = surfaceKind;'
    );
    shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 p = garmentPosition;
      float wool = 1. - step(.5, garmentKind);
      float metal = 1. - step(.5, abs(garmentKind - 1.));
      float hide = 1. - step(.5, abs(garmentKind - 2.));
      float hair = step(3.5, garmentKind);
      vec2 fiber = vec2(p.x + p.z, p.y) * vec2(380., 435.);
      float visibleWeave = 1. - smoothstep(.5, 3., max(fwidth(fiber.x), fwidth(fiber.y)));
      float weave = sin(fiber.x) * sin(fiber.y) * visibleWeave;
      float dye = sin(p.y * 41. + sin(p.z * 28.)) * sin(p.x * 63. + p.z * 24.);
      float mottling = sin(p.x*256.+sin(p.y*197.)) * sin(p.z*290.+p.y*238.);
      float highlight = sin(p.x * 323. + sin(p.y * 25.) * 2.);
      diffuseColor.rgb *= 1. + wool * (weave * .12 + dye * .063)
        + hide * (.10 * dye + .045 * mottling * visibleWeave)
        + hair * (highlight * .11 * visibleWeave + dye * .06);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(.88 + .05 * dye, .32 + .12 * dye, metal);
      roughnessFactor = mix(roughnessFactor, .64, hide + hair);
    `).replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      metalnessFactor = metal * .61;
    `);
  };
  return material;
}
