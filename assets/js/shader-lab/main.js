import { autocompletion, completeFromList } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { shader } from "@codemirror/legacy-modes/mode/clike";
import { RangeSet, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, GutterMarker, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumberMarkers, lineNumbers } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { ShaderRenderer } from "./renderer.js";
import { detectMode, examples } from "./shaders.js";

const lab = document.querySelector("#shader-lab");
const find = selector => lab.querySelector(selector);
const canvas = find("#lab-canvas");
const status = find("#lab-status");
const issues = find("#lab-errors");
const editorPane = find("#lab-editor-pane");
const inlineError = find("#lab-inline-error");
const errorSummary = find("#lab-error-summary");
const errorMessage = find("#lab-error-message");
const errorJump = find("#lab-error-jump");
const previousPreview = find("#lab-previous-preview");
const runButton = find("#lab-run");
const playButton = find("#lab-play");
const resetButton = find("#lab-reset");
const scaleInput = find("#lab-scale");
const fontSizeInput = find("#lab-font-size");
const previewSizeInput = find("#lab-preview-size");
const previewPane = find("#lab-preview-pane");
const fullscreenButton = find("#lab-fullscreen");
const fullscreenDialog = find("#lab-fullscreen-dialog");
const workspace = find(".shader-lab-workspace");
const frameInfo = find("#lab-frame-info");
const modeInput = find("#lab-mode");
const modeHelp = find("#lab-mode-help");
const sourceInput = find("#lab-source-file");
const sourceName = find("#lab-source-name");
const exampleInput = find("#lab-example");
const exportButton = find("#lab-export");
const panes = Array.from(lab.querySelectorAll("[data-pane-button]"));
const channels = Array.from(lab.querySelectorAll("[data-channel]"), element => ({
    element,
    input: element.querySelector("input"),
    label: element.querySelector("[data-channel-name]"),
    remove: element.querySelector("[data-channel-remove]"),
    request: 0,
    image: null
}));
const mouse = { x: 0, y: 0, startX: 0, startY: 0, held: false, clicked: false };
const shaderWords = [
    "mainImage", "iResolution", "iTime", "iTimeDelta", "iFrame", "iMouse", "iChannelResolution",
    "iChannel0", "iChannel1", "iChannel2", "iChannel3",
    "vec2", "vec3", "vec4", "texture", "smoothstep", "mix", "clamp", "fract", "normalize"
];
let renderer = null;
let activeShader = null;
let filename = examples.waves.filename;
let importRequest = 0;
let animation = null;
let playing = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let time = 0;
let frame = 0;
let fps = 0;
let lastTick = null;
let lastInfo = null;

function setStatus(message, failed = false) {
    status.textContent = message;
    status.dataset.error = String(failed);
}

function showPane(pane) {
    lab.dataset.pane = pane;
    for (const button of panes) {
        button.setAttribute("aria-pressed", String(button.dataset.paneButton === pane));
    }
    if (pane === "editor") editor.requestMeasure();
    if (pane === "preview") draw();
}

function updateEditorSize() {
    lab.style.setProperty("--lab-editor-size", `${fontSizeInput.value}px`);
    editor.requestMeasure();
}

function updatePreviewSize() {
    lab.dataset.previewSize = previewSizeInput.value;
    editor.requestMeasure();
}

function updateFullscreen() {
    const expanded = document.fullscreenElement === previewPane || fullscreenDialog.open;
    fullscreenButton.textContent = expanded ? "退出全屏" : "全屏";
    previewSizeInput.disabled = expanded;
}

async function toggleFullscreen() {
    if (fullscreenDialog.open) {
        fullscreenDialog.close();
        return;
    }
    if (document.fullscreenElement === previewPane) {
        await document.exitFullscreen();
        return;
    }
    if (document.fullscreenEnabled && typeof previewPane.requestFullscreen === "function") {
        try {
            await previewPane.requestFullscreen();
            return;
        } catch (error) {
            if (typeof fullscreenDialog.showModal !== "function") throw error;
        }
    }
    fullscreenDialog.append(previewPane);
    try {
        fullscreenDialog.showModal();
    } catch (error) {
        workspace.append(previewPane);
        throw error;
    }
    updateFullscreen();
}

const highlighting = HighlightStyle.define([
    { tag: tags.comment, color: "var(--secondary)", fontStyle: "italic" },
    { tag: [tags.keyword, tags.controlKeyword], color: "var(--lab-keyword)", fontWeight: "600" },
    { tag: [tags.typeName, tags.standard(tags.typeName)], color: "var(--lab-type)" },
    { tag: [tags.number, tags.bool], color: "var(--lab-number)" },
    { tag: [tags.string, tags.special(tags.string)], color: "var(--lab-number)" },
    { tag: [tags.definition(tags.variableName), tags.standard(tags.variableName)], color: "var(--lab-type)" }
]);

