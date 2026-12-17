#!/usr/bin/env node
/**
 * 检查模型雷达中的国内/国际 API 官网与官方价格页是否可达。
 * 读取 data/models.json；跟随重定向；401/403/429 视为需要登录或风控，不算断链。
 *
 * 用法：
 *   node scripts/models/check-official-links.mjs
 *   node scripts/models/check-official-links.mjs --json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DATA = path.join(ROOT, "data", "models.json");
const JSON_ONLY = process.argv.includes("--json");
const TIMEOUT_MS = 12000;

async function probe(url) {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36",
        },
      });
      return { status: res.status, finalUrl: res.url && res.url !== url ? res.url : undefined };
    } catch (error) {
      lastError = error.cause?.code || error.name || error.message || "fetch failed";
    }
  }
  return { status: "ERR", error: String(lastError).slice(0, 80) };
}

function collect(data) {
  const urls = new Map();
  const add = (url, owner) => {
    if (!url) return;
    if (!urls.has(url)) urls.set(url, new Set());
    urls.get(url).add(owner);
  };
  for (const model of data.models) {
    for (const [key, url] of Object.entries(model.links || {})) {
      add(url, `${model.labLabel}/${key === "domestic" ? "国内" : "国际"}`);
    }
    add(model.priceCnyUrl, `${model.labLabel}/价格`);
  }
  return urls;
}

async function main() {
  if (!fs.existsSync(DATA)) {
    console.error(`找不到 ${DATA}`);
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(DATA, "utf8"));
  const urls = collect(data);
  const rows = [];
  for (const [url, owners] of urls) {
    const result = await probe(url);
    rows.push({ url, owners: [...owners].slice(0, 4), ...result });
  }

  const broken = rows.filter((row) => row.status === 404 || row.status === 410 || (typeof row.status === "number" && row.status >= 500));
  const unreachable = rows.filter((row) => row.status === "ERR");
  const guarded = rows.filter((row) => [401, 403, 429].includes(row.status));
  const redirected = rows.filter((row) => row.finalUrl);

  if (JSON_ONLY) {
    console.log(JSON.stringify({ checkedAt: new Date().toISOString(), total: rows.length, broken, unreachable, guarded, redirected, rows }, null, 2));
    process.exit(broken.length ? 1 : 0);
  }

  console.log(`官方链接检查：${rows.length} 个 URL（${data.as_of} 数据）`);
  if (redirected.length) {
    console.log(`\n正常跳转（${redirected.length} 个）：`);
    for (const row of redirected) console.log(`  - ${row.url} → ${row.finalUrl}（${row.status}）`);
  }
  if (guarded.length) {
    console.log(`\n需要登录/风控（${guarded.length} 个，不算断链）：`);
    for (const row of guarded) console.log(`  - ${row.url}（${row.status}，${row.owners.join("、")}）`);
  }
  if (unreachable.length) {
    console.log(`\n本次网络无法验证（${unreachable.length} 个，可能是地区网络限制）：`);
    for (const row of unreachable) console.log(`  - ${row.url}（${row.error || "timeout"}，${row.owners.join("、")}）`);
  }
  if (broken.length) {
    console.log(`\n明确断链（${broken.length} 个）：`);
    for (const row of broken) console.log(`  - ${row.url}（${row.status}，${row.owners.join("、")}）`);
  } else {
    console.log("\n未发现 404 / 5xx。");
  }
  process.exit(broken.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
