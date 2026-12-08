/*
 * Build the site into a separate directory; pass that directory to this test.
 * Requires Playwright and Chromium. Set CHROMIUM_PATH to use a system Chromium.
 * Routes are fulfilled from the local build; no production requests are sent.
 */
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(process.argv[2] || "public");
const origin = "https://quanpu.wang";
const endpoint = "https://api.quanpu.wang/api/v1/analytics/collect";

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  async function session(init, initArgs) {
    const context = await browser.newContext({ serviceWorkers: "block" });
    const reports = [];
    if (init) await context.addInitScript(init, initArgs);
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.href === endpoint) {
        const req = route.request();
        reports.push({ body: req.postDataJSON(), headers: await req.allHeaders() });
        return route.abort("failed"); // The app must work even when analytics is down.
      }
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/__analytics-frame/") {
        return route.fulfill({ contentType: "text/html", body: '<iframe src="/"></iframe>' });
      }
      const file = path.resolve(root, "." + decodeURIComponent(url.pathname) +
        (url.pathname.endsWith("/") ? "index.html" : ""));
      if (!file.startsWith(root + path.sep)) return route.abort();
      const contentType = { ".html": "text/html; charset=utf-8", ".js": "text/javascript",
        ".css": "text/css", ".json": "application/json" }[path.extname(file)];
      try {
        await route.fulfill({ contentType, body: await readFile(file) });
      } catch {
        await route.fulfill({ status: 404, body: "" });
      }
    });
    return { page: await context.newPage(), reports };
  }
  async function count(page, reports, expected) {
    await page.waitForTimeout(250);
    assert.equal(reports.length, expected, "analytics request count");
  }
  const id = () => localStorage.getItem("analytics_visitor_id");
  try {
    const { page, reports } = await session(() => {
      Object.defineProperty(document, "referrer", {
        value: "https://outside.example/private?q=private#private"
      });
    });
    await page.goto(origin + "/posts/?q=secret#secret");
    await count(page, reports, 1);
    assert.notEqual(await page.evaluate(id), null);
    const first = reports[0];
    assert.deepEqual(Object.keys(first.body).sort(), [
      "event_id", "path", "referrer_host", "visitor_id"
    ]);
    assert.equal(first.body.path, "/posts/");
    assert.equal(first.body.referrer_host, "outside.example");
    assert.equal(first.headers.referer, undefined);
    assert.equal(first.headers.cookie, undefined);
    assert.equal(await page.locator("main").count(), 1);
    await page.reload();
    await count(page, reports, 2);
    assert.equal(reports[1].body.visitor_id, first.body.visitor_id);
    assert.notEqual(reports[1].body.event_id, first.body.event_id);
    assert.equal(await page.getByRole("link", { name: "隐私与访问统计" }).count(), 1);
    await page.goto(origin + "/__analytics-frame/");
    await count(page, reports, 2);
    await page.goto(origin + "/privacy/");
    assert.equal(await page.getByRole("status").textContent(), "访问统计已开启。");
    await count(page, reports, 2);
    await page.getByRole("button", { name: "关闭访问统计" }).click();
    assert.equal(await page.getByRole("status").textContent(), "访问统计已关闭。");
    assert.equal(await page.evaluate(id), null);
    await page.goto(origin + "/posts/");
    await count(page, reports, 2);
    await page.goto(origin + "/privacy/");
    await page.getByRole("button", { name: "开启访问统计" }).click();
    await count(page, reports, 2);
    await page.goto(origin + "/posts/");
    await count(page, reports, 3);
    assert.notEqual(reports[2].body.visitor_id, first.body.visitor_id);
    console.log("PASS: default on, minimal payload, failure isolation, repeat visit, iframe exclusion, opt-out and re-enable");

    for (const signal of ["globalPrivacyControl", "doNotTrack"]) {
      const s = await session(({ key, value }) => {
        Object.defineProperty(navigator, key, { value });
      }, { key: signal, value: signal === "doNotTrack" ? "1" : true });
      await s.page.goto(origin + "/");
      await count(s.page, s.reports, 0);
      assert.equal(await s.page.evaluate(id), null);
      await s.page.goto(origin + "/privacy/");
      assert.equal(await s.page.getByRole("button", { name: "开启访问统计" }).isDisabled(), true);
      console.log("PASS: " + signal + " takes priority over the default");
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
