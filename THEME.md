# 站点视觉与交互（v2）

这次改版没有动 PaperMod 主题子模块，全部以「项目覆盖层」实现。换主题版本或升级 PaperMod 都不会冲掉这些改动。

## 文件分工

| 路径 | 作用 |
|------|------|
| `assets/css/extended/custom-base.css` | 设计令牌（颜色/字体/圆角/阴影）、页面底色光晕与蓝图网格、通用按钮/标签/卡片、页脚、入场动画、可访问性 |
| `assets/css/extended/custom-header.css` | 吸顶磨砂导航、菜单悬停下划线、主题切换按钮、移动端导航 |
| `assets/css/extended/custom-home.css` | 首页 Hero、关键词跑马灯、笔记卡片流、交互实验卡、关于条、响应式 |
| `assets/css/extended/custom-article.css` | 文章页 / 列表页 / 标签 / 搜索 / 404 的排版与组件 |
| `assets/css/extended/custom-graph.css` | 知识图谱页：舞台、工具栏、悬浮卡、领域/文章索引 |
| `assets/css/extended/custom-models.css` | 模型雷达页：斩杀线画布、筛选栏、榜单、时间线、对比表、详情抽屉 |
| `assets/js/custom/site.js` | 滚动进度、导航态、入场动画、数字滚动、卡片光斑、主题切换过渡、外链安全属性 |
| `assets/js/custom/hero-init.js` | 读取主题色并初始化 Hero 背景、跟随明暗主题重绘 |
| `assets/js/custom/hero-gl.js` | Hero 的 WebGL 场景（线框立方体 + 透视地面 + 浮尘），含降级与性能保护 |
| `assets/js/custom/knowledge-graph.js` | 知识图谱的力导向布局、缩放/平移/拖拽、悬停详情、筛选搜索、点击跳文章 |
| `assets/js/custom/models-radar.js` | 模型雷达：斩杀线、榜单、发布时间线、筛选、对比与详情抽屉 |
| `layouts/index.html` | 自定义首页结构（替代主题的 home 列表） |
| `layouts/knowledge.html` | 知识图谱页：读取 `data/knowledge.yaml`，渲染画布数据 JSON + 无 JS 索引 |
| `layouts/models.html` | 模型雷达页：读取 `data/models.json`，渲染图表容器 / 无 JS 表格 |
| `layouts/_partials/post_card.html` | 首页笔记卡片 |
| `layouts/baseof.html` | 仅加 body 类型类名、滚动进度条、跳到正文链接 |
| `layouts/_partials/extend_head.html` | js 标记、KaTeX（沿用）、theme-color |
| `layouts/_partials/extend_footer.html` | 交互脚本打包加载（Hero / 图谱 / 模型雷达脚本按页面条件加载） |
| `assets/js/custom/search-query.js` | 搜索页读取 `?q=` 自动填充并触发结果；404 页搜索框提交后直接进入结果 |
| `layouts/_default/404.html` | 中文 404 页：返回首页、模型雷达、知识讲解、工具、游戏和搜索入口 |
| `layouts/_partials/templates/schema_json.html` | 覆盖主题 JSON-LD：首页 Organization + WebSite（含 `SearchAction` 指向 `/search/?q=`）、文章 BlogPosting、概念 DefinedTerm、工具/游戏 WebApplication、其它 WebPage，不输出零日期 |

> 注意：`resources.Match "css/extended/*.css"` 按文件名升序拼接，实际顺序是
> `custom-article` → `custom-base` → `custom-graph` → `custom-header` → `custom-home` → `custom-models`。
> 文章页规则因此统一用 `.post-single` / `.main` 前缀提高优先级；基础、导航、首页
> 在其后加载，可直接覆盖基础样式。新增 CSS 文件时请沿用这个约定。

## 设计令牌

改颜色只需要动 `custom-base.css` 顶部的 `:root` 与 `:root[data-theme="dark"]`：

