import { evaluateExpression } from "./expression.mjs";

const form = document.querySelector("#calculator");
const expression = form.querySelector("#expression");
const result = form.querySelector("#result");
let lastResult = null;

function resetResult() {
    lastResult = null;
    result.value = "—";
    expression.removeAttribute("aria-invalid");
}

function clear() {
    expression.value = "";
    resetResult();
}

function insert(key) {
    if (lastResult !== null && key !== ")") {
        expression.value = /^[+−×÷%*/-]$/.test(key) ? lastResult : "";
        expression.setSelectionRange(expression.value.length, expression.value.length);
    }
    const { selectionStart: start, selectionEnd: end } = expression;
    if (expression.value.length - (end - start) + key.length > expression.maxLength) return;
    expression.setRangeText(key, start, end, "end");
    resetResult();
}

expression.addEventListener("input", resetResult);

form.addEventListener("submit", event => {
    event.preventDefault();
    if (!expression.value.trim()) {
        resetResult();
        expression.focus();
        return;
    }

    try {
        lastResult = evaluateExpression(expression.value);
        result.value = lastResult;
        expression.removeAttribute("aria-invalid");
    } catch (error) {
        lastResult = null;
        result.value = error.message;
        expression.setAttribute("aria-invalid", "true");
    }
});

form.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;

    if (button.dataset.action === "clear") clear();
    else if (button.dataset.action === "backspace") {
        const { selectionStart: start, selectionEnd: end } = expression;
        const from = start === end ? Math.max(0, start - 1) : start;
        if (from === end) return;
        expression.setRangeText("", from, end, "end");
        resetResult();
    } else if (button.dataset.key) insert(button.dataset.key);
});

form.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === "Escape") {
        event.preventDefault();
        clear();
        return;
    }
    if (event.target !== expression) return;

    if (event.key === "=") {
        event.preventDefault();
        form.requestSubmit();
    } else if (lastResult !== null && expression.selectionStart === expression.value.length &&
        /^[\d.()+%*/−×÷-]$/.test(event.key)) {
        event.preventDefault();
        insert(event.key);
    }
});

form.querySelector("fieldset").disabled = false;
