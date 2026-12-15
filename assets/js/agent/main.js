import { remember, restore, forget } from './keys.js'
import { initPicker, listModels } from './models.js'
import {presets, endpoint, complete} from './api.js'

const $ = id => document.getElementById(id)
const scroll = document.querySelector('.ag-scroll')
const fieldNames = ['provider','protocol','endpoint','model','system','stream','tools']
const defaults = {provider:'DeepSeek', protocol:'chat', endpoint:presets.DeepSeek[0], model:presets.DeepSeek[1], system:'',stream:true,tools:false}
const make = (options=defaults) => ({id:crypto.randomUUID(),options:{...options},messages:[],updated:Date.now()})
let chat = make(), db, running
const credentials = new Map()
const threads = new Map()
const title = item => item.messages[0]?.content.slice(0,48) || '新对话'
const address = options => endpoint(options.endpoint,options.protocol)
const scope = o => JSON.stringify([o.provider,o.protocol,address(o)])
const secret = o => credentials.get(scope(o))?.value || ''
const local = options => ['localhost','127.0.0.1','[::1]'].includes(new URL(options.endpoint).hostname)
const needsKey = options => options.provider === '本机转接' || !local(options) && options.provider !== '自定义服务'
initPicker(needsKey)
const active = () => chat.options.model && (secret(chat.options) || !needsKey(chat.options))
const node = (tag,text) => {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}
function notice(text='',error=false) {
  $('notice').textContent = text
  $('notice').classList.toggle('error',error)
}

function openDB() {
  return new Promise((resolve,reject)=>{
    const req = indexedDB.open('quanpu-agent',1)
    req.onupgradeneeded = ()=>req.result.createObjectStore('threads',{keyPath:'id'})
    req.onerror = ()=>reject(req.error)
    req.onblocked = ()=>reject(Error())
    req.onsuccess = ()=>resolve(req.result)
  })
}
function store(mode,action) {
  return new Promise((resolve,reject)=>{
    const tx = db.transaction('threads',mode)
    const req = action(tx.objectStore('threads'))
    tx.oncomplete = ()=>resolve(req.result)
    tx.onabort = ()=>reject(tx.error)
  })
}
function storageWarning() {
  $('storage').textContent = '本地写入不可用，请在关闭前导出。'
}
function save() {
  if (!chat.messages.length) return
  chat.updated = Date.now()
  threads.set(chat.id,chat)
  sidebar()
  if (db) store('readwrite',s=>s.put(chat)).catch(storageWarning)
}

function age(time) {
  const minutes = Math.floor((Date.now()-time)/60000)
  if (minutes<1) return '刚刚'
  if (minutes<60) return minutes+' 分前'
  if (minutes<1440) return Math.floor(minutes/60)+' 小时前'
  return Math.floor(minutes/1440)+' 天前'
}
function sidebar() {
  const query = $('search-chat').value.toLowerCase()
  const nav = $('threads')
  nav.replaceChildren()
  for (const item of [...threads.values()].sort((a,b)=>b.updated-a.updated)) {
    if (!item.messages.some(m=>m.content.toLowerCase().includes(query))) continue
    const btn = node('button','')
    btn.append(node('span',title(item)),node('small',age(item.updated)))
    btn.title = title(item)+' · '+item.options.model
    btn.setAttribute('aria-current',String(item.id===chat.id))
    btn.disabled = !!running
    btn.onclick = ()=>{ if (!running) select(item) }
    nav.append(btn)
  }
  if (!nav.children.length) nav.append(node('small',query?'没有匹配的会话':'还没有历史会话'))
}

