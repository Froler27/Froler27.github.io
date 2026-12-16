const formats = Object.fromEntries([
  ['RGBA8888', 4, 'RGBA'], ['BGRA8888', 4, 'BGRA'],
  ['ARGB8888', 4, 'ARGB'], ['ABGR8888', 4, 'ABGR'],
  ['RGB888', 3, 'RGB'], ['BGR888', 3, 'BGR'],
  ['R8（灰度）', 1, 'L'], ['RG8', 2, 'RG'],
  ['RGB565', 2, null, 'B:5,G:6,R:5'], ['BGR565', 2, null, 'R:5,G:6,B:5'],
  ['RGBA1010102（R 位于低位）', 4, null, 'R:10,G:10,B:10,A:2'],
  ['BGRA1010102（B 位于低位）', 4, null, 'B:10,G:10,R:10,A:2'],
  ['RGBA16F', 8, 'RGBA', null, 2], ['RGBA32F', 16, 'RGBA', null, 4],
  ['R16F（灰度）', 2, 'L', null, 2], ['R32F（灰度）', 4, 'L', null, 4],
  ['自定义位域', 0]
].map(([name, bytes, order, bits, scalar]) => [name, { bytes, order, bits, scalar }]))

export const formatNames = Object.keys(formats)

function integer(value, label) {
  const normalized = String(value).trim()
  if (!/^(?:[0-9]+|0x[0-9a-f]+)$/i.test(normalized) || !Number.isSafeInteger(Number(normalized))) {
    throw Error(label + '须为非负整数，可用 0x 开头的十六进制。')
  }
  return Number(normalized)
}

function packedFields(source) {
  let shift = 0
  const used = new Set()
  const fields = []
  for (const item of source.toUpperCase().split(',')) {
    const match = /^([RGBAX])\s*:\s*(\d+)$/.exec(item.trim())
    if (!match) throw Error('位域请用 R:10,G:10,B:10,A:2 这样的格式。')
    const [, channel, width] = match
    const bits = Number(width)
    if (bits < 1 || shift + bits > 32) throw Error('每个通道至少 1 位，每像素最多 32 位。')
    if (channel !== 'X') {
      if (used.has(channel)) throw Error('位域不能重复指定同一个颜色通道。')
      used.add(channel)
      fields.push({ index: 'RGBA'.indexOf(channel), divisor: 2 ** shift, scale: 2 ** bits })
    }
    shift += bits
  }
  if (!fields.length || shift % 8) throw Error('至少指定一个颜色通道，且总位宽须为 8、16、24 或 32。')
  return { fields, bytes: shift / 8 }
}

export function layout(frame, size = Number.MAX_SAFE_INTEGER) {
  const width = integer(frame.width, '宽度')
  const height = integer(frame.height, '高度')
  const offset = integer(frame.offset, 'Offset')
  if (!width || !height) throw Error('宽度和高度必须大于 0。')
  if (width > 16384 || height > 16384 || width * height > 16777216) {
    throw Error('单张图像上限为 1677 万像素，宽高分别不超过 16384。')
  }
  const format = formats[frame.format]
  if (!formatNames.includes(frame.format)) throw Error('请选择受支持的像素格式。')
  const packed = frame.format === '自定义位域'
    ? packedFields(frame.bitfields)
    : format.bits && packedFields(format.bits)
  const bytes = packed ? packed.bytes : format.bytes
  const rowBytes = width * bytes
  const pitch = String(frame.pitch).trim() ? integer(frame.pitch, 'Pitch') : rowBytes
  if (pitch < rowBytes) throw Error('Pitch 至少需要 ' + rowBytes + ' 字节，才能容纳一整行像素。')
  const end = offset + (height - 1) * pitch + rowBytes
  if (!Number.isSafeInteger(end) || end > size) {
    throw Error('图像超出文件范围。请检查尺寸、Pitch、Offset 和像素格式。')
  }
  return { width, height, offset, bytes, pitch, rowBytes, end, format, packed,
    littleEndian: frame.endian !== 'be', bottomUp: frame.order === 'bottom' }
}

function half(bits) {
  const sign = bits & 32768 ? -1 : 1
  const exp = (bits >> 10) & 31
  const mantissa = bits & 1023
  if (exp === 31) return mantissa ? NaN : sign * Infinity
  return sign * (exp ? 1 + mantissa / 1024 : mantissa / 1024) * 2 ** (exp ? exp - 15 : -14)
}

function pixelReader(spec, output) {
  const { packed, bytes, littleEndian, format } = spec
  if (packed) {
    return (view, input, dest) => {
      let value = 0
      for (let byte = 0; byte < bytes; byte++) {
        value = value * 256 + view.getUint8(input + (littleEndian ? bytes - 1 - byte : byte))
      }
      for (const { index, divisor, scale } of packed.fields) {
        output[dest + index] = (Math.floor(value / divisor) % scale) * 255 / (scale - 1)
      }
    }
  }
  const { scalar, order } = format
  const channels = [...order].map(channel => 'RGBA'.indexOf(channel))
  function sample(view, input) {
    if (scalar === 2) return half(view.getUint16(input, littleEndian)) * 255
    if (scalar === 4) return view.getFloat32(input, littleEndian) * 255
    return view.getUint8(input)
  }
  if (order === 'L') return (view, input, dest) => {
    output[dest] = output[dest + 1] = output[dest + 2] = sample(view, input)
  }
  return (view, input, dest) => {
    for (let i = 0; i < channels.length; i++) {
      output[dest + channels[i]] = sample(view, input + i * (scalar || 1))
    }
  }
}

export async function decode(file, frame) {
  const spec = layout(frame, file.size)
  const { width, height, pitch, offset, rowBytes, bytes, bottomUp } = spec
  const pixels = new Uint8ClampedArray(width * height * 4)
  const readPixel = pixelReader(spec, pixels)
  // Coalesce nearby rows and avoid reading large spans between sparse rows.
  const block = Math.max(1, Math.floor((2 * 1024 * 1024 - rowBytes) / pitch) + 1)
  for (let row = 0; row < height;) {
    const count = Math.min(block, height - row)
    const start = offset + row * pitch
    const view = new DataView(await file.slice(start, start + (count - 1) * pitch + rowBytes).arrayBuffer())
    for (let i = 0; i < count; i++) {
      const y = bottomUp ? height - 1 - row - i : row + i
      for (let x = 0; x < width; x++) {
        const dest = (y * width + x) * 4
        pixels[dest + 3] = 255
        readPixel(view, i * pitch + x * bytes, dest)
      }
    }
    row += count
  }
  return { spec, pixels }
}

export function makeDemo() {
  const width = 224
  const height = 144
  const pitch = 928
  const offset = 128
  const bytes = new Uint8Array(offset + pitch * height * 2)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = offset + y * pitch + x * 4
      const grid = x % 32 < 1 || y % 32 < 1
      bytes.set([grid ? 238 : 18 + x, grid ? 248 : y + 45, 174 - y, 255], pos)
      const ring = Math.sin(Math.hypot(x - width / 2, y - height / 2) / 7) * 100 + 128
      bytes.set([ring * .25, ring * .75, ring, 235], pos + pitch * height)
    }
  }
  const frame = { width, height, pitch, offset, format: 'RGBA8888', endian: 'le', order: 'top' }
  return { file: new File([bytes], 'two-images.raw'), frames: [
    { ...frame, name: '图 1 · 色彩渐变' },
    { ...frame, name: '图 2 · 环形波纹', offset: offset + pitch * height }
  ] }
}
