import { DeviceLink, roomCode } from "./session.mjs";
import { FILE_LIMIT } from "./transfer.mjs";

const root = document.querySelector("#device-link");
const get = name => root.querySelector("#device-" + name);
const link = new DeviceLink({ signalUrl: root.dataset.signal });
const status = get("status");
const path = get("path");
const feedback = get("feedback");
const room = get("room");
const log = get("log");
const list = get("files");
const transfers = new Map();
const downloads = [];
const supported = window.isSecureContext && typeof RTCPeerConnection === "function";
let manualRole = "";

function notice(message) { feedback.textContent = message; }

function act(action) {
    return async event => {
        event.preventDefault();
        notice("");
        try { await action(event); }
        catch (error) { notice(error.message); }
    };
}

function updateButtons() {
    const state = link.status;
    const active = state !== "idle" && state !== "error";
    get("create").disabled = get("join-button").disabled = get("pair-offer").disabled = get("pair-answer").disabled = !supported || active;
    get("pair-apply").disabled = !supported || state !== "waiting" || manualRole !== "host";
    get("disconnect").hidden = !active;
    get("disconnect").textContent = state === "connected" ? "断开连接" : "取消配对";
    get("actions").disabled = state !== "connected";
}

link.addEventListener("status", ({ detail }) => {
    status.textContent = detail.message;
    status.dataset.state = detail.status;
    if (detail.status !== "connected") path.textContent = "连接后显示传输路径。";
    else path.textContent = "已通过 WebRTC 数据通道连接。";
    if (["idle", "error", "connected"].includes(detail.status)) {
        room.hidden = true;
        get("pair-result").hidden = true;
        manualRole = "";
    }
    if (detail.status === "error" && detail.message.includes("手动配对")) get("manual").open = true;
    updateButtons();
});

link.addEventListener("path", ({ detail: { local, remote } }) => {
    if (!local || !remote) return;
    path.textContent = local === "relay" || remote === "relay"
        ? "传输路径：TURN 中继"
        : `传输路径：对等直连（${local} ↔ ${remote}）`;
});
link.addEventListener("room", ({ detail: { code } }) => {
    get("room-code").textContent = code.match(/.{1,4}/g).join("-");
    room.hidden = false;
});

function inviteLink() {
    const url = new URL(location.href);
    url.hash = "room=" + roomCode(get("room-code").textContent);
    return url.href;
}

async function copy(text) {
    try {
        await navigator.clipboard.writeText(text);
        notice("已复制。");
    } catch {
        notice("剪贴板不可用，请手动复制。");
        if (!get("pair-result").hidden) get("pair-out").select();
        else if (!room.hidden) get("room-input").value = roomCode(get("room-code").textContent);
    }
}

function logEntry(label, text) {
    const item = document.createElement("li");
    const from = document.createElement("small");
    from.textContent = label;
    const body = document.createElement("p");
    body.textContent = text;
    item.append(from, body);
    log.append(item);
    get("empty").hidden = true;
    if (log.children.length > 60) log.firstElementChild.remove();
}

link.addEventListener("message", ({ detail }) => logEntry("对方 · 消息", detail));
link.addEventListener("state", ({ detail }) => logEntry("对方 · 状态", detail.key + " = " + JSON.stringify(detail.value)));

function sizeLabel(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KiB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MiB";
}

function transferButton(text, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.addEventListener("click", act(handler));
    return button;
}

function pruneFileList() {
    while (list.children.length > 24) {
        const item = [...list.children].reverse().find(node => node.dataset.complete === "true");
        if (!item) break;
        const index = downloads.findIndex(download => item.contains(download.anchor));
        if (index >= 0) URL.revokeObjectURL(downloads.splice(index, 1)[0].url);
        item.remove();
    }
}

