# 模型雷达数据

`data/models.json` 由 `build-models.mjs` 生成，页面 `/models/` 读取它；不要手工改这个文件。

## 生成

```powershell
node scripts/models/build-models.mjs
hugo --cleanDestinationDir
```

数据日期写在 `as_of` 字段；页面顶部会显示。

## 来源

| 来源 | 用途 | 更新方式 |
|------|------|----------|
| [llm-frontier](https://github.com/catalystneuro/llm-frontier) | Artificial Analysis 的智能指数、单任务成本、能力分、开源标记 | 每 3 小时更新，脚本读取 jsDelivr 上的 `build/llm-frontier.json` |
| [AI API Index](https://aiapiindex.com/) | 官方价格、上下文、Arena Elo、GPQA、SWE-bench、速度 | 页面抓取表格 |
| [OpenRouter](https://openrouter.ai/models) | 在售型号、上下文、模态、价格 | 公开 API |
| [EvanZhouDev/ai-model-index](https://github.com/EvanZhouDev/ai-model-index) | AA 的 GPQA / HLE / LiveCodeBench / AIME Top 30 | 每日更新，读取 jsDelivr JSON |
| [open.er-api.com](https://open.er-api.com/v6/latest/USD) | 数据日 USD/CNY 汇率 | 构建时拉取；失败沿用上次汇率 |
| `data/models-cny.json` | 国内厂商中国区官方人民币价 | 手工维护，优先于汇率换算 |
| `data/models-extra.json` | 不在上述目录中的型号（豆包、星火、Step 等） | 手工维护，中国厂商优先记录官方人民币价 |

## 口径

- **默认人民币**：页面价格默认显示 ¥，可切到 $。国内厂商优先使用中国区官方人民币价（`data/models-cny.json`）；没有官方人民币价的型号显示 `≈`（按数据日 `fx.usd_cny` 汇率换算）。海外美元价单独保留，切到美元时显示。
- **双区域价格**：同一模型在中国区与海外可能定价不同，页面不再简单把美元价乘汇率当作国内价；详情抽屉会同时列出国内人民币价与海外美元价。
- **AA 智能指数**：Artificial Analysis Intelligence Index，综合 agentic、coding、long-context、knowledge 等评测；同一基础型号取最高推理档位。AA 在 2026-10-24 左右从 v4.3 重组为 v5，旧分数与当前分数不可直接比较；`aaEra` 标记 `current` / `v4.3` / `pre-v4.3`，页面默认只画当前口径，旧口径灰点可开关显示。
- **单任务成本**：AA 评测套件完成一个任务的平均账单成本（含 reasoning token），不是聊天场景的固定单价；人民币值为美元值 × 数据日汇率。
- **混合价格**：输入:输出 = 3:1 的每百万 token 加权价，即 `(3×输入 + 输出) ÷ 4`；缓存和 batch 另计。页面横轴为对数刻度（等距 = 倍数关系）。
- **系列最新**：系列按产品家族分组（DeepSeek、GLM、GPT、Claude、Claude Fable、Gemini…）；每个系列最新发布日期上的所有在售变体都标 `seriesLatest`，同日发布的多个变体都会高亮。另对名称含 Flash 的型号按厂商标记 `flashLatest`，例如 MiniMax M4 是系列最新，M3.1 Flash 则是 Flash 档最新。
- **模型简介与官网**：国内厂商优先使用国内官网口径整理的中文简介，英文官方简介保留原文并可在详情抽屉切换中文 / English；每个模型带国内 API 官网与国际 API 官网链接。简介/链接在 `scripts/models/build-models.mjs` 的 `LAB_INFO` 与 `introZhFor` 维护。
- **表格价格列**：输入价、输出价、缓存输入价、混合价全部展示；默认人民币，可切美元。
- **筛选**：全部模型表内可按系列「只看选中 / 排除选中」，也可用发布日期起止筛选；系列/日期筛选会同步到图表、榜单和时间线。
- **Arena Elo**：LMArena 匿名 A/B 人类投票的 Bradley–Terry/Elo 分数，偏好 ≠ 正确率。
- **GPQA / SWE-bench / HLE / LiveCodeBench / AIME**：各自榜单的原始分数，缺失显示 —；Agent 类分数受 scaffold 影响。
- 发布时间优先保留具体到日的来源（OpenRouter / AA）；只有月份数据的型号会显示「（月）」，不会伪造具体日期。
- 榜单之间不可直接换算；页面保留各榜原始排名，不合成“唯一总榜”。

## 收录

- 15 家主力厂商：OpenAI、Anthropic、Google、Meta、xAI、Mistral、DeepSeek、阿里 Qwen、Moonshot Kimi、智谱 GLM、MiniMax、字节豆包/Seed、腾讯混元、百度文心、科大讯飞星火
- 2 家扩展：阶跃星辰、小米
- 其中 OpenAI / Anthropic / DeepSeek / 字节 / 智谱 / MiniMax / Kimi 尽量收全在售语言模型；其余厂商收代表型号
- 只收语言模型（输出含非文本的绘画/音乐/视频模型会被过滤），历史退役模型保留“已退役”标记

## 注意

- 页面默认人民币；国内厂商优先使用 `data/models-cny.json` 中维护的中国区官方人民币价；没有官方价的型号用 `≈` 表示按数据日汇率换算；海外美元价单独保留，切到美元时显示。
- 数据抓取失败时脚本会非零退出，保留旧 `data/models.json`；定时任务不应在失败时提交空数据。
- 价格和榜单会随官方调整变化；页面显示的是抓取时的快照，具体以来源为准。
- 官网链接检查：`node scripts/models/check-official-links.mjs` 会检查所有国内/国际 API 官网和官方价格页；401/403/429 视为登录或风控，网络超时单独标注，只有 404/410/5xx 才以非零退出。定时任务在价格检查后运行，发现明确断链就更新 `LAB_INFO` 或 `LAB_PRICE_URL`。
- 数据质量检查：`node scripts/models/check-data-quality.mjs` 校验重复型号、缺失字段、非法/未来发布日期、每个系列是否有最新标记、`models-cny.json` 覆盖是否命中、以及名称年份/月码与实际发布日期矛盾等；错误非零退出，可疑日期列为警告。已知日期异常写在 `RELEASE_OVERRIDES`（如 Pixtral Large 2502 的上架时间不能当发布日期），重复别名写在 `MODEL_ALIASES`（如 Grok Build 0.1 与 0.1 0616 合并）。
- 定时任务：每周一 09:00（Asia/Shanghai）运行 `node scripts/models/build-models.mjs`，随后运行 `node scripts/models/check-price-changes.mjs` 对比 HEAD 检查官方人民币价、换算价、美元价、汇率和新增/移除型号，再运行 `node scripts/models/check-official-links.mjs` 检查官网链接与 `node scripts/models/check-data-quality.mjs` 检查数据质量；有变动时在提交信息和汇报中列出，然后重建 `docs/` 并推送。
