/* 模型雷达：斩杀线、榜单、发布时间线、对比表
   纯 Canvas / DOM，无外部依赖。数据来自 data/models.json（由 build-models.mjs 生成）。 */
(() => {
    const dataEl = document.getElementById("models-data");
    if (!dataEl) return;
    let data;
    try {
        data = JSON.parse(dataEl.textContent);
    } catch (error) {
        return;
    }
    function normalizeSearch(value) {
        return String(value || "")
            .toLowerCase()
            .replace(/[^\p{L}\p{N}.]+/gu, " ")
            .replace(/\s+/g, " ")
            .trim();
    }
    const models = (data.models || []).map((model) => ({
        ...model,
        seriesId: model.seriesId || `${model.lab}-other`,
        _search: normalizeSearch(
            `${model.name} ${model.labLabel || ""} ${model.product || ""} ${model.series || ""} ${model.subseries || ""} ${model.country === "CN" ? "国内" : "海外"} ${model.open ? "开源" : "闭源"}`
        ),
    }));
    if (!models.length) return;
    const byId = new Map(models.map((model) => [model.id, model]));
    const labs = data.labs || [];
    const labById = new Map(labs.map((lab) => [lab.id, lab]));
    const series = data.series || [];
    const benchmarks = (data.benchmarks || []).filter((bench) => bench.id !== "blended" || true);

    const PALETTE = [
        "#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#f472b6", "#60a5fa",
        "#fb923c", "#2dd4bf", "#c084fc", "#fb7185", "#a3e635", "#22d3ee",
        "#94a3b8", "#e879f9", "#facc15", "#4ade80", "#f59e0b",
    ];
    const labColor = new Map(labs.map((lab, index) => [lab.id, PALETTE[index % PALETTE.length]]));

    const root = document.documentElement;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fx = data.fx && Number(data.fx.usd_cny) > 0 ? Number(data.fx.usd_cny) : 7.2;
    let storedCurrency = "CNY";
    try {
        storedCurrency = window.localStorage.getItem("models-currency") === "USD" ? "USD" : "CNY";
    } catch (error) {
        /* ignore */
    }
    const state = {
        q: "",
        country: "all",
        open: "all",
        lab: "all",
        includeRetired: false,
        officialOnly: false,
        seriesMode: "all",
        seriesSel: new Set(),
        dateFrom: "",
        dateTo: "",
        sort: { key: "release", dir: "desc" },
        page: 1,
        pageSize: 25,
        xMode: "cost",
        currency: storedCurrency,
        showDominated: true,
        showOldIndex: false,
        selected: new Set(),
        rankMetric: "aaIndex",
        hoverChart: null,
        hoverTimeline: null,
        detailId: null,
        introLang: "zh",
    };

    const $ = (selector) => document.querySelector(selector);
    const $$ = (selector) => [...document.querySelectorAll(selector)];
    const esc = (value) =>
        String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
        }[ch]));

    function cssVar(name, fallback) {
        const value = getComputedStyle(root).getPropertyValue(name).trim();
        return value || fallback;
    }
    function isDark() {
        const attr = root.dataset.theme;
        if (attr === "dark") return true;
        if (attr === "light") return false;
        return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }

    function fmtNumber(value, digits = 1) {
        if (value == null || !Number.isFinite(Number(value))) return "—";
        return Number(value).toFixed(digits).replace(/\.0$/, "");
    }
    function currencySymbol() {
        return state.currency === "CNY" ? "¥" : "$";
    }
    function modelPrice(model, field) {
        if (!model || !isNum(model[field])) return null;
        if (state.currency === "USD") return Number(model[field]);
        if (model.cny && isNum(model.cny[field])) return Number(model.cny[field]);
        return Number(model[field]) * fx;
    }
    function fmtCurrency(value, symbol, approx = false) {
        if (value == null || !Number.isFinite(Number(value))) return "—";
        const n = Number(value);
        if (n === 0) return `${approx ? "≈" : ""}${symbol}0`;
        const digits = n < 0.01 ? 3 : n < 100 ? 2 : 1;
        return `${approx ? "≈" : ""}${symbol}${n.toFixed(digits)}`;
    }
    function fmtMoney(value) {
        return fmtCurrency(value, currencySymbol());
    }
    function fmtCnyValue(value, approx = false) {
        return fmtCurrency(value, "¥", approx);
    }
    function fmtUsdValue(value) {
        return fmtCurrency(value, "$");
    }
    function fmtModelPrice(model, field) {
        const value = modelPrice(model, field);
        const approx = state.currency === "CNY" && model.cnySource !== "official";
        return fmtCurrency(value, currencySymbol(), approx);
    }
    function fmtContext(value) {
        if (!value) return "—";
        const n = Number(value);
        if (n >= 1e6) return `${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M`;
        if (n >= 1e3) return `${Math.round(n / 1e3)}K`;
        return String(n);
    }
    function fmtPct(value) {
        if (value == null || !Number.isFinite(Number(value))) return "—";
        return `${Number(value).toFixed(1)}%`;
    }
    function fmtDate(value, precision) {
        if (!value) return "—";
        if (precision === "month") return `${String(value).slice(0, 7)}（月）`;
        return String(value);
    }
    function isNum(value) {
        return value != null && Number.isFinite(Number(value));
    }
    function lowerBetter(metric) {
        return ["costPerTask", "blended"].includes(metric);
    }
    function metricLabel(metric) {
        return (benchmarks.find((b) => b.id === metric) || {}).label || metric;
    }
    function metricUnit(metric) {
        return (benchmarks.find((b) => b.id === metric) || {}).unit || "";
    }

    /* ---------------- 筛选 ---------------- */
    function matches(model) {
        if (model.retired && !state.includeRetired) return false;
        if (state.officialOnly && model.cnySource !== "official") return false;
        if (state.country === "cn" && model.country !== "CN") return false;
        if (state.country === "overseas" && model.country === "CN") return false;
        if (state.open === "open" && !model.open) return false;
        if (state.open === "closed" && model.open) return false;
        if (state.lab !== "all" && model.lab !== state.lab) return false;
        if (state.seriesMode !== "all") {
            const inSet = state.seriesSel.has(model.seriesId);
            if (state.seriesMode === "include" && !inSet) return false;
            if (state.seriesMode === "exclude" && inSet) return false;
        }
        if (state.dateFrom || state.dateTo) {
            if (!model.release) return false;
            if (state.dateFrom && model.release < state.dateFrom) return false;
            if (state.dateTo && model.release > state.dateTo) return false;
        }
        if (state.q) {
            const compactQuery = state.q.replace(/\s+/g, "");
            const compactHaystack = model._search.replace(/\s+/g, "");
            if (!model._search.includes(state.q) && !compactHaystack.includes(compactQuery)) return false;
        }
        return true;
    }

    function filteredModels() {
        return models.filter(matches);
    }

    function sortModels(list) {
        const { key, dir } = state.sort;
        return list.slice().sort((a, b) => {
            const av = a[key];
            const bv = b[key];
            if (av == null && bv == null) return 0;
            if (av == null) return 1;
            if (bv == null) return -1;
            let cmp;
            if (typeof av === "string") cmp = av.localeCompare(bv, "zh");
            else cmp = Number(av) - Number(bv);
            return dir === "asc" ? cmp : -cmp;
        });
    }

    /* ---------------- 结果摘要 ---------------- */
    function updateResult() {
        const list = filteredModels();
        const el = $("#models-result");
        if (el) {
            const parts = [`当前显示 ${list.length} 个模型`];
            if (state.includeRetired) parts.push("含已退役");
            if (state.officialOnly) parts.push("只看官方人民币价");
            if (state.seriesMode !== "all" && state.seriesSel.size) {
                parts.push(state.seriesMode === "include" ? `只看 ${state.seriesSel.size} 个系列` : `排除 ${state.seriesSel.size} 个系列`);
            }
            if (state.country !== "all") parts.push(state.country === "cn" ? "国内" : "海外");
            if (state.open !== "all") parts.push(state.open === "open" ? "开源" : "闭源");
            if (state.dateFrom || state.dateTo) {
                parts.push(`${state.dateFrom || "最早"} 至 ${state.dateTo || "最新"}`);
            }
            el.textContent = parts.join(" · ");
        }
    }

    /* ---------------- Canvas 基础 ---------------- */
    function fitCanvas(canvas) {
        const box = canvas.parentElement.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const width = Math.max(280, box.width);
        const height = Math.max(180, box.height);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { ctx, width, height, dpr };
    }

    function chartXValue(model) {
        return modelPrice(model, state.xMode === "cost" ? "costPerTask" : "blended");
    }

    function chartData() {
        return filteredModels().filter(
            (model) =>
                isNum(model.aaIndex) &&
                isNum(chartXValue(model)) &&
                Number(chartXValue(model)) > 0 &&
                (state.showOldIndex || model.aaEra === "current")
        );
    }

    function showTooltip(el, html, x, y) {
        if (!el) return;
        el.innerHTML = html;
        el.hidden = false;
        const wrap = el.parentElement;
        const width = el.offsetWidth;
        const height = el.offsetHeight;
        const maxX = wrap.clientWidth - width - 12;
        const maxY = wrap.clientHeight - height - 12;
        el.style.left = `${Math.max(12, Math.min(x + 14, maxX))}px`;
        el.style.top = `${Math.max(12, Math.min(y + 14, maxY))}px`;
    }

    function hideTooltip(el) {
        if (!el) return;
        el.hidden = true;
        el.innerHTML = "";
    }

    function tooltipHtml(model) {
        const rows = [
            ["AA 指数", fmtNumber(model.aaIndex)],
            ["指数口径", model.aaEra === "current" ? data.index_era?.current || "当前" : model.aaEraLabel || "旧口径"],
            ["单任务成本", fmtModelPrice(model, "costPerTask")],
            ["混合价 /1M", fmtModelPrice(model, "blended")],
            ["上下文", fmtContext(model.context)],
            ["发布", fmtDate(model.release, model.releasePrecision)],
        ];
        return `<strong>${esc(model.name)}</strong><small>${esc(model.labLabel)} · ${esc(model.subseries || model.series)} · ${model.open ? "开源" : "闭源"}${model.seriesLatest ? " · 系列最新" : ""}</small><ul>${rows
            .map(([k, v]) => `<li>${esc(k)} <b>${esc(v)}</b></li>`)
            .join("")}</ul>`;
    }

    /* ---------------- 斩杀线图 ---------------- */
    const chartCanvas = $("#models-chart");
    let chartHit = [];
    let chartGeom = null;

    function drawChart() {
        if (!chartCanvas) return;
        const { ctx, width, height } = fitCanvas(chartCanvas);
        const points = chartData();
        const empty = $("#models-chart-empty");
        if (empty) empty.hidden = points.length > 0;
        const countEl = $("#models-chart-count");
        if (countEl) {
            const era = data.index_era?.current || "v5";
            countEl.textContent = points.length
                ? `${points.length} 个模型进入图 · ${state.showOldIndex ? "含旧口径灰点" : `当前 ${era} 口径`} · X 轴：${state.xMode === "cost" ? "单任务成本" : "混合价格"}`
                : "没有可用数据";
        }
        chartHit = [];
        if (!points.length) {
            chartGeom = null;
            return;
        }

        const pad = { top: 20, right: 18, bottom: 40, left: 58 };
        const plotW = Math.max(60, width - pad.left - pad.right);
        const plotH = Math.max(60, height - pad.top - pad.bottom);
        const dark = isDark();
        const gridColor = dark ? "rgba(126, 160, 200, 0.13)" : "rgba(11, 18, 32, 0.09)";
        const axisColor = dark ? "rgba(160, 184, 216, 0.72)" : "rgba(71, 85, 105, 0.85)";
        const textColor = dark ? "#9fb2cc" : "#52627a";
        const accent = cssVar("--accent", "#38bdf8");
        const mono = cssVar("--font-mono", "monospace");

        const xs = points.map((p) => Math.log10(Number(chartXValue(p))));
        const ys = points.map((p) => Number(p.aaIndex));
        let xMin = Math.min(...xs);
        let xMax = Math.max(...xs);
        if (xMax - xMin < 0.3) {
            xMin -= 0.3;
            xMax += 0.3;
        }
        const xPad = (xMax - xMin) * 0.07;
        xMin -= xPad;
        xMax += xPad;
        let yMin = Math.min(...ys);
        let yMax = Math.max(...ys);
        if (yMax - yMin < 2) {
            yMin -= 1;
            yMax += 1;
        }
        const yPad = (yMax - yMin) * 0.1;
        yMin = Math.max(0, yMin - yPad);
        yMax += yPad;
        const sx = (value) => pad.left + ((Math.log10(value) - xMin) / (xMax - xMin)) * plotW;
        const sy = (value) => pad.top + plotH - ((value - yMin) / (yMax - yMin)) * plotH;

        chartGeom = { xMin, xMax, yMin, yMax, sx, sy, pad, plotW, plotH, width, height };
        ctx.clearRect(0, 0, width, height);

        // 水平网格 / Y 轴
        const ySteps = 5;
        ctx.font = `10px ${mono}`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        for (let i = 0; i <= ySteps; i += 1) {
            const value = yMin + ((yMax - yMin) * i) / ySteps;
            const y = sy(value);
            ctx.strokeStyle = gridColor;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(pad.left, y);
            ctx.lineTo(width - pad.right, y);
            ctx.stroke();
            ctx.fillStyle = textColor;
            ctx.fillText(fmtNumber(value, value >= 10 ? 0 : 1), pad.left - 9, y);
        }

        // X 轴（对数刻度）
        const ticks = [];
        for (let exp = Math.floor(xMin) - 1; exp <= Math.ceil(xMax) + 1; exp += 1) {
            for (const mult of [1, 2, 5]) {
                const value = mult * Math.pow(10, exp);
                const pos = Math.log10(value);
                if (pos >= xMin && pos <= xMax) ticks.push(value);
            }
        }
        const tickStep = Math.ceil(ticks.length / 7);
        ticks.filter((_, i) => i % tickStep === 0).forEach((value) => {
            const x = sx(value);
            ctx.strokeStyle = gridColor;
            ctx.beginPath();
            ctx.moveTo(x, pad.top);
            ctx.lineTo(x, height - pad.bottom);
            ctx.stroke();
            ctx.fillStyle = textColor;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillText(fmtMoney(value), x, height - pad.bottom + 8);
        });

        // 轴标题
        ctx.fillStyle = axisColor;
        ctx.font = `10px ${mono}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText(`AA 智能指数`, pad.left, pad.top - 7);
        ctx.textAlign = "right";
        ctx.fillText(state.xMode === "cost" ? `单任务成本 ${currencySymbol()}/task（对数）` : `混合价格 ${currencySymbol()}/1M（对数）`, width - pad.right, height - 5);

        // Pareto 前沿只用当前口径；旧口径只作历史参考，不参与斩杀线
        const currentPoints = points.filter((model) => model.aaEra === "current");
        const frontierPoints = currentPoints.length ? currentPoints : points;
        const sorted = frontierPoints.slice().sort((a, b) => Number(chartXValue(a)) - Number(chartXValue(b)));
        const frontier = [];
        let best = -Infinity;
        sorted.forEach((model) => {
            const value = Number(model.aaIndex);
            if (value > best) {
                best = value;
                frontier.push({ model, x: Number(chartXValue(model)), y: value });
            }
        });

        if (state.showDominated && frontier.length) {
            ctx.save();
            ctx.beginPath();
            const first = frontier[0];
            ctx.moveTo(sx(first.x), sy(yMin));
            ctx.lineTo(sx(first.x), sy(first.y));
            for (let i = 1; i < frontier.length; i += 1) {
                const prev = frontier[i - 1];
                const next = frontier[i];
                ctx.lineTo(sx(next.x), sy(prev.y));
                ctx.lineTo(sx(next.x), sy(next.y));
            }
            ctx.lineTo(sx(frontier[frontier.length - 1].x), sy(yMin));
            ctx.closePath();
            ctx.fillStyle = dark ? "rgba(120, 140, 170, 0.16)" : "rgba(100, 116, 139, 0.12)";
            ctx.fill();
            ctx.restore();
        }

        // 前沿线
        if (frontier.length) {
            ctx.save();
            ctx.strokeStyle = dark ? "rgba(226, 239, 255, 0.65)" : "rgba(30, 41, 59, 0.55)";
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(sx(frontier[0].x), sy(frontier[0].y));
            for (let i = 1; i < frontier.length; i += 1) {
                const prev = frontier[i - 1];
                const next = frontier[i];
                ctx.lineTo(sx(next.x), sy(prev.y));
                ctx.lineTo(sx(next.x), sy(next.y));
            }
            ctx.stroke();
            ctx.restore();
        }

        // 点
        const selected = state.selected;
        points.forEach((model) => {
            const x = sx(Number(chartXValue(model)));
            const y = sy(Number(model.aaIndex));
            const oldEra = model.aaEra && model.aaEra !== "current";
            const color = oldEra ? (dark ? "#64748b" : "#94a3b8") : labColor.get(model.lab) || accent;
            const radius = selected.has(model.id) ? 5.2 : oldEra ? 3.4 : 4.1;
            ctx.save();
            ctx.globalAlpha = oldEra ? 0.55 : 1;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            if (model.open || oldEra) {
                ctx.fillStyle = oldEra
                    ? dark ? "rgba(100, 116, 139, 0.7)" : "rgba(148, 163, 184, 0.8)"
                    : dark ? "rgba(5, 8, 15, 0.9)" : "rgba(255, 255, 255, 0.9)";
                ctx.fill();
                ctx.strokeStyle = color;
                ctx.lineWidth = 1.6;
                ctx.stroke();
            } else {
                ctx.fillStyle = color;
                ctx.fill();
                ctx.strokeStyle = dark ? "rgba(255,255,255,0.32)" : "rgba(255,255,255,0.7)";
                ctx.lineWidth = 0.7;
                ctx.stroke();
            }
            if (selected.has(model.id)) {
                ctx.strokeStyle = dark ? "#f4f9ff" : "#0b1220";
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
                ctx.stroke();
            }
            if (model.seriesLatest) {
                ctx.strokeStyle = accent;
                ctx.lineWidth = 1.2;
                ctx.setLineDash([2, 2]);
                ctx.beginPath();
                ctx.arc(x, y, radius + 2.4, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
            }
            ctx.restore();
            chartHit.push({ model, x, y, r: Math.max(9, radius + 5) });
        });

        // 前沿标签 + 系列最新标签 + 选中标签（做简单碰撞检测，移动端少画几个）
        const maxLabels = width < 600 ? 6 : 12;
        const placed = [];
        const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        const labelTargets = frontier.map((item) => ({ ...item, latest: false }));
        points.forEach((model) => {
            if (!model.seriesLatest) return;
            if (frontier.some((item) => item.model.id === model.id)) return;
            labelTargets.push({ model, x: Number(chartXValue(model)), y: Number(model.aaIndex), latest: true });
        });
        labelTargets.forEach(({ model, x, y, latest }) => {
            if (placed.length >= maxLabels) return;
            const px = sx(x);
            const py = sy(y);
            if (px < pad.left + 4 || px > width - pad.right - 4) return;
            const text = model.name.replace(/\s*\([^)]*\)$/, "");
            ctx.font = `${width < 600 ? 8 : 9}px ${mono}`;
            const tw = ctx.measureText(text).width;
            const lx = Math.min(Math.max(px - tw / 2, pad.left + 2), width - pad.right - tw - 2);
            const ly = Math.max(pad.top + 10, py - 8);
            const rect = { x: lx - 3, y: ly - 9, w: tw + 6, h: 12 };
            if (placed.some((other) => intersects(rect, other))) return;
            placed.push(rect);
            ctx.fillStyle = dark ? "rgba(5, 8, 15, 0.72)" : "rgba(255, 255, 255, 0.78)";
            ctx.fillRect(lx - 3, ly - 8, tw + 6, 11);
            ctx.fillStyle = latest ? accent : dark ? "rgba(226, 239, 255, 0.8)" : "rgba(30, 41, 59, 0.8)";
            ctx.textAlign = "left";
            ctx.textBaseline = "bottom";
            ctx.fillText(text, lx, ly + 1);
        });
        selected.forEach((id) => {
            const model = byId.get(id);
            if (!model || !isNum(model.aaIndex) || !isNum(chartXValue(model))) return;
            if (frontier.some((f) => f.model.id === id)) return;
            const x = sx(Number(chartXValue(model)));
            const y = sy(Number(model.aaIndex));
            ctx.font = `${width < 600 ? 8 : 9}px ${mono}`;
            const text = model.name.replace(/\s*\([^)]*\)$/, "");
            const tw = ctx.measureText(text).width;
            const rect = { x: x - tw / 2 - 3, y: y - 20, w: tw + 6, h: 12 };
            if (placed.some((other) => intersects(rect, other))) return;
            placed.push(rect);
            ctx.fillStyle = dark ? "rgba(5, 8, 15, 0.72)" : "rgba(255, 255, 255, 0.78)";
            ctx.fillRect(x - tw / 2 - 3, y - 18, tw + 6, 11);
            ctx.fillStyle = accent;
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            ctx.fillText(text, x, y - 9);
        });
    }

    function chartPointer(event) {
        const rect = chartCanvas.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    function nearestChart(point) {
        let best = null;
        let dist = Infinity;
        chartHit.forEach((hit) => {
            const d = Math.hypot(hit.x - point.x, hit.y - point.y);
            if (d <= hit.r && d < dist) {
                best = hit.model;
                dist = d;
            }
        });
        return best;
    }

    if (chartCanvas) {
        chartCanvas.addEventListener("pointermove", (event) => {
            const point = chartPointer(event);
            const model = nearestChart(point);
            const tooltip = $("#models-tooltip");
            if (model) {
                chartCanvas.style.cursor = "pointer";
                if (state.hoverChart !== model.id) {
                    state.hoverChart = model.id;
                    drawChart();
                }
                showTooltip(tooltip, tooltipHtml(model), point.x, point.y);
            } else {
                chartCanvas.style.cursor = "crosshair";
                state.hoverChart = null;
                hideTooltip(tooltip);
            }
        });
        chartCanvas.addEventListener("pointerleave", () => {
            state.hoverChart = null;
            hideTooltip($("#models-tooltip"));
            drawChart();
        });
        chartCanvas.addEventListener("click", (event) => {
            const model = nearestChart(chartPointer(event));
            if (model) toggleCompare(model.id);
        });
    }

    /* ---------------- 时间线 ---------------- */
    const timelineCanvas = $("#models-timeline");
    let timelineHit = [];

    function drawTimeline() {
        if (!timelineCanvas) return;
        const { ctx, width, height } = fitCanvas(timelineCanvas);
        timelineHit = [];
        const list = filteredModels().filter((m) => m.release && !Number.isNaN(new Date(`${m.release}T00:00:00Z`).getTime()));
        const laneIds = labs.map((l) => l.id).filter((id) => list.some((m) => m.lab === id));
        const empty = !list.length || !laneIds.length;
        if (empty) {
            ctx.clearRect(0, 0, width, height);
            return;
        }
        const dark = isDark();
        const gridColor = dark ? "rgba(126, 160, 200, 0.13)" : "rgba(11, 18, 32, 0.09)";
        const textColor = dark ? "#9fb2cc" : "#52627a";
        const mono = cssVar("--font-mono", "monospace");
        const pad = { top: 18, right: 18, bottom: 26, left: width < 560 ? 48 : 72 };
        const plotW = Math.max(40, width - pad.left - pad.right);
        const laneH = Math.max(10, (height - pad.top - pad.bottom) / laneIds.length);
        const times = list.map((m) => new Date(`${m.release}T00:00:00Z`).getTime());
        let min = Math.min(...times);
        let max = Math.max(...times);
        const span = Math.max(1000 * 60 * 60 * 24 * 30, max - min);
        min -= span * 0.04;
        max += span * 0.04;
        const sx = (time) => pad.left + ((time - min) / (max - min)) * plotW;

        ctx.clearRect(0, 0, width, height);
        ctx.font = `9px ${mono}`;
        ctx.textBaseline = "middle";

        // 年份刻度
        const startYear = new Date(min).getUTCFullYear();
        const endYear = new Date(max).getUTCFullYear();
        for (let year = startYear; year <= endYear; year += 1) {
            const t = Date.UTC(year, 0, 1);
            if (t < min || t > max) continue;
            const x = sx(t);
            ctx.strokeStyle = gridColor;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x, pad.top);
            ctx.lineTo(x, height - pad.bottom);
            ctx.stroke();
            ctx.fillStyle = textColor;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillText(String(year), x, height - pad.bottom + 6);
        }

        laneIds.forEach((labId, lane) => {
            const lab = labById.get(labId) || { label: labId };
            const y = pad.top + laneH * (lane + 0.5);
            ctx.strokeStyle = dark ? "rgba(126, 160, 200, 0.09)" : "rgba(11, 18, 32, 0.06)";
            ctx.beginPath();
            ctx.moveTo(pad.left, y);
            ctx.lineTo(width - pad.right, y);
            ctx.stroke();
            ctx.fillStyle = textColor;
            ctx.textAlign = "right";
            ctx.textBaseline = "middle";
            ctx.font = `${width < 560 ? 8 : 9}px ${mono}`;
            const label = width < 560 ? lab.label.slice(0, 4) : lab.label;
            ctx.fillText(label, pad.left - 7, y);

            const laneModels = list.filter((m) => m.lab === labId);
            laneModels.forEach((model) => {
                const x = sx(new Date(`${model.release}T00:00:00Z`).getTime());
                const color = labColor.get(labId) || "#38bdf8";
                const selected = state.selected.has(model.id);
                const radius = selected ? 4.4 : 3.2;
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, Math.PI * 2);
                if (model.open) {
                    ctx.fillStyle = dark ? "rgba(5, 8, 15, 0.9)" : "rgba(255, 255, 255, 0.9)";
                    ctx.fill();
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 1.3;
                    ctx.stroke();
                } else {
                    ctx.fillStyle = color;
                    ctx.fill();
                }
                if (selected) {
                    ctx.strokeStyle = dark ? "#f4f9ff" : "#0b1220";
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.arc(x, y, radius + 2.5, 0, Math.PI * 2);
                    ctx.stroke();
                }
                if (model.seriesLatest) {
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 1.1;
                    ctx.setLineDash([2, 2]);
                    ctx.beginPath();
                    ctx.arc(x, y, radius + 2.2, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }
                timelineHit.push({ model, x, y, r: Math.max(7, radius + 3) });
            });
        });
    }

    function timelinePointer(event) {
        const rect = timelineCanvas.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    function nearestTimeline(point) {
        let best = null;
        let dist = Infinity;
        timelineHit.forEach((hit) => {
            const d = Math.hypot(hit.x - point.x, hit.y - point.y);
            if (d <= hit.r && d < dist) {
                best = hit.model;
                dist = d;
            }
        });
        return best;
    }

    if (timelineCanvas) {
        timelineCanvas.addEventListener("pointermove", (event) => {
            const point = timelinePointer(event);
            const model = nearestTimeline(point);
            const tooltip = $("#models-timeline-tooltip");
            if (model) {
                timelineCanvas.style.cursor = "pointer";
                showTooltip(tooltip, tooltipHtml(model), point.x, point.y);
            } else {
                timelineCanvas.style.cursor = "default";
                hideTooltip(tooltip);
            }
        });
        timelineCanvas.addEventListener("pointerleave", () => hideTooltip($("#models-timeline-tooltip")));
        timelineCanvas.addEventListener("click", (event) => {
            const model = nearestTimeline(timelinePointer(event));
            if (model) openDrawer(model.id);
        });
    }

    /* ---------------- 榜单 ---------------- */
    function renderRankTabs() {
        const tabs = $("#models-rank-tabs");
        if (!tabs) return;
        tabs.innerHTML = benchmarks
            .filter((bench) => models.some((m) => isNum(m[bench.id])))
            .map(
                (bench) =>
                    `<button type="button" role="tab" data-metric="${esc(bench.id)}" aria-selected="${bench.id === state.rankMetric}" class="${bench.id === state.rankMetric ? "is-active" : ""}">${esc(bench.label)}</button>`
            )
            .join("");
    }

    function renderRankList() {
        const listEl = $("#models-rank-list");
        const noteEl = $("#models-rank-note");
        if (!listEl) return;
        const metric = state.rankMetric;
        const bench = benchmarks.find((b) => b.id === metric);
        if (!bench) return;
        let list = filteredModels().filter((m) => isNum(m[metric]));
        if (metric === "aaIndex") list = list.filter((m) => m.aaEra === "current");
        list = list
            .sort((a, b) => {
                const av = Number(a[metric]);
                const bv = Number(b[metric]);
                return bench.higher === false ? av - bv : bv - av;
            })
            .slice(0, 8);
        listEl.innerHTML = list
            .map(
                (model, index) => `<li data-id="${esc(model.id)}" class="${model.seriesLatest ? "is-latest" : ""}">
          <span class="rank">${String(index + 1).padStart(2, "0")}</span>
          <span class="name">${esc(model.name)}${model.seriesLatest ? '<span class="models-latest"><i></i>最新</span>' : ""}<small>${esc(model.labLabel)}</small></span>
          <span class="value">${esc(formatMetric(model, metric))}</span>
        </li>`
            )
            .join("");
        if (noteEl) {
            const dir = bench.higher === false ? "越低越好" : "越高越好";
            const eraNote = metric === "aaIndex" ? ` · 仅 ${data.index_era?.current || "当前"} 口径` : "";
            noteEl.innerHTML = `${esc(bench.note || "")} <span class="models-hint">${dir}${eraNote} · 当前筛选下前 8</span>`;
        }
        listEl.querySelectorAll("li").forEach((li) => {
            li.addEventListener("click", () => openDrawer(li.dataset.id));
        });
    }

    function formatMetric(model, metric) {
        const bench = benchmarks.find((b) => b.id === metric);
        const value = model[metric];
        if (!isNum(value)) return "—";
        const unit = bench && bench.unit ? bench.unit : "";
        if (metric === "context") return fmtContext(value);
        if (metric === "costPerTask" || metric === "blended") return fmtModelPrice(model, metric);
        if (unit === "%") return `${Number(value).toFixed(1)}%`;
        if (metric === "elo") return String(Math.round(value));
        if (metric === "speed") return `${Math.round(value)} tok/s`;
        if (metric === "aaIndex") return fmtNumber(value, 1);
        return fmtNumber(value, 1);
    }

    /* ---------------- 对比 ---------------- */
    const COMPARE_METRICS = [
        { key: "aaIndex", label: "AA 智能指数", higher: true, format: (v) => fmtNumber(v, 1) },
        { key: "input", label: "输入价 /1M", higher: false, price: true, format: (v) => fmtMoney(v) },
        { key: "output", label: "输出价 /1M", higher: false, price: true, format: (v) => fmtMoney(v) },
        { key: "cached", label: "缓存输入 /1M", higher: false, price: true, format: (v) => fmtMoney(v) },
        { key: "costPerTask", label: "单任务成本", higher: false, price: true, format: (v) => fmtMoney(v) },
        { key: "blended", label: "混合价 /1M", higher: false, price: true, format: (v) => fmtMoney(v) },
        { key: "context", label: "上下文", higher: true, format: (v) => fmtContext(v) },
        { key: "elo", label: "Arena Elo", higher: true, format: (v) => String(Math.round(v)) },
        { key: "gpqa", label: "GPQA Diamond", higher: true, format: (v) => `${Number(v).toFixed(1)}%` },
        { key: "swe", label: "SWE-bench", higher: true, format: (v) => `${Number(v).toFixed(1)}%` },
    ];

    function toggleCompare(id) {
        const model = byId.get(id);
        if (!model) return;
        if (state.selected.has(id)) {
            state.selected.delete(id);
        } else if (state.selected.size >= 4) {
            const result = $("#models-result");
            if (result) result.textContent = "最多同时对比 4 个模型，先取消一个再选。";
            return;
        } else {
            state.selected.add(id);
        }
        renderCompare();
        drawChart();
        renderTable();
    }

    function renderCompare() {
        const body = $("#models-compare-body");
        if (!body) return;
        const selected = [...state.selected].map((id) => byId.get(id)).filter(Boolean);
        if (!selected.length) {
            body.innerHTML = '<p class="models-compare-empty">在下方表格勾选 2–4 个模型，或直接点击图表里的点。</p>';
            return;
        }
        const bestMap = {};
        COMPARE_METRICS.forEach((metric) => {
            const values = selected
                .map((m) => (metric.price ? modelPrice(m, metric.key) : m[metric.key]))
                .filter(isNum)
                .map(Number);
            if (!values.length) return;
            bestMap[metric.key] = metric.higher ? Math.max(...values) : Math.min(...values);
        });
        body.innerHTML = selected
            .map((model) => {
                const rows = COMPARE_METRICS.map((metric) => {
                    const value = metric.price ? modelPrice(model, metric.key) : model[metric.key];
                    const isBest = isNum(value) && Number(value) === bestMap[metric.key];
                    const display = metric.price ? fmtModelPrice(model, metric.key) : isNum(value) ? metric.format(value) : "—";
                    return `<dt>${esc(metric.label)}</dt><dd class="${isBest ? "best" : ""}">${esc(display)}</dd>`;
                }).join("");
                return `<article class="models-compare-card" data-id="${esc(model.id)}">
          <h3>${esc(model.name)}${model.seriesLatest ? ' <span class="models-latest"><i></i>最新</span>' : ""}</h3>
          <p class="meta">${esc(model.labLabel)} · ${esc(model.subseries || model.series)} · ${model.open ? "开源" : "闭源"} · ${esc(fmtDate(model.release, model.releasePrecision))}${model.aaEra && model.aaEra !== "current" ? " · 旧指数口径" : ""}</p>
          <dl>${rows}</dl>
        </article>`;
            })
            .join("");
        body.querySelectorAll(".models-compare-card").forEach((card) => {
            card.addEventListener("click", () => openDrawer(card.dataset.id));
        });
    }

    /* ---------------- 表格 ---------------- */
    function renderTable() {
        const tbody = $("#models-tbody");
        if (!tbody) return;
        const list = sortModels(filteredModels());
        const total = list.length;
        const perPage = state.pageSize === "all" ? Math.max(total, 1) : Number(state.pageSize) || 25;
        const pages = Math.max(1, Math.ceil(total / perPage));
        if (state.page > pages) state.page = pages;
        const start = (state.page - 1) * perPage;
        const pageList = list.slice(start, start + perPage);

        tbody.innerHTML = pageList
            .map((model) => {
                const checked = state.selected.has(model.id) ? "checked" : "";
                const selected = state.selected.has(model.id) ? "is-selected" : "";
                const latest = model.seriesLatest ? '<span class="models-latest"><i></i>最新</span>' : "";
                const flashLatest = model.flashLatest && !model.seriesLatest ? '<span class="models-variant">Flash 最新</span>' : "";
                const retired = model.retired ? '<span class="models-retired">已退役</span>' : "";
                const era = model.aaIndex != null && model.aaEra && model.aaEra !== "current" ? '<span class="models-era" title="AA 指数旧口径，不可与当前 v5 直接比较">旧指数</span>' : "";
                return `<tr data-id="${esc(model.id)}" class="${selected}${model.seriesLatest ? " is-latest" : ""}">
          <td><input type="checkbox" class="models-row-check" ${checked} aria-label="对比 ${esc(model.name)}"></td>
          <td>
            <span class="model-name">${esc(model.name)}${latest}${flashLatest}${retired}</span>
            <span class="model-sub">${esc(model.labLabel)} · ${esc(model.subseries || model.series)} · <em>${model.open ? "开源" : "闭源"}</em> · ${model.country === "CN" ? "国内" : "海外"}</span>
          </td>
          <td>${esc(fmtDate(model.release, model.releasePrecision))}</td>
          <td>${esc(fmtContext(model.context))}</td>
          <td>${esc(fmtModelPrice(model, "input"))}</td>
          <td>${esc(fmtModelPrice(model, "output"))}</td>
          <td>${esc(fmtModelPrice(model, "cached"))}</td>
          <td class="models-price">${esc(fmtModelPrice(model, "blended"))}</td>
          <td class="models-price">${esc(fmtNumber(model.aaIndex, 1))}${era}</td>
          <td>${esc(fmtModelPrice(model, "costPerTask"))}</td>
          <td>${esc(isNum(model.elo) ? String(Math.round(model.elo)) : "—")}</td>
          <td>${esc(fmtPct(model.gpqa))}</td>
          <td>${esc(fmtPct(model.swe))}</td>
          <td>${esc(isNum(model.speed) ? `${Math.round(model.speed)} tok/s` : "—")}</td>
        </tr>`;
            })
            .join("");

        tbody.querySelectorAll("tr").forEach((tr) => {
            const id = tr.dataset.id;
            tr.addEventListener("click", (event) => {
                if (event.target.matches('input[type="checkbox"]')) return;
                openDrawer(id);
            });
            const checkbox = tr.querySelector('input[type="checkbox"]');
            checkbox.addEventListener("change", () => toggleCompare(id));
        });

        const countEl = $("#models-table-count");
        if (countEl) countEl.textContent = `${total} 个模型`;

        const pager = $("#models-pager");
        if (pager) {
            const pageLabel = state.pageSize === "all"
                ? `共 ${total} 个 · 全部显示`
                : `第 ${state.page} / ${pages} 页 · 共 ${total} 个`;
            pager.innerHTML = `<span>${pageLabel}</span>
        <span>
          <button type="button" data-page="prev" ${state.page <= 1 ? "disabled" : ""}>上一页</button>
          <button type="button" data-page="next" ${state.page >= pages ? "disabled" : ""}>下一页</button>
        </span>`;
            pager.querySelectorAll("button[data-page]").forEach((button) => {
                button.addEventListener("click", () => {
                    state.page += button.dataset.page === "next" ? 1 : -1;
                    renderTable();
                });
            });
        }
        syncFilterParams();
    }

    function updateSortButtons() {
        $$(".models-table [data-sort]").forEach((button) => {
            button.classList.toggle("is-active", button.dataset.sort === state.sort.key);
            const base = button.textContent.replace(/[ ▲▼]$/, "");
            button.textContent = `${base}${button.dataset.sort === state.sort.key ? (state.sort.dir === "asc" ? " ▲" : " ▼") : ""}`;
        });
    }

    /* ---------------- 抽屉 ---------------- */
    const drawer = $("#models-drawer");
    let lastFocus = null;

    function drawerSection(title, rows) {
        const visible = rows.filter(([, value]) => value != null && value !== "—" && value !== "");
        if (!visible.length) return "";
        return `<section class="models-drawer-section"><h3>${esc(title)}</h3><dl>${visible
            .map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`)
            .join("")}</dl></section>`;
    }

    function syncModelParam(id) {
        try {
            const url = new URL(window.location.href);
            if (id) url.searchParams.set("model", id);
            else url.searchParams.delete("model");
            window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
        } catch (error) {
            /* 某些内嵌环境可能禁止 history API，不影响抽屉本身 */
        }
    }

    function openDrawer(id) {
        const model = byId.get(id);
        if (!model || !drawer) return;
        const wasOpen = Boolean(state.detailId);
        state.detailId = id;
        syncModelParam(id);
        if (!wasOpen) lastFocus = document.activeElement;
        $("#models-drawer-lab").textContent = `${model.labLabel} · ${model.country === "CN" ? "国内" : "海外"}`;
        $("#models-drawer-title").textContent = model.name;
        $("#models-drawer-meta").textContent = `${model.series}${model.subseries && model.subseries !== model.series ? ` / ${model.subseries}` : ""} · ${fmtDate(model.release, model.releasePrecision)} · ${model.open ? "开源" : "闭源"}${model.seriesLatest ? " · 系列最新" : ""}${model.flashLatest ? " · Flash 最新" : ""}`;
        const body = $("#models-drawer-body");
        const price = [
            ["国内输入（¥）", fmtCnyValue(model.cny?.input, model.cnySource !== "official")],
            ["国内输出（¥）", fmtCnyValue(model.cny?.output, model.cnySource !== "official")],
            ["国内缓存（¥）", fmtCnyValue(model.cny?.cached, model.cnySource !== "official")],
            ["国内混合价（¥）", fmtCnyValue(model.cny?.blended, model.cnySource !== "official")],
            ["海外输入（$）", fmtUsdValue(model.input)],
            ["海外输出（$）", fmtUsdValue(model.output)],
            ["海外缓存（$）", fmtUsdValue(model.cached)],
            ["单任务成本", fmtModelPrice(model, "costPerTask")],
        ];
        const links = model.links || {};
        const linkLabels = model.country === "CN"
            ? [["domestic", "国内 API 官网"], ["international", "国际 API 官网"]]
            : [["domestic", "API 官网"], ["international", "国际 API 官网"]];
        const about = `<section class="models-drawer-section models-drawer-about">
            <div class="models-intro-head">
                <h3>模型简介</h3>
                <div class="models-intro-switch" role="group" aria-label="简介语言">
                    <button type="button" data-intro-lang="zh" class="${state.introLang === "zh" ? "is-active" : ""}" aria-pressed="${state.introLang === "zh"}">中文</button>
                    <button type="button" data-intro-lang="en" class="${state.introLang === "en" ? "is-active" : ""}" aria-pressed="${state.introLang === "en"}">English</button>
                </div>
            </div>
            <div class="models-intro-panel" data-intro-panel="zh" ${state.introLang === "zh" ? "" : "hidden"}>
                <p>${esc(model.introZh || model.summary || "暂无中文简介。")}</p>
                <p class="models-intro-source">中文来源：${links.domestic ? `<a href="${esc(links.domestic)}" target="_blank" rel="noopener noreferrer">${model.country === "CN" ? "国内 API 官网" : "API 官网"} ↗</a>` : "厂商官网"}${model.introZhSource ? ` · ${esc(model.introZhSource)}` : ""}</p>
            </div>
            <div class="models-intro-panel" data-intro-panel="en" ${state.introLang === "en" ? "" : "hidden"}>
                ${model.introEn ? `<p>${esc(model.introEn)}</p>` : `<p class="models-intro-empty">暂无英文简介。</p>`}
                <p class="models-intro-source">英文来源：${links.international ? `<a href="${esc(links.international)}" target="_blank" rel="noopener noreferrer">国际 API 官网 ↗</a>` : "厂商官网"}${model.introEnSource ? ` · ${esc(model.introEnSource)}` : ""}</p>
            </div>
            <div class="models-drawer-links">
                ${linkLabels.filter(([key]) => links[key]).map(([key, label]) => `<a href="${esc(links[key])}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`).join("")}
            </div>
        </section>`;
        const basic = [
            ["厂商", model.labLabel],
            ["产品线", model.product],
            ["系列", model.series],
            ["子系列", model.subseries || "—"],
            ["发布", fmtDate(model.release, model.releasePrecision)],
            ["上下文", fmtContext(model.context)],
            ["模态", Array.isArray(model.modalities) ? model.modalities.join(" / ") : model.modalities || "—"],
            ["参数", model.paramsTotal || "未公开"],
            ["许可证", model.license || (model.open ? "开源（详见来源）" : "闭源")],
            ["状态", model.retired ? "已退役" : "当前"],
        ];
        const scores = [
            ["AA 智能指数" + (model.aaEra && model.aaEra !== "current" ? "（旧口径）" : ""), fmtNumber(model.aaIndex, 1)],
            ["指数口径", model.aaEra === "current" ? data.index_era?.current || "当前" : model.aaEraLabel || "—"],
            ["LMArena Elo", isNum(model.elo) ? String(Math.round(model.elo)) : "—"],
            ["GPQA Diamond", fmtPct(model.gpqa)],
            ["SWE-bench", fmtPct(model.swe)],
            ["Terminal-Bench", fmtPct(model.terminalBench)],
            ["HLE", fmtPct(model.hle)],
            ["LiveCodeBench", fmtPct(model.livecodebench)],
            ["AIME", fmtPct(model.aime)],
            ["AA-LCR", fmtNumber(model.aaLcr, 1)],
            ["Agentic Index", fmtNumber(model.agenticIndex, 1)],
            ["IFBench", fmtNumber(model.ifbench, 1)],
            ["Omniscience", fmtNumber(model.omniscience, 1)],
            ["GDPval-AA", fmtNumber(model.gdpval, 1)],
            ["MMMU-Pro", fmtNumber(model.mmmuPro, 1)],
            ["输出速度", isNum(model.speed) ? `${Math.round(model.speed)} tok/s` : "—"],
        ];
        body.innerHTML = [
            about,
            drawerSection("基础信息", basic),
            drawerSection("价格（国内 / 海外）", price),
            drawerSection("能力 / 榜单", scores),
            `<p class="models-drawer-note">国内价优先使用厂商官方人民币价${model.cnySource === "official" ? `（来源：${esc(model.cnySourceLabel || "官方")}${model.priceCnyUrl ? ` · <a href="${esc(model.priceCnyUrl)}" target="_blank" rel="noopener noreferrer">官方价格页 ↗</a>` : ""}）` : "；此型号没有官方人民币价，≈ 表示按数据日汇率换算。海外美元价单独保留。"}</p>`,
            model.provider ? `<p class="models-drawer-note">推理服务提供方：${model.providerUrl ? `<a href="${esc(model.providerUrl)}" target="_blank" rel="noopener noreferrer">${esc(model.provider)} ↗</a>` : esc(model.provider)}${model.note ? `<br>${esc(model.note)}` : ""}</p>` : model.note ? `<p class="models-drawer-note">${esc(model.note)}</p>` : "",
            model.source ? `<p class="models-drawer-note">来源：${esc(model.source)}</p>` : "",
        ].join("");
        body.querySelectorAll("[data-intro-lang]").forEach((button) => {
            button.addEventListener("click", () => {
                state.introLang = button.dataset.introLang;
                body.querySelectorAll("[data-intro-lang]").forEach((item) => {
                    const active = item.dataset.introLang === state.introLang;
                    item.classList.toggle("is-active", active);
                    item.setAttribute("aria-pressed", String(active));
                });
                body.querySelectorAll("[data-intro-panel]").forEach((panel) => {
                    panel.hidden = panel.dataset.introPanel !== state.introLang;
                });
            });
        });
        drawer.classList.add("is-open");
        drawer.setAttribute("aria-hidden", "false");
        drawer.inert = false;
        if (!wasOpen) $("#models-drawer-close")?.focus();
        drawer.scrollTop = 0;
        updateDrawerNav();
    }

    function drawerNeighbors() {
        const list = sortModels(filteredModels());
        const index = state.detailId ? list.findIndex((model) => model.id === state.detailId) : -1;
        return { list, index };
    }

    function stepDrawer(delta) {
        const { list, index } = drawerNeighbors();
        if (index < 0) return;
        const next = list[index + delta];
        if (next) openDrawer(next.id);
    }

    function updateDrawerNav() {
        const prev = $("#models-drawer-prev");
        const next = $("#models-drawer-next");
        if (!prev || !next) return;
        const { list, index } = drawerNeighbors();
        prev.disabled = index <= 0;
        next.disabled = index < 0 || index >= list.length - 1;
        prev.title = index > 0 ? `上一个：${list[index - 1].name}（←）` : "已是第一个";
        next.title = index >= 0 && index < list.length - 1 ? `下一个：${list[index + 1].name}（→）` : "已是最后一个";
    }

    function closeDrawer() {
        if (!drawer) return;
        drawer.classList.remove("is-open");
        drawer.setAttribute("aria-hidden", "true");
        drawer.inert = true;
        state.detailId = null;
        syncModelParam(null);
        updateDrawerNav();
        if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
    }

    /* ---------------- 系列筛选 ---------------- */
    function syncSeriesUI() {
        const stateText =
            state.seriesMode === "all"
                ? "全部系列"
                : state.seriesMode === "include"
                  ? `只看 ${state.seriesSel.size} 个系列`
                  : `排除 ${state.seriesSel.size} 个系列`;
        $$(".models-series-state").forEach((el) => {
            el.textContent = stateText;
        });
        const countEl = $("#models-series-count");
        if (countEl) {
            countEl.textContent =
                state.seriesMode === "all" || !state.seriesSel.size
                    ? `${series.length} 个系列`
                    : `已选 ${state.seriesSel.size} / ${series.length}`;
        }
        $$(".models-series-list input").forEach((input) => {
            input.checked = state.seriesSel.has(input.value);
        });
        $$(".models-series-actions button[data-series-mode]").forEach((button) => {
            button.classList.toggle("is-active", button.dataset.seriesMode === state.seriesMode);
        });
    }

    /* ---------------- 控件同步 ---------------- */
    function syncControls() {
        $$(".models-seg [data-country]").forEach((button) => {
            const active = button.dataset.country === state.country;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", active ? "true" : "false");
        });
        $$(".models-seg [data-open]").forEach((button) => {
            const active = button.dataset.open === state.open;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", active ? "true" : "false");
        });
        $$(".models-seg [data-x]").forEach((button) => {
            const active = button.dataset.x === state.xMode;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", active ? "true" : "false");
        });
        $$(".models-seg [data-currency]").forEach((button) => {
            const active = button.dataset.currency === state.currency;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", active ? "true" : "false");
        });
        const labSelect = $("#models-lab");
        if (labSelect) labSelect.value = state.lab;
        const retired = $("#models-retired");
        if (retired) retired.checked = state.includeRetired;
        const officialOnly = $("#models-official-only");
        if (officialOnly) officialOnly.checked = state.officialOnly;
        const dominated = $("#models-dominated");
        if (dominated) dominated.checked = state.showDominated;
        const oldIndex = $("#models-old-index");
        if (oldIndex) oldIndex.checked = state.showOldIndex;
        const dateFrom = $("#models-date-from");
        if (dateFrom) dateFrom.value = state.dateFrom;
        const dateTo = $("#models-date-to");
        if (dateTo) dateTo.value = state.dateTo;
        const pageSize = $("#models-page-size");
        if (pageSize) pageSize.value = String(state.pageSize);
        syncSeriesUI();
        updateSortButtons();
    }

    /* ---------------- 筛选状态 <-> URL ---------------- */
    function applyUrlState() {
        const params = new URLSearchParams(window.location.search);
        const pick = (key, allowed) => {
            const value = params.get(key);
            return value != null && allowed.includes(value) ? value : null;
        };
        const q = params.get("q");
        if (q && q.trim()) {
            state.q = normalizeSearch(q);
            const input = $("#models-query");
            if (input) input.value = q;
        }
        const country = pick("country", ["all", "cn", "overseas"]);
        if (country) state.country = country;
        const open = pick("open", ["all", "open", "closed"]);
        if (open) state.open = open;
        const lab = params.get("lab");
        if (lab && (lab === "all" || models.some((model) => model.lab === lab))) state.lab = lab;
        if (params.get("official") === "1") state.officialOnly = true;
        if (params.get("retired") === "1") state.includeRetired = true;
        if (params.get("currency") === "USD") state.currency = "USD";
        const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);
        const from = params.get("from");
        const to = params.get("to");
        if (from && validDate(from)) state.dateFrom = from;
        if (to && validDate(to)) state.dateTo = to;
        const seriesMode = pick("seriesMode", ["include", "exclude"]);
        if (seriesMode && params.get("series")) {
            const validIds = new Set(models.map((model) => model.seriesId));
            const selected = params
                .get("series")
                .split(",")
                .filter((id) => validIds.has(id));
            if (selected.length) {
                state.seriesMode = seriesMode;
                state.seriesSel = new Set(selected);
            }
        }
        const sortable = new Set($$(".models-table [data-sort]").map((button) => button.dataset.sort));
        const sort = params.get("sort");
        if (sort && sortable.has(sort)) state.sort.key = sort;
        const dir = pick("dir", ["asc", "desc"]);
        if (dir) state.sort.dir = dir;
        const page = Number.parseInt(params.get("page") || "", 10);
        if (Number.isFinite(page) && page > 1) state.page = page;
        const pageSizeParam = params.get("pageSize");
        if (pageSizeParam === "all") state.pageSize = "all";
        else if (["25", "50", "100"].includes(pageSizeParam)) state.pageSize = Number(pageSizeParam);
        const x = pick("x", ["cost", "price"]);
        if (x) state.xMode = x;
        if (params.get("dominated") === "0") state.showDominated = false;
        if (params.get("old") === "1") state.showOldIndex = true;
    }

    function syncFilterParams() {
        try {
            const url = new URL(window.location.href);
            const params = url.searchParams;
            const setOrDelete = (key, value, fallback) => {
                if (value === fallback || value == null || value === "") params.delete(key);
                else params.set(key, String(value));
            };
            const input = $("#models-query");
            setOrDelete("q", input?.value.trim() || "", "");
            setOrDelete("country", state.country, "all");
            setOrDelete("open", state.open, "all");
            setOrDelete("lab", state.lab, "all");
            setOrDelete("official", state.officialOnly ? "1" : "", "");
            setOrDelete("retired", state.includeRetired ? "1" : "", "");
            setOrDelete("currency", state.currency, "CNY");
            setOrDelete("from", state.dateFrom, "");
            setOrDelete("to", state.dateTo, "");
            if (state.seriesMode !== "all" && state.seriesSel.size) {
                params.set("seriesMode", state.seriesMode);
                params.set("series", [...state.seriesSel].sort().join(","));
            } else {
                params.delete("seriesMode");
                params.delete("series");
            }
            setOrDelete("sort", state.sort.key, "release");
            setOrDelete("dir", state.sort.dir, "desc");
            setOrDelete("page", state.page > 1 ? state.page : "", "");
            setOrDelete("pageSize", state.pageSize === 25 ? "" : state.pageSize, "");
            setOrDelete("x", state.xMode, "cost");
            setOrDelete("dominated", state.showDominated ? "" : "0", "");
            setOrDelete("old", state.showOldIndex ? "1" : "", "");
            window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
        } catch (error) {
            /* ignore history errors */
        }
    }

    /* ---------------- 总渲染 ---------------- */
    function renderAll() {
        updateResult();
        updateSortButtons();
        drawChart();
        drawTimeline();
        renderRankTabs();
        renderRankList();
        renderCompare();
        renderTable();
        updateDrawerNav();
    }

    /* ---------------- 事件绑定 ---------------- */
    const query = $("#models-query");
    if (query) {
        let timer = 0;
        query.addEventListener("input", () => {
            window.clearTimeout(timer);
            timer = window.setTimeout(() => {
                state.q = normalizeSearch(query.value);
                state.page = 1;
                renderAll();
            }, 120);
        });
    }

    $$(".models-seg [data-country]").forEach((button) => {
        button.addEventListener("click", () => {
            state.country = button.dataset.country;
            state.page = 1;
            syncControls();
            renderAll();
        });
    });
    $$(".models-seg [data-open]").forEach((button) => {
        button.addEventListener("click", () => {
            state.open = button.dataset.open;
            state.page = 1;
            syncControls();
            renderAll();
        });
    });
    $$(".models-seg [data-x]").forEach((button) => {
        button.addEventListener("click", () => {
            state.xMode = button.dataset.x;
            syncControls();
            renderAll();
        });
    });

    $$(".models-seg [data-currency]").forEach((button) => {
        button.addEventListener("click", () => {
            state.currency = button.dataset.currency;
            try {
                window.localStorage.setItem("models-currency", state.currency);
            } catch (error) {
                /* ignore */
            }
            syncControls();
            renderAll();
        });
    });

    const labSelect = $("#models-lab");
    if (labSelect) {
        labSelect.addEventListener("change", () => {
            state.lab = labSelect.value;
            state.page = 1;
            renderAll();
        });
    }

    const retired = $("#models-retired");
    if (retired) {
        retired.addEventListener("change", () => {
            state.includeRetired = retired.checked;
            state.page = 1;
            renderAll();
        });
    }

    const officialOnly = $("#models-official-only");
    if (officialOnly) {
        officialOnly.addEventListener("change", () => {
            state.officialOnly = officialOnly.checked;
            state.page = 1;
            renderAll();
        });
    }

    const dominated = $("#models-dominated");
    if (dominated) {
        dominated.addEventListener("change", () => {
            state.showDominated = dominated.checked;
            drawChart();
            syncFilterParams();
        });
    }

    const oldIndex = $("#models-old-index");
    if (oldIndex) {
        oldIndex.addEventListener("change", () => {
            state.showOldIndex = oldIndex.checked;
            renderAll();
        });
    }

    $$(".models-table [data-sort]").forEach((button) => {
        button.addEventListener("click", () => {
            const key = button.dataset.sort;
            if (state.sort.key === key) state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
            else state.sort = { key, dir: key === "name" || key === "release" ? "asc" : "desc" };
            state.page = 1;
            renderTable();
            updateSortButtons();
        });
    });

    const tabs = $("#models-rank-tabs");
    if (tabs) {
        tabs.addEventListener("click", (event) => {
            const button = event.target.closest("button[data-metric]");
            if (!button) return;
            state.rankMetric = button.dataset.metric;
            renderRankTabs();
            renderRankList();
        });
    }

    const seriesPanel = $("#models-series-list");
    const tableSeriesList = $("#models-table-series-list");
    if (seriesPanel && tableSeriesList) tableSeriesList.innerHTML = seriesPanel.innerHTML;

    function onSeriesChange(event) {
        const input = event.target.closest('input[type="checkbox"]');
        if (!input) return;
        if (input.checked) state.seriesSel.add(input.value);
        else state.seriesSel.delete(input.value);
        syncSeriesUI();
        if (state.seriesMode !== "all") {
            state.page = 1;
            renderAll();
        }
    }

    [seriesPanel, tableSeriesList].forEach((panel) => {
        if (panel) panel.addEventListener("change", onSeriesChange);
    });

    $$(".models-series-actions button[data-series-mode]").forEach((button) => {
        button.addEventListener("click", () => {
            state.seriesMode = button.dataset.seriesMode;
            if (state.seriesMode === "all") state.seriesSel.clear();
            state.page = 1;
            syncControls();
            renderAll();
        });
    });

    const dateFrom = $("#models-date-from");
    const dateTo = $("#models-date-to");
    const dateClear = $("#models-date-clear");
    function onDateChange() {
        state.dateFrom = dateFrom?.value || "";
        state.dateTo = dateTo?.value || "";
        state.page = 1;
        renderAll();
    }
    if (dateFrom) dateFrom.addEventListener("change", onDateChange);
    if (dateTo) dateTo.addEventListener("change", onDateChange);
    if (dateClear) {
        dateClear.addEventListener("click", () => {
            state.dateFrom = "";
            state.dateTo = "";
            if (dateFrom) dateFrom.value = "";
            if (dateTo) dateTo.value = "";
            state.page = 1;
            renderAll();
        });
    }

    const pageSizeSelect = $("#models-page-size");
    if (pageSizeSelect) {
        pageSizeSelect.addEventListener("change", () => {
            state.pageSize = pageSizeSelect.value === "all" ? "all" : Number(pageSizeSelect.value) || 25;
            state.page = 1;
            renderTable();
        });
    }

    const reset = $("#models-reset");
    if (reset) {
        reset.addEventListener("click", () => {
            Object.assign(state, {
                q: "",
                country: "all",
                open: "all",
                lab: "all",
                includeRetired: false,
                officialOnly: false,
                seriesMode: "all",
                dateFrom: "",
                dateTo: "",
                sort: { key: "release", dir: "desc" },
                page: 1,
                xMode: "cost",
                showDominated: true,
                showOldIndex: false,
                selected: new Set(),
                rankMetric: "aaIndex",
            });
            state.seriesSel.clear();
            if (query) query.value = "";
            if (dateFrom) dateFrom.value = "";
            if (dateTo) dateTo.value = "";
            syncControls();
            closeDrawer();
            renderAll();
        });
    }

    const clearCompare = $("#models-compare-clear");
    if (clearCompare) {
        clearCompare.addEventListener("click", () => {
            state.selected.clear();
            renderCompare();
            drawChart();
            renderTable();
        });
    }

    $("#models-drawer-close")?.addEventListener("click", closeDrawer);
    $("#models-drawer-prev")?.addEventListener("click", () => stepDrawer(-1));
    $("#models-drawer-next")?.addEventListener("click", () => stepDrawer(1));
    const copyLink = $("#models-drawer-copy");
    let copyTimer = 0;
    if (copyLink) {
        const copyLabel = copyLink.textContent;
        copyLink.addEventListener("click", async () => {
            syncModelParam(state.detailId);
            const link = window.location.href;
            let ok = false;
            try {
                await navigator.clipboard.writeText(link);
                ok = true;
            } catch (error) {
                try {
                    const area = document.createElement("textarea");
                    area.value = link;
                    area.setAttribute("readonly", "");
                    area.style.position = "fixed";
                    area.style.opacity = "0";
                    document.body.appendChild(area);
                    area.select();
                    ok = document.execCommand("copy");
                    area.remove();
                } catch (fallbackError) {
                    ok = false;
                }
            }
            if (!ok) {
                window.prompt("复制此模型链接", link);
                return;
            }
            window.clearTimeout(copyTimer);
            copyLink.textContent = "已复制";
            copyLink.classList.add("is-copied");
            copyLink.setAttribute("aria-label", "已复制模型链接");
            copyTimer = window.setTimeout(() => {
                copyLink.textContent = copyLabel;
                copyLink.classList.remove("is-copied");
                copyLink.setAttribute("aria-label", "复制模型链接");
            }, 1800);
        });
    }
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && state.detailId) closeDrawer();
        if (!state.detailId || event.altKey || event.ctrlKey || event.metaKey) return;
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || "")) return;
        if (event.key === "ArrowLeft") {
            event.preventDefault();
            stepDrawer(-1);
        } else if (event.key === "ArrowRight") {
            event.preventDefault();
            stepDrawer(1);
        }
    });

    let resizeTimer = 0;
    const onResize = () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
            drawChart();
            drawTimeline();
        }, 120);
    };
    window.addEventListener("resize", onResize);
    if ("ResizeObserver" in window) {
        const observer = new ResizeObserver(onResize);
        if (chartCanvas) observer.observe(chartCanvas.parentElement);
        if (timelineCanvas) observer.observe(timelineCanvas.parentElement);
    }

    new MutationObserver(() => {
        drawChart();
        drawTimeline();
    }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });

    /* ---------------- 启动 ---------------- */
    root.classList.add("models-ready");
    applyUrlState();
    syncControls();
    renderAll();
    const initialModelId = new URLSearchParams(window.location.search).get("model");
    if (initialModelId) {
        if (byId.has(initialModelId)) openDrawer(initialModelId);
        else syncModelParam(null);
    }
})();
