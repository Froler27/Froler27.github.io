import * as T from './vendor/three-0.160.1.min.mjs';
import { elevationAt, tileAt } from './world.mjs';
import { stones, revealSeconds } from './voyage.mjs';

// Distance to the actual submerged triangles, including the bridge abutments.
// Two chamfer sweeps avoid searching the shoreline in every water fragment.
function shoreTexture() {
  const size = 512,
    field = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / 8,
        v = (y + 0.5) / 8;
      const kind = tileAt(Math.floor(u), Math.floor(v));
      const level = Math.abs(u - 31) < 8 && Math.abs(v - 21) < 8 ? 0.04 : 0;
      field[y * size + x] = kind === 'sea' || kind === 'lake' || kind === 'bridge' || elevationAt(u, v) < level ? 40 : 0;
    }
  for (const direction of [1, -1]) {
    for (let j = 0; j < field.length; j++) {
      const i = direction === 1 ? j : field.length - 1 - j;
      if (i < size || i >= field.length - size || i % size === 0 || i % size === size - 1) continue;
      const prev = i - direction * size;
      field[i] = Math.min(
        field[i],
        field[i - direction] + 1,
        field[prev] + 1,
        field[prev - 1] + 1.414,
        field[prev + 1] + 1.414,
      );
    }
  }
  const texture = new T.DataTexture(
    Uint8Array.from(field, (d) => Math.round((d * 255) / 40)),
    size,
    size,
    T.RedFormat,
  );
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createWaterMaterial({ lake = false } = {}) {
  return new T.ShaderMaterial({
    uniforms: {
      elapsed: { value: 0 },
      ocean: { value: lake ? 0 : 1 },
      shore: { value: null },
      mirror: { value: null },
      projection: { value: new T.Matrix4() },
      crossing: { value: -1 },
      start: { value: new T.Vector2(stones[0].x, stones[0].y) },
      end: { value: new T.Vector2(stones.at(-1).x, stones.at(-1).y) },
    },
    vertexShader: `
 varying vec3 world;
 varying vec4 reflected;
 uniform mat4 projection;
 void main(){
   world=(modelMatrix*vec4(position,1.)).xyz;
   reflected=projection*vec4(world,1.);
   gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,
    fragmentShader: `
 varying vec3 world;
 varying vec4 reflected;
 uniform sampler2D mirror,shore;
 uniform float elapsed,ocean,crossing;
 uniform vec2 start,end;
 // Intersect drifting, warped wave fronts to form a broken caustic network.
 float caustic(vec2 p,float t){
   p+=.46*sin(p.yx*1.41+t)+.33*cos(p.yx*.87-t);
   float ridge=abs(sin(p.x)+sin(p.y)+.46*cos(p.x+p.y*.84+t));
   return 1.-smoothstep(.015,.14+fwidth(ridge),ridge);
 }
 void main(){
   vec2 p=world.xz;
   float t=elapsed;
   float d=texture2D(shore,p/64.).r*5.;
   float ring=0.;
   if(crossing>=0. && ocean<.5){
     vec2 lane=end-start;
     float along=clamp(dot(p-start,lane)/dot(lane,lane),0.,crossing);
     float bank=length(p-mix(start,end,along))-.76;
     d=min(d,max(0.,bank));
     float r=distance(p,mix(start,end,crossing));
     ring=pow(.5+.5*cos(r*15.-t*11.),7.)*exp(-.85*r)*step(.01,crossing)*(1.-smoothstep(.95,1.,crossing));
   }
   vec3 eye=normalize(cameraPosition-world);
   float range=distance(cameraPosition,world);
   float close=1.-smoothstep(9.,32.,range);
   vec2 q=p+vec2(.19*sin(p.y*2.+t),.13*sin(p.x*1.7-t));
   vec2 slope=vec2(.032,.051)*cos(dot(q,vec2(2.,4.))-t*1.8)
      +vec2(-.045,.024)*sin(dot(q,vec2(-6.,3.))+t*2.4)
      +vec2(.016,.048)*cos(dot(q,vec2(4.,15.))-t*3.1)
      +close*.027*sin(q.yx*37.+vec2(t*4.,-t*3.));
   slope*=1.+ocean*.62;
   vec3 normal=normalize(vec3(slope.x,1.,slope.y));
   vec2 uv=.5+.5*reflected.xy/reflected.w;
   vec2 ripple=(viewMatrix*vec4(slope.x,0.,slope.y,0.)).xz;
   uv+=ripple*vec2(.049,.15)*smoothstep(.05,.65,d);
   vec3 reflection=texture2D(mirror,clamp(uv,.002,.998)).rgb;
   float shallow=exp(-d*1.06);
   vec3 bed=mix(vec3(.006,.102,.233),vec3(.082,.74,.54),shallow);
   float lace=caustic(q*11.,t*.65)+.38*caustic(q*17.+3.,-t*.52);
   bed+=vec3(.24,.52,.32)*lace*shallow*close;
   float grazing=1.-max(dot(eye,normal),0.);
   vec3 color=mix(bed,reflection*vec3(.69,.9,1.),.16+.72*grazing*grazing);
   float wash=d+.05*sin(q.x*7.+q.y*5.+t)+.025*sin(q.y*19.-t);
   float foam=1.-smoothstep(.04,.16,wash);
   foam+=.58*pow(.5+.5*sin(wash*24.+t*3.),10.)*exp(-wash*2.3);
   color=mix(color,vec3(.83,1.,.94),clamp(foam,0.,.9));
   vec3 sun=normalize(vec3(-35.,34.,6.));
   float spec=max(dot(normal,normalize(eye+sun)),0.);
   color+=vec3(1.,.86,.56)*(pow(spec,480.)*2.+pow(spec,70.)*.16+ring);
   color+=vec3(.6,.85,1.)*smoothstep(.13,.16,slope.y/(1.+ocean*.62))*close;
   color=mix(color,vec3(.39,.72,1.),1.-exp(-range*range*.00042));
   gl_FragColor=vec4(color,1.);
   #include <colorspace_fragment>
 }`,
  });
}

// Both surfaces share one reduced-resolution mirror pass. Keep its projection
// paired with the texture when reusing a frame, so reflections stay world-locked.
export function createReflection(renderer, scene, surfaces) {
  const target = new T.WebGLRenderTarget(1, 1);
  const camera = new T.PerspectiveCamera();
  const direction = new T.Vector3();
  const shore = shoreTexture();
  const projection = new T.Matrix4();
  const clip = [new T.Plane(new T.Vector3(0, 1, 0), -0.01)];
  for (const mesh of surfaces) {
    mesh.layers.set(1);
    const u = mesh.material.uniforms;
    u.shore.value = shore;
    u.mirror.value = target.texture;
    u.projection.value = projection;
  }
  let last = -1;
  return (view, time, state) => {
    const sweep = T.MathUtils.smoothstep(revealSeconds - state.reveal, 1.65, 4.65);
    for (const mesh of surfaces) {
      mesh.material.uniforms.elapsed.value = time;
      mesh.material.uniforms.crossing.value = state.lit.includes('forest') && sweep > 0 ? sweep : -1;
    }
    if (time - last < 1 / 30 && camera.aspect === view.aspect) return;
    last = time;
    const canvas = renderer.domElement;
    const scale = Math.min(0.55, 768 / Math.max(canvas.width, canvas.height));
    target.setSize(
      Math.max(1, Math.round(canvas.width * scale)),
      Math.max(1, Math.round(canvas.height * scale)),
    );
    camera.aspect = view.aspect;
    camera.projectionMatrix.copy(view.projectionMatrix);
    camera.position.copy(view.position);
    camera.position.y = 0.08 - view.position.y;
    view.getWorldDirection(direction);
    direction.y *= -1;
    camera.lookAt(direction.add(camera.position));
    camera.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const planes = renderer.clippingPlanes;
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.clippingPlanes = clip;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.clippingPlanes = planes;
    renderer.shadowMap.autoUpdate = auto;
  };
}