- 品牌主色 `--accent: #38bdf8`，亮色 `--accent-bright: #7dd3fc`，暗面 `--accent-deep: #0284c7`，辅助紫 `--accent-alt: #818cf8`
- 深色底 `--theme: #05080f`，浅色底 `#f4f8ff`
- 字体全部走本地系统字体：中文 `Microsoft YaHei / PingFang SC / Noto Sans SC`，英文与代码 `Cascadia Code / Consolas`
- 圆角 `--radius-lg: 20px`，卡片阴影 `--shadow-card / --shadow-lift`，光晕 `--glow / --glow-strong`

## 首页数据来源

- Hero 文案：`hugo.toml` → `[params.hero]`（kicker / kickerShort / lead / 两个按钮）
- 笔记卡片：`content/posts/` 的正式文章（draft 不出现），最新一篇自动作为跨两列的特稿
- 跑马灯：`[params.keywords]`
- 实验卡：`static/demo/gimbal-lock.html`、`static/demo/skinning.html`（新增演示时同步改 `layouts/index.html` 的 Lab 区）
- 数字统计：文章数、标签数由 Hugo 实时计算；Lab 数目前手写在 `layouts/index.html`

## 知识图谱

页面入口 `/knowledge/`（导航「图谱」），数据全部在 `data/knowledge.yaml`：

- `domains`：领域分组与颜色；`nodes`：名词节点，`article` 填 `content/posts/` 下的文件名（不带 `.md`）
- `edges`：节点之间的关系（写两个 id）；渲染时会自动解析成真实文章链接，找不到文章 / 草稿节点会被跳过
- 新增一篇笔记后：在 `nodes` 里加若干名词（同一个 `article` 可以挂多个概念），再按需要连 `edges` 即可
- 画布交互：工具栏 **3D / 2D 视图切换**（带过渡动画，选择记在 localStorage）
  - 3D：拖拽旋转视角、滚轮/双指缩放、环绕相机、透视地面与深度辅助线
  - 2D：拖拽平移、滚轮/双指缩放，回到平面视图
  - 两种视图都支持悬停看详情、点击节点打开文章
- 默认开启轻量动态：3D 相机缓慢环绕、鼠标视差、节点漂浮、连线能量流动、入场推镜；2D 下保留节点漂浮和能量流动。工具栏「动态」按钮可暂停（偏好会记在 localStorage）。`prefers-reduced-motion` 时默认暂停，仍可手动开启
- 宽屏与窄屏使用两套锚点布局；无 JS 时画布隐藏，露出「按领域 / 按文章」的完整链接索引

## 模型雷达

页面入口 `/models/`（导航「模型」），数据由脚本生成在 `data/models.json`：

