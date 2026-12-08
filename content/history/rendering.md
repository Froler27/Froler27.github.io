---
title: "渲染发展脉络"
description: "从交互式线框、光栅化与离线路径追踪，到现代 GPU 的混合渲染。围绕可见性、光照与帧预算，理解今天的实时渲染管线从何而来。"
layout: history
related: ["/posts/法线矩阵","/posts/OIT三代方案","/knowledge","/tools/shader-lab"]
history_range: "1963 — 2023"
history_lead: "从线框到光线追踪，每一代渲染器都在回答同一个问题。有限的帧预算，怎样换来更好的画面？"
summary: "可以用三个问题串起这条时间轴。哪些表面可见，材料怎样响应光，整个过程能否赶在下一帧前完成？光栅化、路径追踪与 GPU 驱动分别从这些问题切入，今天的渲染器常把几条路线组合起来。"
history_highlight: "hybrid-rendering"
---

{{< history-stage id="interactive-graphics" year="1963" period="1960 年代" label="交互图形" title="图形从静态输出变成可操作的对象" >}}

1963 年，Ivan Sutherland 在 Sketchpad 中通过光笔操作几何图形，并用约束表达线段之间的关系。

例如两条线段要保持相接，系统可以保存连接关系。用户拖动其中一个点时，程序需要同时更新受影响的几何。交互的难点一部分来自如何求约束，另一部分来自怎样尽快重画并让变化看起来连续。

这也建立了今天仍能看到的分工。建模器和场景编辑器保存稳定的对象关系，视口把某一时刻的状态变成画面。相同场景可以切换相机或显示方式，作者的编辑对象依然保持一致。

> **对开发的影响**　图形系统要保存可编辑的几何和约束，同时及时反馈输入。数据表示和显示过程由此可以独立设计。

