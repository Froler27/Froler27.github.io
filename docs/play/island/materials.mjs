import * as THREE from './vendor/three-0.160.1.min.mjs';

// One lookup texture supplies the same three diffuse lighting bands to the island.
export function createMaterialSystem(scene) {
  const ramp = new THREE.DataTexture(new Uint8Array([50, 140, 250]), 3, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;

  const variants = new Map();
  const surfaces = [];
  scene.traverse(object => {
    const pbr = object.material;
    if (!object.isMesh || !pbr?.isMeshStandardMaterial) return;
    if (!variants.has(pbr)) {
      variants.set(pbr, new THREE.MeshToonMaterial({
        color: pbr.color, vertexColors: pbr.vertexColors, gradientMap: ramp, map: pbr.map,
        emissive: pbr.emissive, emissiveIntensity: pbr.emissiveIntensity,
      }));
      variants.get(pbr).onBeforeCompile = pbr.onBeforeCompile;
    }
    object.castShadow = true;
    object.receiveShadow = true;
    surfaces.push({ object, pbr, toon: variants.get(pbr) });
  });
  return function setStyle(style) {
    for (const surface of surfaces) {
      surface.object.material = style === 'pbr' ? surface.pbr : surface.toon;
    }
  };
}
