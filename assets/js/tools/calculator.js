import { evaluateExpression } from "./expression.mjs";

const template = document.querySelector("#calculator-template");
const grid = document.querySelector("#calculator-grid");
const addButton = document.querySelector("#calculator-add");
let nextNumber = 1;

function addCalculator() {
    const card = template.content.firstElementChild.cloneNode(true);
    const heading = card.querySelector("h2");
    const closeButton = card.querySelector('[data-action="close"]');
    const form = card.querySelector("form");
    const expression = form.querySelector("input");
    const preview = form.querySelector("[data-preview]");
    const previewLabel = form.querySelector("[data-preview-label]");
    const error = form.querySelector("[data-error]");
    const history = card.querySelector("[data-history]");
    const emptyHistory = card.querySelector("[data-history-empty]");

    const number = nextNumber++;
    const prefix = `calculator-${number}`;
    heading.textContent = `计算器 ${number}`;
    heading.id = `${prefix}-title`;
    card.setAttribute("aria-labelledby", heading.id);
    closeButton.setAttribute("aria-label", `关闭计算器 ${number}`);
    expression.id = `${prefix}-expression`;
    form.querySelector("[data-expression-label]").htmlFor = expression.id;
    previewLabel.id = `${prefix}-preview-label`;
    preview.setAttribute("aria-labelledby", previewLabel.id);
    preview.setAttribute("for", expression.id);
    error.id = `${prefix}-error`;
    expression.setAttribute("aria-describedby", `calculator-help ${error.id}`);

    function updatePreview() {
        error.textContent = "";
        expression.removeAttribute("aria-invalid");
        preview.value = "—";
        if (!expression.value.trim()) return {};

        try {
            const value = evaluateExpression(expression.value);
            preview.value = value;
            return { value };
        } catch (failure) {
            return { message: failure.message };
        }
    }

    function clear() {
        expression.value = "";
        updatePreview();
    }

    expression.addEventListener("input", updatePreview);

    form.addEventListener("submit", event => {
        event.preventDefault();
        const { value, message } = updatePreview();
        if (value === undefined) {
            if (message) {
                error.textContent = message;
                expression.setAttribute("aria-invalid", "true");
            } else {
                expression.focus();
            }
            return;
        }

        const entry = document.createElement("li");
        const calculation = document.createElement("span");
        const result = document.createElement("strong");
        calculation.textContent = expression.value;
        result.textContent = `= ${value}`;
        entry.append(calculation, result);
        emptyHistory.hidden = true;
        history.prepend(entry);
    });

    form.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (!button) return;
        if (button.dataset.action === "clear") {
            clear();
            return;
        }

        const { selectionStart: start, selectionEnd: end } = expression;
        if (button.dataset.action === "backspace") {
            const from = start === end ? Math.max(0, start - 1) : start;
            if (from === end) return;
            expression.setRangeText("", from, end, "end");
        } else if (button.dataset.key) {
            const key = button.dataset.key;
            if (expression.value.length - (end - start) + key.length > expression.maxLength) return;
            expression.setRangeText(key, start, end, "end");
        } else {
            return;
        }
        updatePreview();
    });

    form.addEventListener("keydown", event => {
        if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;

        if (event.key === "Escape") {
            event.preventDefault();
            clear();
        } else if (event.target === expression && event.key === "=") {
            event.preventDefault();
            form.requestSubmit();
        }
    });

    closeButton.addEventListener("click", () => {
        card.remove();
        addButton.focus();
    });

    grid.append(card);
    return expression;
}

addCalculator();
addButton.disabled = false;
addButton.addEventListener("click", () => addCalculator().focus());