function rich(el,text) {
  // Never insert HTML, external images or active links from model output.
  el.replaceChildren()
  text.split('```').forEach((part,i)=>{
    if (i%2) el.append(node('pre',part.replace(/^[\w+#.-]*\r?\n/,'')))
    else part.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).forEach(piece=>{
      if (piece.startsWith('**') && piece.endsWith('**')) el.append(node('strong',piece.slice(2,-2)))
      else if (piece.startsWith('`') && piece.endsWith('`')) el.append(node('code',piece.slice(1,-1)))
      else el.append(piece)
    })
  })
}
function message(m) {
  const article = node('article','')
  const human = m.role === 'user'
  if (human) article.className = 'human'
  const header = node('header',human?(m.time?new Date(m.time).toLocaleTimeString():'你'):m.model+(m.elapsed?' · '+m.elapsed+' 秒':''))
  const copy = node('button','复制')
  copy.onclick = async()=>{
    try { await navigator.clipboard.writeText(m.content); copy.textContent = '已复制' }
    catch { copy.textContent = '请手动复制' }
  }
  header.append(copy)
  const body = node('div','')
  body.className = 'answer'
  const log = node('small',m.log?.join(' · ') || '')
  if (human) body.textContent = m.content
  else rich(body,m.content)
  article.append(header,log,body)
  if (m.partial && m!==currentReply) article.append(node('small','未完成 · 不发送到后续上下文'))
  $('messages').append(article)
  return {body,log}
}
const mobile = matchMedia('(max-width:740px)')
function drawer(open) {
  $('sidebar').hidden = !open
  $('shade').hidden = !open || !mobile.matches
  $('expand-nav').hidden = open && !mobile.matches
  document.querySelector('.ag-chat').inert = open && mobile.matches
}
mobile.onchange = ()=>drawer(!mobile.matches)
$('collapse').onclick = $('shade').onclick = ()=>drawer(false)
$('expand-nav').onclick = ()=>drawer(true)
$('search-toggle').onclick = ()=>{
  const search = $('search-chat')
  search.hidden = !search.hidden
  if (search.hidden) { search.value = ''; sidebar() }
  else search.focus()
}
$('privacy').onclick = ()=>{ $('policy').hidden = !$('policy').hidden }
$('preferences').onclick = ()=>{ if (mobile.matches) drawer(false); edit() }
$('mode').onchange = ()=>{
  chat.options.tools = $('mode').value==='calc'
  controls()
  save()
  notice(chat.options.tools?'允许调用本地计算器，每轮最多追加两次模型请求。':'')
}
drawer(!mobile.matches)
let currentReply
function trace() {
  const box = $('trace')
  box.replaceChildren()
  for (const m of [...chat.messages,currentReply]) {
    if (!m) continue
    const when = m.time ? new Date(m.time).toLocaleTimeString()+' · ' : ''
    const lines = m.role==='user' ? ['发送消息 · '+m.content.slice(0,80)] :
      [m.model,...(m.log||[]),m===currentReply?'正在生成':m.reason || (m.partial?'未完成':'已完成')]
    if (m.elapsed) lines.push('耗时 '+m.elapsed+' 秒')
    box.append(node('article',when+lines.join('\n')))
  }
  if (!box.children.length) box.textContent = '发送消息后，这里会显示模型响应、耗时和工具调用。'
}
function view(activity) {
  $('activity').setAttribute('aria-pressed',String(activity))
  $('conversation').setAttribute('aria-pressed',String(!activity))
  $('messages').hidden = activity
  $('trace').hidden = !activity
  $('welcome').hidden = activity || !!chat.messages.length
  if (activity) trace()
  scroll.scrollTop = scroll.scrollHeight
}
$('activity').onclick = ()=>view(true)
$('conversation').onclick = ()=>view(false)
$('prompt').oninput = ()=>{
  $('prompt').style.height = 'auto'
  $('prompt').style.height = $('prompt').scrollHeight+'px'
}

function controls() {
  $('session-name').textContent = chat.messages.length ? title(chat) : '新会话'
  $('mode').value = chat.options.tools ? 'calc' : 'chat'
  $('mode').options[1].disabled = chat.options.protocol!=='chat'
  $('mode').disabled = $('preferences').disabled = !!running
  $('stats').textContent = chat.messages.filter(m=>m.role==='user').length+' 轮'
  if (!$('trace').hidden) trace()

  const o = chat.options
  $('config').textContent = o.model + ' ⌄'
  $('target').textContent = new URL(o.endpoint).host + (o.tools?' · 计算器':'') + (active()?'':' · 待配置密钥')
  $('setup').hidden = !!active()
  $('welcome').hidden = !$('trace').hidden || !!chat.messages.length
  $('send').hidden = !!running
  $('stop').hidden = !running
  $('retry').hidden = !!running || !chat.messages.length || !(chat.messages.at(-1).partial || chat.messages.at(-1).role==='user')
  for (const id of ['fresh','config','send']) $(id).disabled = !!running
  for (const id of ['export-chat','delete-chat']) $(id).disabled = !!running || !chat.messages.length
  sidebar()
}
function select(item) {
  chat = item
  if (mobile.matches) drawer(false)
  view(false)
  $('messages').replaceChildren()
  $('prompt').value = ''
  $('prompt').oninput()
  for (const m of chat.messages) message(m)
  notice()
  controls()
  scroll.scrollTop = scroll.scrollHeight
}
$('search-chat').oninput = sidebar
$('fresh').onclick = ()=>select(make({...chat.options,system:''}))
$('delete-chat').onclick = async()=>{
  if (!confirm('永久删除此浏览器中的这段会话？已导出的副本会保留。')) return
  const id = chat.id
  try {
    if (db) await store('readwrite',s=>s.delete(id))
    threads.delete(id)
    if (chat.id===id) select(make({...chat.options,system:''}))
    else sidebar()
  } catch { notice('删除失败，请检查本地存储权限。',true) }
}
$('export-chat').onclick = ()=>{
  $('export-status').textContent = '可在工具页关联默认文件夹。'
  $('export-options').showModal()
}
function markdown() {
  return chat.messages.map(m=>'## '+(m.role==='user'?'用户':m.model)+'\n\n'+(m.log?.length ? m.log.join('\n')+'\n\n':'')+m.content).join('\n\n')
}
$('save-folder').onclick = async()=>{
  const status = $('export-status')
  $('save-folder').disabled = true
  const text = markdown()
  try {
    const folder = await new Promise((resolve,reject)=>{
      const req = indexedDB.open('quanpu-local-folder',1)
      req.onupgradeneeded = ()=>req.transaction.abort()
      req.onerror = ()=>reject(req.error)
      req.onsuccess = ()=>{
        const conn = req.result
        const read = conn.transaction('handles').objectStore('handles').get('default')
        read.onsuccess = ()=>resolve(read.result)
        read.onerror = ()=>reject(read.error)
        conn.close()
      }
    })
    if (!folder) throw Error()
    if (await folder.requestPermission({mode:'readwrite'}) !== 'granted') throw Error()
    const dir = await folder.getDirectoryHandle('agent',{create:true})
    const name = 'chat-'+new Date().toISOString().replaceAll(':','-')+'-'+crypto.randomUUID().slice(0,8)+'.md'
    const file = await dir.getFileHandle(name,{create:true})
    const writer = await file.createWritable()
    try { await writer.write(text); await writer.close() }
    catch (err) { await writer.abort().catch(()=>{}); throw err }
    status.textContent = '已保存至 '+folder.name+'/agent/'+name
  } catch { status.textContent = '保存失败，请在工具页关联文件夹并确认写入权限，或直接下载。' }
  finally { $('save-folder').disabled = false }
}
$('download-chat').onclick = ()=>{
  const text = markdown()
  const link = node('a','')
  link.href = URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}))
  link.download = 'agent-'+chat.id+'.md'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
for (const provider of Object.keys(presets)) $('provider').add(new Option(provider,provider))
function guide() {
  $('bridge-guide').open = $('provider').value === '本机转接'
  $('provider-tip').textContent = presets[$('provider').value][2] || '可修改地址。请先核对服务商控制台中的 API 地址和模型 ID。'
  $('tools').disabled = $('protocol').value!=='chat'
  if ($('tools').disabled) $('tools').checked = false
}
const normalTip = $('key-tip').textContent
function fillKey() {
  const bridge = $('provider').value==='本机转接'
  let entry
  try {
    entry = credentials.get(scope({provider:$('provider').value, protocol:$('protocol').value, endpoint:$('endpoint').value.trim()}))
  } catch {}
  $('key').value = entry?.value || ''
  $('remember').disabled = bridge
  $('remember').checked = !bridge && (entry?.saved ?? true)
  $('key-tip').textContent = bridge ? '本机转接的临时口令仅本页有效，重启脚本后会更换。' :
    (entry?.saved ? '已自动填入。取消勾选并应用可移除此密钥。' : '') + normalTip
}
$('forget').onclick = async()=>{
  if (!confirm('清除此浏览器中 Agent 的全部密钥？会话记录将保留。')) return
  try {
    await forget()
    credentials.clear()
    fillKey()
    $('key').dispatchEvent(new Event('input'))
    controls()
    $('key-tip').textContent = '已清除全部密钥。'
  } catch { $('config-error').textContent = '清除失败，请检查浏览器存储权限。' }
}
function edit() {
  for (const field of fieldNames) {
    const el = $(field)
    el[el.type==='checkbox'?'checked':'value'] = chat.options[field]
  }
  fillKey()
  $('config-error').textContent = ''
  guide()
  $('settings').showModal()
}
$('setup').onclick = edit
const switcher = $('switcher')
let lookup
function drawModels() {
  const q = $('filter-models').value.trim().toLowerCase()
  const list = $('quick-list')
  list.replaceChildren()
  const current = scope(chat.options)
  const groups = [...credentials].sort(([a],[b])=>Number(b===current)-Number(a===current))
  for (const [id,entry] of groups) {
    const o = entry.options
    const names = new Map(entry.rows)
    for (const model of [o.model,id===current && chat.options.model]) {
      if (model && !names.has(model)) names.set(model,model)
    }
    const group = node('section','')
    const head = node('div','')
    head.className = 'ag-row'
    const label = node('small',o.provider+' · '+new URL(o.endpoint).host)
    label.title = address(o)
    const refresh = node('button',entry.busy?'获取中…':entry.rows?'刷新':'获取列表')
    refresh.disabled = !!entry.busy
    refresh.onclick = ()=>fetchGroup(entry)
    head.append(label,refresh)
    group.append(head)
    if (entry.warning) group.append(node('small',entry.warning))
    let count = 0
    for (const [model,name] of names) {
      if (!(o.provider+' '+name+' '+model).toLowerCase().includes(q)) continue
      const selected = current===id && model===chat.options.model
      const item = node('button',name)
      item.className = 'quick-option'
      item.setAttribute('aria-pressed',String(selected))
      item.onclick = async()=>{
        if (running || item.disabled) return
        if (chat.messages.length && address(o)!==address(chat.options) &&
          !confirm('继续对话会将当前历史发送给 '+o.provider+'（'+address(o)+'）。确认切换？')) return
        const next = {...chat.options,provider:o.provider,protocol:o.protocol,endpoint:o.endpoint,model,tools:o.protocol==='chat' && chat.options.tools}
        entry.options = {...next,system:''}
        chat.options = next
        switcher.close()
        save()
        controls()
        notice('已切换到 '+o.provider+' · '+model)
        $('prompt').focus()
        if (entry.saved) {
          try { await remember(id,entry.value,next) }
          catch { notice('模型已切换，但未能保存为默认模型。',true) }
        }
      }
      group.append(item)
      count++
    }
    if (!count && !entry.busy) group.append(node('small','没有匹配的模型'))

    list.append(group)
  }
  if (!groups.length) list.append(node('p','还没有配置供应商，请先在设置中添加。'))
}
async function fetchGroup(entry) {
  const controller = new AbortController()
  const session = lookup
  session.addEventListener('abort',()=>controller.abort(),{once:true})
  const timer = setTimeout(()=>controller.abort(),30000)
  entry.busy = true
  entry.warning = ''
  drawModels()
  try {
    const result = await listModels(entry.options,entry.value,controller.signal)
    if (!session.aborted) Object.assign(entry,result)
  } catch {
    if (!session.aborted) entry.warning = '无法获取列表，仍可使用已配置的模型。'
  } finally {
    clearTimeout(timer)
    if (!session.aborted) { entry.busy = false; drawModels() }
  }
}
$('config').onclick = ()=>{
  const controller = new AbortController()
  lookup = controller.signal
  switcher.onclose = ()=>{
    controller.abort()
    for (const entry of credentials.values()) entry.busy = false
    $('quick-list').replaceChildren()
  }
  $('filter-models').value = ''
  const current = credentials.get(scope(chat.options))
  if (current && !current.rows) fetchGroup(current)
  else drawModels()
  const rect = $('config').getBoundingClientRect()
  switcher.style.right = Math.max(10,Math.min(innerWidth-390,innerWidth-rect.right))+'px'
  switcher.style.bottom = Math.min(innerHeight*.25,innerHeight-rect.top+6)+'px'
  switcher.showModal()
}
$('filter-models').oninput = drawModels
$('filter-models').onkeydown = e=>{
  if (e.key==='Enter' && !e.isComposing) {
    e.preventDefault()
    $('quick-list').querySelector('.quick-option')?.click()
  }
}
$('close-switch').onclick = ()=>switcher.close()
$('manage').onclick = ()=>{ switcher.close(); edit() }
switcher.onclick = e=>{if (e.target===switcher) {
  const r = switcher.getBoundingClientRect()
  if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) switcher.close()
}}

