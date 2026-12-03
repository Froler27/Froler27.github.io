import * as T from './vendor/three-0.160.1.min.mjs';
import { stones, seal, revealSeconds } from './voyage.mjs';
import { surfaceHeight } from './voyage-view.mjs';

const cyan = 0x50edff,
  gold = 0xffbd48,
  violet = 0xc58aff;
const glow = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };

// A fixed-size pool shared by all bursts. The shader draws a halo and a
// four-point glint inside each sprite, fading continuously with its lifetime.
function particlePool(scene) {
  const count = 640;
  const geometry = new T.BufferGeometry();
  const positions = new T.Float32BufferAttribute(new Float32Array(count * 3), 3);
  const tints = new T.Float32BufferAttribute(new Float32Array(count * 3), 3);
  const sizes = new T.Float32BufferAttribute(new Float32Array(count), 1);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('tint', tints);
  geometry.setAttribute('diameter', sizes);
  const material = new T.ShaderMaterial({
    ...glow,
    uniforms: { height: { value: 1 } },
    vertexShader: `
 attribute vec3 tint; attribute float diameter;
 varying vec3 light; uniform float height;
 void main(){
   light=tint;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   gl_PointSize=clamp(diameter*height/max(.1,gl_Position.w),1.,220.);
 }`,
    fragmentShader: `
 varying vec3 light;
 void main(){
   vec2 p=abs(gl_PointCoord*2.-1.);
   float r=length(p);
   float star=pow(max(0.,1.-min(p.x,p.y)*12.-r),1.6);
   float core=exp(-60.*r*r);
   float haze=.42*pow(max(1.-r,0.),2.);
   gl_FragColor=vec4(light*(star+core+haze)+vec3(core*.75),1.);
   #include <colorspace_fragment>
 }`,
  });
  const mesh = new T.Points(geometry, material);
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  scene.add(mesh);
  const particles = Array.from({ length: count }, () => ({ age: 1, life: 0, color: new T.Color() }));
  let cursor = 0;
  function emit(x, y, z, vx, vy, vz, color, size, life, gravity = 0) {
    const p = particles[cursor];
    cursor = (cursor + 1) % count;
    Object.assign(p, { x, y, z, vx, vy, vz, size, life, gravity, age: 0 });
    p.color.setHex(color);
  }
  function burst(x, y, z, color, amount, power) {
    emit(x, y, z, 0, 0, 0, color, power * 0.83, 0.26);
    for (let i = 0; i < amount; i++) {
      const angle = i * 2.4,
        speed = power * (0.23 + 0.77 * Math.random());
      emit(
        x,
        y,
        z,
        Math.sin(angle) * speed,
        power * (Math.random() * 1.2 + 0.08),
        Math.cos(angle) * speed,
        i % 4 ? color : 0xfff4da,
        0.1 + Math.random() * 0.22,
        0.4 + Math.random() * 0.45,
        7,
      );
    }
  }
  function draw(dt, height) {
    let active = 0;
    material.uniforms.height.value = height;
    for (const p of particles) {
      if (p.age >= p.life) continue;
      const t = p.age,
        fade = 1 - t / p.life;
      positions.setXYZ(active, p.x + p.vx * t, p.y + p.vy * t - 0.5 * p.gravity * t * t, p.z + p.vz * t);
      sizes.setX(active, p.size * fade);
      tints.setXYZ(active, p.color.r * fade, p.color.g * fade, p.color.b * fade);
      active++;
      p.age += dt;
    }
    geometry.setDrawRange(0, active);
    positions.needsUpdate = tints.needsUpdate = sizes.needsUpdate = true;
  }
  return { emit, burst, draw };
}

function swordRibbon(player) {
  const material = new T.ShaderMaterial({
    ...glow,
    side: T.DoubleSide,
    uniforms: { phase: { value: 0 }, direction: { value: 1 }, heavy: { value: 0 } },
    vertexShader: `
 varying vec2 coord; uniform float direction,heavy;
 void main(){
   coord=uv;
   float a=mix(-1.47,1.47,uv.x);
   float radius=.84+(.96+heavy*.35)*uv.y;
   vec3 p=vec3(-direction*sin(a)*radius,.68-(.28+heavy*.56)*sin(a)+.09*uv.y,-cos(a)*radius);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
    fragmentShader: `
 varying vec2 coord; uniform float phase,heavy;
 void main(){
   float tail=phase-coord.x;
   float fade=smoothstep(-.06,.03,tail)*(1.-smoothstep(.02,.83,tail));
   float v=(coord.y-.77)/max(.04,fade);
   float blade=exp(-abs(v)*19.)+exp(-abs(v+.18)*55.);
   float streak=exp(-abs(coord.y-.93)*92.);
   vec3 light=mix(vec3(.02,.64,1.),vec3(1.,.46,.04),heavy)*exp(-abs(v)*4.)+vec3(.8,1.,1.)*blade+vec3(1.,.7,.2)*streak;
   gl_FragColor=vec4(light,fade*smoothstep(0.,.08,coord.x)*(1.-smoothstep(.94,1.,coord.x)));
   #include <colorspace_fragment>
 }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1, 56, 1), material);
  mesh.frustumCulled = false;
  player.add(mesh);
  return (combat) => {
    mesh.visible = combat.swing > 0;
    material.uniforms.phase.value = (combat.swingProgress - .12) * 2.18;
    material.uniforms.direction.value = combat.stroke === 2 ? -1 : 1;
    material.uniforms.heavy.value = combat.stroke === 3 || combat.counterSwing ? 1 : 0;
  };
}

