#!/usr/bin/env node
/* 生成 data/models.json
   数据来源：
   - llm-frontier（Artificial Analysis 智能指数 / 单任务成本 / 能力分）
   - aiapiindex（官方价格、上下文、Arena Elo、GPQA、SWE-bench、速度）
   - OpenRouter（在售型号、上下文、modalities、价格）
   - 手工补充：字节豆包、讯飞星火、阶跃 Step 等不在上述目录中的型号
   用法：node scripts/models/build-models.mjs
*/

import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const CACHE = path.join(ROOT, ".preview", "model-data");
const OUT = path.join(ROOT, "data", "models.json");
const EXTRA = path.join(ROOT, "data", "models-extra.json");
const CNY = path.join(ROOT, "data", "models-cny.json");
const UA = "Mozilla/5.0 (compatible; quanpu-models/1.0)";

const LABS = {
  openai: { label: "OpenAI", product: "ChatGPT", country: "US", featured: true },
  anthropic: { label: "Anthropic", product: "Claude", country: "US", featured: true },
  google: { label: "Google", product: "Gemini", country: "US", featured: true },
  meta: { label: "Meta", product: "Llama", country: "US", featured: false },
  xai: { label: "xAI", product: "Grok", country: "US", featured: false },
  mistral: { label: "Mistral", product: "Mistral", country: "FR", featured: false },
  deepseek: { label: "DeepSeek", product: "DeepSeek", country: "CN", featured: true },
  qwen: { label: "阿里云", product: "Qwen", country: "CN", featured: true },
  moonshot: { label: "月之暗面", product: "Kimi", country: "CN", featured: true },
  zhipu: { label: "智谱", product: "GLM", country: "CN", featured: true },
  minimax: { label: "MiniMax", product: "MiniMax", country: "CN", featured: true },
  bytedance: { label: "字节跳动", product: "豆包 / Seed", country: "CN", featured: true },
  tencent: { label: "腾讯", product: "混元", country: "CN", featured: false },
  baidu: { label: "百度", product: "文心", country: "CN", featured: false },
  iflytek: { label: "科大讯飞", product: "星火", country: "CN", featured: false },
  stepfun: { label: "阶跃星辰", product: "Step", country: "CN", featured: false },
  xiaomi: { label: "小米", product: "MiMo", country: "CN", featured: false },
};

const LAB_INFO = {
  openai: {
    summary: "OpenAI 的 GPT 系列通用大模型，覆盖推理、编程、多模态和工具调用；ChatGPT 与 API 都基于这一产品线。",
    links: { domestic: "https://platform.openai.com/", international: "https://developers.openai.com/api/docs/models" },
  },
  anthropic: {
    summary: "Anthropic 的 Claude 系列，面向长上下文、编程、复杂推理和持续 Agent 工作流；Claude Fable 是其中独立的一条产品线。",
    links: { domestic: "https://platform.claude.com/", international: "https://docs.anthropic.com/" },
  },
  google: {
    summary: "Google 的 Gemini 系列原生多模态模型，覆盖文本、图像、音频和视频理解；Gemma 是面向开源的轻量系列。",
    links: { domestic: "https://aistudio.google.com/", international: "https://ai.google.dev/" },
  },
  meta: {
    summary: "Meta 的 Llama 系列开源权重模型，适合自部署、研究和二次微调。",
    links: { domestic: "https://www.llama.com/", international: "https://ai.meta.com/llama/" },
  },
  xai: {
    summary: "xAI 的 Grok 系列，强调实时信息、推理和工具调用。",
    links: { domestic: "https://console.x.ai/", international: "https://docs.grok.com/" },
  },
  mistral: {
    summary: "法国 Mistral 的系列模型，覆盖轻量、旗舰、代码和开源权重。",
    links: { domestic: "https://console.mistral.ai/", international: "https://docs.mistral.ai/" },
  },
  deepseek: {
    summary: "DeepSeek 的开源权重模型系列，以推理、代码能力和高性价比著称。",
    links: { domestic: "https://platform.deepseek.com/", international: "https://api-docs.deepseek.com/" },
  },
  qwen: {
    summary: "千问 Qwen 系列，覆盖文本、多模态、代码和多种参数规模，开源与 API 并行。",
    links: { domestic: "https://platform.qianwenai.com/", international: "https://qwen.ai/" },
  },
  moonshot: {
    summary: "月之暗面 Kimi 系列，长上下文、推理和 Agent 能力见长。",
    links: { domestic: "https://platform.kimi.com/", international: "https://platform.kimi.ai/" },
  },
  zhipu: {
    summary: "智谱 GLM 系列，覆盖通用对话、代码、多模态和开源权重。",
    links: { domestic: "https://open.bigmodel.cn/", international: "https://docs.z.ai/" },
  },
  minimax: {
    summary: "MiniMax 系列，强调 Agent、长上下文和成本效率。",
    links: { domestic: "https://platform.minimax.cn/", international: "https://platform.minimax.io/" },
  },
  bytedance: {
    summary: "字节跳动豆包 / Seed 系列，覆盖通用对话、多模态、Agent 和编程场景。",
    links: { domestic: "https://console.volcengine.com/ark", international: "https://www.byteplus.com/en/product/modelark" },
  },
  tencent: {
    summary: "腾讯混元系列，面向中文对话、多模态和企业场景。",
    links: { domestic: "https://console.cloud.tencent.com/hunyuan", international: "https://www.tencentcloud.com/" },
  },
  baidu: {
    summary: "百度文心 ERNIE 系列，面向中文知识、搜索和产业应用。",
    links: { domestic: "https://console.bce.baidu.com/qianfan/", international: "https://cloud.baidu.com/product/qianfan.html" },
  },
  iflytek: {
    summary: "科大讯飞星火系列，覆盖中文对话、办公和教育场景。",
    links: { domestic: "https://console.xfyun.cn/", international: "https://www.xfyun.cn/" },
  },
  stepfun: {
    summary: "阶跃星辰 Step 系列，聚焦多模态和 Agent 方向。",
    links: { domestic: "https://platform.stepfun.com/", international: "https://platform.stepfun.com/" },
  },
  xiaomi: {
    summary: "小米 MiMo 系列，面向端侧和高性价比推理场景。",
    links: { domestic: "https://mimo.mi.com/", international: "https://mimo.mi.com/en/" },
  },
};

// OpenRouter 的 created 是“上架时间”，对旧模型不能当发布日期用
const RELEASE_OVERRIDES = {
  "mistral|Pixtral Large 2502": { release: "2025-02-01", releasePrecision: "month" },
};

// 同一型号被不同来源以“带日期/不带日期”的名字收录时合并，避免重复条目
const MODEL_ALIASES = [
  { lab: "xai", from: "Grok Build 0.1", to: "Grok Build 0.1 0616" },
];

const MODEL_PROVIDER_INFO = {  "MiMo-V2.6-Flash-MOPD": {
    provider: "Featherless（OpenRouter）",
    providerUrl: "https://openrouter.ai/xiaomi/mimo-v2.6-flash-mopd",
    note: "该模型是小米开源的 MOPD 升级检查点，小米官方 API 定价页未单列；页面展示的是 OpenRouter 上 Featherless 提供的 fp8 推理价格，也可从 Hugging Face 下载权重自部署。",
  },
};

