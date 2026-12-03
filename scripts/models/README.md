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
| `data/models-extra.json` | 不在上述目录中的型号（豆包、星火、Step 等） | 手工维护，注明来源/折算汇率 |

## 口径

- **AA 智能指数**：Artificial Analysis Intelligence Index，综合 agentic、coding、long-context、knowledge 等评测；同一基础型号取最高推理档位。
- **单任务成本**：AA 评测套件完成一个任务的平均账单成本（含 reasoning token），不是聊天场景的固定单价。
- **混合价格**：输入:输出 = 3:1 的每百万 token 价格，缓存和 batch 另计。
- **Arena Elo**：LMArena 匿名 A/B 人类投票的 Bradley–Terry/Elo 分数，偏好 ≠ 正确率。
- **GPQA / SWE-bench / HLE / LiveCodeBench / AIME**：各自榜单的原始分数，缺失显示 —；Agent 类分数受 scaffold 影响。
- 榜单之间不可直接换算；页面保留各榜原始排名，不合成“唯一总榜”。

## 收录

- 15 家主力厂商：OpenAI、Anthropic、Google、Meta、xAI、Mistral、DeepSeek、阿里 Qwen、Moonshot Kimi、智谱 GLM、MiniMax、字节豆包/Seed、腾讯混元、百度文心、科大讯飞星火
- 2 家扩展：阶跃星辰、小米
- 其中 OpenAI / Anthropic / DeepSeek / 字节 / 智谱 / MiniMax / Kimi 尽量收全在售语言模型；其余厂商收代表型号
- 只收语言模型（输出含非文本的绘画/音乐/视频模型会被过滤），历史退役模型保留“已退役”标记

## 注意

- `data/models-extra.json` 里的美元价格是从人民币按 1 USD≈7.2 CNY 折算的近似值，`note` 中注明原始价格。
- 数据抓取失败时脚本会非零退出，保留旧 `data/models.json`；定时任务不应在失败时提交空数据。
- 价格和榜单会随官方调整变化；页面显示的是抓取时的快照，具体以来源为准。
- 定时任务：每周一 09:00（Asia/Shanghai）运行 `node scripts/models/build-models.mjs`，检查 diff 后重建 `docs/` 并推送。
