import { diagnostics, fragmentSource } from "./shaders.js";

const triangle = `#version 300 es
out vec2 vUV;
void main() {
    vUV = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(vUV * 2.0 - 1.0, 0.0, 1.0);
}
`;

const uniforms = [
    "iResolution", "iTime", "iTimeDelta", "iFrame", "iMouse", "iChannelResolution[0]",
    "iChannel0", "iChannel1", "iChannel2", "iChannel3"
];

function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) return { log: "无法创建 Shader。" };
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return { shader };

    const log = gl.getShaderInfoLog(shader)?.replaceAll("\0", "").trim() || "着色器编译失败。";
    gl.deleteShader(shader);
    return { log };
}

function createTexture(gl, image) {
    const texture = gl.createTexture();
    if (!texture) throw new Error("无法创建纹理。");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (image) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    }
    return texture;
}

export class ShaderRenderer {
    constructor(canvas) {
        const gl = canvas.getContext("webgl2", { alpha: false, depth: false, stencil: false, antialias: false });
        if (!gl) throw new Error("当前环境无法启动 WebGL 2。");
        const vertex = compileShader(gl, gl.VERTEX_SHADER, triangle);
        if (!vertex.shader) throw new Error(vertex.log);
        this.gl = gl;
        this.vertex = vertex.shader;
        this.vao = gl.createVertexArray();
        this.fallback = createTexture(gl, null);
        this.channels = Array(4).fill(null);
        this.channelSizes = new Float32Array(12);
        this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
        this.maxRenderSize = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
        this.program = null;
    }

    compile(source, mode) {
        const { gl } = this;
        const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource(source, mode));
        if (!fragment.shader) return diagnostics(fragment.log);
        const program = gl.createProgram();
        if (!program) {
            gl.deleteShader(fragment.shader);
            return [{ line: 0, message: "无法创建渲染程序。" }];
        }
        gl.attachShader(program, this.vertex);
        gl.attachShader(program, fragment.shader);
        gl.linkProgram(program);
        gl.detachShader(program, fragment.shader);
        gl.deleteShader(fragment.shader);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            const log = gl.getProgramInfoLog(program) || "着色器链接失败。";
            gl.deleteProgram(program);
            return [{ line: 0, message: log.trim() }];
        }

        if (this.program) gl.deleteProgram(this.program);
        this.program = program;
        const active = new Map();
        for (let index = 0; index < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); index++) {
            const info = gl.getActiveUniform(program, index);
            active.set(info.name, info);
        }
        this.locations = Object.fromEntries(uniforms.map(name => [name, gl.getUniformLocation(program, name)]));
        this.channelSizeCount = active.get("iChannelResolution[0]")?.size ?? 0;
        gl.useProgram(program);
        for (let i = 0; i < this.channels.length; i++) gl.uniform1i(this.locations[`iChannel${i}`], i);
        return [];
    }

    setTexture(index, image) {
        const { gl } = this;
        if (image && (image.width > this.maxTextureSize || image.height > this.maxTextureSize)) {
            throw new Error(`图片尺寸超过当前 WebGL 2 的纹理上限（${this.maxTextureSize} 像素）。`);
        }
        const next = image ? createTexture(gl, image) : null;
        if (this.channels[index]) gl.deleteTexture(this.channels[index]);
        this.channels[index] = next;
        this.channelSizes.set(image ? [image.width, image.height, 1] : [0, 0, 0], index * 3);
    }

    draw(width, height, time, delta, frame, mouse) {
        if (!this.program) return;
        const { gl, locations } = this;
        gl.viewport(0, 0, width, height);
        gl.useProgram(this.program);
        gl.bindVertexArray(this.vao);
        gl.uniform3f(locations.iResolution, width, height, 1);
        gl.uniform1f(locations.iTime, time);
        gl.uniform1f(locations.iTimeDelta, delta);
        gl.uniform1i(locations.iFrame, frame);
        gl.uniform4fv(locations.iMouse, mouse);
        if (this.channelSizeCount) {
            // GLSL compilers can drop array elements that are never sampled.
            gl.uniform3fv(locations["iChannelResolution[0]"], this.channelSizes, 0, this.channelSizeCount * 3);
        }
        this.channels.forEach((texture, index) => {
            gl.activeTexture(gl.TEXTURE0 + index);
            gl.bindTexture(gl.TEXTURE_2D, texture ?? this.fallback);
        });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
}
