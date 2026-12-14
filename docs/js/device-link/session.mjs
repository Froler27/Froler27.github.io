import { FileTransfers } from "./transfer.mjs";

const ROOM_PATTERN = /^[A-Z2-9]{12}$/;
const MAX_DATA = 16_384;
const MAX_PAIR_CODE = 100_000;

const signalErrors = {
    busy: "信令服务暂时繁忙。",
    room_not_found: "房间已失效，请让另一台设备重新创建。",
    room_full: "此房间已经有两台设备。",
    peer_left: "另一台设备已经离开。",
    expired: "房间已过期，请重新连接。",
    invalid_room: "房间码格式有误。",
    invalid_signal: "信令格式有误，请重试。"
};

export function roomCode(value) {
    return value.replace(/[\s-]/g, "").toUpperCase();
}

function encodePair(description) {
    const bytes = new TextEncoder().encode(JSON.stringify(description));
    let raw = "";
    for (let i = 0; i < bytes.length; i += 4096) raw += String.fromCharCode(...bytes.subarray(i, i + 4096));
    return "DL1." + btoa(raw).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodePair(value, type) {
    try {
        const code = value.trim();
        if (code.length > MAX_PAIR_CODE || !/^DL1\.[A-Za-z0-9_-]+$/.test(code)) throw new Error();
        const raw = atob(code.slice(4).replaceAll("-", "+").replaceAll("_", "/"));
        const bytes = Uint8Array.from(raw, character => character.charCodeAt(0));
        const description = JSON.parse(new TextDecoder().decode(bytes));
        if (description.type !== type || typeof description.sdp !== "string" || !description.sdp.startsWith("v=0")) throw new Error();
        return { type, sdp: description.sdp };
    } catch {
        throw new Error(type === "offer" ? "请输入完整的邀请代码。" : "请输入完整的应答代码。");
    }
}

function waitForIce(peer, signal) {
    if (peer.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve, reject) => {
        function cleanup() {
            clearTimeout(timer);
            peer.removeEventListener("icegatheringstatechange", onChange);
            signal.removeEventListener("abort", onAbort);
        }
        function onChange() {
            if (peer.iceGatheringState !== "complete") return;
            cleanup();
            resolve();
        }
        function onAbort() {
            cleanup();
            reject(new Error("配对已取消。"));
        }
        const timer = setTimeout(() => {
            cleanup();
            if (/^a=candidate:/m.test(peer.localDescription?.sdp ?? "")) resolve();
            else reject(new Error("未收集到可用的网络地址。"));
        }, 8000);
        peer.addEventListener("icegatheringstatechange", onChange);
        signal.addEventListener("abort", onAbort, { once: true });
        if (signal.aborted) onAbort();
        else onChange();
    });
}

export class DeviceLink extends EventTarget {
    constructor({ signalUrl, iceServers = [] }) {
        super();
        this.signalUrl = signalUrl;
        this.iceServers = iceServers;
        this.status = "idle";
        this.socket = null;
        this.peer = null;
        this.channel = null;
        this.files = null;
        this.lifetime = null;
        this.timeout = null;
        this.disconnectTimer = null;
    }

    emit(type, detail) {
        this.dispatchEvent(new CustomEvent(type, { detail }));
    }

    update(status, message) {
        this.status = status;
        this.emit("status", { status, message });
    }

    close(message = "已断开连接。", status = "idle") {
        clearTimeout(this.timeout);
        clearTimeout(this.disconnectTimer);
        const { peer, channel, socket, lifetime } = this;
        this.peer = this.channel = this.socket = this.files = this.lifetime = null;
        lifetime?.abort();
        if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
        channel?.close();
        peer?.close();
        this.update(status, message);
    }

