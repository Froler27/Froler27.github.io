---
title: "游戏发展脉络"
description: "从实验室里的双人对战，到玩家也能制作和发布内容的游戏平台。沿着玩法、硬件和分发三条线，看看每一次变化给玩家和开发者带来了什么。"
layout: history
related: ["/games"]
history_range: "1962 — 2023"
history_lead: "从街机的一局，到开放世界的一次远行。沿着每次玩法跃迁，看看玩家获得了什么新的自由。"
summary: "这条时间轴可以沿三条线来读。玩法从单局对抗走向连续关卡和开放世界，设备从专用机扩展到家用机和手机，分发从场所与实体介质延伸到在线平台。每次变化都重新定义了玩家能做什么，也改变了开发者要交付什么。"
history_highlight: "real-time-3d"
---

{{< history-stage id="experiments" year="1962" period="1960 年代" label="实验室游戏" title="用计算机做可以反复玩的规则" >}}

1962 年，MIT 的团队在 PDP-1 上完成《Spacewar!》。两名玩家各自操纵飞船，在恒星引力下机动和交战。

1958 年布鲁克海文国家实验室的《Tennis for Two》已经展示了即时反馈的吸引力。玩家用控制器击球，在示波器上判断弹道。两台作品都需要为当时的专用设备设计输入和显示，能接触到这些设备的人很少。

《Spacewar!》把对战从反应测试变成了位置博弈。同样一次点火，靠近恒星时可以借引力改变航向，时机选错也可能失控。这种由几条一致规则反复产生新局面的做法，后来也成为许多竞技游戏和沙盒游戏的基础。

> **对开发的影响**　输入、模拟、显示组成实时循环。哪怕画面只有简洁的线条，只要规则允许试探、预测和反制，就能产生反复游玩的乐趣。

