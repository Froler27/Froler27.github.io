---
title: "渲染发展脉络"
description: "从交互式线框、光栅化与离线路径追踪，到现代 GPU 的混合渲染。围绕可见性、光照与帧预算，理解今天的实时渲染管线从何而来。"
layout: history
related: ["/posts/法线矩阵","/posts/OIT三代方案","/knowledge"]
history_range: "1963 — 2023"
history_lead: "从线框到光线追踪，每一代渲染器都在回答同一个问题。有限的帧预算，怎样换来更好的画面？"
history_highlight: "hybrid-rendering"
---

{{< history-stage id="interactive-graphics" year="1963" period="1960 年代" label="交互图形" title="图形从静态输出变成可操作的对象" >}}

1963 年，Ivan Sutherland 在 Sketchpad 中通过光笔操作几何图形，并用约束表达线段之间的关系。

> **对开发的影响**　图形系统要保存可编辑的几何和约束，同时及时反馈输入。数据表示和显示过程由此可以独立设计。

参考资料 · [MIT · Sketchpad 论文](https://dspace.mit.edu/entities/publication/b5e8025c-c8b2-4843-84e0-76db824e07e6)

{{< /history-stage >}}

{{< history-stage id="surface-shading" year="1971" period="1970 年代" label="曲面与着色" title="让低面数模型呈现平滑曲面" >}}

Gouraud 在 1971 年提出插值顶点处的光照结果。Phong 在 1975 年描述了另一条路线，先在表面插值法线，再计算着色。

> **对开发的影响**　渲染器可以用有限的多边形描绘平滑表面。逐片元求光照的计算量更高，但能保留小面积的镜面高光。这类画质和成本的选择延续到了现代着色器。

参考资料 · [IEEE · Continuous Shading of Curved Surfaces](https://page.mi.fu-berlin.de/block/htw-lehre/wise2012_2013/bel_und_rend/skripte/gouraud1971.pdf)、[ACM · Illumination for Computer Generated Pictures](https://doi.org/10.1145/360825.360839)

{{< /history-stage >}}

{{< history-stage id="light-transport" year="1980" period="1980 年代" label="离线光传输" title="用射线和积分描述光如何到达相机" >}}

Whitted 在 1980 年展示递归射线如何处理阴影、镜面反射和折射。Kajiya 在 1986 年提出渲染方程，并讨论用蒙特卡洛方法估算光传输。

> **对开发的影响**　光线追踪解决射线如何和场景相交，路径追踪用随机路径估计光能传递。采样量有限时会产生噪声，采样和降噪因此左右画质与成本。

参考资料 · [ACM · Whitted 论文](https://doi.org/10.1145/358876.358882)、[ACM · The Rendering Equation](https://doi.org/10.1145/15886.15902)

{{< /history-stage >}}

{{< history-stage id="rasterization" year="1992" period="1990 年代" label="光栅化与固定管线" title="把三角形高效转成屏幕像素" >}}

以 1992 年的 OpenGL 为代表，图形 API 逐步标准化实时渲染。常见流程把几何投影到屏幕，用光栅化计算覆盖范围，再以深度测试决定哪些片元可见。

> **对开发的影响**　固定功能阶段可以用专用硬件获得高吞吐，着色主要依赖 API 暴露的组合与参数。三角形光栅化和深度测试也成为后来可编程管线的基础。

参考资料 · [W3C 研讨会 · 图形 API 时间线](https://www.w3.org/2022/09/hangzhou/cwig/slides/guyang.pdf#page=4)

{{< /history-stage >}}

{{< history-stage id="programmable-shaders" year="2004" period="2000 年代" label="可编程着色" title="把光照和材质写成 GPU 程序" >}}

顶点和片元着色器逐渐普及。OpenGL 2.0 在 2004 年纳入 GLSL，开发者可以编写自己的顶点变换与逐片元着色。

> **对开发的影响**　法线贴图、阴影贴图以及多种材质和风格可以共享同一套 GPU 管线。延迟着色则先记录屏幕可见表面的属性，再集中计算光照，代价包括 G-buffer 的读写带宽。

参考资料 · [Khronos · OpenGL 2.0 规范](https://registry.khronos.org/OpenGL/specs/gl/glspec20.pdf)

{{< /history-stage >}}

{{< history-stage id="physical-materials" year="2012" period="2010 年代前期" label="基于物理的材质" title="让同一套材质在不同灯光下保持一致" >}}

Disney 在 2012 年分享生产中的 BRDF 模型。Epic 在 2013 年介绍 UE4 的实时方案，采用微表面模型并结合环境光照，使材质参数更容易在不同场景中复用。

> **对开发的影响**　粗糙度、金属度等参数让材质制作具备统一约定。渲染器需要协同处理直接光、IBL、HDR 和曝光，才能在有限的预算里保持一致的观感。

参考资料 · [Disney · Physically-Based Shading](https://www.disneyanimation.com/publications/physically-based-shading-at-disney/)、[Epic · Real Shading in Unreal Engine 4](https://blog.selfshadow.com/publications/s2013-shading-course/karis/s2013_pbs_epic_slides.pdf)

{{< /history-stage >}}

{{< history-stage id="explicit-apis" year="2016" period="2015–2016" label="显式 GPU 控制" title="引擎接管资源状态、同步与命令提交" >}}

D3D12 和 Vulkan 让应用更直接地管理 GPU 工作。Vulkan 1.0 于 2016 年发布，面向显式资源管理和多线程命令录制。

> **对开发的影响**　引擎要正确处理队列依赖、可见性和资源生命周期。RenderGraph 通过声明各 Pass 的读写关系，为插入屏障、复用临时资源和组织执行顺序提供依据。

参考资料 · [Khronos · Vulkan 1.0 发布公告](https://www.khronos.org/news/press/khronos-releases-vulkan-1-0-specification)

{{< /history-stage >}}

{{< history-stage id="hybrid-rendering" year="2018" period="2018 年起" label="混合渲染" title="光栅化、射线与时域重建共享帧预算" >}}

Microsoft 在 2018 年公布 DirectX Raytracing。游戏可用光栅化处理主要可见性，再用有限的射线预算补充阴影、反射或间接光。2020 年发布的 DLSS 2.0 展示了利用低分辨率帧和历史信息重建图像的路线。

> **对开发的影响**　减少每帧采样可以提高性能，但对运动向量、历史拒绝和降噪提出更高要求。快速运动、遮挡变化和细线尤其适合用来检查重影与闪烁。

参考资料 · [Microsoft · DirectX Raytracing](https://devblogs.microsoft.com/directx/announcing-microsoft-directx-raytracing/)、[NVIDIA · DLSS 2.0](https://www.nvidia.com/en-us/geforce/news/nvidia-dlss-2-0-a-big-leap-in-ai-rendering/)

{{< /history-stage >}}

{{< history-stage id="scene-scale" year="2022" period="2020 年代" label="大场景与浏览器 GPU" title="GPU 管线扩展到更复杂的场景和更多终端" >}}

UE5 正式版于 2022 年发布，Nanite 用虚拟化几何管理高密度网格，Lumen 处理动态全局光照和反射。2023 年，Chrome 113 开始提供 WebGPU，把现代图形和计算管线带到浏览器。

> **对开发的影响**　GPU 驱动的可见性筛选、流式几何与间接绘制可以缓解大场景的 CPU 提交压力。桌面与浏览器仍要根据平台能力分别分配显存、带宽和计算预算。

参考资料 · [Epic · Unreal Engine 5 正式发布](https://www.epicgames.com/site/news/epic-games-releases-unreal-engine-5-for-all-creators?lang=en-US)、[Chrome · WebGPU 发布说明](https://developer.chrome.com/blog/webgpu-release)

{{< /history-stage >}}
