#!/usr/bin/env node
/**
 * 对比当前 data/models.json 与 git HEAD 版本，报告模型价格变动。
 * 定时任务在 build-models.mjs 之后运行本脚本，用来确认本次刷新到底改了哪些价格。
 *
 * 用法：
 *   node scripts/models/check-price-changes.mjs
 *   node scripts/models/check-price-changes.mjs --json
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dataArgIndex = process.argv.indexOf("--data");
const DATA = dataArgIndex >= 0 && process.argv[dataArgIndex + 1]
  ? path.resolve(ROOT, process.argv[dataArgIndex + 1])
  : path.join(ROOT, "data", "models.json");
const JSON_ONLY = process.argv.includes("--json");

const PRICE_FIELDS = [
  ["input", "输入"],
  ["output", "输出"],
  ["cached", "缓存"],
  ["blended", "混合价"],
];

function readHeadModels() {
  try {
    const raw = execFileSync("git", ["show", "HEAD:data/models.json"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function keyOf(model) {
  return model.id || `${model.lab}|${model.name}`;
}

function fmtNumber(value, digits = 2) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  const n = Number(value);
  if (n === 0) return "0";
  return n.toFixed(n < 0.01 ? 3 : n < 100 ? digits : 1);
}

function fmtCny(value) {
  return value == null ? "—" : `¥${fmtNumber(value)}`;
}

function fmtUsd(value) {
  return value == null ? "—" : `$${fmtNumber(value)}`;
}

function changed(oldValue, newValue) {
  if (oldValue == null && newValue == null) return false;
  if (oldValue == null || newValue == null) return true;
  return Math.abs(Number(oldValue) - Number(newValue)) > 1e-6;
}

function pushChanges(target, model, oldModel, kind) {
  const oldCny = oldModel.cny || {};
  const newCny = model.cny || {};
  for (const [field, label] of PRICE_FIELDS) {
    const before = kind === "usd" ? oldModel[field] : oldCny[field];
    const after = kind === "usd" ? model[field] : newCny[field];
    if (!changed(before, after)) continue;
    target.push({
      model: model.name,
      lab: model.labLabel,
      field: label,
      before,
      after,
      kind,
      officialBefore: oldModel.cnySource === "official",
      officialAfter: model.cnySource === "official",
      source: model.cnySourceLabel || null,
      url: model.priceCnyUrl || null,
    });
  }
}

function main() {
  if (!fs.existsSync(DATA)) {
    console.error(`找不到 ${DATA}`);
    process.exit(1);
  }
  const current = JSON.parse(fs.readFileSync(DATA, "utf8"));
  const previous = readHeadModels();

  if (!previous) {
    console.log("没有可对比的 HEAD 数据（首次生成），跳过价格变动检查。");
    return;
  }

  const oldMap = new Map(previous.models.map((model) => [keyOf(model), model]));
  const newMap = new Map(current.models.map((model) => [keyOf(model), model]));

  const officialChanges = [];
  const cnyChanges = [];
  const usdChanges = [];
  const added = [];
  const removed = [];

  for (const [id, model] of newMap) {
    const oldModel = oldMap.get(id);
    if (!oldModel) {
      if (!model.retired) added.push(model);
      continue;
    }
    const wasOfficial = oldModel.cnySource === "official";
    const isOfficial = model.cnySource === "official";
    const officialNow = wasOfficial || isOfficial;
    pushChanges(officialNow ? officialChanges : cnyChanges, model, oldModel, "cny");
    pushChanges(usdChanges, model, oldModel, "usd");
  }

  for (const [id, model] of oldMap) {
    if (!newMap.has(id) && !model.retired) removed.push(model);
  }

  const report = {
    previousAsOf: previous.as_of || null,
    currentAsOf: current.as_of || null,
    fxBefore: previous.fx?.usd_cny ?? null,
    fxAfter: current.fx?.usd_cny ?? null,
    officialCount: current.models.filter((model) => model.cnySource === "official").length,
    officialChanges,
    cnyChanges,
    usdChanges,
    added: added.map((model) => ({ name: model.name, lab: model.labLabel, release: model.release })),
    removed: removed.map((model) => ({ name: model.name, lab: model.labLabel })),
  };

  if (JSON_ONLY) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const sections = [];
  sections.push(`模型雷达价格变动检查`);
  sections.push(`旧数据：${report.previousAsOf || "—"} → 新数据：${report.currentAsOf || "—"}`);
  sections.push(`官方人民币价型号：${report.officialCount} 个`);
  if (changed(report.fxBefore, report.fxAfter)) {
    sections.push(`汇率：1 USD = ¥${fmtNumber(report.fxBefore, 4)} → ¥${fmtNumber(report.fxAfter, 4)}`);
  }

  const render = (rows) =>
    rows
      .slice(0, 30)
      .map((row) => {
        const oldText = row.kind === "usd" ? fmtUsd(row.before) : fmtCny(row.before);
        const newText = row.kind === "usd" ? fmtUsd(row.after) : fmtCny(row.after);
        const flag = row.kind === "cny" && row.officialAfter ? " [官方价]" : "";
        return `  - ${row.model}${flag} ${row.field}：${oldText} → ${newText}`;
      })
      .concat(rows.length > 30 ? [`  … 另有 ${rows.length - 30} 条`] : []);

  if (officialChanges.length) {
    sections.push(`\n官方人民币价变动（${officialChanges.length} 条）：`);
    sections.push(...render(officialChanges));
  }
  if (cnyChanges.length) {
    sections.push(`\n其他人民币价变动（${cnyChanges.length} 条，含换算价）：`);
    sections.push(...render(cnyChanges));
  }
  if (usdChanges.length) {
    sections.push(`\n海外美元价变动（${usdChanges.length} 条）：`);
    sections.push(...render(usdChanges));
  }
  if (added.length) {
    sections.push(`\n新增型号（${added.length} 个）：`);
    sections.push(...added.slice(0, 20).map((model) => `  - ${model.name}（${model.lab}，${model.release || "日期未知"}）`));
  }
  if (removed.length) {
    sections.push(`\n移除型号（${removed.length} 个）：`);
    sections.push(...removed.slice(0, 20).map((model) => `  - ${model.name}（${model.lab}）`));
  }
  if (!officialChanges.length && !cnyChanges.length && !usdChanges.length && !added.length && !removed.length) {
    sections.push("\n未检测到价格、型号或汇率变动。");
  }

  console.log(sections.join("\n"));
}

main();