const LAB_PRICE_URL = {
  deepseek: "https://api-docs.deepseek.com/zh-cn/quick_start/pricing/",
  qwen: "https://platform.qianwenai.com/pricing/api",
  moonshot: "https://platform.kimi.com/docs/pricing/chat",
  zhipu: "https://open.bigmodel.cn/pricing",
  minimax: "https://platform.minimax.cn/docs/pricing/overview",
  bytedance: "https://docs.volcengine.com/docs/ark/model-pricing",
  tencent: "https://cloud.tencent.com/document/product/1823/130054",
  baidu: "https://cloud.baidu.com/doc/qianfan/s/wmh4sv6ya",
  iflytek: "https://www.xfyun.cn/",
  stepfun: "https://platform.stepfun.com/docs/zh/guides/pricing/details",
  xiaomi: "https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go",
};

function introZhFor(lab, name) {
  const n = String(name || "").toLowerCase();
  const pick = (zh, source) => ({ zh, source });
  if (lab === "deepseek") {
    if (/v4\.1/.test(n)) return pick("DeepSeek V4.1 系列是 DeepSeek 的旗舰混合推理模型，支持思考/非思考模式、1M 上下文和图像理解，主打推理、代码与高性价比 API。", "DeepSeek 开放平台");
    if (/v4 pro/.test(n)) return pick("DeepSeek V4 Pro 是 V4 系列的高性能旗舰，面向复杂推理、长上下文和 Agent 工作流，按峰谷时段计费。", "DeepSeek 开放平台");
    if (/v4 flash/.test(n)) return pick("DeepSeek V4 Flash 系列主打快速响应和低成本推理，适合高并发对话、代码补全与轻量 Agent 任务。", "DeepSeek 开放平台");
    if (/v3\.2/.test(n)) return pick("DeepSeek V3.2 是 V3 系列的推理增强版本，兼顾通用对话、代码和工具调用，支持开源权重部署。", "DeepSeek 开放平台");
    if (/r1/.test(n)) return pick("DeepSeek R1 是面向复杂推理的开源权重模型，强调思维链、数学与代码能力，适合研究和自部署。", "DeepSeek 开放平台");
  }
  if (lab === "qwen") {
    if (/qwen4/.test(n)) return pick("Qwen4 Max 是千问第四代旗舰，面向复杂推理、编程和多模态理解，支持文本、图像、视频输入与长上下文。", "千问AI平台");
    if (/qwen3\.8/.test(n)) return pick("Qwen3.8 系列是千问的高性能通用模型，覆盖 Max、Flash 等档位，兼顾推理、多模态与成本效率。", "千问AI平台");
    if (/qwen3\.7/.test(n)) return pick("Qwen3.7 系列面向复杂推理、编程和 Agent 场景，提供 Max、Plus 等不同性能与价格档位。", "千问AI平台");
    if (/qwen3\.6|qwen3\.5/.test(n)) return pick("Qwen3.5 / 3.6 系列是千问的通用模型家族，覆盖闭源 API 与多种开源权重尺寸，适合对话、代码和多模态任务。", "千问AI平台");
    if (/qwen2\.5/.test(n)) return pick("Qwen2.5 系列是千问的上一代开源模型家族，覆盖文本、代码、视觉和多种参数规模，适合本地部署与微调。", "千问AI平台");
    if (/qwen3/.test(n)) return pick("Qwen3 系列包含多种开源权重尺寸和闭源 API 型号，覆盖通用对话、推理、代码与多模态场景。", "千问AI平台");
  }
  if (lab === "zhipu") {
    if (/glm[- ]?5\.4/.test(n)) return pick("GLM-5.4 是智谱新一代旗舰模型，原生支持视觉理解，采用 Loop Transformer 架构，重点提升推理、编程和 Agent 能力。", "智谱 open.bigmodel.cn");
    if (/glm[- ]?5\.3/.test(n)) return pick("GLM-5.3 系列是智谱的旗舰通用模型，覆盖 1M 上下文、视觉理解和多种推理档位，适合复杂任务与 Agent 工作流。", "智谱 open.bigmodel.cn");
    if (/glm[- ]?5/.test(n)) return pick("GLM-5 系列是智谱的旗舰模型家族，强调推理、编程和工具调用，提供 Turbo、V 等多条产品线。", "智谱 open.bigmodel.cn");
    if (/glm[- ]?4\.7/.test(n)) return pick("GLM-4.7 系列是智谱上一代通用模型，覆盖对话、视觉和免费/低价 Flash 档位，适合日常任务与成本敏感场景。", "智谱 open.bigmodel.cn");
    if (/glm[- ]?4\.[56]/.test(n)) return pick("GLM-4.5 / 4.6 系列是智谱的开源与 API 模型家族，覆盖通用对话、代码、视觉和轻量部署。", "智谱 open.bigmodel.cn");
  }
  if (lab === "moonshot") {
    if (/k3\.1/.test(n)) return pick("Kimi K3.1 Pro 是月之暗面的旗舰模型，面向编程、复杂推理和 Agent 工作流，支持 1M 上下文与多模态输入。", "Kimi 开放平台");
    if (/k3/.test(n)) return pick("Kimi K3 是月之暗面的旗舰模型，强调长上下文、推理和 Agent 能力，支持文本与视觉输入。", "Kimi 开放平台");
    if (/k2\.7/.test(n)) return pick("Kimi K2.7 Code 面向编程与代码 Agent 场景，支持长上下文和工具调用，强调代码任务的稳定性。", "Kimi 开放平台");
    if (/k2\.6/.test(n)) return pick("Kimi K2.6 是 K2 系列的推理与 Agent 增强版本，兼顾长上下文、代码和工具调用。", "Kimi 开放平台");
    if (/k2\.5/.test(n)) return pick("Kimi K2.5 是 K2 系列的通用模型，主打长上下文、中文对话和性价比。", "Kimi 开放平台");
  }
  if (lab === "minimax") {
    if (/m4/.test(n)) return pick("MiniMax M4 是 MiniMax 的旗舰开源权重多模态推理模型，面向 Agent、长上下文和复杂任务，强调成本效率。", "MiniMax 开放平台");
    if (/m3\.1/.test(n)) return pick("MiniMax M3.1 Flash 是面向 Agent 场景的高性价比模型，降低了综合使用成本，适合高频工具调用。", "MiniMax 开放平台");
    if (/m3/.test(n)) return pick("MiniMax M3 是 MiniMax 的通用旗舰模型，支持长上下文、推理和 Agent 工作流。", "MiniMax 开放平台");
    if (/m2/.test(n)) return pick("MiniMax M2 系列是 MiniMax 的上一代通用模型，覆盖对话、代码和 Agent 场景。", "MiniMax 开放平台");
  }
  if (lab === "bytedance") {
    if (/2\.1/.test(n)) return pick("豆包 Seed 2.1 系列是字节跳动的新一代旗舰模型，覆盖 Pro、Turbo 等档位，面向复杂推理、多模态和 Agent 任务。", "火山方舟");
    if (/2\.0/.test(n)) return pick("豆包 Seed 2.0 系列是字节跳动的旗舰模型家族，提供 Pro、Code、Lite 等版本，覆盖通用、编程和多模态场景。", "火山方舟");
    if (/1\.6/.test(n)) return pick("豆包 Seed 1.6 系列是字节跳动的通用模型，提供标准版和 Flash 版，适合对话、代码和高性价比推理。", "火山方舟");
    if (/1\.5/.test(n)) return pick("豆包 1.5 系列是字节跳动的上一代通用模型，覆盖 Pro、Lite、Vision 和长上下文版本。", "火山方舟");
  }
  if (lab === "tencent") {
    if (/hy4/.test(n)) return pick("腾讯混元 Hy4 系列面向 Agent 与复杂任务，提供标准版和 Flash 版，支持长上下文、工具调用和多模态理解。", "腾讯云混元");
    if (/hy3/.test(n)) return pick("腾讯混元 Hy3 是面向日常高频场景的通用模型，兼顾推理、工具调用和成本效率。", "腾讯云混元");
    if (/hy-mt/.test(n)) return pick("混元 Hy-MT 系列是腾讯的翻译专用模型，面向多语言互译和低延迟场景。", "腾讯云混元");
  }
  if (lab === "baidu") {
    if (/ernie[- ]?5\.5/.test(n)) return pick("文心 ERNIE 5.5 系列是百度新一代旗舰模型，面向中文知识、推理、搜索和产业场景。", "百度千帆");
    if (/ernie[- ]?5/.test(n)) return pick("文心 ERNIE 5 系列是百度的通用大模型，覆盖中文对话、知识问答、推理和工具调用。", "百度千帆");
    return pick("文心 ERNIE 系列是百度的中文大模型产品线，面向知识、搜索、办公和产业应用。", "百度千帆");
  }
  if (lab === "iflytek") return pick("星火 Spark 系列是科大讯飞的中文大模型，面向对话、办公、教育、翻译和企业场景。", "讯飞开放平台");
  if (lab === "stepfun") {
    if (/step[- ]?5/.test(n)) return pick("Step 5 是阶跃星辰面向 Agentic Work 的旗舰模型，原生支持文本、图片和视频输入，强调低 Token 消耗与复杂任务执行。", "阶跃星辰开放平台");
    if (/3\.7/.test(n)) return pick("Step 3.7 Flash 是阶跃星辰的多模态推理模型，支持图片/视频理解和多档推理强度。", "阶跃星辰开放平台");
    return pick("Step 系列是阶跃星辰的多模态与 Agent 模型产品线。", "阶跃星辰开放平台");
  }
  if (lab === "xiaomi") {
    if (/mopd/.test(n)) return pick("MiMo-V2.6-Flash-MOPD 是 MiMo-V2.6-Flash 的 MOPD 升级检查点。MOPD（Multi-Teacher On-Policy Distillation，多教师在线策略蒸馏）是小米的多教师后训练方法：让多个领域专家教师模型在学生自己的 rollout 上逐 token 提供监督，把不同专长融合进同一个学生模型，覆盖难以自动验证的任务（如长程游戏开发），并减少重复工具调用。该模型是 309B 总参数 / 15B 激活的 MoE，支持 1M 上下文和原生多模态输入。", "小米 MiMo 模型卡");
    if (/v2\.6/.test(n)) return pick("小米 MiMo-V2.6 系列面向推理、Agent 和高性价比场景，提供 Pro、Flash、UltraSpeed 等版本。", "小米 MiMo 开放平台");
    if (/v2\.5/.test(n)) return pick("小米 MiMo-V2.5 是面向端侧和通用推理的模型，强调成本效率。", "小米 MiMo 开放平台");
  }
  if (lab === "openai") {
    if (/gpt-oss/.test(n)) return pick("GPT-OSS 是 OpenAI 的开源权重模型系列，适合本地部署、研究和二次开发。", "OpenAI 官网");
    if (/(^|[\s-])o[134]($|[\s-])/.test(n)) return pick("OpenAI o 系列是面向复杂推理的模型，强调数学、代码和深度思考能力。", "OpenAI 官网");
    if (/gpt-6/.test(n)) return pick("GPT-6 系列是 OpenAI 的旗舰通用模型，面向复杂推理、编程、多模态和 Agent 工作流。", "OpenAI 官网");
    if (/gpt-5/.test(n)) return pick("GPT-5 系列是 OpenAI 的上一代旗舰通用模型，覆盖推理、编程和多模态任务。", "OpenAI 官网");
    if (/gpt-4/.test(n)) return pick("GPT-4 系列是 OpenAI 的通用大模型产品线，覆盖文本、视觉和工具调用。", "OpenAI 官网");
    return pick("OpenAI 的 GPT 系列通用大模型，覆盖推理、编程、多模态和工具调用。", "OpenAI 官网");
  }
  if (lab === "anthropic") {
    if (/fable/.test(n)) return pick("Claude Fable 是 Anthropic 的独立产品线，面向长上下文、复杂推理和持续 Agent 任务。", "Anthropic 官网");
    return pick("Claude 系列是 Anthropic 的通用大模型，强调长上下文、编程、复杂推理和安全性。", "Anthropic 官网");
  }
  if (lab === "google") {
    if (/gemma/.test(n)) return pick("Gemma 是 Google 的开源权重模型系列，适合本地部署、研究和二次微调。", "Google 官网");
    return pick("Gemini 系列是 Google 的原生多模态模型，覆盖文本、图像、音频和视频理解。", "Google 官网");
  }
  if (lab === "meta") return pick("Llama 系列是 Meta 的开源权重模型，覆盖多种参数规模，适合自部署、研究和微调。", "Meta 官网");
  if (lab === "xai") return pick("Grok 系列是 xAI 的通用模型，强调实时信息、推理和工具调用。", "xAI 官网");
  if (lab === "mistral") return pick("Mistral 系列是法国 Mistral 的模型家族，覆盖轻量、旗舰、代码和开源权重。", "Mistral 官网");
  const fallback = LAB_INFO[lab]?.summary || "该模型暂无简介。";
  return pick(fallback, LABS[lab]?.country === "CN" ? "国内官网" : "厂商官网");
}