    start(status, message) {
        this.close();
        const peer = new RTCPeerConnection({ iceServers: this.iceServers });
        this.peer = peer;
        this.lifetime = new AbortController();
        peer.addEventListener("datachannel", event => {
            if (this.peer === peer && !this.channel && event.channel.label === "device-link-v1") {
                this.bind(event.channel, peer);
            } else event.channel.close();
        });
        peer.addEventListener("connectionstatechange", () => {
            if (this.peer !== peer) return;
            clearTimeout(this.disconnectTimer);
            if (peer.connectionState === "failed") this.close("无法建立直连，请检查网络或尝试重新配对。", "error");
            if (peer.connectionState === "disconnected") {
                this.disconnectTimer = setTimeout(() => {
                    if (this.peer === peer) this.close("对方连接已断开。", "error");
                }, 7000);
            }
        });
        this.update(status, message);
        return peer;
    }

    bind(channel, peer) {
        this.channel = channel;
        channel.binaryType = "arraybuffer";
        this.files = new FileTransfers(channel, this.lifetime.signal, (type, detail) => this.emit(type, detail));
        channel.addEventListener("open", async () => {
            if (this.peer !== peer) return;
            clearTimeout(this.timeout);
            this.update("connected", "两台设备已连接。");
            const socket = this.socket;
            this.socket = null;
            socket?.close();
            try {
                const stats = await peer.getStats();
                const transport = [...stats.values()].find(item => item.type === "transport" && item.selectedCandidatePairId);
                const pair = transport ? stats.get(transport.selectedCandidatePairId)
                    : [...stats.values()].find(item => item.type === "candidate-pair" && item.nominated && item.state === "succeeded");
                if (pair && this.peer === peer) this.emit("path", {
                    local: stats.get(pair.localCandidateId)?.candidateType,
                    remote: stats.get(pair.remoteCandidateId)?.candidateType
                });
            } catch {}
        });
        channel.addEventListener("close", () => {
            if (this.peer === peer) this.close("数据通道已关闭。", "error");
        });
        channel.addEventListener("message", event => {
            if (this.peer !== peer) return;
            if (event.data instanceof ArrayBuffer) {
                this.files.receive(event.data);
                return;
            }
            if (typeof event.data !== "string" || event.data.length > MAX_DATA) return;
            try {
                const message = JSON.parse(event.data);
                if (message?.type === "message" && typeof message.text === "string" && message.text.length <= 4000) this.emit("message", message.text);
                else if (message?.type === "state" && typeof message.key === "string" && message.key.length <= 80) {
                    this.emit("state", { key: message.key, value: message.value });
                } else if (typeof message?.type === "string" && message.type.startsWith("file-")) this.files.handle(message);
            } catch {}
        });
    }

    beginNegotiation() {
        this.update("connecting", "正在协商 WebRTC 直连…");
        clearTimeout(this.timeout);
        this.timeout = setTimeout(() => this.close("直连超时。同一 Wi-Fi 下也可能存在设备隔离。", "error"), 25_000);
    }

    async localDescription(peer, type) {
        const signal = this.lifetime.signal;
        const description = type === "offer" ? await peer.createOffer() : await peer.createAnswer();
        await peer.setLocalDescription(description);
        await waitForIce(peer, signal);
        if (peer !== this.peer) throw new Error("配对已取消。");
        if (!/^a=candidate:/m.test(peer.localDescription.sdp)) throw new Error("未收集到可用的网络地址。");
        return peer.localDescription.toJSON();
    }

    createRoom() { this.signaling({ type: "create" }); }

    joinRoom(value) {
        const code = roomCode(value);
        if (!ROOM_PATTERN.test(code)) throw new Error("请输入 12 位房间码。");
        this.signaling({ type: "join", code });
    }

