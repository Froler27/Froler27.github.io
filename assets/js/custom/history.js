const explorer = document.getElementById('history-explorer');
if (explorer) {
    const stages = [...explorer.querySelectorAll('[data-history-stage]')];
    const rail = explorer.querySelector('[data-history-rail]');
    const mode = explorer.querySelector('[data-history-mode]');
    const controls = explorer.querySelector('[data-history-controls]');
    const position = explorer.querySelector('[data-history-position]');
    const previous = controls.querySelector('[data-history-step="-1"]');
    const next = controls.querySelector('[data-history-step="1"]');

    if (stages.length) {
        const stageIndex = (id) => stages.findIndex((stage) => stage.id === id);
        const fragmentIndex = stageIndex(location.hash.slice(1));
        const initialIndex = Math.max(0, stageIndex(explorer.dataset.initial));
        let active = fragmentIndex >= 0 ? fragmentIndex : initialIndex;
        let continuous = false;

        const buttons = stages.map((stage, index) => {
            const button = document.createElement('button');
            const year = document.createElement('span');
            const label = document.createElement('span');
            button.type = 'button';
            button.setAttribute('aria-controls', stage.id);
            button.className = 'history-node';
            year.className = 'history-node-year';
            year.textContent = stage.dataset.year;
            label.className = 'history-node-label';
            label.textContent = stage.dataset.label;
            button.append(year, label);
            button.addEventListener('click', () => select(index));
            rail.append(button);
            return button;
        });

        function keepNodeInView() {
            const bounds = rail.getBoundingClientRect();
            const selected = buttons[active].getBoundingClientRect();
            if (selected.left < bounds.left) rail.scrollLeft -= bounds.left - selected.left + 8;
            if (selected.right > bounds.right) rail.scrollLeft += selected.right - bounds.right + 8;
        }

        function render() {
            stages.forEach((stage, index) => {
                stage.hidden = !continuous && index !== active;
                buttons[index].setAttribute('aria-pressed', String(!continuous && index === active));
                buttons[index].tabIndex = index === active ? 0 : -1;
            });
            mode.setAttribute('aria-pressed', String(continuous));
            controls.hidden = continuous;
            previous.disabled = active === 0;
            next.disabled = active === stages.length - 1;
            position.textContent = `第 ${active + 1} / ${stages.length} 阶段 · ${stages[active].dataset.label}`;
            keepNodeInView();
        }

        function select(index) {
            if (index < 0 || index >= stages.length) return;
            active = index;
            continuous = false;
            window.history.replaceState(window.history.state, '', `#${stages[index].id}`);
            render();
        }

        rail.addEventListener('keydown', (event) => {
            const destinations = {
                ArrowLeft: Math.max(0, active - 1),
                ArrowRight: Math.min(stages.length - 1, active + 1),
                Home: 0,
                End: stages.length - 1,
            };
            if (!Object.prototype.hasOwnProperty.call(destinations, event.key)) return;
            event.preventDefault();
            select(destinations[event.key]);
            buttons[active].focus({ preventScroll: true });
        });
        mode.addEventListener('click', () => {
            continuous = !continuous;
            render();
        });
        controls.addEventListener('click', (event) => {
            const button = event.target.closest('[data-history-step]');
            if (!button || button.disabled) return;
            select(active + Number(button.dataset.historyStep));
            stages[active].focus({ preventScroll: true });
            stages[active].scrollIntoView({ block: 'start' });
        });
        window.addEventListener('hashchange', () => {
            const index = stageIndex(location.hash.slice(1));
            if (index < 0) return;
            active = index;
            render();
            stages[index].scrollIntoView({ block: 'start' });
        });

        rail.hidden = false;
        mode.hidden = false;
        render();
        if (fragmentIndex >= 0) stages[active].scrollIntoView({ block: 'start' });
    }
}
