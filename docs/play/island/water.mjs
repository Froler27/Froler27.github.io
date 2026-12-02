import { Color, ShaderMaterial, Vector3 } from './vendor/three-0.160.1.min.mjs';

export function createWaterMaterial({ lake = false } = {}) {
  return new ShaderMaterial({
    uniforms: {
      elapsed: { value: 0 },
      shallowColor: { value: new Color(lake ? '#65ffe5' : '#58abad') },
      deepColor: { value: new Color(lake ? '#118bc6' : '#22537a') },
      hazeColor: { value: new Color('#a8dcff') },
      sunDirection: { value: new Vector3(-20, 30, -7).normalize() },
      lake: { value: lake ? 1 : 0 },
    },
    vertexShader: `
      varying vec3 worldPosition;
      void main() {
        worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPosition, 1.0);
      }
    `,
    fragmentShader: `
      uniform float elapsed;
      uniform float lake;
      uniform vec3 shallowColor;
      uniform vec3 deepColor;
      uniform vec3 hazeColor;
      uniform vec3 sunDirection;
      varying vec3 worldPosition;

      void main() {
        vec2 point = worldPosition.xz;
        vec2 waveA = vec2(1.8, 0.75);
        vec2 waveB = vec2(-0.82, 2.9);
        float phaseA = dot(point, waveA) - elapsed * 1.55;
        float phaseB = dot(point, waveB) + elapsed * 1.9;
        vec2 slope = waveA * 0.075 * cos(phaseA) + waveB * 0.038 * cos(phaseB);
        slope += .065 * vec2(sin(point.y*34. + phaseA*4.),cos(point.x*17. + phaseB*5.));
        vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 viewDirection = normalize(cameraPosition - worldPosition);

        // Match the island and lake contours used by the world data.
        float islandContour = length((point - vec2(32.0, 22.0)) / vec2(28.0, 19.0))
          + 0.065 * sin(point.x * 0.52) * cos(point.y * 0.4);
        float lakeContour = length((point - vec2(31.0, 21.0)) / vec2(6.7, 6.2));
        float shoreDistance = mix(abs(islandContour - 1.0), abs(lakeContour - 1.0), lake);
        float shallows = 1.0 - smoothstep(0.018, 0.19, shoreDistance);
        float crest = smoothstep(1.08, 1.85, sin(phaseA) + sin(phaseB));
        float foam = crest * (1.0 - smoothstep(0.025, 0.075, shoreDistance));
        float fresnel = pow(1.0 - clamp(dot(normal, viewDirection), 0.0, 1.0), 4.0);
        float sunlight = pow(max(dot(normal, normalize(sunDirection + viewDirection)), 0.0), 54.0);

        vec3 water = mix(deepColor, shallowColor, shallows * 0.82 + crest * 0.10);
        water = mix(water, hazeColor, fresnel * 0.40);
        water += vec3(.63,.88,1.) * smoothstep(.27,.31,slope.x+slope.y);
        water += vec3(1.0, 0.86, 0.63) * sunlight * 0.52;
        water = mix(water, vec3(0.72, 0.92, 0.87), foam * 0.68);
        float fogDistance = distance(cameraPosition, worldPosition) * 0.034;
        gl_FragColor = vec4(mix(water, hazeColor, 1.0 - exp(-fogDistance * fogDistance)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}
