(() => {
  const siteOrigin = "https://quanpu.wang";
  const endpoint = "https://api.quanpu.wang/api/v1/analytics/collect";
  const optOutKey = "analytics_opt_out";
  const visitorKey = "analytics_visitor_id";

  if (location.origin !== siteOrigin || window.top !== window.self) return;

  const panel = document.querySelector("[data-analytics-settings]");
  const privacySignal = Boolean(
    navigator.globalPrivacyControl || navigator.doNotTrack === "1" || window.doNotTrack === "1"
  );

  if (panel) {
    const status = panel.querySelector("[data-analytics-status]");
    const enable = panel.querySelector("[data-analytics-enable]");
    const disable = panel.querySelector("[data-analytics-disable]");
    function render() {
      try {
        const optedOut = localStorage.getItem(optOutKey) === "1";
        const active = !optedOut && !privacySignal;
        status.textContent = privacySignal
          ? "浏览器已启用隐私保护，不会发送统计。"
          : active ? "访问统计已开启。" : "访问统计已关闭。";
        enable.hidden = false;
        disable.hidden = false;
        enable.disabled = active || privacySignal;
        disable.disabled = optedOut;
      } catch {
        status.textContent = "浏览器不允许保存设置，不会发送统计。";
        enable.hidden = disable.hidden = true;
      }
    }
    function change(allow) {
      try {
        if (allow) {
          if (privacySignal) return;
          localStorage.removeItem(optOutKey);
        } else {
          localStorage.setItem(optOutKey, "1");
          localStorage.removeItem(visitorKey);
        }
        render();
      } catch {
        status.textContent = "无法修改访问统计设置。";
      }
    }
    enable.addEventListener("click", () => change(true));
    disable.addEventListener("click", () => change(false));
    window.addEventListener("storage", event => {
      if (!event.key || event.key === optOutKey) render();
    });
    render();
    return; // The privacy screen never sends a page-view event itself.
  }

  if (privacySignal) return;
  try {
    if (localStorage.getItem(optOutKey) === "1") return;
    let visitor = localStorage.getItem(visitorKey);
    if (!visitor) {
      visitor = crypto.randomUUID();
      localStorage.setItem(visitorKey, visitor);
    }
    let referrerHost = "";
    try {
      const referrer = new URL(document.referrer);
      if (["https:", "http:"].includes(referrer.protocol) && referrer.origin !== siteOrigin) {
        referrerHost = referrer.hostname;
      }
    } catch {}

    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      keepalive: true,
      body: JSON.stringify({
        event_id: crypto.randomUUID(),
        visitor_id: visitor,
        path: location.pathname,
        referrer_host: referrerHost
      })
    }).catch(() => {});
  } catch {} // A denied storage API must not disrupt the page or trigger tracking.
})();
