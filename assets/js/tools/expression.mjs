export function evaluateExpression(expression) {
    const normalized = expression.replaceAll("×", "*").replaceAll("÷", "/").replaceAll("−", "-");
    const tokens = normalized.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|\S/gi) ?? [];
    let position = 0;

    function invalidExpression() {
        return new Error("请检查算式是否完整。");
    }

    function readFinite(value) {
        if (!Number.isFinite(value)) throw new Error("超出可计算范围。");
        return value;
    }

    function accept(token) {
        if (tokens[position] !== token) return false;
        position++;
        return true;
    }

    function primary() {
        if (accept("(")) {
            const value = sum();
            if (!accept(")")) throw invalidExpression();
            return value;
        }
        const token = tokens[position];
        if (!token || !/^(?:\d|\.\d)/.test(token)) throw invalidExpression();
        position++;
        return readFinite(Number(token));
    }

    function signedValue() {
        if (accept("+")) return signedValue();
        if (accept("-")) return -signedValue();
        const value = primary();
        return accept("%") ? value / 100 : value;
    }

    function product() {
        let value = signedValue();
        while (tokens[position] === "*" || tokens[position] === "/") {
            const operator = tokens[position++];
            const operand = signedValue();
            if (operator === "/" && operand === 0) throw new Error("除数不能为 0。");
            value = readFinite(operator === "*" ? value * operand : value / operand);
        }
        return value;
    }

    function sum() {
        let value = product();
        while (tokens[position] === "+" || tokens[position] === "-") {
            const operator = tokens[position++];
            const operand = product();
            value = readFinite(operator === "+" ? value + operand : value - operand);
        }
        return value;
    }

    const result = sum();
    if (position !== tokens.length) throw invalidExpression();
    return String(Number.isSafeInteger(result) ? result : Number(result.toPrecision(15)));
}
