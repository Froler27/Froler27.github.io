import { evaluateExpression } from '../tools/expression.mjs'

export const presets = {
  'DeepSeek': ['https://api.deepseek.com', 'deepseek-flash'],
  '阿里云百炼 · 千问': ['https://dashscope.aliyuncs.com/compatible-mode/v1', 'qwen-plus', '请按控制台填写所在地域或业务空间专属 Base URL。'],
  '火山方舟 · 豆包': ['https://ark.cn-beijing.volces.com/api/v3', '', '普通密钥查询可见模型。ep- 接入点可手填，或在下方本机转接说明中查看获取方法。'],
  '智谱 · GLM': ['https://open.bigmodel.cn/api/paas/v4'],
  '月之暗面 · Kimi': ['https://api.moonshot.cn/v1'],
  '硅基流动': ['https://api.siliconflow.cn/v1', '', '使用完整模型名称，包括组织前缀。'],
  '百度智能云 · 千帆': ['https://qianfan.baidubce.com/v2'],
  '腾讯云 · 混元': ['https://api.hunyuan.cloud.tencent.com/v1'],
  'MiniMax 国内': ['https://api.minimaxi.com/v1'],
  '小米 MiMo': ['https://api.xiaomimimo.com/v1'],
  'OpenAI': ['https://api.openai.com/v1'],
  'Anthropic · Claude': ['https://api.anthropic.com/v1', '', '', 'claude'],
  'Google · Gemini': ['https://generativelanguage.googleapis.com/v1beta/openai'],
  'OpenRouter': ['https://openrouter.ai/api/v1'],
  'Ollama 本地': ['http://127.0.0.1:11434/v1', '', '请先启动 Ollama 并允许本网站来源。'],
  'LM Studio 本地': ['http://127.0.0.1:1234/v1', '', '请启动本地推理服务并检查跨域设置。'],
  '本机转接': ['http://127.0.0.1:18761/v1', '', '选择与上游一致的协议，只填终端的临时口令。'],
  '自定义服务': ['', '', '可使用自有网关，支持 HTTPS 或本机回环地址。']
}
export function endpoint(value, protocol) {
  const url = new URL(value)
  if (url.username || url.password || url.search || url.hash ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))) {
    throw Error('请使用 HTTPS 或本机 HTTP，不要把密钥、查询参数或片段写入地址。')
  }
  const suffix = {chat:'/chat/completions',responses:'/responses',claude:'/messages'}[protocol]
  url.pathname = url.pathname.replace(/\/+$/, '')
  if (/\/(chat\/completions|messages|responses)$/.test(url.pathname) && !url.pathname.endsWith(suffix)) throw Error('接口路径与所选协议不匹配。')
  if (!url.pathname.endsWith(suffix)) url.pathname = url.pathname.replace(/\/$/, '') + suffix
  return url.href
}

const calculator = {type:'function', function:{name:'calculate', description:'Calculate one arithmetic expression using parentheses, + - * / and percent.',
  parameters:{type:'object',properties:{expression:{type:'string'}},required:['expression'],additionalProperties:false}}}

function calculate(call) {
  try {
    const {expression} = JSON.parse(call.function.arguments)
    if (call.function.name !== 'calculate' || typeof expression !== 'string' || expression.length > 256) throw Error()
    return expression + ' = ' + evaluateExpression(expression)
  } catch { return '计算失败，请检查算式。' }
}

function request(options, messages, key, allowTools) {
  const {model,system,protocol,stream} = options
  const headers = {'Content-Type':'application/json'}
  let body = {model,stream}
  if (protocol === 'claude') {
    headers['anthropic-version'] = '2023-06-01'
    headers['anthropic-dangerous-direct-browser-access'] = 'true'
    if (key) headers['x-api-key'] = key
    body = {...body, messages, max_tokens:4096, system:system || undefined}
  } else {
    if (key) headers.Authorization = 'Bearer ' + key
    if (protocol === 'responses') {
      Object.assign(body, {input:messages, instructions:system || undefined, store:false})
    } else {
      body.messages = system ? [{role:'system',content:system},...messages] : messages
      if (allowTools) body.tools = [calculator]
    }
  }
  return {method:'POST', headers, body:JSON.stringify(body), credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', cache:'no-store'}
}

async function* events(response, stream) {
  if (!stream || response.headers.get('content-type')?.includes('application/json')) {
    yield await response.json()
    return
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    while (true) {
      const {value,done} = await reader.read()
      buffer += done ? '\n\n' : value
      const parts = buffer.split(/\r?\n\r?\n/)
      buffer = parts.pop()
      for (const part of parts) {
        const data = part.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
        if (!data) continue
        if (data.trim() === '[DONE]') return
        yield JSON.parse(data)
      }
      if (done) break
    }
  } finally { await reader.cancel().catch(()=>{}) }
}

export async function complete(options, history, key, signal, update) {
  const messages = history.map(({role,content})=>({role,content}))
  const url = endpoint(options.endpoint, options.protocol)
  for (let round=0; round<3; round++) {
    const allow = options.protocol === 'chat' && options.tools && round < 2
    const res = await fetch(url, {...request(options,messages,key,allow),signal})
    if (!res.ok) {
      const reason = {400:'请检查模型、上下文长度和协议，或关闭工具调用。',401:'请检查 API Key。',403:'请检查服务权限。',404:'请检查接口地址和模型 ID。',429:'请求过多或额度不足。'}
      throw Error('HTTP ' + res.status + ' · ' + (reason[res.status] || '服务请求失败，请检查配置或稍后重试。'))
    }
    const calls = []
    let text = '', reasoning = '', truncated = false
    for await (const event of events(res,options.stream)) {
      if (event.error || ['error','response.failed'].includes(event.type)) throw Error('模型返回错误，请检查模型权限、参数及可用额度。')
      const choice = event.choices?.[0]
      const delta = choice?.delta ?? choice?.message
      let chunk = delta?.content
      if (event.type === 'content_block_delta') chunk = event.delta.text
      if (event.type === 'response.output_text.delta') chunk = event.delta
      if (event.type === 'message') chunk = event.content
      if (event.output) chunk = event.output.flatMap(x=>x.content || [])
      if (Array.isArray(chunk)) chunk = chunk.map(x=>x.text || '').join('')
      if (typeof chunk === 'string' && chunk) { text += chunk; update({text}) }
      if (delta?.reasoning_content) reasoning += delta.reasoning_content
      if (choice?.finish_reason === 'length' || event.type === 'response.incomplete' || (event.delta?.stop_reason || event.stop_reason) === 'max_tokens') truncated = true
      for (const [index,part] of (delta?.tool_calls || []).entries()) {
        const i = part.index ?? index
        if (!allow || !Number.isInteger(i) || i < 0 || i > 3) throw Error('超出工具调用范围。')
        const call = calls[i] ??= {id:'',type:'function',function:{name:'',arguments:''}}
        call.id += part.id || ''
        call.function.name += part.function?.name || ''
        call.function.arguments += part.function?.arguments || ''
      }
    }
    if (!calls.length) {
      if (!text.trim()) throw Error('没有收到文本回复，请检查协议或尝试关闭流式显示。')
      return truncated
    }
    messages.push({role:'assistant',content:text || null,tool_calls:calls,...(reasoning && {reasoning_content:reasoning})})
    for (const call of calls) {
      if (!call?.id) throw Error('工具调用缺少 ID。')
      const result = calculate(call)
      update({tool:result})
      messages.push({role:'tool',tool_call_id:call.id,content:result})
    }
  }
}
