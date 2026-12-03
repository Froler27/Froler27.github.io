import * as T from './vendor/three-0.160.1.min.mjs';
import { stones, stoneRadius, seal, revealSeconds, onStones } from './voyage.mjs';
import { elevationAt } from './world.mjs';

export function surfaceHeight(x, z, open) {
  const base = elevationAt(x, z);
  return open && onStones(x, z) ? Math.max(0.23, base) : base;
}

export function createVoyageView(scene) {
  const light = new T.MeshBasicMaterial({ color: 0xffed97, fog: false });
  const marble = new T.MeshStandardMaterial({ color: 0x468a99 });
  const platform = new T.CylinderGeometry(stoneRadius, stoneRadius * 0.82, 0.28, 12);
  const gem = new T.OctahedronGeometry(1);
  const path = stones.map((p, i) => {
    const group = new T.Group();
    group.position.set(p.x, 0, p.y);
    const slab = new T.Mesh(platform, marble);
    slab.position.y = -0.14;
    const inlay = new T.Mesh(gem, light);
    inlay.scale.set(0.15, 0.022, 0.29);
    inlay.rotation.y = 0.73;
    group.add(slab, inlay);
    scene.add(group);
    return group;
  });
  const glyph = new T.Group();
  const violet = new T.MeshBasicMaterial({ color: 0xd485ff });
  glyph.position.set(seal.x, elevationAt(seal.x, seal.y) + 0.45, seal.y);
  for (const r of [0.61, 0.69]) {
    const ring = new T.Mesh(new T.TorusGeometry(r, 0.023, 6, 48), violet);
    ring.rotation.x = Math.PI / 2;
    glyph.add(ring);
  }
  const crystal = new T.Mesh(gem, violet);
  crystal.scale.set(0.19, 0.43, 0.19);
  glyph.add(crystal);
  scene.add(glyph);

  const ray = new T.Group();
  const origin = new T.Vector3(33.5, 7.8, 8);
  const target = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  for (const [width, opacity] of [
    [0.04, 1],
    [0.19, 0.22],
    [0.44, 0.09],
  ]) {
    const mat = new T.MeshBasicMaterial({
      color: 0xffdd76,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    ray.add(new T.Mesh(new T.CylinderGeometry(width, width * 0.32, 1, 16), mat));
  }
  scene.add(ray);
  const pulse = new T.Mesh(new T.TorusGeometry(1, 0.018, 5, 80), light);
  pulse.rotation.x = Math.PI / 2;
  scene.add(pulse);
  const smooth = T.MathUtils.smoothstep;
  return (state, camera, time, aspect) => {
    const open = state.lit.includes('forest');
    const elapsed = revealSeconds - state.reveal;
    const tilt = open ? smooth(elapsed, 0.25, 1.9) : 0;
    const sweep = smooth(elapsed, 1.65, 4.65);
    glyph.visible = !state.unsealed;
    crystal.rotation.y = time;
    crystal.position.y = 0.25 + 0.09 * Math.sin(time * 3);
    path.forEach((group, i) => {
      const rise = smooth(sweep * (path.length + 1) - i, 0, 1.5);
      group.visible = open && rise > 0;
      group.position.y = 0.23 + (i % 3) * 0.006 - 0.52 * (1 - rise);
    });
    ray.visible = pulse.visible = Boolean(state.reveal && elapsed > 1.55 && elapsed < 4.9);
    if (state.reveal) {
      const pan = smooth(elapsed, 1, 4.4);
      camera.position.set(29 - 3 * pan, 6.6 + 3 * pan, 24 + 6 * pan + Math.max(0, 1 / aspect - 1) * 9);
      camera.lookAt(33.5 + pan, 5.6 - 3 * pan, 10 + 6 * pan);
      const a = stones[0],
        b = stones.at(-1);
      target.set(a.x + (b.x - a.x) * sweep, 0.3, a.y + (b.y - a.y) * sweep);
      pulse.position.copy(target);
      pulse.scale.setScalar(1.3 + 0.32 * Math.sin(elapsed * 12));
      ray.position.lerpVectors(origin, target, 0.5);
      ray.scale.y = target.distanceTo(origin);
      ray.quaternion.setFromUnitVectors(up, target.sub(origin).normalize());
    }
    return tilt;
  };
}