$('cancel').onclick = ()=>$('settings').close()
$('settings').onclose = ()=>{ $('key').value = '' }
$('provider').onchange = ()=>{
  const [url,model='',,protocol='chat'] = presets[$('provider').value]
  $('endpoint').value = url
  $('model').value = model
  $('protocol').value = protocol
  fillKey()
  guide()
}
$('protocol').onchange = ()=>{ fillKey(); guide() }
$('endpoint').oninput = fillKey
$('profile').onsubmit = async event=>{
  event.preventDefault()
  const o = {}
  for (const name of fieldNames) o[name] = $(name).type==='checkbox' ? $(name).checked : $(name).value.trim()
  const key = $('key').value.trim()
  try {
    const url = address(o)
    if (!o.model) throw Error('请填写模型 ID。')
    if (needsKey(o) && !key) throw Error('请填写 API Key。')
    if (chat.messages.length && url!==address(chat.options) && !confirm('继续此会话会将历史内容发送至 '+url+'。如需隔离历史，请取消并新建对话。')) return
    const id = scope(o)
    const saved = Boolean(key && $('remember').checked && o.provider !== '本机转接')
    $('profile').inert = true
    try {
      if (saved) await remember(id,key,o)
      else if (credentials.get(id)?.saved) await forget(id)
    } catch {
      throw Error(saved ? '保存密钥失败，请允许本地存储或取消勾选后重试。' : '移除密钥失败，请检查本地存储权限。')
    } finally { $('profile').inert = false }
    credentials.set(id,{value:key,saved,options:{...o,system:''}})
    chat.options = o
    save()
    controls()
    notice((saved?'密钥已保存至此浏览器，发送目标为 ':'配置已应用，发送目标为 ')+url)
    $('settings').close()
    $('prompt').focus()
  } catch (error) { $('config-error').textContent = error.message }
}
$('starters').onclick = e=>{
  if (e.target.tagName!=='BUTTON') return
  $('prompt').value = ['请逐步解释以下代码，并指出潜在问题。\n\n','请从成本、性能和维护难度比较以下两种方案。\n\n','请根据我的基础、目标和可用时间制定学习计划。\n\n'][[...$('starters').children].indexOf(e.target)]
  $('prompt').oninput()
  $('prompt').focus()
}
$('stop').onclick = ()=>running?.abort()
$('prompt').onkeydown = e=>{
  if (e.key==='Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    if (!running) $('compose').requestSubmit()
  }
}
$('compose').onsubmit = event=>{ event.preventDefault(); send(false) }
$('retry').onclick = ()=>send(true)

