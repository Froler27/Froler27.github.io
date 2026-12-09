export const examples = {
    waves: {
        mode: "toy",
        filename: "waves.glsl",
        source: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec2 p = (2.0 * fragCoord - iResolution.xy) / iResolution.y;
    float t = iTime * 0.85;
    vec2 a = vec2(cos(t * 0.73), sin(t * 0.67)) * 0.46;
    vec2 b = vec2(-a.x, a.y * 0.55);
    float d1 = length(p - a);
    float d2 = length(p - b);
    float wave = sin(22.0 * d1 - t * 3.0) + sin(22.0 * d2 - t * 3.0);
    float ridge = pow(0.5 + 0.5 * cos(wave * 2.1), 10.0);
    float halo = exp(-1.7 * length(p));
    vec3 tint = mix(vec3(0.14, 0.58, 0.96), vec3(0.62, 0.28, 0.92), smoothstep(-1.0, 1.0, p.x));
    vec3 color = vec3(0.025, 0.044, 0.105) + tint * (0.14 + 0.88 * ridge) * halo;
    fragColor = vec4(color, 1.0);
}
`
    },
    texture: {
        mode: "toy",
        filename: "texture-warp.glsl",
        source: `// 把本地图片添加到 iChannel0。
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec2 uv = fragCoord / iResolution.xy;
    uv.x += sin(uv.y * 18.0 + iTime * 2.0) * 0.035;
    uv.y += cos(uv.x * 16.0 - iTime * 1.5) * 0.025;
    if (iChannelResolution[0].x > 0.0) {
        fragColor = vec4(texture(iChannel0, clamp(uv, 0.0, 1.0)).rgb, 1.0);
    } else {
        vec2 tile = floor(uv * 12.0);
        float checker = mod(tile.x + tile.y, 2.0);
        fragColor = vec4(mix(vec3(0.08, 0.15, 0.28), vec3(0.22, 0.74, 0.86), checker), 1.0);
    }
}
`
    },
    standalone: {
        mode: "standalone",
        filename: "gradient.frag",
        source: `#version 300 es
precision highp float;

in vec2 vUV;
out vec4 fragColor;
uniform float iTime;

void main() {
    vec3 blue = vec3(0.06, 0.34, 0.78);
    vec3 pink = vec3(0.76, 0.20, 0.56);
    float blend = 0.5 + 0.5 * sin(4.0 * vUV.x + 6.0 * vUV.y - iTime);
    fragColor = vec4(mix(blue, pink, blend), 1.0);
}
`
    }
};

const toyPreamble = `#version 300 es
precision highp float;
precision highp int;

uniform vec3 iResolution;
uniform float iTime;
uniform float iTimeDelta;
uniform int iFrame;
uniform vec4 iMouse;
uniform sampler2D iChannel0;
uniform sampler2D iChannel1;
uniform sampler2D iChannel2;
uniform sampler2D iChannel3;
uniform vec3 iChannelResolution[4];
out vec4 labFragmentColor;
#line 1 1
`;

export function fragmentSource(source, mode) {
    if (mode !== "toy") return source;
    return `${toyPreamble}${source}
#line 1 2
void main() {
    vec4 color = vec4(0.0);
    mainImage(color, gl_FragCoord.xy);
    labFragmentColor = color;
}
`;
}

export function detectMode(source) {
    const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
    if (/\bvoid\s+main\s*\(/.test(code)) return "standalone";
    return /\bvoid\s+mainImage\s*\(/.test(code) ? "toy" : null;
}

export function diagnostics(log) {
    return log.replaceAll("\0", "").split("\n").map(line => line.trim()).filter(Boolean).map(message => {
        const issue = /^(?:ERROR|WARNING):\s*(\d+):(\d+):\s*(?:\d+:\s*)?(.*)$/i.exec(message)
            ?? /^(\d+):(\d+)(?:\(\d+\))?:\s*(.*)$/.exec(message)
            ?? /^(\d+)\((\d+)\)\s*:\s*(.*)$/.exec(message);
        const line = issue && Number(issue[1]) <= 1 ? Number(issue[2]) : 0;
        return { line, message: issue && line ? issue[3] : message };
    });
}
