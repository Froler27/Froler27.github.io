#!/usr/bin/env node
/**
 * 模型雷达数据质量检查。
 * 硬错误（重复 ID、缺字段、非法日期、价格覆盖未命中、系列没有最新标记）非零退出；
 * 警告（可疑发布日期、官方价覆盖情况）只报告。
 *
 * 用法：
 *   node scripts/models/check-data-quality.mjs
 *   node scripts/models/check-data-quality.mjs --json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DATA = path.join(ROOT, "data", "models.json");
const CNY = path.join(ROOT, "data", "models-cny.json");
const JSON_ONLY = process.argv.includes("--json");

function cleanKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9.]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !/^(max|high|xhigh|medium|low|reasoning|non|default|fallback|adaptive|effort|preview|exp|experimental|latest|batch|free|thinking|instruct|chat)$/.test(t))
    .sort()
    .join("");
}

function main() {
  const data = JSON.parse(fs.readFileSync(DATA, "utf8"));
  const cnyOverrides = JSON.parse(fs.readFileSync(CNY, "utf8"));
  const errors = [];
  const warnings = [];
  const today = new Date().toISOString().slice(0, 10);
  const ids = new Set();
  const names = new Set();
  const labKeys = new Set();

  if (!Array.isArray(data.models) || data.models.length < 150) {
    errors.push(`models 数量异常：${data.models?.length ?? 0}`);
  }
  if (!data.as_of || data.as_of > today || data.as_of < "2026-01-01") {
    warnings.push(`as_of 日期可疑：${data.as_of}`);
  }

  for (const model of data.models) {
    if (!model.id) errors.push(`缺少 id：${model.name}`);
    else if (ids.has(model.id)) errors.push(`重复 id：${model.id}`);
    else ids.add(model.id);

    const nameKey = `${model.lab}|${cleanKey(model.name)}`;
    if (names.has(nameKey)) errors.push(`重复厂商+型号：${model.lab} / ${model.name}`);
    else names.add(nameKey);

    if (!model.lab || !model.labLabel) errors.push(`缺少厂商：${model.name}`);
    if (!model.seriesId || !model.series) errors.push(`缺少系列：${model.name}`);
    if (!model.links?.domestic || !model.links?.international) errors.push(`缺少 API 官网链接：${model.name}`);
    if (!model.introZh) errors.push(`缺少中文简介：${model.name}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(model.release || "")) {
      errors.push(`发布日期格式非法：${model.name} = ${model.release}`);
    } else {
      if (model.release > today) errors.push(`发布日期晚于今天：${model.name} = ${model.release}`);
      if (model.release < "2023-01-01") errors.push(`发布日期过早：${model.name} = ${model.release}`);
      if (model.releasePrecision === "month" && !model.release.endsWith("-01")) {
        warnings.push(`月份精度但日期不是 1 号：${model.name} = ${model.release}`);
      }
    }

    // 旧型号名称里带年份/年月码，但发布日期却是新的一年，通常是拿“上架时间”当了发布日期
    const yearMatch = model.name.match(/\b(20(?:2[0-5]))\b/);
    if (yearMatch && model.release && model.release.slice(0, 4) > yearMatch[1]) {
      warnings.push(`名称年份 ${yearMatch[1]} 但发布年份 ${model.release.slice(0, 4)}，请核对：${model.name}`);
    }
    const codeMatch = model.name.match(/\b(2[45])(0[1-9]|1[0-2])\b/);
    if (codeMatch && model.release) {
      const expected = `20${codeMatch[1]}-${codeMatch[2]}`;
      if (!model.release.startsWith(expected)) {
        warnings.push(`名称版本号 ${codeMatch[1]}${codeMatch[2]} 暗示 ${expected}，实际 ${model.release}，请核对：${model.name}`);
      }
    }

    if (model.cnySource === "official") {
      if (model.cny?.input == null || model.cny?.output == null) {
        errors.push(`标记官方价但缺少输入/输出价：${model.name}`);
      } else if (Number(model.cny.input) < 0 || Number(model.cny.output) < 0) {
        errors.push(`官方价为负数：${model.name}`);
      }
      if (!model.priceCnyUrl) warnings.push(`官方价缺少价格来源链接：${model.name}`);
    } else if (model.cnySource !== "converted") {
      errors.push(`未知 cnySource：${model.name} = ${model.cnySource}`);
    }
    labKeys.add(model.lab);
  }

  // 每个系列至少有一条 seriesLatest
  const seriesIds = new Set(data.models.map((m) => m.seriesId));
  for (const id of seriesIds) {
    if (!data.models.some((m) => m.seriesId === id && m.seriesLatest)) {
      errors.push(`系列没有最新标记：${id}`);
    }
  }

  // 官方价覆盖是否命中
  const byLabName = new Map(data.models.map((m) => [`${m.lab}|${cleanKey(m.name)}`, m]));
  for (const row of cnyOverrides) {
    const hit = byLabName.get(`${row.lab}|${cleanKey(row.name)}`);
    if (!hit) errors.push(`models-cny.json 未命中模型：${row.lab} / ${row.name}`);
    else if (hit.cnySource !== "official") errors.push(`官方价覆盖未生效：${row.name}`);
    else if (Number(hit.cny.input) !== Number(row.input) || Number(hit.cny.output) !== Number(row.output)) {
      errors.push(`官方价覆盖数值不一致：${row.name}`);
    }
  }

  const active = data.models.filter((m) => !m.retired);
  const domestic = active.filter((m) => m.country === "CN");
  const official = active.filter((m) => m.cnySource === "official");
  const report = {
    checkedAt: new Date().toISOString(),
    asOf: data.as_of,
    models: data.models.length,
    active: active.length,
    labs: labKeys.size,
    series: seriesIds.size,
    officialActive: official.length,
    domesticActive: domestic.length,
    cnyOverrides: cnyOverrides.length,
    errors,
    warnings,
  };

  if (JSON_ONLY) {
    console.log(JSON.stringify(report, null, 2));
    process.exit(errors.length ? 1 : 0);
  }

  console.log("模型雷达数据质量检查");
  console.log(`数据日期：${report.asOf}`);
  console.log(
    `模型：${report.models}（在售 ${report.active}）· 厂商 ${report.labs} · 系列 ${report.series} · 官方人民币价 ${report.officialActive}/${report.domesticActive} 国内在售 · 覆盖规则 ${report.cnyOverrides} 条`
  );
  if (warnings.length) {
    console.log(`\n警告（${warnings.length} 条，需人工核对）：`);
    for (const warning of warnings) console.log(`  - ${warning}`);
  }
  if (errors.length) {
    console.log(`\n错误（${errors.length} 条）：`);
    for (const error of errors) console.log(`  - ${error}`);
  } else {
    console.log("\n未发现数据错误。");
  }
  process.exit(errors.length ? 1 : 0);
}

main();
