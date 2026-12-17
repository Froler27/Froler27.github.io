const maxInteger = BigInt(Number.MAX_SAFE_INTEGER)
const limit = 1n << 256n
const operators = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2 }

function rational(numerator, denominator = 1n) {
  if (!denominator) throw Error('除数不能为 0。')
  if (numerator <= -limit || numerator >= limit || denominator <= -limit || denominator >= limit) {
    throw Error('表达式的中间结果过大。')
  }
  return denominator < 0n ? [-numerator, -denominator] : [numerator, denominator]
}

function calculate(operator, [a, b], [c, d]) {
  switch (operator) {
    case '+': return rational(a * d + b * c, b * d)
    case '-': return rational(a * d - b * c, b * d)
    case '*': return rational(a * c, b * d)
    case '/': return rational(a * d, b * c)
    case '%':
      if (!c) throw Error('取余的除数不能为 0。')
      return rational(a * d % (b * c), b * d)
  }
}

function asInteger([numerator, denominator]) {
  if (numerator % denominator !== 0n) throw Error('计算结果必须是整数。')
  return numerator / denominator
}

export function evaluateInteger(input, label, resolve = name => {
  throw Error('未知变量 ' + name + '。')
}) {
  try {
    const source = String(input).trim().replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-')
    if (!source || source.length > 160) throw Error('请输入 1 到 160 个字符。')
    const tokens = source.match(/0x[\da-f]+|\d+(?:\.\d*)?|\.\d+|[a-z_][a-z_0-9]*|[^\s]/gi)
    let index = 0

    function expect(token) {
      if (tokens[index++] !== token) throw Error('缺少「' + token + '」，请检查表达式。')
    }

    function primary() {
      const token = tokens[index++]
      if (!token) throw Error('表达式不完整。')
      if (token === '(') {
        const value = expression()
        expect(')')
        return value
      }
      if (token === '+') return primary()
      if (token === '-') {
        const [a, b] = primary()
        return rational(-a, b)
      }
      if (/^(?:0x[\da-f]+|\d+(?:\.\d*)?|\.\d+)$/i.test(token)) {
        if (token.includes('.')) {
          const fractionLength = token.length - token.indexOf('.') - 1
          return rational(BigInt(token.replace('.', '')), 10n ** BigInt(fractionLength))
        }
        const value = BigInt(token)
        if (value > maxInteger) throw Error('数值超出安全整数范围。')
        return rational(value)
      }
      if (token.toLowerCase() === 'align' && tokens[index] === '(') {
        expect('(')
        const value = asInteger(expression())
        expect(',')
        const alignment = asInteger(expression())
        expect(')')
        if (value < 0n || alignment <= 0n) throw Error('align 要求数值非负、对齐量为正。')
        return rational((value + alignment - 1n) / alignment * alignment)
      }
      if (/^[a-z_]\w*$/i.test(token)) return rational(BigInt(resolve(token)))
      throw Error('无法识别「' + token + '」。')
    }

    function expression(minimum = 1) {
      let value = primary()
      while ((operators[tokens[index]] || 0) >= minimum) {
        const operator = tokens[index++]
        value = calculate(operator, value, expression(operators[operator] + 1))
      }
      return value
    }

    const result = asInteger(expression())
    if (index !== tokens.length) throw Error('请检查括号和运算符。')
    if (result < 0n || result > maxInteger) throw Error('结果须为安全范围内的非负整数。')
    return Number(result)
  } catch (error) {
    throw Error(label + '：' + error.message)
  }
}

export function splitBitfields(source) {
  const fields = []
  let depth = 0
  let start = 0
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '(') depth++
    else if (source[i] === ')') depth--
    else if (source[i] === ',' && depth === 0) {
      fields.push(source.slice(start, i))
      start = i + 1
    }
  }
  fields.push(source.slice(start))
  return fields
}
