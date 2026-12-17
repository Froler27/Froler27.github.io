// Persist a directory handle only. Re-read it for each action so tabs share changes.
const access = { mode: 'readwrite' }
const supported = typeof window.showDirectoryPicker === 'function'
async function directory(action = 'read', handle) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('quanpu-local-folder', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('handles')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('handles', action === 'read' ? 'readonly' : 'readwrite')
      const store = tx.objectStore('handles')
      const request = action === 'read' ? store.get('default')
        : action === 'forget' ? store.delete('default') : store.put(handle, 'default')
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

const panel = document.querySelector('[data-folder]')
const kind = panel.dataset.folder
const el = key => document.getElementById('folder-' + key)
const extension = { notes: 'md', calculations: 'txt', shaders: 'frag' }[kind]
const fallback = '当前浏览器无法记住文件夹，保存时将下载单个文件。'
let root, busy = false, canStore = supported

function message(text, error = false) {
  el('message').textContent = text
  el('message').classList.toggle('error', error)
}
function clearReader() {
  el('reader').hidden = true
  el('files').replaceChildren()
  el('preview').textContent = ''
}
async function refresh() {
  clearReader()
  root = undefined
  if (canStore) {
    try { root = await directory() } catch { canStore = false }
  }
  const granted = root && await root.queryPermission(access) === 'granted'
  el('state').textContent = root ? root.name + (granted ? ' · 已连接' : ' · 需授权') : canStore ? '未选择' : '下载模式'
  el('pick').hidden = !canStore
  el('pick').textContent = root ? '更换文件夹' : '选择默认文件夹'
  el('grant').hidden = !root || granted
  el('forget').hidden = el('list').hidden = !root
  message(!canStore ? fallback : root ? '解除关联只会忘记文件夹，已有文件会保留。' : '请先选择文件夹。')
}
async function run(action) {
  if (busy) return
  busy = true
  const buttons = panel.querySelectorAll('button,select')
  buttons.forEach(b => b.disabled = true)
  try { await action() }
  catch (error) {
    if (error.name === 'AbortError') message('已取消操作。')
    else if (error.name === 'NotAllowedError') message('没有读写权限，请重新授权或更换文件夹。', true)
    else if (error.name === 'NotFoundError') message('未找到文件或目录，请重新选择文件夹。', true)
    else message(error instanceof Notice ? error.message : '操作失败，请检查文件夹权限和可用空间。', true)
  } finally {
    busy = false
    buttons.forEach(b => b.disabled = false)
  }
}
class Notice extends Error {}
async function authorized() {
  const current = await directory()
  if (!current || !root || !await current.isSameEntry(root)) {
    await refresh()
    throw new Notice('请确认默认文件夹后重试。')
  }
  if (await current.requestPermission(access) !== 'granted') {
    await refresh()
    throw new Notice('未获得读写权限，请重新授权。')
  }
  return current
}

function snapshot() {
  if (kind === 'notes') return el('note').value
  if (kind === 'shaders') {
    const detail = {}
    document.getElementById('shader-lab').dispatchEvent(new CustomEvent('workspace-source', { detail }))
    return detail.source
  }
  return Array.from(document.querySelectorAll('#calculator-grid .calculator'), card => {
    const rows = Array.from(card.querySelectorAll('[data-history] li'), row =>
      row.querySelector('span').textContent + ' ' + row.querySelector('strong').textContent)
    return rows.length ? [card.querySelector('h2').textContent, ...rows].join('\n') : ''
  }).filter(Boolean).join('\n\n')
}
async function save() {
  const content = snapshot()
  if (!content?.trim()) throw new Notice('当前没有可保存的内容。')
  const name = 'qp-' + new Date().toISOString().replaceAll(':', '-') + '-' + crypto.randomUUID() + '.' + extension
  if (!canStore) {
    const link = document.createElement('a')
    link.download = name
    link.href = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    return
  }
  const parent = await authorized()
  const folder = await parent.getDirectoryHandle(kind, { create: true })
  const file = await folder.getFileHandle(name, { create: true })
  const stream = await file.createWritable()
  try {
    await stream.write(content)
    await stream.close()
  } catch (error) {
    await stream.abort().catch(() => {})
    throw error
  }
  await refresh()
  message('已保存到 ' + parent.name + '/' + kind + '/' + name)
}

async function preview() {
  el('preview').textContent = ''
  const parent = await authorized()
  const folder = await parent.getDirectoryHandle(kind)
  const handle = await folder.getFileHandle(el('files').value)
  const file = await handle.getFile()
  if (file.size > 2 * 1024 * 1024) throw new Notice('文件超过 2 MB，请用本地编辑器查看。')
  el('preview').textContent = await file.text()
}
async function list() {
  clearReader()
  const parent = await authorized()
  const names = []
  try {
    const folder = await parent.getDirectoryHandle(kind)
    for await (const entry of folder.values()) {
      if (entry.kind === 'file' && entry.name.startsWith('qp-') && entry.name.endsWith('.' + extension)) names.push(entry.name)
    }
  } catch (error) { if (error.name !== 'NotFoundError') throw error }
  if (!names.length) return message('此目录中还没有保存过此类文件。')
  for (const name of names.sort().reverse()) el('files').add(new Option(name, name))
  el('reader').hidden = false
  message('共 ' + names.length + ' 份文件，按保存时间倒序排列。')
  await preview()
}

el('pick').onclick = () => run(async () => {
  const handle = await window.showDirectoryPicker({ id: 'quanpu', ...access })
  await directory('save', handle)
  await refresh()
})
el('grant').onclick = () => run(async () => { await authorized(); await refresh() })
el('forget').onclick = () => run(async () => {
  await directory('forget')
  await refresh()
  message('已解除关联，文件仍在原目录。可在浏览器网站设置中撤销授权。')
})
el('save').onclick = () => run(save)
el('list').onclick = () => run(list)
el('files').onchange = () => run(preview)
window.addEventListener('pageshow', () => run(refresh))
window.addEventListener('focus', () => {
  if (canStore) run(async () => {
    const current = await directory()
    if (current ? !root || !await current.isSameEntry(root) : root) await refresh()
  })
})
run(refresh)
