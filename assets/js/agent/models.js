import { endpoint } from './api.js'

// Text generation IDs from https://docs.volcengine.com/docs/ark/model-list (2026-12-15).
// Public entries do not indicate account permissions.
const arkTextModels = [
  'doubao-seed-evolving',
  'doubao-seed-2-1-pro-260915',
  'doubao-seed-2-1-lite-260915',
  'doubao-seed-2-1-turbo-260628',
  'deepseek-v4-1-flash-261017',
  'deepseek-v4-pro-ga-260813',
  'glm-5-4-261123',
  'kimi-k3-1-pro-261024',
  'doubao-seed-2-1-pro-260628',
  'doubao-seed-2-0-lite-260428',
  'doubao-seed-2-0-mini-260428',
  'doubao-seed-2-0-pro-260215',
  'doubao-seed-character-260628',
  'doubao-seed-character-251128',
  'doubao-seed-translation-250915',
  'deepseek-v4-1-flash-260910',
  'deepseek-v4-1-flash-economy-261017',
  'deepseek-v4-flash-ga-260731',
  'glm-5-3-flash-260828',
  'glm-5-2-260617',
]
function arkCatalog() {
  return {
    rows:arkTextModels.map(id=>[id,id.startsWith('doubao-')?'豆包 · '+id:id]),
    warning:'方舟账号列表不可用，显示内置公开目录，未验证密钥或开通权限。ep- 接入点可手填或通过本机转接获取。'
  }
}