function introLead(lab, name, series) {
  const n = String(name || "").toLowerCase();
  const tags = [];
  const caps = [];
  const add = (tag, cap) => {
    if (!tags.includes(tag)) tags.push(tag);
    if (cap && !caps.includes(cap)) caps.push(cap);
  };
  if (/omni/.test(n)) add("全模态", "支持文本、图像、音频和视频输入");
  if (/ultraspeed/.test(n)) add("UltraSpeed 极速版", "面向高吞吐、低延迟场景");
  if (/flashx/.test(n)) add("FlashX 档", "主打低延迟和高吞吐");
  else if (/flash/.test(n)) add("Flash 档", "主打低延迟和低成本");
  if (/legal/.test(n)) add("法律行业版", "面向法律检索、合同审查、证据分析和文书起草");
  if (/\bcode\b|\bcoder\b/.test(n)) add("代码版", "面向代码生成和编程 Agent");
  else if (/vision|(^|[^a-z])vl([^a-z]|$)/.test(n)) add("视觉版", "面向图像和视频理解");
  if (/preview/.test(n)) add("预览版");
  if (/\bultra\b/.test(n)) add("Ultra 版");
  if (/\bmax\b/.test(n)) add("Max 旗舰档");
  if (/\bplus\b/.test(n)) add("Plus 均衡档", "兼顾性能和成本");
  if (/\bturbo\b/.test(n)) add("Turbo 加速版", "强调响应速度和吞吐");
  if (/\blite\b|\bmini\b/.test(n)) add("轻量版", "适合高频、成本敏感场景");
  if (/\bpro\b/.test(n)) add("Pro 专业版", "面向更高强度的专业任务");
  if (/\bprime\b/.test(n)) add("Prime 版");
  if (/astra/.test(n)) add("Astra 旗舰档");
  if (/\bsol\b/.test(n)) add("Sol 档");
  if (/\bopus\b/.test(n)) add("Opus 旗舰档");
  if (/\bsonnet\b/.test(n)) add("Sonnet 均衡档");
  if (/\bhaiku\b/.test(n)) add("Haiku 轻量档");
  if (!tags.length) return "";
  const tagText = tags.join(" / ");
  const capText = caps.length ? `，${caps.slice(0, 2).join("，")}` : "";
  return `${name} 在 ${series} 系列中定位为 ${tagText}${capText}。`;
}