    signaling(request) {
        const peer = this.start("signaling", "正在连接信令服务…");
        let socket;
        try { socket = new WebSocket(this.signalUrl); }
        catch {
            this.close("信令服务不可用，可改用手动配对。", "error");
            return;
        }
        this.socket = socket;
        let negotiated = false;
        this.timeout = setTimeout(() => this.close("信令服务连接超时，可改用手动配对。", "error"), 8000);
        socket.addEventListener("open", () => socket.send(JSON.stringify(request)));
        socket.addEventListener("close", () => {
            if (this.socket === socket && !negotiated) this.close("信令服务不可用或对方离开，可改用手动配对。", "error");
        });
        socket.addEventListener("message", async event => {
            if (this.socket !== socket) return;
            try {
                const message = JSON.parse(event.data);
                if (message.type === "room" && request.type === "create") {
                    clearTimeout(this.timeout);
                    this.timeout = setTimeout(() => this.close("房间已过期，请重新创建。", "error"), 600_000);
                    this.update("waiting", "等待另一台设备加入。");
                    this.emit("room", { code: message.code });
                } else if (message.type === "joined" && request.type === "join") {
                    this.beginNegotiation();
                } else if (message.type === "peer_ready" && request.type === "create") {
                    this.beginNegotiation();
                    this.bind(peer.createDataChannel("device-link-v1"), peer);
                    const description = await this.localDescription(peer, "offer");
                    socket.send(JSON.stringify(description));
                } else if (message.type === "offer" && request.type === "join") {
                    await peer.setRemoteDescription({ type: "offer", sdp: message.sdp });
                    const description = await this.localDescription(peer, "answer");
                    negotiated = true;
                    socket.send(JSON.stringify(description));
                } else if (message.type === "answer" && request.type === "create") {
                    negotiated = true;
                    await peer.setRemoteDescription({ type: "answer", sdp: message.sdp });
                } else if (message.type === "error") {
                    throw new Error(signalErrors[message.code] || "信令交换失败，可改用手动配对。");
                }
            } catch (error) {
                if (this.peer === peer) this.close(error.message, "error");
            }
        });
    }

    async createOfferCode() {
        const peer = this.start("connecting", "正在生成邀请代码…");
        try {
            this.bind(peer.createDataChannel("device-link-v1"), peer);
            const description = await this.localDescription(peer, "offer");
            this.update("waiting", "邀请已生成。把它交给另一台设备。");
            return encodePair(description);
        } catch (error) {
            if (this.peer === peer) this.close(error.message, "error");
            throw error;
        }
    }

    async answerOfferCode(value) {
        const offer = decodePair(value, "offer");
        const peer = this.start("connecting", "正在生成应答代码…");
        try {
            await peer.setRemoteDescription(offer);
            const description = await this.localDescription(peer, "answer");
            this.update("waiting", "应答已生成。粘贴回发起连接的设备。");
            return encodePair(description);
        } catch (error) {
            if (this.peer === peer) this.close(error.message, "error");
            throw error;
        }
    }

    async applyAnswerCode(value) {
        const answer = decodePair(value, "answer");
        const peer = this.peer;
        if (peer?.signalingState !== "have-local-offer") throw new Error("请先在本设备生成邀请。");
        this.beginNegotiation();
        try { await peer.setRemoteDescription(answer); }
        catch (error) {
            if (this.peer === peer) this.close("应答与当前邀请不匹配，请重新生成。", "error");
            throw error;
        }
    }

    send(payload) {
        if (this.channel?.readyState !== "open") throw new Error("请先连接另一台设备。");
        const data = JSON.stringify(payload);
        if (new TextEncoder().encode(data).length > MAX_DATA) throw new Error("消息超出大小限制。");
        if (this.channel.bufferedAmount > 512 * 1024) throw new Error("发送队列繁忙，请稍后重试。");
        this.channel.send(data);
    }

    sendMessage(text) {
        if (typeof text !== "string" || !text.trim() || text.length > 4000) throw new Error("消息应为 1–4000 个字符。");
        this.send({ type: "message", text });
    }

    sendState(key, value) {
        if (typeof key !== "string" || !key || key.length > 80) throw new Error("状态键应为 1–80 个字符。");
        this.send({ type: "state", key, value });
    }

    offerFile(file) {
        if (this.channel?.readyState !== "open") throw new Error("请先连接另一台设备。");
        this.files.offer(file);
    }

    acceptFile(id, accepted = true) {
        this.files?.accept(id, accepted);
    }
}
