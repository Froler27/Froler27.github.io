---
title: "AI 发展脉络"
description: "从手写规则与搜索，到从数据学习、从反馈改进，再到用模型调用工具。沿着知识表示、训练和执行三条线，理解 AI 能力如何变化。"
layout: history
related: ["/models"]
history_range: "1950 — 2025"
history_lead: "从人写规则，到模型学习，再到模型调动工具。沿时间轴看看，机器从哪一步开始能自己做下一步。"
history_highlight: "transformer"
---

{{< history-stage id="foundations" year="1950" period="1950 年代" label="学科形成" title="把机器智能变成可以研究的问题" >}}

图灵在 1950 年用模仿游戏讨论如何判断机器的智能。1955 年的提案使用了「人工智能」一词，次年达特茅斯暑期研讨会举行。

> **对开发的影响**　从一开始，研究者就沿着不同方向探索，包括符号推理、搜索、神经网络和机器学习。它们针对的任务和所需的证据各有差异。

参考资料 · [Stanford AI100 · AI 简史](https://ai100.stanford.edu/reports/2016-report/appendix-i-short-history-ai)、[达特茅斯研讨会原始提案](https://www-formal.stanford.edu/jmc/history/dartmouth/dartmouth.html)

{{< /history-stage >}}

{{< history-stage id="symbolic-ai" year="1960s" period="1960–1980 年代" label="符号与专家系统" title="用知识库和规则模拟领域推理" >}}

以 MYCIN 为代表的专家系统把领域知识写成规则，通过推理引擎处理输入。符号方法可逐步展示推理链，但知识库的维护和迁移需要持续投入。产业预期和投入几次回落，研究史上常称为「AI 寒冬」。

> **对开发的影响**　明确规则适合边界稳定的任务。随着问题范围扩大，手工收集知识、处理例外和应对不完整输入成为瓶颈。

参考资料 · [Stanford AI100 · AI 简史](https://ai100.stanford.edu/reports/2016-report/appendix-i-short-history-ai)、[IBM · 人工智能发展史](https://www.ibm.com/think/topics/history-of-artificial-intelligence)

{{< /history-stage >}}

{{< history-stage id="statistical-learning" year="1997" period="1990–2000 年代" label="统计学习与搜索" title="从样本估计规律，搜索技术并行发展" >}}

统计方法在语音识别、分类等任务中扩大应用，通过样本学习参数并衡量泛化。同时，1997 年的 Deep Blue 以棋局搜索和评估函数在比赛中击败国际象棋世界冠军卡斯帕罗夫。

> **对开发的影响**　识别和预测依赖数据覆盖与评测设计。有明确规则的决策任务则能用搜索探索候选动作，再借助启发式或学习模型做评估。

参考资料 · [Stanford AI100 · AI 简史](https://ai100.stanford.edu/reports/2016-report/appendix-i-short-history-ai)、[IBM Research · Deep Blue](https://research.ibm.com/publications/deep-blue)

{{< /history-stage >}}

{{< history-stage id="deep-learning" year="2012" period="2012–2016" label="深度学习与强化学习" title="网络从数据中学习表示和决策依据" >}}

2012 年，AlexNet 在 ImageNet 图像分类上取得显著进展。2016 年，AlphaGo 在对阵李世石的比赛中获胜，把策略网络、价值网络和蒙特卡洛树搜索结合起来。

> **对开发的影响**　卷积网络可以学习图像特征，策略和价值网络可以引导搜索。算力、数据和训练方法的组合决定模型在哪类任务上有效。

参考资料 · [NeurIPS · AlexNet 原始论文](https://papers.neurips.cc/paper/2012/hash/c399862d3b9d6b76c8436e924a68c45b-Abstract.html)、[Google DeepMind · AlphaGo](https://deepmind.google/research/alphago/)

{{< /history-stage >}}

{{< history-stage id="transformer" year="2017" period="2017 年起" label="Transformer 与预训练" title="从专用模型走向可适配多种任务的模型" >}}

2017 年的《Attention Is All You Need》提出 Transformer，以注意力处理序列关系。后来的语言模型利用大规模预训练学习语言规律，再用微调或上下文示例适应不同任务。

> **对开发的影响**　开发者可以在共享模型上更换任务指令和示例。上下文长度、训练数据和任务评测，成为判断模型能否可靠使用的条件。

参考资料 · [Transformer 原始论文](https://arxiv.org/abs/1706.03762)、[NeurIPS · Language Models are Few-Shot Learners](https://papers.nips.cc/paper/2020/hash/1457c0d6bfcb4967418bfb8ac142f64a-Abstract.html)

{{< /history-stage >}}

{{< history-stage id="generative-ai" year="2020" period="2020–2023" label="生成式与多模态 AI" title="生成内容与自然语言交互成为产品能力" >}}

2020 年的 DDPM 论文展示了逐步去噪生成图像。2022 年推出的 ChatGPT 让用户用对话给模型指定任务。图文模型也逐步把图像理解和语言问答放进同一个交互流程。

> **对开发的影响**　创作流程可以从提示、参考图和草稿开始，随后由人调整与验证。语言模型、扩散模型和图文模型各有擅长的输入和输出。

参考资料 · [NeurIPS · DDPM 论文](https://proceedings.neurips.cc/paper/2020/hash/4c5bcfec8584af0d967f1ab10179ca4b-Abstract.html)、[OpenAI · ChatGPT 发布说明](https://openai.com/index/chatgpt/)、[OpenAI · GPT-4 技术报告](https://arxiv.org/abs/2303.08774)

{{< /history-stage >}}

{{< history-stage id="agents" year="2025" period="2020 年代中期" label="工具调用与 Agent" title="让模型在工具反馈下完成多步任务" >}}

工具调用把模型接到搜索、文件、编辑器和测试执行器上。2025 年发布的 Codex 云端预览展示了从代码仓库读取上下文、修改代码、运行验证，再提交改动供人审阅的流程。

> **对开发的影响**　在游戏开发中，可以把一次关卡调整组织成读取场景、应用改动、运行引擎、检查截图或日志、回传结果。可复现的测试和可审阅的变更让这条流程更可靠。

参考资料 · [OpenAI · Codex 发布说明](https://openai.com/index/introducing-codex/)

{{< /history-stage >}}