link.addEventListener("file-offer", ({ detail }) => {
    const item = document.createElement("li");
    const label = document.createElement("strong");
    label.textContent = (detail.direction === "send" ? "发送 · " : "收到邀请 · ") + detail.name;
    const info = document.createElement("p");
    info.textContent = sizeLabel(detail.size);
    const progress = document.createElement("progress");
    progress.max = Math.max(1, detail.size);
    progress.value = 0;
    progress.hidden = true;
    const actions = document.createElement("div");
    actions.className = "device-field-row";
    if (detail.direction === "receive") {
        actions.append(
            transferButton("接收", () => link.acceptFile(detail.id)),
            transferButton("拒绝", () => link.acceptFile(detail.id, false))
        );
    } else {
        info.textContent += " · 等待对方接收";
    }
    item.append(label, info, progress, actions);
    list.prepend(item);
    get("file-empty").hidden = true;
    transfers.set(detail.direction + detail.id, { item, info, progress, actions });
    pruneFileList();
});

link.addEventListener("file-progress", ({ detail }) => {
    const row = transfers.get(detail.direction + detail.id);
    if (!row) return;
    row.actions.replaceChildren();
    row.progress.hidden = false;
    row.progress.value = detail.bytes;
    row.info.textContent = sizeLabel(detail.bytes) + " / " + sizeLabel(detail.size);
});

link.addEventListener("file-end", ({ detail }) => {
    const key = detail.direction + detail.id;
    const row = transfers.get(key);
    if (!row) return;
    transfers.delete(key);
    row.item.dataset.complete = "true";
    row.actions.replaceChildren();
    row.progress.hidden = true;
    row.info.textContent = ({
        done: detail.direction === "send" ? "对方已收齐" : "已接收",
        rejected: "已拒绝",
        error: detail.message || "传输未完成"
    })[detail.status];
    if (detail.blob) {
        const anchor = document.createElement("a");
        const url = URL.createObjectURL(detail.blob);
        anchor.href = url;
        anchor.download = detail.name.replace(/[\\/:*?"<>|]/g, "_") || "received-file";
        anchor.textContent = "下载文件";
        row.actions.append(anchor);
        downloads.push({ url, anchor });
        if (downloads.length > 2) {
            const expired = downloads.shift();
            URL.revokeObjectURL(expired.url);
            expired.anchor.replaceWith(document.createTextNode("下载链接已释放"));
        }
    }
    pruneFileList();
});

get("create").addEventListener("click", act(() => link.createRoom()));
get("join").addEventListener("submit", act(() => link.joinRoom(get("room-input").value)));
get("disconnect").addEventListener("click", act(() => link.close()));
get("copy-room").addEventListener("click", act(() => copy(get("room-code").textContent)));
get("copy-link").addEventListener("click", act(() => copy(inviteLink())));
get("copy-pair").addEventListener("click", act(() => copy(get("pair-out").value)));
for (const role of ["host", "guest"]) {
    const button = get(role === "host" ? "pair-offer" : "pair-answer");
    button.addEventListener("click", act(async () => {
        const result = role === "host" ? await link.createOfferCode() : await link.answerOfferCode(get("pair-in").value);
        if (link.status === "waiting") {
            manualRole = role;
            get("pair-out").value = result;
            get("pair-result").hidden = false;
            updateButtons();
        }
    }));
}
get("pair-apply").addEventListener("click", act(() => link.applyAnswerCode(get("pair-in").value)));
get("message-form").addEventListener("submit", act(() => {
    const input = get("message-input");
    link.sendMessage(input.value);
    logEntry("我 · 消息", input.value);
    input.value = "";
}));
get("state-form").addEventListener("submit", act(() => {
    const key = get("state-key").value.trim();
    let value;
    try { value = JSON.parse(get("state-value").value); }
    catch { throw new Error("请输入有效 JSON。"); }
    link.sendState(key, value);
    logEntry("我 · 状态", key + " = " + JSON.stringify(value));
}));
get("file").addEventListener("change", act(() => {
    const input = get("file");
    const file = input.files[0];
    input.value = "";
    if (file) {
        if (file.size > FILE_LIMIT) throw new Error("单个文件最多 64 MiB。");
        link.offerFile(file);
    }
}));

const hash = new URLSearchParams(location.hash.slice(1));
if (hash.has("room")) get("room-input").value = roomCode(hash.get("room")).slice(0, 12);
if (!supported) status.textContent = "此功能需要支持 WebRTC 的安全网页环境。";
updateButtons();