async function send(retry) {
  if (running) return
  const input = $('prompt').value.trim()
  if (!retry && !input) return
  if (!active() || !credentials.has(scope(chat.options))) return edit()
  if (retry && chat.messages.at(-1)?.partial) {
    chat.messages.pop()
    $('messages').lastElementChild.remove()
  }
  if (!retry) {
    const m = {role:'user',content:input,time:Date.now()}
    chat.messages.push(m)
    message(m)
    $('prompt').value = ''
  }
  const history = chat.messages.filter(m=>!m.partial)
  const reply = {role:'assistant',model:chat.options.model,content:'',log:[],partial:true}
  $('prompt').oninput()
  currentReply = reply
  reply.time = Date.now()
  running = new AbortController()
  save()
  controls()
  const {body,log} = message(reply)
  scroll.scrollTop = scroll.scrollHeight
  notice('等待模型响应…')
  let timer
  const resetTimeout = ()=>{ clearTimeout(timer); timer = setTimeout(()=>running?.abort('timeout'),120000) }
  resetTimeout()
  try {
    const truncated = await complete(chat.options, history, secret(chat.options), running.signal, data=>{
      resetTimeout()
      const nearBottom = scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight < 90
      if (data.tool) {
        reply.log.push('计算器 · '+data.tool)
        if (!$('trace').hidden) trace()
        log.textContent = reply.log.join(' · ')
        notice('已调用本地计算器，等待模型继续…')
      } else {
        reply.content = data.text
        body.textContent = data.text
        notice('生成中…')
      }
      if (nearBottom) scroll.scrollTop = scroll.scrollHeight
    })
    reply.partial = false
    notice(truncated?'回复达到长度上限。':'')
  } catch (err) {
    let reason = err.message
    if (running.signal.aborted) reason = running.signal.reason==='timeout'?'响应超时，请稍后重试。':'已停止生成。'
    else if (err instanceof TypeError) reason = '连接失败。请检查网络、接口地址及跨域权限。若供应商不支持浏览器直连，请使用自管兼容网关。'
    else if (err instanceof SyntaxError) reason = '服务返回格式异常，请检查协议或关闭流式显示。'
    reply.reason = running.signal.aborted ? '已停止' : '请求失败'
    notice(reason,true)
  } finally {
    clearTimeout(timer)
    const nearBottom = scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight < 90
    $('messages').lastElementChild.remove()
    reply.elapsed = ((Date.now()-reply.time)/1000).toFixed(1)
    currentReply = null
    chat.messages.push(reply)
    message(reply)
    running = null
    save()
    controls()
    if (nearBottom) scroll.scrollTop = scroll.scrollHeight
  }
}
async function start() {
  $('preferences').disabled = $('config').disabled = $('setup').disabled = true
  try {
    const keys = await restore()
    for (const {id,value,options} of keys) credentials.set(id,{value,options,saved:true})
    if (keys.length) chat = make(keys[0].options)
  } catch { $('remember').checked = false }
  $('config').disabled = $('setup').disabled = false
  try {
    db = await openDB()
    const items = await store('readonly',s=>s.getAll())
    for (const item of items) threads.set(item.id,item)
    $('storage').textContent = '仅本机 · 浏览器存储'
    if (items.length) chat = items.sort((a,b)=>b.updated-a.updated)[0]
  } catch { storageWarning() }
  select(chat)
}
start()
