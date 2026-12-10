# Device Link

网站入口为 `/tools/device-link/`。支持两台设备之间互发文字、文件和 JSON 状态。单个文件最多 64 MiB，接收方确认后才传输。网页内的传输记录会随页面关闭而清除。

房间配对使用 PersonalWebServices 的 `/api/v1/device-link/signal` WebSocket。手动配对通过粘贴邀请和应答代码交换相同的 SDP。网页默认只启用浏览器可用的本机 ICE 候选项，适合能互相访问的网络。SDK 接受显式配置的 `iceServers`。

## 供站内工具接入

从 `/js/device-link/session.mjs` 导入 `DeviceLink`，传入信令地址。调用 `createRoom()` 后通过 `room` 事件的 `detail.code` 取得房间码。另一台设备调用 `joinRoom(code)`。

```js
import { DeviceLink } from "/js/device-link/session.mjs";

const link = new DeviceLink({
    signalUrl: "wss://api.quanpu.wang/api/v1/device-link/signal"
});

link.addEventListener("state", ({ detail: { key, value } }) => {
    // Apply only application-specific keys and validated values.
    if (key === "shader.intensity" && typeof value === "number" && value >= 0 && value <= 1) {
        console.log(value);
    }
});

// Call after the "status" event reports "connected".
link.sendState("shader.intensity", 0.5);
```

文字用 `sendMessage(text)` 和 `message` 事件。文件用 `offerFile(file)` 发起，收到 `file-offer` 后调用 `acceptFile(id, accepted)`。用 `file-progress` 和 `file-end` 展示进度及结果。手动配对可依次调用 `createOfferCode()`、`answerOfferCode(offer)` 和 `applyAnswerCode(answer)`。调用 `close()` 结束会话。
