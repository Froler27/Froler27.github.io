(() => {
    const atlas = document.getElementById("knowledge-atlas");
    if (!atlas) return;

    const get = (id) => document.getElementById(id);
    const data = JSON.parse(get("knowledge-data").textContent);
    const domains = new Map(data.domains.map((domain) => [domain.id, domain]));
    const nodes = new Map(data.nodes.map((node) => [node.id, node]));
    const connections = new Map(data.nodes.map((node) => [node.id, []]));

    for (const edge of data.edges) {
        const [source, target] = edge;
        connections.get(source).push(edge);
        connections.get(target).push(edge);
    }

    const tabs = [...atlas.querySelectorAll("[data-domain]")];
    const zones = [...atlas.querySelectorAll("[data-zone]")];
    const overview = get("atlas-zones");
    const map = get("atlas-map");
    const paths = get("atlas-paths");
    const focusMap = get("atlas-focus");
    const panel = get("atlas-panel");
    const search = get("atlas-query");
    const title = get("atlas-title");
    const back = get("atlas-back");
    const empty = get("atlas-empty");
    const legend = get("atlas-legend");
    const focusIcon = get("atlas-focus-icon");
    const overviewNodes = new Map(
        [...overview.querySelectorAll("[data-node]")].map((element) => [element.dataset.node, element])
    );
    const labels = {
        before: "先了解",
        after: "接着学",
        related: "相关概念",
    };
    const relationKeys = Object.keys(labels);
    let focusId = null;
    let filter = "all";
    let previewId = null;
    let drawFrame = 0;

    function element(tag, className, value) {
        const item = document.createElement(tag);
        if (className) item.className = className;
        if (value) item.textContent = value;
        return item;
    }

    function conceptLink(node, withDot = true) {
        const link = element("a");
        link.href = node.url;
        if (withDot) {
            const dot = element("span", "atlas-dot");
            dot.setAttribute("aria-hidden", "true");
            link.append(dot);
        }
        link.append(node.label);
        return link;
    }

    function focusButton(node) {
        const button = element("button", "atlas-focus-button");
        button.type = "button";
        button.dataset.focus = node.id;
        button.title = `查看「${node.label}」的关系`;
        button.setAttribute("aria-label", button.title);
        button.append(focusIcon.content.cloneNode(true));
        return button;
    }

    function focusNode(node, isCenter) {
        const item = element(isCenter ? "div" : "li", "atlas-node");
        item.dataset.node = node.id;
        item.style.setProperty("--topic", domains.get(node.domain).color);
        item.append(conceptLink(node));
        if (!isCenter) item.append(focusButton(node));
        return item;
    }

    function relations(id) {
        const groups = { before: [], after: [], related: [] };
        for (const [source, target, type] of connections.get(id)) {
            const other = source === id ? target : source;
            const group = type !== "prerequisite" ? "related" : target === id ? "before" : "after";
            groups[group].push(nodes.get(other));
        }
        return groups;
    }

    function relationGroup(key, items, insideMap) {
        const group = element("section", "atlas-relation");
        group.dataset.relation = key;
        group.append(element(insideMap ? "h3" : "h4", "", labels[key]));
        const list = element("ul");
        for (const node of items) {
            if (insideMap) {
                list.append(focusNode(node, false));
            } else {
                const item = element("li", "atlas-panel-relation");
                item.style.setProperty("--topic", domains.get(node.domain).color);
                item.append(conceptLink(node), focusButton(node));
                list.append(item);
            }
        }
        group.append(list);
        return group;
    }

    function renderFocus(node) {
        const domain = domains.get(node.domain);
        const groups = relations(node.id);
        const center = element("div", "atlas-center");
        center.style.setProperty("--topic", domain.color);
        center.append(element("p", "atlas-center-domain", domain.label), focusNode(node, true));
        const cluster = element("div", "atlas-cluster");
        cluster.append(center);
        for (const key of relationKeys) {
            if (groups[key].length) cluster.append(relationGroup(key, groups[key], true));
        }
        focusMap.replaceChildren(cluster);

        const domainLabel = element("p", "atlas-panel-domain");
        domainLabel.style.setProperty("--topic", domain.color);
        domainLabel.append(element("span", "atlas-dot"), domain.label);
        const open = element("a", "atlas-open-link", "阅读讲解");
        open.href = node.url;
        panel.replaceChildren(
            domainLabel,
            element("h3", "", node.label),
            element("p", "atlas-summary", node.desc),
            open
        );
        for (const key of relationKeys) {
            if (groups[key].length) panel.append(relationGroup(key, groups[key], false));
        }
    }

    function renderEntries() {
        const isFiltered = filter !== "all";
        const list = element("ul", "atlas-entries");
        for (const domain of data.domains) {
            if (isFiltered && domain.id !== filter) continue;
            const node = nodes.get(domain.entry);
            if (!node) continue;

            const item = element("li");
            const button = element("button", "atlas-entry");
            const copy = element("span");
            button.type = "button";
            button.dataset.focus = node.id;
            button.style.setProperty("--topic", domain.color);
            copy.append(element("strong", "", node.label), element("small", "", domain.label));
            button.append(element("span", "atlas-dot"), copy, focusIcon.content.cloneNode(true));
            item.append(button);
            list.append(item);
        }
        panel.replaceChildren(element("h3", "", "从这里开始"), list);
    }

    function renderMatches(matches) {
        const results = element("ul", "atlas-matches");
        for (const node of matches) {
            const item = element("li", "atlas-panel-relation");
            item.style.setProperty("--topic", domains.get(node.domain).color);
            item.append(conceptLink(node), focusButton(node));
            results.append(item);
        }
        const heading = element("h3", "", `找到 ${matches.length} 个知识点`);
        heading.setAttribute("role", "status");
        panel.replaceChildren(heading, results);
    }

    function drawLines() {
        drawFrame = 0;
        const active = focusId || previewId;
        const renderedNodes = focusId
            ? new Map([...focusMap.querySelectorAll("[data-node]")].map((item) => [item.dataset.node, item]))
            : overviewNodes;
        const visibleEdges = active ? connections.get(active) : data.edges;
        const faint = !active;
        const origin = map.getBoundingClientRect();
        const fragment = document.createDocumentFragment();

        for (const [source, target, type] of visibleEdges) {
            const from = renderedNodes.get(source);
            const to = renderedNodes.get(target);
            if (!from || !to || !from.getClientRects().length || !to.getClientRects().length) continue;
            if (faint && filter === "all" && nodes.get(source).domain === nodes.get(target).domain) continue;
            if (faint && map.offsetWidth < 580) continue;

            const a = from.getBoundingClientRect();
            const b = to.getBoundingClientRect();
            const horizontal = Math.max(a.left, b.left) > Math.min(a.right, b.right);
            const forward = horizontal ? a.left < b.left : a.top < b.top;
            const x1 = (horizontal ? (forward ? a.right : a.left) : a.left + a.width / 2) - origin.left;
            const x2 = (horizontal ? (forward ? b.left : b.right) : b.left + b.width / 2) - origin.left;
            const y1 = (horizontal ? a.top + a.height / 2 : (forward ? a.bottom : a.top)) - origin.top;
            const y2 = (horizontal ? b.top + b.height / 2 : (forward ? b.top : b.bottom)) - origin.top;
            const bend = horizontal ? (x1 + x2) / 2 : (y1 + y2) / 2;
            const curve = horizontal
                ? `M${x1},${y1} C${bend},${y1} ${bend},${y2} ${x2},${y2}`
                : `M${x1},${y1} C${x1},${bend} ${x2},${bend} ${x2},${y2}`;
            const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
            const prerequisite = type === "prerequisite";
            path.setAttribute("d", curve);
            path.setAttribute("class", prerequisite ? "atlas-line is-order" : "atlas-line is-related");
            if (faint) path.classList.add("is-faint");
            if (prerequisite && !faint) path.setAttribute("marker-end", "url(#atlas-direction)");
            fragment.append(path);
        }

        paths.replaceChildren(fragment);
    }

    function queueDraw() {
        if (!drawFrame) drawFrame = requestAnimationFrame(drawLines);
    }

    function preview(id) {
        if (id === previewId || focusId) return;
        previewId = id;
        const adjacent = new Set();
        if (id) {
            for (const [a, b] of connections.get(id)) adjacent.add(id === a ? b : a);
        }
        for (const [nodeId, item] of overviewNodes) {
            item.classList.toggle("is-preview", nodeId === id);
            item.classList.toggle("is-adjacent", adjacent.has(nodeId));
        }
        queueDraw();
    }

    function render() {
        const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const selected = nodes.get(focusId);
        const matches = [];
        preview(null);
        overview.hidden = Boolean(selected);
        focusMap.hidden = !selected;
        back.hidden = !selected && filter === "all" && !terms.length;
        overview.classList.toggle("is-filtered", filter !== "all");
        for (const tab of tabs) {
            tab.setAttribute("aria-pressed", String(!selected && tab.dataset.domain === filter));
        }

        if (selected) {
            title.textContent = `${selected.label}的关系图`;
            empty.hidden = true;
            renderFocus(selected);
        } else {
            const visibleDomains = new Set();
            for (const node of data.nodes) {
                const text = `${node.label} ${node.id.replace(/-/g, " ")} ${node.id} ${node.kw || ""}`.toLowerCase();
                const show = (filter === "all" || node.domain === filter) && terms.every((term) => text.includes(term));
                overviewNodes.get(node.id).hidden = !show;
                if (show) {
                    matches.push(node);
                    visibleDomains.add(node.domain);
                }
            }
            for (const zone of zones) zone.hidden = !visibleDomains.has(zone.dataset.zone);

            title.textContent = terms.length ? "搜索结果" : domains.get(filter)?.label || "全图概览";
            empty.hidden = matches.length > 0;
            if (terms.length) renderMatches(matches);
            else renderEntries();
        }
        queueDraw();
    }

    function show(id, moveFocus = false) {
        preview(null);
        focusId = nodes.has(id) ? id : null;
        const next = new URL(location.href);
        if (focusId) next.searchParams.set("focus", focusId);
        else next.searchParams.delete("focus");
        if (next.href !== location.href) history.pushState(null, "", next);
        render();
        if (moveFocus) title.focus();
    }

    atlas.addEventListener("click", (event) => {
        const control = event.target.closest("[data-focus], [data-domain], #atlas-back");
        if (!control) return;
        if (control.dataset.focus) {
            show(control.dataset.focus, true);
        } else {
            filter = control.dataset.domain || "all";
            if (control === back) search.value = "";
            show(null, control === back);
        }
    });

    search.addEventListener("input", () => show(null));
    overview.addEventListener("pointerover", (event) => {
        if (event.pointerType !== "touch") preview(event.target.closest("[data-node]")?.dataset.node || null);
    });
    overview.addEventListener("pointerleave", () => preview(null));
    overview.addEventListener("focusin", (event) => preview(event.target.closest("[data-node]")?.dataset.node || null));
    overview.addEventListener("focusout", (event) => {
        if (!overview.contains(event.relatedTarget)) preview(null);
    });

    function restoreUrl() {
        const id = new URLSearchParams(location.search).get("focus");
        preview(null);
        focusId = nodes.has(id) ? id : null;
        filter = "all";
        search.value = "";
        render();
    }

    for (const [id, item] of overviewNodes) item.append(focusButton(nodes.get(id)));
    get("atlas-toolbar").hidden = false;
    panel.hidden = false;
    legend.hidden = false;
    window.addEventListener("popstate", restoreUrl);
    const resizeObserver = new ResizeObserver(queueDraw);
    resizeObserver.observe(map);
    document.fonts?.ready.then(queueDraw);
    restoreUrl();
})();
