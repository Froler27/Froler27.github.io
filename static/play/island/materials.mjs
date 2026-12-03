import * as THREE from './vendor/three-0.160.1.min.mjs';

// One lookup texture supplies the same three diffuse lighting bands to the island.
export function createMaterialSystem() {
  const ramp = new THREE.DataTexture(new Uint8Array([50, 140, 250]), 3, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;

  const variants = new Map();
  const surfaces = new Map();
  let style = 'toon';
  function apply(surface) {
    surface.object.material = style === 'pbr' ? surface.pbr : surface.toon;
  }

  function add(group) {
    const added = [];
    group.traverse((object) => {
      const pbr = object.material;
      if (surfaces.has(object) || !object.isMesh || !pbr?.isMeshStandardMaterial) return;
      let toon = variants.get(pbr);
      if (!toon) {
        toon = new THREE.MeshToonMaterial({
          color: pbr.color,
          vertexColors: pbr.vertexColors,
          gradientMap: pbr.userData.gradientMap ?? ramp,
          map: pbr.map,
          emissive: pbr.emissive,
          emissiveIntensity: pbr.emissiveIntensity,
        });
        toon.onBeforeCompile = pbr.onBeforeCompile;
        variants.set(pbr, toon);
      }
      object.castShadow = true;
      object.receiveShadow = true;
      const surface = { object, pbr, toon };
      apply(surface);
      surfaces.set(object, surface);
      added.push(surface);
    });
    return () => {
      for (const surface of added) surfaces.delete(surface.object);
      for (const { pbr, toon } of added) {
        if (Array.from(surfaces.values()).some((surface) => surface.pbr === pbr)) continue;
        variants.delete(pbr);
        toon.dispose();
        pbr.dispose();
        pbr.userData.gradientMap?.dispose();
      }
    };
  }

  return {
    add,
    setStyle(value) {
      style = value;
      for (const surface of surfaces.values()) apply(surface);
    },
  };
}
