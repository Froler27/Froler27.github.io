const directory = document.querySelector('[data-concept-directory]');
if (directory) {
    const filter = directory.querySelector('[data-concept-filter]');
    const search = filter.querySelector('input');
    const status = filter.querySelector('[data-concept-count]');
    const sections = Array.from(directory.querySelectorAll('[data-concept-domain]'), (section) => ({
        section,
        items: Array.from(section.querySelectorAll('[data-concept-item]'), (item) => ({
            item,
            text: `${item.textContent} ${item.dataset.keywords}`.toLowerCase(),
        })),
    }));
    function update() {
        const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
        let total = 0;
        for (const { section, items } of sections) {
            let matches = 0;
            for (const { item, text } of items) {
                const visible = words.every((word) => text.includes(word));
                item.hidden = !visible;
                if (visible) matches++;
            }
            section.hidden = matches === 0;
            const anchor = directory.querySelector(`.concept-domains a[href="#${section.id}"]`);
            anchor.hidden = matches === 0;
            total += matches;
        }
        status.textContent = total ? `${total} 个知识点` : '没有匹配的知识点';
    }
    search.addEventListener('input', update);
    filter.hidden = false;
    update();
}
