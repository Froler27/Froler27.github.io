import { formatNames, layout, makeDemo } from './decode.mjs'

const get = name => document.getElementById('raw-' + name)
const fields = ['name', 'width', 'height', 'pitch', 'offset', 'format', 'bitfields', 'endian', 'order']
const canvas = get('canvas')
const context = canvas.getContext('2d')
const stage = get('stage')
const fresh = () => ({
  name: '图 1', width: '256', height: '256', pitch: '', offset: '0',
  format: 'RGBA8888', bitfields: 'R:10,G:10,B:10,A:2', endian: 'le', order: 'top'
})
let file, worker, result
let frames = [fresh()]
let selected = 0
let nextNumber = 2
const emptyPixel = '移动到图像上查看像素与文件地址'
const number = value => value.toLocaleString('zh-CN')
const hex = value => '0x' + value.toString(16).toUpperCase()

for (const format of formatNames) get('format').add(new Option(format))

function status(text, error = false) {
  get('status').textContent = text
  get('status').classList.toggle('error', error)
}

function frameList() {
  get('frames').replaceChildren(...frames.map((frame, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = frame.name || '图 ' + (index + 1)
    button.title = button.textContent
    button.setAttribute('aria-pressed', String(index === selected))
    button.onclick = () => {
      select(index)
      get('frames').children[index].focus()
    }
    return button
  }))
  get('remove').disabled = frames.length < 2
  get('add').disabled = !file || frames.length >= 100
}

function syncFormat() {
  get('fields-label').hidden = get('format').value !== '自定义位域'
}

function showResolved() {
  const output = get('resolved')
  try {
    const { width, height, pitch, offset } = layout(frames[selected], file?.size)
    output.textContent = width + ' × ' + height + ' · Pitch ' + number(pitch) + ' B · Offset ' + hex(offset)
  } catch (error) {
    output.textContent = error.message
  }
}

function select(index, auto = true) {
  selected = index
  const frame = frames[index]
  for (const key of fields) get(key).value = frame[key]
  syncFormat()
  frameList()
  showResolved()
  if (auto && file) render()
}

function invalidate(text) {
  worker?.terminate()
  worker = undefined
  result = undefined
  canvas.width = canvas.height = 1
  canvas.hidden = true
  get('empty').hidden = false
  get('empty').textContent = text
  get('pixel').textContent = emptyPixel
  get('summary').textContent = '尚未解码'
  get('png').disabled = get('jpg').disabled = true
  get('preview-link').hidden = true
}

function render() {
  if (!file) return status('请先打开一个本地文件。', true)
  invalidate('正在解码…')
  const frame = frames[selected]
  try {
    layout(frame, file.size)
    if (!context) throw Error('当前浏览器无法创建画布。')
    worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' })
    status('正在本地读取像素…')
    worker.onmessage = ({ data }) => {
      worker.terminate()
      worker = undefined
      try {
        if (data.error) throw Error(data.error)
        result = data
        const { width, height, offset, pitch } = result.spec
        canvas.width = width
        canvas.height = height
        paint()
        get('empty').hidden = true
        canvas.hidden = false
        zoom()
        const name = frames[selected].name || '当前图像'
        get('summary').textContent = name + ' · ' + width + ' × ' + height + ' · Offset ' + hex(offset)
        get('png').disabled = get('jpg').disabled = false
        get('preview-link').hidden = false
        status('已解码。行 Pitch ' + number(pitch) + ' 字节。')
      } catch (error) { fail(error.message) }
    }
    worker.onerror = () => fail('解码程序无法启动，请刷新后重试。')
    worker.postMessage({ file, frame })
  } catch (error) { fail(error.message) }
}

function fail(message) {
  invalidate('无法预览，请检查图像布局。')
  status(message, true)
}

function paint() {
  if (!result) return
  const { pixels, spec: { width, height } } = result
  const mode = get('channel').value
  const shown = mode === 'rgba' ? pixels : new Uint8ClampedArray(pixels)
  if (mode !== 'rgba') {
    const index = 'rgba'.indexOf(mode)
    for (let i = 0; i < shown.length; i += 4) {
      if (index !== -1) shown[i] = shown[i + 1] = shown[i + 2] = pixels[i + index]
      shown[i + 3] = 255
    }
  }
  context.putImageData(new ImageData(shown, width, height), 0, 0)
}