const setErrorLines = StateEffect.define();
const errorLine = Decoration.line({ class: "cm-shader-error-line" });
class ErrorLineNumber extends GutterMarker {
    elementClass = "cm-shader-error-number";
}
const errorLineNumber = new ErrorLineNumber();
const noErrorLines = { decorations: Decoration.none, markers: RangeSet.empty };
const compileMarkers = StateField.define({
    create: () => noErrorLines,
    update(value, transaction) {
        const effect = transaction.effects.find(item => item.is(setErrorLines));
        if (!effect) return transaction.docChanged ? noErrorLines : value;
        const starts = effect.value.map(line => transaction.newDoc.line(line).from);
        return {
            decorations: Decoration.set(starts.map(start => errorLine.range(start))),
            markers: RangeSet.of(starts.map(start => errorLineNumber.range(start)))
        };
    },
    provide: field => [
        EditorView.decorations.from(field, value => value.decorations),
        lineNumberMarkers.from(field, value => value.markers)
    ]
});

const editor = new EditorView({
    doc: examples.waves.source,
    parent: find("#lab-editor"),
    extensions: [
        lineNumbers(), highlightActiveLine(), highlightActiveLineGutter(), drawSelection(), history(), compileMarkers,
        StreamLanguage.define(shader), syntaxHighlighting(highlighting),
        autocompletion({ override: [completeFromList(shaderWords.map(label => ({ label })))] }),
        EditorView.contentAttributes.of({ "aria-label": "GLSL 源码", spellcheck: "false" }),
        EditorView.updateListener.of(update => {
            if (update.docChanged) {
                importRequest++;
                if (renderer) setStatus("源码已修改，运行后更新预览。");
                renderIssues([]);
            }
        }),
        keymap.of([{ key: "Mod-Enter", run: () => { run(); return true; } }, ...defaultKeymap, ...historyKeymap])
    ]
});
editor.scrollDOM.tabIndex = 0;

function jumpToError(lineNumber) {
    showPane("editor");
    const { from } = editor.state.doc.line(lineNumber);
    editor.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: "center" }) });
    editor.focus();
}

function renderIssues(errors, showingPrevious = false) {
    issues.replaceChildren();
    const first = errors.find(error => error.line) ?? errors[0];
    const failed = Boolean(first);
    inlineError.hidden = !failed;
    previousPreview.hidden = !failed || !showingPrevious;
    editorPane.classList.toggle("has-compile-error", failed);
    errorSummary.textContent = failed ? `编译失败 · ${errors.length} 条诊断` : "";
    errorMessage.textContent = first?.message ?? "";
    errorJump.hidden = !first?.line;
    errorJump.textContent = first?.line ? `跳转到第 ${first.line} 行` : "";
    errorJump.dataset.line = first?.line ?? "";

    for (const error of errors) {
        const item = document.createElement("li");
        if (error.line) {
            const jump = document.createElement("button");
            jump.type = "button";
            jump.textContent = `第 ${error.line} 行`;
            jump.addEventListener("click", () => jumpToError(error.line));
            item.append(jump);
        }
        item.append(document.createTextNode(error.message));
        issues.append(item);
    }
    issues.hidden = errors.length === 0;
}

function showIssues(errors, { reveal = false, showingPrevious = false, currentSource = true } = {}) {
    const located = errors.map(error => ({
        ...error,
        line: currentSource && error.line > 0 && error.line <= editor.state.doc.lines ? error.line : 0
    }));
    renderIssues(located, showingPrevious);
    const lines = [...new Set(located.map(error => error.line).filter(Boolean))].sort((a, b) => a - b);
    const effects = [setErrorLines.of(lines)];
    if (reveal && located.length) {
        showPane("editor");
        const first = located.find(error => error.line);
        if (first) {
            const { from } = editor.state.doc.line(first.line);
            effects.push(EditorView.scrollIntoView(from, { y: "center" }));
        }
    }
    editor.dispatch({ effects });
}

function updateMode() {
    modeHelp.textContent = modeInput.value === "toy"
        ? "入口 mainImage · 可用 iResolution、iTime、iTimeDelta、iFrame、iMouse、iChannel0–3 和 iChannelResolution。"
        : "使用 #version 300 es 和 void main()。可接收 in vec2 vUV；需要的内置 uniform 由源码自行声明。";
}

