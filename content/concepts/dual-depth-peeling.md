---
title: "双重深度剥离"
description: "双重深度剥离每轮从尚未处理的区间同时取最近和最远两层。"
---

## 要点

- 算法维护每个像素剩余的深度范围，并分别累计前侧和后侧颜色。
- 奇数层剩到最后一层时，必须只合成一次。

## 例子

五层玻璃可用三轮取层，前两轮各取两端，第三轮只取中间层。

## 易错点

轮数统计与总 Pass 数不同。实际管线还可能有深度范围初始化和最终合成。


## 参考资料

- [NVIDIA · Dual Depth Peeling 原文](https://developer.download.nvidia.com/SDK/10/opengl/src/dual_depth_peeling/doc/DualDepthPeeling.pdf)