参考资料 · [MIT · Sketchpad 论文](https://dspace.mit.edu/entities/publication/b5e8025c-c8b2-4843-84e0-76db824e07e6)

{{< /history-stage >}}

{{< history-stage id="surface-shading" year="1971" period="1970 年代" label="曲面与着色" title="让低面数模型呈现平滑曲面" >}}

Gouraud 在 1971 年提出插值顶点处的光照结果。Phong 在 1975 年描述了另一条路线，先在表面插值法线，再计算着色。

当镜面高光恰好出现在三角形内部，三个顶点可能都很暗。Gouraud 方法插值这三个光照值，高光容易丢失。Phong 方法先估计内部位置的法线，再使用它计算光照，更容易保留高光的形状。

这里的平滑发生在光照上，模型轮廓仍由原有几何决定。这就是为什么现代渲染器经常同时用平滑法线或法线贴图表达表面细节，再按可见轮廓和距离决定需要多少几何。

> **对开发的影响**　渲染器可以用有限的多边形描绘平滑表面。逐片元求光照的计算量更高，但能保留小面积的镜面高光。这类画质和成本的选择延续到了现代着色器。

参考资料 · [IEEE · Continuous Shading of Curved Surfaces](https://page.mi.fu-berlin.de/block/htw-lehre/wise2012_2013/bel_und_rend/skripte/gouraud1971.pdf)、[ACM · Illumination for Computer Generated Pictures](https://doi.org/10.1145/360825.360839)

{{< /history-stage >}}

{{< history-stage id="light-transport" year="1980" period="1980 年代" label="离线光传输" title="用射线和积分描述光如何到达相机" >}}

Whitted 在 1980 年展示递归射线如何处理阴影、镜面反射和折射。Kajiya 在 1986 年提出渲染方程，并讨论用蒙特卡洛方法估算光传输。

渲染方程从一个表面点出发，将自发光和各个方向来的反射贡献相加。射线求交告诉我们下一段路径能到哪里，材质决定这一段怎样反射或透射，采样策略决定把计算优先花在哪些方向。

影视离线渲染曾同时发展多种路线。Pixar 的 REYES 方案强调将复杂表面细分成微多边形并高效着色。随着场景复杂度与算力变化，生产渲染也逐步吸收光线追踪和更完整的光传输。

> **对开发的影响**　光线追踪解决射线如何和场景相交，路径追踪用随机路径估计光能传递。采样量有限时会产生噪声，采样和降噪因此左右画质与成本。

参考资料 · [ACM · Whitted 论文](https://doi.org/10.1145/358876.358882)、[ACM · The Rendering Equation](https://doi.org/10.1145/15886.15902)、[Pixar · RenderMan 的演进](https://renderman.pixar.com/the-evolution-of-renderman)

{{< /history-stage >}}

{{< history-stage id="rasterization" year="1992" period="1990 年代" label="光栅化与固定管线" title="把三角形高效转成屏幕像素" >}}

以 1992 年的 OpenGL 为代表，图形 API 逐步标准化实时渲染。常见流程把几何投影到屏幕，用光栅化计算覆盖范围，再以深度测试决定哪些片元可见。

一个常见例子是两片三角形在屏幕上重叠。光栅器先判断三角形覆盖哪些像素，再为片元插值深度及纹理坐标。深度缓冲保存当前通过比较的值，后来的片元可以据此判断应不应该覆盖已有颜色。

这条路径擅长计算从相机直接看到的表面。反射、物体投下的阴影和透明层叠需要额外策略。比如透明混合需要知道颜色层的顺序，只保留最近不透明表面的深度就无法给出全部信息。

> **对开发的影响**　固定功能阶段可以用专用硬件获得高吞吐，着色主要依赖 API 暴露的组合与参数。三角形光栅化和深度测试也成为后来可编程管线的基础。

参考资料 · [W3C 研讨会 · 图形 API 时间线](https://www.w3.org/2022/09/hangzhou/cwig/slides/guyang.pdf#page=4)、[Khronos · OpenGL 规范索引](https://registry.khronos.org/OpenGL/index_gl.php)

{{< /history-stage >}}

{{< history-stage id="programmable-shaders" year="2004" period="2000 年代" label="可编程着色" title="把光照和材质写成 GPU 程序" >}}

顶点和片元着色器逐渐普及。OpenGL 2.0 在 2004 年纳入 GLSL，开发者可以编写自己的顶点变换与逐片元着色。

以法线贴图为例，顶点着色器提供插值所需的数据，片元着色器采样纹理，把法线变到统一空间后再做光照。模型可以保留较粗的几何，镜头下仍能看见布料纹理、石砖缝隙等表面细节。

延迟着色把材质和灯光的工作拆成两段。几何阶段先留下可见表面的法线和材质参数，灯光阶段只处理光源覆盖的区域。它在大量局部灯光下很有用，但透明层、抗锯齿和显存带宽会影响具体选择。

> **对开发的影响**　法线贴图、阴影贴图以及多种材质和风格可以共享同一套 GPU 管线。延迟着色则先记录屏幕可见表面的属性，再集中计算光照，代价包括 G-buffer 的读写带宽。

参考资料 · [Khronos · OpenGL 2.0 规范](https://registry.khronos.org/OpenGL/specs/gl/glspec20.pdf)、[NVIDIA GPU Gems 2 · S.T.A.L.K.E.R. 的延迟着色](https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-9-deferred-shading-stalker)

{{< /history-stage >}}

{{< history-stage id="physical-materials" year="2012" period="2010 年代前期" label="基于物理的材质" title="让同一套材质在不同灯光下保持一致" >}}

Disney 在 2012 年分享生产中的 BRDF 模型。Epic 在 2013 年介绍 UE4 的实时方案，采用微表面模型并结合环境光照，使材质参数更容易在不同场景中复用。

可以把粗糙度理解成对微观表面朝向分布的控制。粗糙度低时，反射集中，灯的高光更小也更锐利。粗糙度高时，同样的入射光会分散到更多方向，反射边缘随之变宽。

这对材质管线的意义很具体。制作一块金属时，美术可以先描述颜色、金属度与粗糙度，再用室内外的不同灯光验证。实时端常把昂贵的环境光积分拆成预滤波纹理和查表，换取可控的帧内计算量。

> **对开发的影响**　粗糙度、金属度等参数让材质制作具备统一约定。渲染器需要协同处理直接光、IBL、HDR 和曝光，才能在有限的预算里保持一致的观感。

参考资料 · [Disney · Physically-Based Shading](https://www.disneyanimation.com/publications/physically-based-shading-at-disney/)、[Epic · Real Shading in Unreal Engine 4](https://blog.selfshadow.com/publications/s2013-shading-course/karis/s2013_pbs_epic_slides.pdf)

{{< /history-stage >}}

{{< history-stage id="explicit-apis" year="2016" period="2015–2016" label="显式 GPU 控制" title="引擎接管资源状态、同步与命令提交" >}}

D3D12 和 Vulkan 让应用更直接地管理 GPU 工作。Vulkan 1.0 于 2016 年发布，面向显式资源管理和多线程命令录制。

假设 Pass A 把法线写入颜色附件，Pass B 又把它当纹理采样。引擎既要安排谁先执行，也要确保写入对后续读取可见。若资源使用方式需要转换，还得声明相应的布局变化。盲目放宽屏障会等待过多工作，漏掉依赖则可能让错误只在某些设备上出现。

RenderGraph 将资源读写放在 Pass 的接口上，使编译阶段能看出哪张纹理何时产生、最后一次使用在何处，以及某些任务有没有机会并行。这样可以从整帧安排资源和同步，而每个 Pass 仍专注自己的计算。

> **对开发的影响**　引擎要正确处理队列依赖、可见性和资源生命周期。RenderGraph 通过声明各 Pass 的读写关系，为插入屏障、复用临时资源和组织执行顺序提供依据。

参考资料 · [Khronos · Vulkan 1.0 发布公告](https://www.khronos.org/news/press/khronos-releases-vulkan-1-0-specification)、[Khronos · Vulkan 同步示例](https://docs.vulkan.org/guide/latest/synchronization_examples.html)、[Epic · Unreal Render Dependency Graph](https://dev.epicgames.com/documentation/en-us/unreal-engine/render-dependency-graph-in-unreal-engine)

{{< /history-stage >}}

{{< history-stage id="hybrid-rendering" year="2018" period="2018 年起" label="混合渲染" title="光栅化、射线与时域重建共享帧预算" >}}

Microsoft 在 2018 年公布 DirectX Raytracing。游戏可用光栅化处理主要可见性，再用有限的射线预算补充阴影、反射或间接光。2020 年发布的 DLSS 2.0 展示了利用低分辨率帧和历史信息重建图像的路线。

屏幕空间反射可以直接使用已经画出的颜色和深度，成本容易控制。反射方向指向画面外或被遮挡时，所需信息就可能缺失。引擎可对这部分区域发射射线，或用环境探针补足，再把不同结果组合成一帧画面。

降噪和时域重建会利用空间邻居及历史样本。ReSTIR 的实时直接光方案也复用邻近像素与相邻帧的候选光源样本，给许多灯光的场景节省评估预算。历史数据怎样重投影、哪些采样应该丢弃，直接影响运动中的稳定性。

> **对开发的影响**　减少每帧采样可以提高性能，但对运动向量、历史拒绝和降噪提出更高要求。快速运动、遮挡变化和细线尤其适合用来检查重影与闪烁。

参考资料 · [Microsoft · DirectX Raytracing](https://devblogs.microsoft.com/directx/announcing-microsoft-directx-raytracing/)、[NVIDIA · DLSS 2.0](https://www.nvidia.com/en-us/geforce/news/nvidia-dlss-2-0-a-big-leap-in-ai-rendering/)、[SIGGRAPH · ReSTIR 原始论文](https://doi.org/10.1145/3386569.3392481)

{{< /history-stage >}}

{{< history-stage id="scene-scale" year="2022" period="2020 年代" label="大场景与浏览器 GPU" title="GPU 管线扩展到更复杂的场景和更多终端" >}}

UE5 正式版于 2022 年发布，Nanite 用虚拟化几何管理高密度网格，Lumen 处理动态全局光照和反射。2023 年，Chrome 113 开始提供 WebGPU，把现代图形和计算管线带到浏览器。

大场景的典型流程是将网格拆成可独立处理的簇，按视锥、遮挡和屏幕尺度选择需要的簇，再流送相关数据。把部分筛选和绘制命令生成交给 GPU，可以让 CPU 少做逐对象提交，同时也把更多工作交给显存和带宽预算。

浏览器端的另一条线从 2011 年的 WebGL 1.0 延续到 WebGPU。WebGL 推广了网页里的可编程图形，WebGPU 提供了显式管线、资源绑定和通用计算接口。可以用站内 Shader Lab 观察顶点与片元着色的基础，本地再尝试把可见性筛选写成计算任务。

> **对开发的影响**　GPU 驱动的可见性筛选、流式几何与间接绘制可以缓解大场景的 CPU 提交压力。桌面与浏览器仍要根据平台能力分别分配显存、带宽和计算预算。

参考资料 · [Epic · Unreal Engine 5 正式发布](https://www.epicgames.com/site/news/epic-games-releases-unreal-engine-5-for-all-creators?lang=en-US)、[Chrome · WebGPU 发布说明](https://developer.chrome.com/blog/webgpu-release)、[Khronos · WebGL 1.0 发布公告](https://www.khronos.org/news/permalink/khronos-releases-webgl-1.0-specification-to-bring-accelerated-3d-graphics-t)

{{< /history-stage >}}