function draw(timestamp) {
    if (!renderer?.program) return;
    const screen = canvas.parentElement;
    if (!screen.clientWidth || !screen.clientHeight) return;
    let delta = 0;
    if (timestamp !== undefined) {
        if (lastTick !== null) {
            delta = Math.min((timestamp - lastTick) / 1000, 0.1);
            time += delta;
            if (delta > 0) fps = fps ? fps * 0.9 + (1 / delta) * 0.1 : 1 / delta;
        }
        lastTick = timestamp;
    }

    const [maxWidth, maxHeight] = renderer.maxRenderSize;
    const ratio = Math.min(Number(scaleInput.value) * (window.devicePixelRatio || 1),
        Math.min(2048, maxWidth) / screen.clientWidth, Math.min(2048, maxHeight) / screen.clientHeight);
    const width = Math.max(1, Math.round(screen.clientWidth * ratio));
    const height = Math.max(1, Math.round(screen.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
    }
    renderer.draw(width, height, time, delta, frame, [
        mouse.x * width, mouse.y * height,
        (mouse.held ? 1 : -1) * mouse.startX * width,
        (mouse.clicked ? 1 : -1) * mouse.startY * height
    ]);
    mouse.clicked = false;
    if (timestamp !== undefined) frame++;

    if (lastInfo === null || timestamp === undefined || timestamp - lastInfo >= 250) {
        frameInfo.textContent = `${width} × ${height} · ${playing ? Math.round(fps) + " FPS" : "已暂停"}`;
        lastInfo = timestamp ?? null;
    }
}

function tick(timestamp) {
    animation = null;
    if (!playing || !renderer?.program) return;
    draw(timestamp);
    scheduleFrame();
}

function scheduleFrame() {
    if (animation === null && playing && renderer?.program && canvas.parentElement.clientWidth) {
        animation = requestAnimationFrame(tick);
    }
}

function updatePlay() {
    playButton.textContent = playing ? "暂停" : "播放";
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null;
    lastTick = null;
    if (playing) scheduleFrame();
    else draw();
}

function resetTime() {
    time = 0;
    frame = 0;
    fps = 0;
    lastTick = null;
    lastInfo = null;
    draw();
}

function run() {
    if (!renderer) {
        setStatus("WebGL 2 当前不可用。", true);
        return;
    }
    const source = editor.state.doc.toString();
    const mode = modeInput.value;
    const errors = renderer.compile(source, mode);
    showIssues(errors, { reveal: true, showingPrevious: Boolean(activeShader) });
    if (errors.length) {
        setStatus(activeShader ? "编译失败，预览继续使用上一次成功的版本。" : "编译失败。", true);
        return;
    }
    activeShader = { source, mode };
    playButton.disabled = resetButton.disabled = scaleInput.disabled = false;
    setStatus("编译成功");
    resetTime();
    updatePlay();
}

function loadSource(source, name, mode) {
    filename = name;
    sourceName.textContent = name;
    if (mode) modeInput.value = mode;
    updateMode();
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: source } });
    showPane("editor");
}

async function importSource(file) {
    const request = ++importRequest;
    try {
        const source = (await file.text()).replace(/^\uFEFF/, "");
        if (request !== importRequest) return;
        loadSource(source, file.name, detectMode(source));
        if (renderer) setStatus("已读取本地 Shader，点击运行以编译。");
    } catch {
        if (request === importRequest) setStatus("无法读取此 Shader 文件。", true);
    }
}

async function importTexture(index, file) {
    const channel = channels[index];
    const request = ++channel.request;
    let image;
    try {
        if (!/\.(?:png|jpe?g|webp)$/i.test(file.name)) throw new Error("请选择 PNG、JPG 或 WebP。");
        image = await createImageBitmap(file, { imageOrientation: "flipY", premultiplyAlpha: "none" });
        if (request !== channel.request) return;
        renderer?.setTexture(index, image);
        channel.image?.close();
        channel.image = image;
        channel.label.textContent = `${file.name} · ${image.width}×${image.height}`;
        channel.remove.hidden = false;
        image = null;
        draw();
    } catch (error) {
        if (request === channel.request) setStatus(`iChannel${index} · ${error.message || "无法读取图片。"}`, true);
    } finally {
        image?.close();
    }
}

function clearTexture(index) {
    const channel = channels[index];
    channel.request++;
    renderer?.setTexture(index, null);
    channel.image?.close();
    channel.image = null;
    channel.remove.hidden = true;
    channel.label.textContent = "未绑定";
    draw();
}

