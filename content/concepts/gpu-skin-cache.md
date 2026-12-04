---
title: "GPU 蒙皮缓存"
description: "GPU 蒙皮缓存把变形顶点写入缓冲区，使后续绘制可以直接复用。"
---

## 要点

- UE 的 Compute Skin Cache 可缓存位置和法线、切线相关的结果，并交给绘制路径使用。
- 是否启用取决于引擎配置、渲染路径、网格和可用内存。

## 例子

阴影 Pass 和颜色 Pass 使用相同姿态时，可以从同一份缓存读取变形位置。

## 易错点

缓存有构建与存储成本。分析收益时应测量 GPU 时间、写带宽和被省掉的重复变形。


## 参考资料

- [Epic · Skeletal Mesh Rendering Paths](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine)