export function createEffects(scene, player) {
  const particles = particlePool(scene);
  const slash = swordRibbon(player);
  let previous;
  let stoneIndex = 0;
  let trailTime = 0;
  return (state, dt, height) => {
    dt = Math.min(0.05, Math.max(0, dt));
    const c = state.combat;
    const open = state.lit.includes('forest');
    const ground = (p) => surfaceHeight(p.x, p.y, open);
    const { x, y, z } = player.position;
    slash(c);
    trailTime -= dt;
    const trail = trailTime <= 0;
    if (trail) trailTime = 0.022;
    if (previous) {
      if (c.perfectDodge !== previous.combat.perfectDodge) {
        particles.burst(x, y + .45, z, gold, 26, 2.2);
      }
      if (c.hurt > previous.combat.hurt) particles.burst(x, y + 0.78, z, 0xff6748, 22, 2.3);
      if (c.dodge > previous.combat.dodge) particles.burst(x, y + 0.21, z, cyan, 15, 2);
      if (c.dodge && trail) particles.burst(x, y + 0.58, z, cyan, 5, 0.98);
      c.enemies.forEach((e, i) => {
        const old = previous.combat.enemies[i];
        const hit = old.hp - e.hp;
        if (hit > 0 && !e.retired) {
          const color = e.hitPower > 1 ? gold : cyan;
          particles.burst(e.x, ground(e) + 0.7, e.y, color, e.hp ? 34 : 62, e.hp ? 3.2 : 4);
        } else if (e.flash > old.flash) particles.burst(e.x, ground(e) + 0.7, e.y, violet, 16, 2);
        if (e.phase === 'rush' && trail) particles.burst(e.x, ground(e) + 0.6, e.y, cyan, 4, 1.1);
        if (e.phase === 'recover' && old.phase === 'charge') {
          for (let j = 0; j < 56; j++) {
            const a = (j * Math.PI) / 28,
              vx = Math.sin(a) * 4,
              vz = Math.cos(a) * 4;
            const slope = surfaceHeight(e.x + vx * 0.4, e.y + vz * 0.4, open) - ground(e);
            particles.emit(e.x, ground(e) + 0.16, e.y, vx, slope * 2.5 + 0.45, vz, gold, 0.54, 0.55, 1);
          }
        }
      });
      if (state.unsealed && !previous.unsealed)
        particles.burst(seal.x, ground(seal) + 0.7, seal.y, violet, 75, 4);
    }
    if (state.reveal) {
      const t = revealSeconds - state.reveal;
      if (!previous?.reveal || state.reveal > previous.reveal) {
        stoneIndex = 0;
        particles.burst(33.5, 7.8, 8, gold, 95, 5);
      }
      const sweep = T.MathUtils.smoothstep(t, 1.65, 4.65);
      while (stoneIndex < stones.length && sweep * (stones.length + 1) > stoneIndex + 0.9) {
        const p = stones[stoneIndex++];
        particles.burst(p.x, 0.29, p.y, cyan, 23, 2.1);
        particles.emit(p.x, 0.35, p.y, 0, 1, 0, gold, 1.65, 1.1);
      }
      if (trail) {
        const tilt = (T.MathUtils.smoothstep(t, 0.25, 1.9) * Math.PI) / 2;
        for (let j = 0; j < 6; j++) {
          const a = t * 2.5 + (j * Math.PI) / 3;
          particles.emit(
            33.5 + 3.5 * Math.cos(a),
            7.8 + 3.5 * Math.sin(a) * Math.cos(tilt),
            8 - 3.5 * Math.sin(a) * Math.sin(tilt),
            0,
            0.46,
            0,
            gold,
            0.64,
            0.55,
          );
        }
      }
    }
    previous = state;
    particles.draw(dt, height);
  };
}