function initRenderer() {
    try {
        renderer = new ShaderRenderer(canvas);
        runButton.disabled = false;
        channels.forEach(({ image }, index) => {
            if (image) renderer.setTexture(index, image);
        });
        if (activeShader) {
            const errors = renderer.compile(activeShader.source, activeShader.mode);
            if (errors.length) {
                showIssues(errors, {
                    currentSource: editor.state.doc.toString() === activeShader.source && modeInput.value === activeShader.mode
                });
                setStatus("WebGL 2 已恢复，请重新运行 Shader。", true);
                return;
            }
            playButton.disabled = resetButton.disabled = scaleInput.disabled = false;
            setStatus("WebGL 2 已恢复");
            updatePlay();
        } else {
            run();
        }
    } catch (error) {
        renderer = null;
        runButton.disabled = true;
        setStatus(error.message, true);
    }
}

function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    mouse.y = Math.max(0, Math.min(1, (rect.bottom - event.clientY) / rect.height));
}

canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    updateMouse(event);
    mouse.startX = mouse.x;
    mouse.startY = mouse.y;
    mouse.held = mouse.clicked = true;
    canvas.setPointerCapture(event.pointerId);
    if (!playing) draw();
});
canvas.addEventListener("pointermove", event => {
    if (!event.isPrimary || !mouse.held) return;
    updateMouse(event);
    if (!playing) draw();
});
for (const eventName of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(eventName, () => {
        mouse.held = mouse.clicked = false;
        if (!playing) draw();
    });
}

canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    renderer = null;
    runButton.disabled = playButton.disabled = resetButton.disabled = scaleInput.disabled = true;
    updatePlay();
    setStatus("WebGL 2 上下文中断，正在等待恢复。", true);
});
canvas.addEventListener("webglcontextrestored", initRenderer);

for (const button of panes) button.addEventListener("click", () => showPane(button.dataset.paneButton));
runButton.addEventListener("click", run);
errorJump.addEventListener("click", () => jumpToError(Number(errorJump.dataset.line)));
playButton.addEventListener("click", () => { playing = !playing; updatePlay(); });
resetButton.addEventListener("click", resetTime);
scaleInput.addEventListener("change", () => draw());
fontSizeInput.addEventListener("change", updateEditorSize);
previewSizeInput.addEventListener("change", updatePreviewSize);
fullscreenButton.addEventListener("click", async () => {
    fullscreenButton.disabled = true;
    try {
        await toggleFullscreen();
    } catch {
        setStatus("当前浏览器无法切换全屏。", true);
    } finally {
        fullscreenButton.disabled = false;
        fullscreenButton.focus();
    }
});
document.addEventListener("fullscreenchange", updateFullscreen);
fullscreenDialog.addEventListener("close", () => {
    workspace.append(previewPane);
    updateFullscreen();
    fullscreenButton.focus();
});
modeInput.addEventListener("change", () => {
    updateMode();
    showIssues([]);
    if (renderer) setStatus("源码模式已切换，运行后更新预览。");
});

sourceInput.addEventListener("change", () => {
    const file = sourceInput.files[0];
    sourceInput.value = "";
    if (file) void importSource(file);
});
exampleInput.addEventListener("change", () => {
    const example = examples[exampleInput.value];
    exampleInput.value = "";
    if (example) {
        importRequest++;
        loadSource(example.source, example.filename, example.mode);
        if (renderer) run();
    }
});
exportButton.addEventListener("click", () => {
    const file = new Blob([editor.state.doc.toString()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const download = document.createElement("a");
    download.href = url;
    download.download = filename;
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
});

channels.forEach(({ element, input, remove }, index) => {
    input.disabled = false;
    input.addEventListener("change", () => {
        const file = input.files[0];
        input.value = "";
        if (file) void importTexture(index, file);
    });
    element.addEventListener("dragover", event => {
        if (!Array.from(event.dataTransfer.types).includes("Files")) return;
        event.preventDefault();
        element.classList.add("is-dragging");
    });
    element.addEventListener("dragleave", event => {
        if (!element.contains(event.relatedTarget)) element.classList.remove("is-dragging");
    });
    element.addEventListener("drop", event => {
        event.preventDefault();
        element.classList.remove("is-dragging");
        const file = event.dataTransfer.files[0];
        if (file) void importTexture(index, file);
    });
    remove.addEventListener("click", () => clearTexture(index));
});

new ResizeObserver(() => {
    draw();
    lastTick = null;
    scheduleFrame();
}).observe(canvas.parentElement);
sourceInput.disabled = exampleInput.disabled = exportButton.disabled = modeInput.disabled = false;
fontSizeInput.disabled = previewSizeInput.disabled = false;
fullscreenButton.disabled = !document.fullscreenEnabled && typeof fullscreenDialog.showModal !== "function";
updateEditorSize();
updatePreviewSize();
updateMode();
initRenderer();

lab.addEventListener("workspace-source", event => {
    event.detail.source = editor.state.doc.toString();
});