const OR_PREFIX = {
  openai: "openai",
  anthropic: "anthropic",
  google: "google",
  meta: "meta-llama",
  xai: "x-ai",
  mistral: "mistralai",
  deepseek: "deepseek",
  qwen: "qwen",
  moonshot: "moonshotai",
  zhipu: "z-ai",
  minimax: "minimax",
  bytedance: "bytedance-seed",
  tencent: "tencent",
  baidu: "baidu",
  iflytek: "iflytek",
  stepfun: "stepfun",
  xiaomi: "xiaomi",
};
const PREFIX_LAB = Object.fromEntries(Object.entries(OR_PREFIX).map(([lab, prefix]) => [prefix, lab]));
PREFIX_LAB["meta-llama"] = "meta";
PREFIX_LAB["bytedance"] = "bytedance";

const API_LAB = {
  OpenAI: "openai",
  Anthropic: "anthropic",
  Google: "google",
  Meta: "meta",
  xAI: "xai",
  "Mistral AI": "mistral",
  DeepSeek: "deepseek",
  "Alibaba Qwen": "qwen",
  "Moonshot AI": "moonshot",
  "Zhipu AI (Z.ai)": "zhipu",
  MiniMax: "minimax",
  Baidu: "baidu",
  Upstage: null,
  Cohere: null,
  Amazon: null,
  Naver: null,
};

const FRONTIER_LAB = {
  OpenAI: "openai",
  Anthropic: "anthropic",
  Google: "google",
  Meta: "meta",
  SpaceXAI: "xai",
  Mistral: "mistral",
  DeepSeek: "deepseek",
  Alibaba: "qwen",
  Kimi: "moonshot",
  "Z AI": "zhipu",
  MiniMax: "minimax",
  StepFun: "stepfun",
  Tencent: "tencent",
  Baidu: "baidu",
  Xiaomi: "xiaomi",
  LongCat: null,
  NVIDIA: null,
  Inception: null,
  "Arcee AI": null,
  Upstage: null,
  InclusionAI: null,
  "Multiverse Computing": null,
  "Thinking Machines": null,
  Celeris: null,
  IBM: null,
  "Sapiens AI": null,
  Apodex: null,
  Reflection: null,
  "Liquid AI": null,
  Amazon: null,
};

const CAP_KEYS = [
  "terminalBench",
  "agenticIndex",
  "aaLcr",
  "ifbench",
  "omniscience",
  "gpqa",
  "gdpval",
  "mmmuPro",
];

function log(...args) {
  console.log(...args);
}