function zoom() {
  if (!result) return
  const { width, height } = result.spec
  const value = get('scale').value
  const scale = value === 'fit' ? Math.min(stage.clientWidth / width, stage.clientHeight / height) : Number(value)
  canvas.style.width = Math.max(1, Math.floor(width * scale)) + 'px'
  canvas.style.height = Math.max(1, Math.floor(height * scale)) + 'px'
}

function open(newFile, demoFrames) {
  file = newFile
  frames = demoFrames || [fresh()]
  nextNumber = frames.length + 1
  get('filename').textContent = file.name + ' · ' + number(file.size) + ' 字节'
  if (demoFrames) select(0)
  else {
    select(0, false)
    invalidate('设置宽高、格式、Pitch 和 Offset，再点击解码预览。')
    status('已打开本地文件。请按实际布局填写参数。')
  }
}

for (const key of fields) {
  get(key).oninput = () => {
    const frame = frames[selected]
    frame[key] = get(key).value
    if (key === 'name') {
      frameList()
      if (result) get('summary').textContent = (frame.name || '当前图像') + ' · ' +
        result.spec.width + ' × ' + result.spec.height + ' · Offset ' + hex(result.spec.offset)
    } else {
      syncFormat()
      showResolved()
      invalidate('参数已修改，点击解码预览。')
      status('等待按新参数解码。')
    }
  }
}

get('layout').onsubmit = event => { event.preventDefault(); render() }
get('layout').addEventListener('change', event => {
  if (event.target instanceof HTMLSelectElement) render()
})
get('add').onclick = () => {
  try {
    const { offset, pitch, height } = layout(frames[selected], file.size)
    const nextOffset = BigInt(offset) + BigInt(pitch) * BigInt(height)
    if (nextOffset > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('下一张图的 Offset 超出可用数值范围。')
    frames.splice(selected + 1, 0, { ...frames[selected], name: '图 ' + nextNumber++, offset: hex(nextOffset) })
    select(selected + 1)
  } catch (error) { status(error.message, true) }
}
get('remove').onclick = () => {
  if (frames.length < 2) return
  frames.splice(selected, 1)
  select(Math.min(selected, frames.length - 1))
}
get('open').onclick = () => get('file').click()
get('file').onchange = () => {
  if (get('file').files[0]) open(get('file').files[0])
  get('file').value = ''
}
get('demo').onclick = () => {
  const demo = makeDemo()
  open(demo.file, demo.frames.map(frame => ({ ...fresh(), ...frame })))
}
window.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return
  event.preventDefault()
  document.querySelector('.raw-file').classList.add('dragging')
})
window.addEventListener('dragleave', event => {
  if (!event.relatedTarget) document.querySelector('.raw-file').classList.remove('dragging')
})
window.addEventListener('drop', event => {
  if (!event.dataTransfer.types.includes('Files')) return
  event.preventDefault()
  document.querySelector('.raw-file').classList.remove('dragging')
  if (event.dataTransfer.files.length === 1) open(event.dataTransfer.files[0])
  else status('一次请选择一个 RAW 文件。', true)
})
get('channel').onchange = paint
get('scale').onchange = zoom
new ResizeObserver(zoom).observe(stage)
canvas.onpointermove = event => {
  if (!result) return
  const { spec, pixels } = result
  const rect = canvas.getBoundingClientRect()
  const x = Math.floor((event.clientX - rect.left) * spec.width / rect.width)
  const y = Math.floor((event.clientY - rect.top) * spec.height / rect.height)
  if (x < 0 || x >= spec.width || y < 0 || y >= spec.height) return
  const pos = (y * spec.width + x) * 4
  const row = spec.bottomUp ? spec.height - 1 - y : y
  const offset = spec.offset + row * spec.pitch + x * spec.bytes
  get('pixel').textContent = '(' + x + ', ' + y + ') · RGBA8 ' +
    pixels.slice(pos, pos + 4).join(', ') + ' · ' + hex(offset)
}
canvas.onpointerleave = () => { get('pixel').textContent = emptyPixel }

function exportImage(extension) {
  if (!result) return
  const base = file.name.replace(/\.[^.]+$/, '') || 'raw'
  const name = base + '-' + hex(result.spec.offset) + '.' + extension
  canvas.toBlob(blob => {
    if (!blob) return status('导出失败，请尝试较小的图像。', true)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }, extension === 'png' ? 'image/png' : 'image/jpeg', .94)
}
get('png').onclick = () => exportImage('png')
get('jpg').onclick = () => exportImage('jpg')
select(0, false)