参考资料 · [The Strong · Spacewar!](https://www.museumofplay.org/games/spacewar/)、[Brookhaven · Tennis for Two](https://www.bnl.gov/about/history/firstvideo.php)、[计算机历史博物馆 · 图形与游戏时间轴](https://www.computerhistory.org/timeline/graphics-games/)

{{< /history-stage >}}

{{< history-stage id="arcade-console" year="1972" period="1970 年代" label="街机与家用机" title="走进街机厅与客厅" >}}

1972 年，Magnavox Odyssey 让玩家在家用电视上操作游戏，同年 Atari 的《Pong》通过投币街机触达公众。

Odyssey 使用电视屏幕，有些玩法还要配合彩色覆盖片与实体配件。街机则由运营者维护设备，玩家每次付费进入一局。屏幕两端的球拍、移动中的球和比分，让排队的人在旁观时就能学会基本规则。

随着街机厅兴起，玩家会比较分数、轮换对战，也会为了下一次挑战练习。家用机让同一台设备可以反复使用，游戏设计逐步有了空间去安排关卡进度、练习和长期目标。

> **对开发的影响**　投币模式强调快速理解、短局反馈和再次挑战。家用设备把游玩带进日常，为更长的游戏时段和多种玩法留下了空间。

参考资料 · [Smithsonian · Magnavox Odyssey](https://www.americanhistory.si.edu/collections/object/nmah_1302004)、[The Strong · Pong](https://www.museumofplay.org/games/pong/)、[计算机历史博物馆 · 图形与游戏时间轴](https://www.computerhistory.org/timeline/graphics-games/)

{{< /history-stage >}}

{{< history-stage id="side-scrolling" year="1985" period="1980 年代" label="2D 关卡设计" title="横向卷轴把一局游戏变成一段旅程" >}}

1985 年，《超级马力欧兄弟》登陆 Famicom。卷轴镜头把场景连续展开，跳跃、敌人、地形和道具可以按节奏组合。

镜头决定玩家什么时候看到挑战。走在平地上时，可以先看清敌人的速度和朝向，再遇到需要掌握起跳距离的坑。可见范围、地形宽度与奔跑速度一起决定了玩家有多少时间做判断。

从实现上看，地图可由重复的图块构成，角色与敌人使用独立的精灵。镜头移动时逐步读出地图数据，同一套地块和敌人行为可以通过重新组合做出不同关卡，有限的存储也能容纳更长的旅程。

> **对开发的影响**　关卡可以承担教学。先让玩家在低风险里学会一个动作，再用距离、高差和敌人组合提高难度。

参考资料 · [The Strong · Super Mario Bros.](https://www.museumofplay.org/games/super-mario-bros/)、[任天堂 · 马力欧 35 周年资料](https://www.nintendo.co.jp/ir/pdf/2020/200916.pdf#page=4)

{{< /history-stage >}}

{{< history-stage id="real-time-3d" year="1993" period="1990 年代" label="实时 3D" title="从平面布局走向可探索的三维空间" >}}

《DOOM》（1993）普及了第一人称射击、联机对战和玩家模组。《Quake》（1996）进一步采用完整的三维场景，并发展了在线对战。

《DOOM》的地图布局以二维平面为基础，每块区域另有地板与天花板高度，同一平面位置的房间无法按现代三维地图的方式任意叠放。《Quake》的三维关卡让玩家能在桥上、桥下和相互垂直的通道间交战，关卡设计开始同时考虑水平路线与垂直优势。

联网也引入了另一种延迟。服务器确认玩家位置需要时间，QuakeWorld 的客户端预测先根据本机输入模拟自己的移动，再按服务器状态校正。今天的动作游戏依然需要兼顾等待确认的准确性和操作的即时感。

> **对开发的影响**　视角、瞄准、空间定位和遮挡成为玩法的一部分。把渲染、碰撞、资源和网络从关卡内容中拆开，也让引擎更容易支撑不同作品。

参考资料 · [The Strong · DOOM](https://www.museumofplay.org/games/doom/)、[The Strong · Quake](https://www.museumofplay.org/games/quake/)、[John Carmack · QuakeWorld 开发记录](https://www.gamers.org/dEngine/quake/archive/a_aug96/0000.html)

{{< /history-stage >}}

{{< history-stage id="online-worlds" year="2003" period="2000 年代" label="在线世界与分发" title="玩家离开后，世界仍然运行" >}}

Steam 于 2003 年上线，推动 PC 游戏通过网络安装与更新。《魔兽世界》于 2004 年推出，以多人共享的世界承载组队、公会和持续更新。

数字分发和联网世界解决了不同的问题。Steam 把获取游戏、下载补丁和版本维护放到一个客户端里。大型多人在线游戏则要让同时在线的人看到协调一致的状态，并保存角色、物品和任务进度，供下一次登录继续使用。

副本和分区把部分空间分配给特定队伍，既能避免不同玩家的任务相互干扰，也给容量管理留下余地。补丁上线时，团队还要考虑旧角色数据是否可用、客户端与服务器版本是否匹配，以及异常时怎样回滚。

> **对开发的影响**　开发工作延伸到服务器、数据持久化、版本更新和社区运营。数字分发也让补丁与新增内容进入游戏的日常生命周期。

参考资料 · [Valve · Steam 20 周年](https://store.steampowered.com/sale/steam20)、[The Strong · World of Warcraft](https://www.museumofplay.org/games/world-of-warcraft/)

{{< /history-stage >}}

{{< history-stage id="mobile" year="2008" period="2008 年起" label="智能手机游戏" title="触屏和应用商店打开新的游玩场景" >}}

2008 年，Apple 推出 App Store。手机的触屏、随身携带和在线分发，让游戏进入通勤、排队等零碎的时间。

《愤怒的小鸟》是直观的例子。拉动和松手直接表达施力方向与时机，一次尝试很短，关卡又能用新障碍改变同一动作的结果。触屏位置、动作反馈和画面表达在这里几乎重合。

设备条件也塑造了游戏结构。来电或切到后台时，游戏要保留必要进度，返回后能迅速接着玩。面对各种屏幕和性能档位，界面需要留出相应的触碰空间，渲染也要控制耗电和发热。

> **对开发的影响**　手指遮挡、单手操作、中断恢复、耗电和设备差异都进入设计。短时反馈和长线进度可以在同一套循环里并存。

参考资料 · [Apple · App Store 十周年](https://www.apple.com/newsroom/2018/07/app-store-turns-10/)、[Apple App Store · Angry Birds 十周年](https://apps.apple.com/us/iphone/story/id1490639790)

{{< /history-stage >}}

{{< history-stage id="sandbox-live" year="2011" period="2010 年代" label="沙盒与持续运营" title="玩家开始创造自己的目标和内容" >}}

《Minecraft》在 2011 年发布正式版，用可改造的方块世界让建造和探索互相驱动。2017 年，《Fortnite》推出大逃杀模式，随后以赛季更新持续改变游戏内容。

培养创造性依靠的是规则之间可以复用。《Minecraft》里的红石元件原本可服务于门和机关，玩家把开关、信号与延时连起来，还能做出计时器或自动化装置。开发者提供基础行为，玩家用自己的目标决定这些行为如何组合。

赛季把内容变化安排到一段明确的时间里，玩家会因为地图、规则或任务变化重新探索。更新前需要处理老存档、物品和多人状态，更新后还要观察新规则是否破坏原有玩法。

> **对开发的影响**　沙盒依靠可组合的规则产生新玩法，赛季则通过有节奏的更新维持新鲜感。两者都要求团队长期处理内容、平衡和社区反馈。

参考资料 · [Mojang · Minecraft 简介](https://www.minecraft.net/en-us/about-minecraft)、[Epic · Fortnite 大逃杀公告](https://www.fortnite.com/news/announcing-fortnite-battle-royale)、[Xbox Wire · Minecraft 十五年节点回顾](https://news.xbox.com/en-us/2024/05/17/minecraft-15-years-most-important-moments/)

{{< /history-stage >}}

{{< history-stage id="open-worlds" year="2017" period="2017" label="开放世界" title="让环境规则成为探索的一部分" >}}

《塞尔达传说 旷野之息》让攀爬、滑翔、物理与元素反应共同参与探索。同一处地形和道具可以被玩家用来解决不同问题。

攀爬让山坡和峭壁成为路线，滑翔又能把高处变成通往远处的起点。体力、天气和地形会改变路线是否划算，玩家可以先找一处高地观察，再决定要不要直奔视野里的目标。

火与草地、气流与滑翔之类的互动可以跨地点复用，使作者搭好的场景产生多种解法。开发和测试时需要区分两类问题。流送与细节层级负责让世界持续显示，规则组合测试负责确认玩家用意料之外的顺序也能继续游玩。

> **对开发的影响**　广阔地图需要地标帮助玩家判断方向，也需要资源流送控制内存和加载延迟。通用规则越多，开发团队越需要测试它们的组合和极端情况。

参考资料 · [Nintendo · GDC 设计演讲](https://www.youtube.com/watch?v=QyMsF31NdNc)

{{< /history-stage >}}

{{< history-stage id="creator-platforms" year="2023" period="2020 年代" label="创作平台" title="把编辑、测试与发布连成一个流程" >}}

2023 年，Epic 发布 Fortnite 虚幻编辑器（UEFN）公开测试版，让创作者制作、联机测试，并把体验直接发布到 Fortnite。

独立的编辑器、运行环境与发行渠道之间常需要手动搬运版本。UEFN 把内容制作、组队测试、发布放进同一流程。Roblox Studio 和体验发布体系也体现了类似的分工，创作者交付可玩内容，平台提供运行、传播与部分服务能力。

这会把许多引擎问题变成平台约定。例如发布时如何检查资源和内存预算，创作工具更新时怎样保持旧内容可运行，玩家进入之前如何判断作品适合自己。内容越容易制作，查找、版本支持和质量审核就越重要。

> **对开发的影响**　当游戏同时承载许多创作者的作品，平台也要提供运行时约束、发布审核和内容发现。编辑器和游戏大厅由此成为同一套体验的两端。

参考资料 · [Epic · UEFN 发布公告](https://www.fortnite.com/news/unreal-editor-for-fortnite-and-creator-economy-2-0-are-here-new-worlds-await)、[Roblox Creator Hub · 制作与发布体验](https://create.roblox.com/docs/experiences)

{{< /history-stage >}}
