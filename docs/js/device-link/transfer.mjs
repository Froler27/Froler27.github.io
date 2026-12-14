export const FILE_LIMIT = 64 * 1024 * 1024;
const CHUNK = 16 * 1024;
const BUFFER_LIMIT = 256 * 1024;
const OFFER_TIMEOUT = 60_000;

function waitForBuffer(channel, signal) {
    if (signal.aborted || channel.readyState !== "open") return Promise.reject(new Error("连接已关闭。"));
    if (channel.bufferedAmount <= BUFFER_LIMIT) return Promise.resolve();
    return new Promise((resolve, reject) => {
        function finish(error) {
            clearTimeout(timer);
            channel.removeEventListener("bufferedamountlow", onLow);
            signal.removeEventListener("abort", onAbort);
            if (error) reject(error);
            else resolve();
        }
        const onLow = () => finish();
        const onAbort = () => finish(new Error("连接已关闭。"));
        const timer = setTimeout(() => finish(new Error("发送缓冲等待超时。")), 30_000);
        channel.addEventListener("bufferedamountlow", onLow, { once: true });
        signal.addEventListener("abort", onAbort, { once: true });
        if (channel.bufferedAmount <= BUFFER_LIMIT) finish();
    });
}

export class FileTransfers {
    constructor(channel, signal, emit) {
        this.channel = channel;
        this.signal = signal;
        this.emit = emit;
        this.outgoing = null;
        this.incoming = null;
        channel.bufferedAmountLowThreshold = BUFFER_LIMIT / 2;
        signal.addEventListener("abort", () => this.reset(), { once: true });
    }

    send(payload) {
        this.channel.send(JSON.stringify(payload));
    }

    notify(type, item, direction, extra = {}) {
        this.emit(type, { id: item.id, name: item.name, size: item.size, direction, ...extra });
    }

    offer(file) {
        if (this.outgoing) throw new Error("请先完成正在发送的文件。");
        if (file.size > FILE_LIMIT) throw new Error("单个文件最多 64 MiB。");
        const item = { id: crypto.randomUUID(), name: file.name.slice(0, 180), size: file.size, file, status: "offered" };
        this.send({ type: "file-offer", id: item.id, name: item.name, size: item.size });
        this.outgoing = item;
        this.arm(item, "send");
        this.notify("file-offer", item, "send");
    }

    accept(id, accepted) {
        const item = this.incoming;
        if (!item || item.id !== id || item.status !== "offered") return;
        this.send({ type: "file-reply", id, accepted });
        clearTimeout(item.timer);
        if (!accepted) {
            this.finish(item, "receive", "rejected");
            return;
        }
        item.status = "receiving";
        item.parts = [];
        item.bytes = 0;
        this.arm(item, "receive");
        this.notify("file-progress", item, "receive", { bytes: 0 });
    }

    arm(item, direction) {
        clearTimeout(item.timer);
        item.timer = setTimeout(() => {
            this.cancel(item, direction, "传输等待超时。");
        }, OFFER_TIMEOUT);
    }

    finish(item, direction, status, extra = {}) {
        clearTimeout(item.timer);
        if (direction === "send" && this.outgoing === item) this.outgoing = null;
        if (direction === "receive" && this.incoming === item) this.incoming = null;
        this.notify("file-end", item, direction, { status, ...extra });
    }

    cancel(item, direction, message) {
        if (this.channel.readyState === "open") {
            try { this.send({ type: "file-cancel", id: item.id }); } catch {}
        }
        this.finish(item, direction, "error", { message });
    }

    async transmit(item) {
        clearTimeout(item.timer);
        item.status = "sending";
        try {
            for (let offset = 0; offset < item.size; offset += CHUNK) {
                const chunk = await item.file.slice(offset, offset + CHUNK).arrayBuffer();
                await waitForBuffer(this.channel, this.signal);
                if (this.outgoing !== item) return;
                this.channel.send(chunk);
                const bytes = offset + chunk.byteLength;
                if (bytes === item.size || bytes % (256 * 1024) === 0) this.notify("file-progress", item, "send", { bytes });
            }
            if (this.outgoing !== item) return;
            this.send({ type: "file-end", id: item.id });
            item.status = "confirming";
            this.arm(item, "send");
        } catch (error) {
            if (this.outgoing === item) this.cancel(item, "send", error.message);
        }
    }

    receive(data) {
        const item = this.incoming;
        if (!item || item.status !== "receiving") return;
        if (data.byteLength > CHUNK || data.byteLength === 0 || item.bytes + data.byteLength > item.size) {
            this.cancel(item, "receive", "收到无效的文件分块。");
            return;
        }
        item.parts.push(data);
        item.bytes += data.byteLength;
        if (item.bytes === item.size || item.bytes % (256 * 1024) === 0) {
            this.arm(item, "receive");
            this.notify("file-progress", item, "receive", { bytes: item.bytes });
        }
    }

    handle(message) {
        const { type, id } = message;
        if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return;
        if (type === "file-offer") {
            if (this.incoming || typeof message.name !== "string" || !message.name || message.name.length > 180
                || !Number.isSafeInteger(message.size) || message.size < 0 || message.size > FILE_LIMIT) {
                this.send({ type: "file-reply", id, accepted: false });
                return;
            }
            this.incoming = { id, name: message.name, size: message.size, status: "offered" };
            this.arm(this.incoming, "receive");
            this.notify("file-offer", this.incoming, "receive");
        } else if (type === "file-reply" && this.outgoing?.id === id && this.outgoing.status === "offered") {
            if (message.accepted === true) void this.transmit(this.outgoing);
            else this.finish(this.outgoing, "send", "rejected");
        } else if (type === "file-end" && this.incoming?.id === id && this.incoming.status === "receiving") {
            const item = this.incoming;
            if (item.bytes !== item.size) {
                this.cancel(item, "receive", "文件长度与发送方声明不一致。");
                return;
            }
            const blob = new Blob(item.parts, { type: "application/octet-stream" });
            this.finish(item, "receive", "done", { blob });
            this.send({ type: "file-result", id });
        } else if (type === "file-result" && this.outgoing?.id === id && this.outgoing.status === "confirming") {
            this.finish(this.outgoing, "send", "done");
        } else if (type === "file-cancel") {
            if (this.outgoing?.id === id) this.finish(this.outgoing, "send", "error", { message: "对方结束了传输。" });
            if (this.incoming?.id === id) this.finish(this.incoming, "receive", "error", { message: "对方结束了传输。" });
        }
    }

    reset() {
        if (this.outgoing) this.finish(this.outgoing, "send", "error", { message: "连接已关闭。" });
        if (this.incoming) this.finish(this.incoming, "receive", "error", { message: "连接已关闭。" });
    }
}