function num(value) {
  if (value === null || value === undefined || value === "" || value === "—" || value === "-") return null;
  const n = Number(String(value).replace(/[%,$]/g, "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function parseMoney(value) {
  const n = num(value);
  return n;
}

function parseContext(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return value;
  const s = String(value).trim().toUpperCase().replace(/,/g, "");
  const m = s.match(/([\d.]+)\s*([KM])?/);
  if (!m) return null;
  let n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  if (m[2] === "M") n *= 1e6;
  if (m[2] === "K") n *= 1e3;
  return Math.round(n);
}

function parseDate(value) {
  if (!value) return null;
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
  if (/^\d{4}$/.test(s)) return `${s}-01-01`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

function displayName(raw, lab) {
  let s = String(raw || "").trim();
  s = s.replace(
    /^(OpenAI|Anthropic|Google|Meta|Meta Llama|Meta-LLaMA|xAI|SpaceXAI|SpaceXSI|SpaceX|Mistral|MistralAI|DeepSeek|Alibaba|Alibaba Cloud|Qwen|Moonshot AI|MoonshotAI|Kimi|Zhipu AI|Z\.ai|Z AI|MiniMax|ByteDance|ByteDance Seed|Bytedance|Doubao|Tencent|Baidu|iFlytek|StepFun|Xiaomi)\s*[:：]\s*/i,
    ""
  );
  s = s.replace(/\s*\((?:[^()]*?(?:max|high|xhigh|medium|low|reasoning|non-reasoning|default fallback|adaptive|effort)[^()]*?)\)\s*$/gi, "");
  s = s.replace(/\s*\((?:Dec|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov) '\d{2}\)\s*$/gi, "");
  s = s.replace(/\s+/g, " ").trim();
  return s || String(raw || "").trim();
}

function cleanKey(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9.]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !/^(max|high|xhigh|medium|low|reasoning|non|default|fallback|adaptive|effort|preview|exp|experimental|latest|batch|free|thinking|instruct|chat)$/.test(t))
    .sort()
    .join("");
}

function key(lab, name) {
  return `${lab}|${cleanKey(name)}`;
}

function slugify(lab, name) {
  const base = String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
  return `${lab}-${base}`;
}

// 系列 = 产品家族（DeepSeek / GLM / GPT / Claude …），具体版本保留在 subseries/型号名里
function seriesOf(lab, name) {
  const n = String(name || "").toLowerCase();
  if (lab === "openai") {
    if (/gpt-oss/.test(n)) return "GPT-OSS";
    if (/(^|[\s-])o[134]($|[\s-])/.test(n)) return "o 系列";
    return "GPT";
  }
  if (lab === "anthropic") return /fable/.test(n) ? "Claude Fable" : "Claude";
  if (lab === "google") return /gemma/.test(n) ? "Gemma" : "Gemini";
  if (lab === "deepseek") return "DeepSeek";
  if (lab === "qwen") return "Qwen";
  if (lab === "moonshot") return "Kimi";
  if (lab === "zhipu") return "GLM";
  if (lab === "minimax") return "MiniMax";
  if (lab === "bytedance") return "Doubao / Seed";
  if (lab === "tencent") return "混元";
  if (lab === "meta") return "Llama";
  if (lab === "xai") return "Grok";
  if (lab === "mistral") return "Mistral";
  if (lab === "baidu") return "文心 ERNIE";
  if (lab === "iflytek") return "星火 Spark";
  if (lab === "stepfun") return "Step";
  if (lab === "xiaomi") return "MiMo";
  return "其他";
}

function subseriesOf(lab, name) {
  const n = String(name || "").toLowerCase();
  const rules = {
    openai: [
      [/gpt-6/, "GPT-6"],
      [/gpt-5/, "GPT-5"],
      [/gpt-4/, "GPT-4"],
      [/gpt-3/, "GPT-3"],
      [/gpt-oss/, "GPT-OSS"],
      [/codex/, "Codex"],
      [/^o[134]/, "o 系列"],
    ],
    anthropic: [
      [/fable/, "Claude Fable"],
      [/opus/, "Claude Opus"],
      [/sonnet/, "Claude Sonnet"],
      [/haiku/, "Claude Haiku"],
      [/^claude/, "Claude 早期"],
    ],
    google: [
      [/gemini.*4/, "Gemini 4"],
      [/gemini.*3\.5/, "Gemini 3.5"],
      [/gemini.*3\.1/, "Gemini 3.1"],
      [/gemini.*3/, "Gemini 3"],
      [/gemini.*2\.5/, "Gemini 2.5"],
      [/gemma/, "Gemma"],
      [/gemini/, "Gemini 早期"],
    ],
    deepseek: [
      [/v4\.1/, "DeepSeek V4.1"],
      [/v4/, "DeepSeek V4"],
      [/v3\.2/, "DeepSeek V3.2"],
      [/v3\.1/, "DeepSeek V3.1"],
      [/r1/, "DeepSeek R1"],
      [/v3/, "DeepSeek V3"],
      [/v2/, "DeepSeek V2"],
    ],
    qwen: [
      [/qwen\s*4|qwen4/, "Qwen 4"],
      [/qwen\s*3\.8|qwen3\.8/, "Qwen 3.8"],
      [/qwen\s*3\.7|qwen3\.7/, "Qwen 3.7"],
      [/qwen\s*3\.6|qwen3\.6/, "Qwen 3.6"],
      [/qwen\s*3\.5|qwen3\.5/, "Qwen 3.5"],
      [/qwen\s*3|qwen3/, "Qwen 3"],
      [/qwen\s*2\.5|qwen2\.5/, "Qwen 2.5"],
      [/qwq/, "QwQ"],
      [/qwen/, "Qwen 早期"],
    ],
    moonshot: [
      [/kimi.*k3\.1|k3\.1/, "Kimi K3.1"],
      [/kimi.*k3|k3/, "Kimi K3"],
      [/k2\.7/, "Kimi K2.7"],
      [/k2\.6/, "Kimi K2.6"],
      [/k2\.5/, "Kimi K2.5"],
      [/k2/, "Kimi K2"],
      [/k1/, "Kimi K1"],
    ],
    zhipu: [
      [/glm-5\.4/, "GLM-5.4"],
      [/glm-5\.3/, "GLM-5.3"],
      [/glm-5\.2/, "GLM-5.2"],
      [/glm-5\.1/, "GLM-5.1"],
      [/glm-5/, "GLM-5"],
      [/glm-4/, "GLM-4"],
      [/glm-v/, "GLM-V"],
    ],
    minimax: [
      [/m3\.1/, "MiniMax M3.1"],
      [/m3/, "MiniMax M3"],
      [/m2\.7/, "MiniMax M2.7"],
      [/m2\.5/, "MiniMax M2.5"],
      [/m2/, "MiniMax M2"],
      [/m1/, "MiniMax M1"],
    ],
    bytedance: [
      [/seed-?2\.1|2\.1/, "Seed 2.1"],
      [/seed-?2\.0|2\.0/, "Seed 2.0"],
      [/seed-?1\.6/, "Seed 1.6"],
      [/doubao.*1\.5/, "Doubao 1.5"],
      [/doubao-pro|doubao-lite/, "Doubao 经典"],
      [/doubao/, "豆包"],
    ],
    tencent: [
      [/hy4/, "混元 4"],
      [/hy3/, "混元 3"],
      [/hunyuan/, "混元"],
    ],
    meta: [
      [/llama-?4|llama 4/, "Llama 4"],
      [/llama-?3\.3|llama 3\.3/, "Llama 3.3"],
      [/llama-?3\.2/, "Llama 3.2"],
      [/llama-?3\.1/, "Llama 3.1"],
      [/llama/, "Llama 3"],
    ],
    xai: [
      [/grok-?4\.7/, "Grok 4.7"],
      [/grok-?4\.6/, "Grok 4.6"],
      [/grok-?4\.5/, "Grok 4.5"],
      [/grok-?4\.3/, "Grok 4.3"],
      [/grok-?4\.2/, "Grok 4.2"],
      [/grok-?4/, "Grok 4"],
      [/grok-?3/, "Grok 3"],
    ],
    mistral: [
      [/large/, "Mistral Large"],
      [/medium/, "Mistral Medium"],
      [/small/, "Mistral Small"],
      [/devstral/, "Devstral"],
      [/magistral/, "Magistral"],
      [/codestral/, "Codestral"],
      [/ministral/, "Ministral"],
    ],
    baidu: [
      [/5\.5/, "ERNIE 5.5"],
      [/5\.1/, "ERNIE 5.1"],
      [/5/, "ERNIE 5"],
      [/4/, "ERNIE 4"],
    ],
    iflytek: [
      [/x2\.6/, "Spark X2.6"],
      [/x2/, "Spark X2"],
      [/x1/, "Spark X1"],
      [/spark/, "Spark"],
    ],
    stepfun: [
      [/step[\s-]?5/, "Step 5"],
      [/step[\s-]?3/, "Step 3"],
      [/step/, "Step"],
    ],
    xiaomi: [
      [/mimo-?v2\.6/, "MiMo V2.6"],
      [/mimo-?v2/, "MiMo V2"],
      [/mimo/, "MiMo"],
    ],
  };
  const list = rules[lab] || [];
  for (const [re, label] of list) if (re.test(n)) return label;
  return displayName(name, lab).split(/[\s(]/)[0] || "其他";
}

function normalizeRecord(rec) {
  const blended = rec.blended ?? (rec.input != null && rec.output != null ? (3 * rec.input + rec.output) / 4 : null);
  return {
    ...rec,
    blended: blended == null ? null : Math.round(blended * 1000) / 1000,
    country: rec.country || (rec.lab && LABS[rec.lab] ? LABS[rec.lab].country : null),
  };
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(90000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return await res.text();
}

async function loadFrontier() {
  const text = await fetchText("https://cdn.jsdelivr.net/gh/catalystneuro/llm-frontier@main/build/llm-frontier.json");
  const data = JSON.parse(text);
  const rows = [];
  for (const m of data.models || []) {
    const lab = FRONTIER_LAB[m[1]];
    if (!lab) continue;
    const name = displayName(m[0], lab);
    if (!name) continue;
    const caps = m[8] || [];
    const history = Array.isArray(m[7]) ? m[7] : [];
    const lastObserved = history.length ? history[history.length - 1][0] : null;
    const era =
      !lastObserved
        ? "unknown"
        : lastObserved >= "2026-10-24"
          ? "current"
          : lastObserved >= "2026-09-05"
            ? "v4.3"
            : "pre-v4.3";
    const rec = {
      name,
      lab,
      release: parseDate(m[2]),
      releasePrecision: "day",
      aaIndex: num(m[3]),
      costPerTask: num(m[4]),
      aaEra: era,
      aaEraLabel: era === "current" ? "当前 v5" : era === "v4.3" ? "旧口径 v4.3" : era === "pre-v4.3" ? "旧口径 pre-v4.3" : null,
      lastObserved,
      open: Boolean(m[5]),
      retired: Boolean(m[6]),
      effort: /\([^)]*(?:max|high|xhigh|medium|low|reasoning|effort)[^)]*\)/i.exec(m[0])?.[0]?.replace(/[()]/g, "") || null,
      source: "llm-frontier",
    };
    CAP_KEYS.forEach((k, i) => {
      if (caps[i] != null) rec[k] = num(caps[i]);
    });
    rows.push(rec);
  }
  return { rows, updated: data.updated || data.updated_at || null };
}

async function loadApiIndex() {
  const html = await fetchText("https://aiapiindex.com/");
  const table = html.match(/<table[^>]*id="cmp-table"[\s\S]*?<\/table>/);
  if (!table) throw new Error("aiapiindex table not found");
  const rows = [...table[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((x) => x[1]).slice(1);
  const out = [];
  for (const row of rows) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]);
    if (cells.length < 11) continue;
    const nameMatch = cells[0].match(/<a[^>]*>([\s\S]*?)<\/a>/);
    const labMatch = cells[0].match(/<span[^>]*class="pv"[^>]*>([\s\S]*?)<\/span>/);
    const text = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const lab = API_LAB[text(labMatch ? labMatch[1] : "")];
    if (!lab) continue;
    const name = text(nameMatch ? nameMatch[1] : "");
    if (!name) continue;
    out.push({
      name,
      lab,
      input: parseMoney(text(cells[1])),
      output: parseMoney(text(cells[2])),
      blended: parseMoney(text(cells[3])),
      cached: parseMoney(text(cells[4])),
      context: parseContext(text(cells[5])),
      aaIndex: num(text(cells[6])),
      elo: num(text(cells[7])),
      gpqa: num(text(cells[8])),
      swe: num(text(cells[9])),
      speed: num(text(cells[10])),
      release: parseDate(text(cells[11])),
      releasePrecision: /^\d{4}-\d{2}$/.test(text(cells[11])) ? "month" : "day",
      aaEra: num(text(cells[6])) != null ? "current" : null,
      aaEraLabel: num(text(cells[6])) != null ? "当前 v5" : null,
      source: "AI API Index",
    });
  }
  return { rows: out, updated: null };
}

async function loadOpenRouter() {
  const data = JSON.parse(await fetchText("https://openrouter.ai/api/v1/models"));
  const rows = [];
  for (const m of data.data || []) {
    const prefix = String(m.id || "").split("/")[0];
    const lab = PREFIX_LAB[prefix];
    if (!lab) continue;
    if (/:(free|batch|tee|extended|thinking)$/i.test(m.id)) continue;
    if (/^~/.test(m.id)) continue;
    const created = m.created ? new Date(m.created * 1000).toISOString().slice(0, 10) : null;
    const outputModalities = m.architecture?.output_modalities || [];
    // 只看纯文本输出的语言模型：图像 / 音乐 / 视频生成模型不进入对比页
    if (outputModalities.length && outputModalities.some((mod) => mod !== "text")) continue;
    if (/lyria|nano banana|imagen|veo|sora|seedance|dall-e|flux|stable diffusion/i.test(m.name || "")) continue;
    const inputRaw = m.pricing?.prompt;
    const outputRaw = m.pricing?.completion;
    const input = inputRaw != null && Number(inputRaw) >= 0 ? Number(inputRaw) * 1e6 : null;
    const output = outputRaw != null && Number(outputRaw) >= 0 ? Number(outputRaw) * 1e6 : null;
    rows.push({
      name: displayName(m.name, lab),
      id: m.id,
      lab,
      release: created,
      releasePrecision: "day",
      context: m.context_length || m.top_provider?.context_length || null,
      input,
      output,
      cached: m.pricing?.input_cache_read != null && Number(m.pricing.input_cache_read) >= 0 ? Number(m.pricing.input_cache_read) * 1e6 : null,
      modalities: m.architecture?.input_modalities || null,
      open: Boolean(m.hugging_face_id),
      description: m.description ? String(m.description).slice(0, 1600) : null,
      retired: false,
      source: "OpenRouter",
    });
  }
  return { rows, updated: null };
}

async function loadBenchmarkTop() {
  const files = ["gpqa", "hle", "livecodebench", "aime"];
  const out = {};
  for (const f of files) {
    try {
      const data = JSON.parse(await fetchText(`https://cdn.jsdelivr.net/gh/EvanZhouDev/ai-model-index@main/data/llm/${f}.json`));
      for (const m of data.models || []) out[`${m.slug}|${cleanKey(m.name)}`] = { [f]: num(m.score) };
    } catch (error) {
      log(`  ! benchmark ${f}: ${error.message}`);
    }
  }
  return out;
}

async function loadCnyOverrides() {
  try {
    const rows = JSON.parse(await fs.readFile(CNY, "utf8"));
    return rows.filter((row) => row && row.lab && row.name && row.input != null && row.output != null);
  } catch (error) {
    log(`  ! models-cny.json: ${error.message}`);
    return [];
  }
}

async function loadFx() {  try {
    const data = JSON.parse(await fetchText("https://open.er-api.com/v6/latest/USD"));
    const rate = Number(data.rates?.CNY);
    if (rate > 0) {
      return {
        usd_cny: rate,
        date: data.time_last_update_utc
          ? new Date(data.time_last_update_utc).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10),
        source: "open.er-api.com",
      };
    }
  } catch (error) {
    log(`  ! FX API: ${error.message}`);
  }
  let fallback = 7.2;
  try {
    const previous = JSON.parse(await fs.readFile(OUT, "utf8"));
    if (Number(previous.fx?.usd_cny) > 0) fallback = Number(previous.fx.usd_cny);
  } catch {
    /* 首次构建没有旧数据 */
  }
  return {
    usd_cny: fallback,
    date: new Date().toISOString().slice(0, 10),
    source: "fallback（沿用上次汇率）",
  };
}

function money(value, digits = 2) {
  if (value == null || !Number.isFinite(Number(value))) return null;
  return Number(Number(value).toFixed(digits));
}

function mergeInto(map, rec) {
  const k = key(rec.lab, rec.name);
  const prev = map.get(k);
  if (!prev) {
    map.set(k, normalizeRecord(rec));
    return;
  }
  const merged = { ...prev };
  for (const [field, value] of Object.entries(rec)) {
    if (value === null || value === undefined || value === "") continue;
    if (field === "source") {
      merged.source = prev.source === value ? value : `${prev.source} + ${value}`;
      continue;
    }
    if (field === "release") {
      const prevPrec = prev.releasePrecision || "day";
      const nextPrec = rec.releasePrecision || "day";
      if (!prev.release) {
        merged.release = value;
        merged.releasePrecision = nextPrec;
      } else if (nextPrec === "day" && prevPrec !== "day") {
        // 月精度不能覆盖具体日期
        merged.release = value;
        merged.releasePrecision = "day";
      } else if (nextPrec === "day" && prevPrec === "day") {
        if (new Date(value) < new Date(prev.release)) merged.release = value;
        merged.releasePrecision = "day";
      } else if (prevPrec !== "day" && nextPrec !== "day") {
        if (new Date(value) < new Date(prev.release)) merged.release = value;
        merged.releasePrecision = "month";
      }
      continue;
    }
    if (merged[field] === null || merged[field] === undefined) merged[field] = value;
  }
  if (prev.open || rec.open) merged.open = true;
  if (prev.retired && rec.retired === false) merged.retired = false;
  map.set(k, normalizeRecord(merged));
}

async function main() {
  log("→ 拉取 llm-frontier …");
  const frontier = await loadFrontier();
  log(`  ${frontier.rows.length} 行`);
  log("→ 拉取 AI API Index …");
  const api = await loadApiIndex();
  log(`  ${api.rows.length} 行`);
  log("→ 拉取 OpenRouter …");
  const or = await loadOpenRouter();
  log(`  ${or.rows.length} 行`);
  log("→ 拉取 AA 分项榜 …");
  const bench = await loadBenchmarkTop();
  log("→ 拉取 USD/CNY 汇率 …");
  const fx = await loadFx();
  log(`  1 USD = ${fx.usd_cny} CNY（${fx.date}，${fx.source}）`);
  const cnyOverrides = await loadCnyOverrides();

  const map = new Map();
  // llm-frontier 同一基础型号会按推理档位出现多行：保留智能指数最高的那行，避免低档位覆盖高档位。
  const frontierBest = new Map();
  for (const row of frontier.rows) {
    const k = key(row.lab, row.name);
    const prev = frontierBest.get(k);
    const rank = (x) => (x.retired ? -1000 : 0) + (x.aaIndex ?? -1) + (x.costPerTask != null ? 0.01 : 0);
    if (!prev || rank(row) > rank(prev)) frontierBest.set(k, row);
  }
  frontierBest.forEach((row) => mergeInto(map, row));
  api.rows.forEach((r) => mergeInto(map, r));

  // OpenRouter：7 家指定厂商收录全部在售型号；其余厂商收入最新代表型号
  const orByLab = new Map();
  for (const r of or.rows) {
    if (!r.release) continue;
    orByLab.set(r.lab, [...(orByLab.get(r.lab) || []), r]);
  }
  for (const [lab, rows] of orByLab) {
    const cfg = LABS[lab];
    if (!cfg) continue;
    const sorted = rows.slice().sort((a, b) => String(b.release).localeCompare(String(a.release)));
    const keep = cfg.featured ? sorted : sorted.slice(0, 6);
    keep.forEach((r) => mergeInto(map, r));
  }

  // 手工补充（字节豆包、讯飞等）
  try {
    const extra = JSON.parse(await fs.readFile(EXTRA, "utf8"));
    for (const r of extra) {
      if (!r.lab || !LABS[r.lab]) continue;
      r.source = r.source || "手工整理";
      if (r.priceCny) {
        const p = r.priceCny;
        if (p.input != null) r.input = money(p.input / fx.usd_cny, 4);
        if (p.output != null) r.output = money(p.output / fx.usd_cny, 4);
        if (p.cached != null) r.cached = money(p.cached / fx.usd_cny, 4);
        const blurred =
          p.blended != null
            ? p.blended
            : p.input != null && p.output != null
              ? (3 * p.input + p.output) / 4
              : null;
        if (blurred != null) r.blended = money(blurred / fx.usd_cny, 4);
      }
      mergeInto(map, r);
    }
  } catch (error) {
    log(`  ! models-extra.json: ${error.message}`);
  }

  // AA 分项榜并入
  for (const rec of map.values()) {
    const candidates = Object.entries(bench).filter(([k]) => k.endsWith(`|${cleanKey(rec.name)}`));
    for (const [, scores] of candidates) {
      for (const [field, value] of Object.entries(scores)) {
        if (rec[field] == null && value != null) rec[field] = value;
      }
    }
  }

  if (MODEL_ALIASES.length) {
    for (const alias of MODEL_ALIASES) {
      const entries = [...map.entries()];
      const fromEntry = entries.find(([, rec]) => rec.lab === alias.lab && rec.name === alias.from);
      const toEntry = entries.find(([, rec]) => rec.lab === alias.lab && rec.name === alias.to);
      if (!fromEntry || !toEntry) continue;
      const from = fromEntry[1];
      const to = toEntry[1];
      for (const [field, value] of Object.entries(from)) {
        if (value == null || value === "") continue;
        if (to[field] == null || to[field] === "") to[field] = value;
      }
      map.delete(fromEntry[0]);
    }
  }

  const models = [];
  for (const rec of map.values()) {
    if (!rec.lab || !LABS[rec.lab]) continue;
    if (!rec.name) continue;
    if (rec.release && rec.release < "2023-01-01") continue;
    const series = seriesOf(rec.lab, rec.name);
    const subseries = subseriesOf(rec.lab, rec.name);
    const seriesId = `${rec.lab}-${cleanKey(series) || "other"}`;
    const subseriesId = `${rec.lab}-${cleanKey(subseries) || "other"}`;
    const labInfo = LAB_INFO[rec.lab] || {};
    const intro = introZhFor(rec.lab, rec.name);
    const lead = /mopd/i.test(rec.name) ? "" : introLead(rec.lab, rec.name, series);
    const introZh = lead ? `${lead}${intro.zh}` : intro.zh;
    const providerInfo = MODEL_PROVIDER_INFO[rec.name] || null;
    const releaseOverride = RELEASE_OVERRIDES[`${rec.lab}|${rec.name}`] || null;
    const release = releaseOverride?.release || rec.release || null;
    const releasePrecision = releaseOverride?.releasePrecision || rec.releasePrecision || "day";
    const model = normalizeRecord({
      ...rec,
      id: slugify(rec.lab, rec.name),
      provider: rec.provider || providerInfo?.provider || null,
      providerUrl: rec.providerUrl || providerInfo?.providerUrl || null,
      note: rec.note || providerInfo?.note || null,
      series,
      subseries,
      seriesId,
      subseriesId,
      summary: introZh,
      introZh,
      introZhSource: intro.source,
      introEn: rec.description || null,
      introEnSource: rec.description ? "OpenRouter / 厂商英文简介" : null,
      description: rec.description || null,
      links: labInfo.links || null,
      labLabel: LABS[rec.lab].label,
      product: LABS[rec.lab].product,
      country: LABS[rec.lab].country,
      released: release,
      release,
      releasePrecision,
    });
    model.blended =
      model.blended ??
      (model.input != null && model.output != null ? Math.round(((3 * model.input + model.output) / 4) * 1000) / 1000 : null);
    model.context = model.context || null;
    const cnyInput = model.priceCny?.input ?? money(model.input != null ? model.input * fx.usd_cny : null);
    const cnyOutput = model.priceCny?.output ?? money(model.output != null ? model.output * fx.usd_cny : null);
    const cnyCached = model.priceCny?.cached ?? money(model.cached != null ? model.cached * fx.usd_cny : null);
    const cnyBlended =
      model.priceCny?.blended ??
      (cnyInput != null && cnyOutput != null
        ? money((3 * cnyInput + cnyOutput) / 4)
        : money(model.blended != null ? model.blended * fx.usd_cny : null));
    model.cny = {
      input: cnyInput,
      output: cnyOutput,
      cached: cnyCached,
      blended: cnyBlended,
      costPerTask: money(model.costPerTask != null ? model.costPerTask * fx.usd_cny : null, 4),
    };
    model.cnySource = model.priceCny ? "official" : "converted";
    model.cnySourceLabel = model.priceCnySource || (model.priceCny ? "国内官方价" : "按汇率换算");
    model.priceCnyUrl = model.priceCny ? LAB_PRICE_URL[rec.lab] || null : null;
    models.push(model);
  }

  // 去重：同 lab + 同显示名，保留数据更完整的
  const byId = new Map();
  for (const m of models) {
    const k = `${m.lab}|${cleanKey(m.name)}`;
    const prev = byId.get(k);
    if (!prev) {
      byId.set(k, m);
      continue;
    }
    const score = (x) => (x.aaIndex != null ? 4 : 0) + (x.costPerTask != null ? 2 : 0) + (x.input != null ? 1 : 0) + (x.elo != null ? 1 : 0);
    byId.set(k, score(m) > score(prev) ? { ...prev, ...m, retired: prev.retired && m.retired } : { ...m, ...prev, retired: prev.retired && m.retired });
  }
  const finalModels = [...byId.values()].sort((a, b) => {
    if (a.retired !== b.retired) return a.retired ? 1 : -1;
    return String(b.release || "").localeCompare(String(a.release || ""));
  });

  // 国内厂商官方人民币价覆盖：不改变海外美元价，只替换 cny 展示
  if (cnyOverrides.length) {
    const overrideByKey = new Map(cnyOverrides.map((row) => [key(row.lab, row.name), row]));
    finalModels.forEach((model) => {
      const override = overrideByKey.get(key(model.lab, model.name));
      if (!override) return;
      const input = Number(override.input);
      const output = Number(override.output);
      const cached = override.cached == null ? null : Number(override.cached);
      model.priceCny = { input, output, cached };
      model.priceCnySource = override.source || "国内官方价";
      model.cny = {
        input,
        output,
        cached,
        blended: money((3 * input + output) / 4),
        costPerTask: model.cny?.costPerTask ?? null,
      };
      model.cnySource = "official";
      model.cnySourceLabel = override.source || "国内官方价";
      model.priceCnyUrl = LAB_PRICE_URL[model.lab] || null;
    });
  }

  // 每个系列标记最新一批型号：同日发布的多个变体都算最新
  const latestDateBySeries = new Map();
  const considerDate = (model) => {
    const date = model.release || "";
    const prev = latestDateBySeries.get(model.seriesId);
    if (!prev || date > prev) latestDateBySeries.set(model.seriesId, date);
  };
  const activeModels = finalModels.filter((model) => !model.retired);
  activeModels.forEach(considerDate);
  if (!activeModels.length) finalModels.forEach(considerDate);
  finalModels.forEach((model) => {
    const latestDate = latestDateBySeries.get(model.seriesId);
    model.seriesLatest = Boolean(model.release && latestDate && model.release === latestDate);
  });

  // Flash 档位最新：例如 MiniMax M4 是系列最新，M3.1 Flash 仍是 Flash 档最新
  const flashDateByLab = new Map();
  activeModels.filter((model) => /flash/i.test(model.name)).forEach((model) => {
    const prev = flashDateByLab.get(model.lab);
    if (!prev || (model.release || "") > prev) flashDateByLab.set(model.lab, model.release || "");
  });
  finalModels.forEach((model) => {
    const latestFlash = flashDateByLab.get(model.lab);
    model.flashLatest = Boolean(/flash/i.test(model.name) && model.release && latestFlash && model.release === latestFlash);
  });

  const labs = Object.entries(LABS)
    .map(([id, cfg]) => ({ id, ...cfg }))
    .filter((lab) => finalModels.some((m) => m.lab === lab.id));
  const seriesMap = new Map();
  for (const m of finalModels) {
    const id = m.seriesId;
    if (!seriesMap.has(id)) seriesMap.set(id, { id, label: m.series, lab: m.lab, count: 0 });
    seriesMap.get(id).count += 1;
  }
  const series = [...seriesMap.values()].sort((a, b) => a.label.localeCompare(b.label, "zh"));

  const payload = {
    as_of: new Date().toISOString().slice(0, 10),
    generated_at: new Date().toISOString(),
    display_currency: "CNY",
    fx,
    index_era: {
      current: "v5.0.2",
      boundary: "2026-10-24",
      previous: "v4.3",
      note: "Artificial Analysis 在 2026-10-24 左右把 Intelligence Index 从 v4.3 换成 v5，评测组成和权重变了，旧分数与当前分数不可直接比较。页面默认只画当前口径，旧口径模型可在图例开关中查看。",
    },
    cny_pricing: {
      officialModels: finalModels.filter((model) => model.cnySource === "official").length,
      note: "国内厂商优先展示中国区官方人民币价；没有官方人民币价的型号用 ≈ 表示按数据日汇率换算。海外美元价单独保留，切到美元时显示。",
    },    sources: [
      { name: "Artificial Analysis", url: "https://artificialanalysis.ai/", via: "llm-frontier", note: "智能指数、单任务成本、能力分" },
      { name: "AI API Index", url: "https://aiapiindex.com/", note: "官方价格、上下文、Arena Elo、GPQA、SWE-bench、速度" },
      { name: "OpenRouter", url: "https://openrouter.ai/models", note: "在售型号、上下文、模态、价格" },
      { name: "LMArena", url: "https://lmarena.ai/", note: "Arena Elo 来源" },
      { name: "USD/CNY", url: "https://open.er-api.com/v6/latest/USD", note: `数据日汇率 1 USD = ${fx.usd_cny} CNY` },
    ],
    labs,
    series,
    benchmarks: [
      { id: "aaIndex", label: "AA 智能指数", unit: "", higher: true, note: "Artificial Analysis Intelligence Index；综合 agentic、coding、long-context、knowledge 等评测" },
      { id: "costPerTask", label: "单任务成本", unit: "USD/task", higher: false, note: "AA 评测套件里完成一个任务的平均账单成本，含 reasoning token" },
      { id: "blended", label: "混合价格", unit: "USD/1M", higher: false, note: "输入:输出 = 3:1 的混合价；缓存、batch 另计" },
      { id: "elo", label: "LMArena Elo", unit: "", higher: true, note: "匿名 A/B 人类投票，Bradley-Terry/Elo 拟合；偏好不等同正确率" },
      { id: "gpqa", label: "GPQA Diamond", unit: "%", higher: true, note: "博士级理科选择题；接近饱和" },
      { id: "swe", label: "SWE-bench", unit: "%", higher: true, note: "真实 GitHub issue 修复率；受 agent scaffold 影响" },
      { id: "terminalBench", label: "Terminal-Bench", unit: "%", higher: true, note: "终端多步任务成功率；模型 + agent 框架" },
      { id: "hle", label: "HLE", unit: "%", higher: true, note: "专家级闭卷题；困难且易受污染影响" },
      { id: "livecodebench", label: "LiveCodeBench", unit: "%", higher: true, note: "持续更新的编程题，抗污染" },
      { id: "aime", label: "AIME", unit: "%", higher: true, note: "竞赛数学；题量小，方差大" },
      { id: "aaLcr", label: "AA-LCR", unit: "", higher: true, note: "长上下文推理" },
      { id: "agenticIndex", label: "Agentic Index", unit: "", higher: true, note: "工具调用与多步任务" },
      { id: "context", label: "上下文", unit: "tokens", higher: true, note: "API 最大上下文窗口" },
      { id: "speed", label: "输出速度", unit: "tok/s", higher: true, note: "观测到的生成速度，随负载波动" },
    ],
    models: finalModels,
  };

  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify(payload));
  log(`\n✓ 写入 ${OUT}`);
  log(`  ${finalModels.length} 个模型 / ${labs.length} 家厂商 / ${series.length} 个系列`);
  const withAA = finalModels.filter((m) => m.aaIndex != null && m.costPerTask != null).length;
  log(`  有 AA 智能指数 + 单任务成本：${withAA}`);
  const byLab = {};
  finalModels.forEach((m) => (byLab[m.lab] = (byLab[m.lab] || 0) + 1));
  log(`  各厂数量：${JSON.stringify(byLab)}`);
  log(`  文件大小：${(JSON.stringify(payload).length / 1024).toFixed(0)} KB`);
}

main().catch((error) => {
  console.error("BUILD FAILED:", error);
  process.exit(1);
});