- 收录 15 家主力厂商 + 2 家扩展（阶跃、小米）；其中 OpenAI / Anthropic / DeepSeek / 字节 / 智谱 / MiniMax / Kimi 尽量收全在售语言模型，其余厂商收代表型号
- 核心图「斩杀线」：横轴可切换 **AA 单任务成本** / **混合价格（3:1）**，纵轴为 AA 智能指数；灰区是存在更便宜且更聪明模型的帕累托被支配区
- 桌面端筛选栏固定在左侧（搜索 / 国内海外 / 开源闭源 / 货币 / 厂商 / 系列 / 重置），主内容独立滚动；移动端收为顶部文档流，避免挤压图表和表格
- 价格默认人民币，工具栏可切 ¥ / $；国内厂商优先展示中国区官方人民币价（`data/models-cny.json`），没有官方价的型号用 `≈` 表示按数据日汇率换算；美元显示海外美元价。混合价格 =（3×输入 + 输出）÷ 4，横轴对数刻度表示倍数关系
- AA 指数在 2026-10-24 左右从 v4.3 重组为 v5，旧分数与当前分数不可直接比较；页面默认只画当前 v5 口径，旧口径模型可在图表开关中显示为灰点（不参与 Pareto 前沿），表格里标「旧指数」
- 筛选：国内 / 海外、开源 / 闭源、厂商、搜索、含已退役、只看官方人民币价；搜索忽略大小写、空格和连字符差异（`GLM 5.3 Flash` / `glm-5.3-flash` / `qwen3.8flash` 均可匹配）；系列支持多选后「只看选中」或「排除选中」，全部模型表内也有独立的系列筛选入口；可按发布日期范围筛选
- 筛选状态同步到 URL：`q`、`country`、`open`、`lab`、`official`、`retired`、`currency`、`from`、`to`、`seriesMode`、`series`、`sort`、`dir`、`page`、`pageSize`、`x`、`dominated`、`old`；刷新或分享链接可恢复同一视图，`?model=<id>` 详情深链接可与筛选参数共存，未知/非法参数会被忽略
- 系列按产品家族分组（DeepSeek、GLM、GPT、Claude、Claude Fable、Gemini…），具体版本保留在子系列/型号名；每个系列最新一批（同日发布的变体都算）会标「最新」并在表格中高亮（左侧强调线 + 淡色底），榜单、图表点、时间线点也用虚线环强调；各厂商 Flash 档另标「Flash 最新」
- 全部模型表：默认按发布日期从新到旧排序；包含输入价、输出价、缓存输入价、混合价、AA 指数、单任务成本、Arena Elo、GPQA、SWE-bench、速度；支持排序、每页 25/50/100/全部、分页、最多 4 个模型并排对比、详情抽屉；抽屉顶部有上一个 / 下一个按钮（也支持 ← / →），按当前筛选和排序顺序切换；抽屉层级高于吸顶导航和回到顶部按钮；打开详情会把 `?model=<id>` 写入地址栏，刷新或分享链接可直接打开该模型；抽屉顶部「复制链接」可一键复制当前模型链接并提示已复制
- 模型详情抽屉包含：中文简介（国内厂商按国内官网口径整理）、可切换的 English 官方简介、国内 API 官网 / 国际 API 官网入口、基础信息、国内/海外双区域价格、能力榜单与来源
- 模型详情抽屉为非模态侧栏：不模糊/锁住背景，打开后仍可直接点表格行或图表点切换模型，按 Esc 或 × 关闭
- 榜单速览：AA 指数、单任务成本、混合价、Arena Elo、GPQA、SWE-bench、Terminal-Bench、HLE、LiveCodeBench、AIME、AA-LCR、Agentic Index、上下文、速度
- 时间线：按厂商泳道展示发布日期；表格支持排序、分页、最多 4 个模型并排对比、详情抽屉
- 数据来源：Artificial Analysis（经 llm-frontier 的每日快照）、AI API Index、OpenRouter；手工补充的型号在 `data/models-extra.json`
- 刷新数据：`node scripts/models/build-models.mjs` → `hugo --cleanDestinationDir`；脚本说明见 `scripts/models/README.md`
- 定时任务每周一 09:00（Asia/Shanghai）刷新数据、重建并推送；失败时不要提交空数据

## 交互与性能

- WebGL 背景只在首页加载；`prefers-reduced-motion` 时只画一帧静态画面；页面不可见时自动暂停；DPR 上限 1.75；WebGL 不可用时静默降级为 CSS 光晕背景
- 知识图谱只在 `/knowledge/` 加载，布局在首屏同步算完；3D 渲染限制在 ~60fps、页面不可见或滚出视口时自动暂停，DPR 上限 2；2D/3D 切换用 520ms 的投影过渡
- 模型雷达只在 `/models/` 加载；Canvas 随容器尺寸重绘，数据 JSON 内嵌在页面，不额外请求；无 JS 时展示静态完整表格
- 所有动画在 `prefers-reduced-motion: reduce` 下关闭；无 JS 时内容默认可见（`.reveal` 只在 `html.js` 下隐藏）
- 卡片光斑、数字滚动均做 IntersectionObserver / rAF 节流
- 字体与前端脚本均由站点提供。Shader Lab 的 CodeMirror 编辑器只在工具页加载。

## 已知约定

- 资源指纹已开启（`disableFingerprinting = false`）：CSS/JS 文件名带内容哈希，新 HTML 不会配到旧缓存样式。**`.gitattributes` 里的 `docs/** -text` 不能删**——Windows 的 autocrlf 会改写产物换行，导致 SRI 哈希与线上文件不一致、浏览器拒绝加载 CSS。
- 发布产物在 `docs/`。先运行 `npm ci` 安装 Shader Lab 的编辑器依赖，再运行 `hugo --environment production` 构建。
- 主题符号、配色源仍然以 `BRAND.md` 为准；`--accent*` 三个值要和品牌色保持一致