function readPage(page) {
  const entries = Array.isArray(page) ? page : page?.data ?? page?.models ?? page?.items
  if (!Array.isArray(entries)) throw Error('未识别的模型列表格式，请核对 API 地址。')
  return entries.map(item => {
    if (typeof item === 'string') return {id:item}
    const id = item?.id ?? item?.model ?? item?.name?.replace(/^models\//,'')
    return {id, name:item?.display_name || item?.displayName || item?.name}
  })
}

export async function listModels(options, key, signal) {
  const url = new URL(endpoint(options.endpoint, options.protocol))
  url.pathname = url.pathname.replace(/\/(chat\/completions|responses|messages)$/, '/models')
  const headers = {Accept:'application/json'}
  if (options.protocol === 'claude') {
    headers['anthropic-version'] = '2023-06-01'
    headers['anthropic-dangerous-direct-browser-access'] = 'true'
    if (key) headers['x-api-key'] = key
  } else if (key) headers.Authorization = 'Bearer ' + key
  const rows = new Map(), cursors = new Set()
  let warning = ''
  for (;;) {
    const ark = url.href === 'https://ark.cn-beijing.volces.com/api/v3/models'
    let response
    try {
      response = await fetch(url.href,{headers,signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'})
    } catch (error) {
      if (ark && !signal.aborted && error instanceof TypeError) return arkCatalog()
      throw error
    }
    if (ark && response.status === 404) return arkCatalog()
    if (!response.ok) {
      const reason = {401:'请检查密钥或临时口令。',403:'缺少查看模型的权限。',404:'服务未提供此列表接口，请检查 API 地址。',429:'请求过于频繁，请稍后再试。',501:'请下载新版转接脚本并重启。'}
      throw Error('HTTP '+response.status+' · '+(reason[response.status] || '列表接口请求失败。'))
    }
    const page = await response.json()
    const items = readPage(page)
    for (const {id,name} of items) {
      if (typeof id !== 'string' || !id.trim() || id.length>256) continue
      const label = typeof name==='string' && name!==id ? name+' · '+id : id
      if (!rows.has(id) || label !== id) rows.set(id,label)
    }
    if (page.bridge_endpoint_error) warning = '方舟接入点查询失败，请检查本机权限和项目。'
    if (page.bridge_model_error) warning = '上游模型列表不可用，仅显示接入点。'
    const after = page.has_more && (page.last_id || items.at(-1)?.id)
    const pair = after ? ['after_id',after] : page.nextPageToken ? ['pageToken',page.nextPageToken] :
      page.next_cursor ? ['cursor',page.next_cursor] : null
    if (!pair || cursors.has(pair[1]) || cursors.size>=100) {
      if (pair || page.has_more) warning = '分页未完成，当前只显示部分结果。'
      break
    }
    cursors.add(pair[1])
    url.searchParams.set(...pair)
  }
  return {rows:[...rows].sort(([a],[b])=>a.localeCompare(b,'zh-CN',{numeric:true})),warning}
}

export function initPicker(needsKey) {
  const $ = id=>document.getElementById(id)
  const button = $('fetch-models'), input = $('model'), menu = $('model-menu'), info = $('model-info')
  let rows = [], pending, warning = ''
  function close() {
    menu.hidden = true
    input.setAttribute('aria-expanded','false')
    input.removeAttribute('aria-activedescendant')
  }
  function reset() {
    pending?.abort()
    pending = undefined
    rows = []
    warning = ''
    close()
    menu.replaceChildren()
    button.textContent = '获取模型'
    info.textContent = '可获取列表后搜索选择，也可直接填写 ID。'
  }
  function choose(item) {
    input.value = item.dataset.id
    close()
    info.textContent = '已选择 '+input.value+' '+warning
    input.focus()
  }
  function show(query='') {
    menu.replaceChildren()
    const q = query.trim().toLowerCase()
    for (const [id,label] of rows) {
      if (!label.toLowerCase().includes(q)) continue
      const option = document.createElement('div')
      option.role = 'option'
      option.id = 'model-option-'+menu.childElementCount
      option.dataset.id = id
      option.textContent = label
      option.setAttribute('aria-selected',String(input.value===id))
      menu.append(option)
    }
    const count = menu.childElementCount
    info.textContent = (count ? (q ? '匹配 '+count+' / '+rows.length+' 项。' : '共 '+count+' 项，输入关键词筛选。') :
      '无匹配项，可直接填写 ID。') + warning
    menu.hidden = !count
    menu.scrollTop = 0
    input.setAttribute('aria-expanded',String(!!count))
    input.removeAttribute('aria-activedescendant')
  }
  menu.onclick = e=>{ if (e.target.dataset.id) choose(e.target) }
  input.oninput = ()=>{ if (rows.length) show(input.value) }
  input.onclick = ()=>{ if (rows.length && menu.hidden) { show(); input.select() } }
  input.onkeydown = e=>{
    if (e.isComposing || !rows.length) return
    if (menu.hidden && e.key==='ArrowDown') show()
    if (menu.hidden) return
    const selected = menu.querySelector('.highlight')
    if (e.key==='Escape') { e.preventDefault(); close() }
    if (e.key==='Tab') close()
    if (e.key==='Enter') {
      e.preventDefault()
      choose(selected || menu.querySelector('[aria-selected=true]') || menu.firstElementChild)
    }
    if (!['ArrowDown','ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const next = e.key==='ArrowDown' ? selected?.nextElementSibling || menu.firstElementChild : selected?.previousElementSibling || menu.lastElementChild
    selected?.classList.remove('highlight')
    next.classList.add('highlight')
    input.setAttribute('aria-activedescendant',next.id)
    next.scrollIntoView({block:'nearest'})
  }
  $('profile').addEventListener('click',e=>{
    if (!e.target.closest('#picker')) close()
  })
  for (const id of ['key','endpoint','provider','protocol']) $(id).addEventListener('input',reset)
  $('settings').addEventListener('close',reset)
  button.onclick = async()=>{
    if (pending) return reset()
    const options = {endpoint:$('endpoint').value.trim(),protocol:$('protocol').value,provider:$('provider').value}
    const key = $('key').value.trim()
    if (!options.endpoint || !$('endpoint').checkValidity()) return $('endpoint').reportValidity()
    if (!key && needsKey(options)) {
      info.textContent = '请先填写 API Key 或本机转接临时口令。'
      $('key').focus()
      return
    }
    const request = new AbortController()
    pending = request
    const timer = setTimeout(()=>request.abort(),30000)
    close()
    button.textContent = '取消获取'
    info.textContent = '正在查询 '+new URL(options.endpoint).host+'…'
    try {
      const result = await listModels(options,key,request.signal)
      if (pending!==request) return
      rows = result.rows
      warning = result.warning
      if (!rows.length) { info.textContent = '接口没有返回可选模型，可手动填写。'+warning; return }
      show()
      input.focus()
      input.select()
      menu.scrollIntoView({block:'nearest'})
    } catch (e) {
      if (pending!==request) return
      const reason = request.signal.aborted ? '查询超时。' : e instanceof TypeError ? '无法连接，请检查跨域权限或使用本机转接。' :
        e instanceof SyntaxError ? '列表接口未返回 JSON。' : e.message
      info.textContent = reason+' 可手动填写 ID。'
    } finally {
      clearTimeout(timer)
      if (pending===request) { pending = undefined; button.textContent = rows.length?'刷新列表':'获取模型' }
    }
  }
  reset()
}
