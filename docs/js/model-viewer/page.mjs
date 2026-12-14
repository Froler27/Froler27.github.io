import * as T from '../../play/island/vendor/three-0.160.1.min.mjs'
import { OrbitControls, RoomEnvironment, GLTFLoader, OBJLoader, MTLLoader, STLLoader, PLYLoader } from './addons.mjs'

const get = id => document.getElementById(id)
const stage = get('stage'), panel = stage.parentElement, picker = get('files')
const hint = get('feedback').textContent
function status(message = hint, error = false) {
  get('feedback').textContent = message
  get('feedback').classList.toggle('error', error)
}

// All subordinate requests must resolve to embedded bytes or a selected local file.
async function readModel(files, warnings) {
  const models = files.filter(f => /\.(glb|gltf|obj|stl|ply)$/i.test(f.name))
  if (models.length !== 1) throw Error('请一次选择一个 GLB、glTF、OBJ、STL 或 PLY 模型。')
  const file = models[0], ext = file.name.split('.').pop().toLowerCase()
  const manager = new T.LoadingManager()
  const urls = new Map()
  const missing = '部分贴图或配套文件缺失。请与模型一起选择，外部网址不会加载。'
  let done
  const pending = new Promise(resolve => { done = resolve })
  let started = false
  manager.onStart = () => { started = true }
  manager.onLoad = done
  manager.onError = () => warnings.add(missing)
  manager.setURLModifier(uri => {
    if (/^data:/i.test(uri) || uri.startsWith('blob:' + location.origin + '/')) return uri
    if (!/^(?:[a-z][\w+.-]*:|\/\/)/i.test(uri)) {
      let name = uri.split(/[?#]/)[0].split(/[\\/]/).pop()
      try { name = decodeURIComponent(name) } catch {}
      const matches = files.filter(f => f.name === name)
      if (matches.length === 1) {
        if (!urls.has(name)) urls.set(name, URL.createObjectURL(matches[0]))
        return urls.get(name)
      }
    }
    warnings.add(missing)
    return 'data:application/octet-stream;base64,'
  })
  let object
  try {
    if (ext === 'gltf' || ext === 'glb') {
      const gltf = await new GLTFLoader(manager).parseAsync(await file.arrayBuffer(), '')
      object = gltf.scene
    } else if (ext === 'obj') {
      const loader = new OBJLoader(manager)
      const source = await file.text()
      const mtls = files.filter(f => /\.mtl$/i.test(f.name))
      if (mtls.length > 1) throw Error('每个 OBJ 请只选一个 MTL 材质文件。')
      if (mtls.length) loader.setMaterials(new MTLLoader(manager).parse(await mtls[0].text(), ''))
      else if (/^\s*mtllib\s/m.test(source)) warnings.add('未选择 MTL，使用默认材质显示。')
      object = loader.parse(source)
    } else {
      const geometry = (ext === 'ply' ? new PLYLoader() : new STLLoader()).parse(await file.arrayBuffer())
      const vertexColors = !!geometry.attributes.color
      if (ext === 'ply' && !geometry.index) {
        object = new T.Points(geometry, new T.PointsMaterial({ vertexColors, size: 2, sizeAttenuation: false }))
      } else {
        if (!geometry.attributes.normal) geometry.computeVertexNormals()
        object = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors, side: T.DoubleSide }))
      }
    }
    if (started) await pending
    return { object, name: file.name }
  } finally {
    for (const url of urls.values()) URL.revokeObjectURL(url)
  }
}

function release(root) {
  const resources = new Set()
  root.traverse(node => {
    if (node.geometry) resources.add(node.geometry)
    if (node.skeleton) resources.add(node.skeleton)
    for (const material of [].concat(node.material || [])) {
      resources.add(material)
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value)
    }
  })
  for (const r of resources) {
    if (r.isTexture) r.image?.close?.()
    r.dispose()
  }
}

function init() {
  const renderer = new T.WebGLRenderer({ canvas: get('model-canvas'), antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene()
  scene.background = new T.Color(get('backdrop').value)
  const room = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room).texture
  room.dispose()
  pmrem.dispose()
  const key = new T.DirectionalLight(0xfff5dd, 2.2)
  key.position.set(3, 5, 4)
  const rim = new T.DirectionalLight(0x86cdff, 2)
  rim.position.set(-4, 2, -4)
  const grid = new T.GridHelper(12, 48, 0x54818e, 0x435565)
  grid.material.transparent = true
  grid.material.opacity = .48
  scene.add(grid, key, rim, new T.HemisphereLight(0xffffff, 0x6f809a, .65))
  const camera = new T.PerspectiveCamera(40, 1, .001, 200)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.minDistance = .02
  controls.maxDistance = 80
  controls.autoRotateSpeed = 1.3
  const render = () => renderer.render(scene, camera)
  controls.addEventListener('change', render)
  function fitDistance() {
    const angle = T.MathUtils.degToRad(camera.fov / 2)
    const half = Math.min(angle, Math.atan(Math.tan(angle) * camera.aspect))
    return 1.14 / Math.sin(half)
  }
  function reset() {
    camera.position.set(1, .64, 2).setLength(fitDistance())
    controls.target.set(0, 0, 0)
    controls.update()
    render()
  }
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight
    if (!w || !h) return
    const zoom = controls.getDistance() / fitDistance()
    camera.aspect = w / h
    if (zoom) camera.position.sub(controls.target).setLength(zoom * fitDistance()).add(controls.target)
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    render()
  }
  resize()
  new ResizeObserver(resize).observe(stage)
  let current, busy = false
  function wireframe(enabled) {
    current.traverse(node => {
      if (node.isMesh) for (const m of [].concat(node.material)) m.wireframe = enabled
    })
    render()
  }
  function show(object, name, demo = false) {
    const box = new T.Box3().setFromObject(object)
    const radius = box.getSize(new T.Vector3()).length() / 2
    if (!radius || !Number.isFinite(radius)) {
      release(object)
      throw Error('没有找到可显示的几何体，请检查模型和配套文件。')
    }
    if (current) { scene.remove(current); release(current) }
    current = new T.Group()
    current.add(object)
    current.scale.setScalar(1 / radius)
    current.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-1 / radius)
    grid.position.y = (box.min.y - box.max.y) / (2 * radius) - .005
    scene.add(current)
    let vertices = 0, triangles = 0
    current.traverse(n => {
      const count = n.geometry?.attributes.position?.count || 0
      vertices += count
      if (n.isMesh) triangles += (n.geometry.index?.count ?? count) / 3
    })
    get('wire').disabled = !triangles
    wireframe(get('wire').getAttribute('aria-pressed') === 'true')
    get('filename').textContent = name
    get('stats').textContent = vertices.toLocaleString() + ' 顶点 · ' + Math.floor(triangles).toLocaleString() + ' 三角形'
    get('clear-model').hidden = demo
    reset()
  }
  function demo() {
    show(new T.Mesh(new T.TorusKnotGeometry(.78, .24, 192, 32),
      new T.MeshStandardMaterial({ color: 0x28b7b4, roughness: .28, metalness: .55 })), '示例 · 环面结', true)
    status()
  }
  async function open(files) {
    if (busy || !files.length) return
    busy = true
    get('open-model').disabled = get('clear-model').disabled = true
    status('正在本地解析模型…')
    const warnings = new Set()
    try {
      const { object, name } = await readModel(files, warnings)
      show(object, name)
      status(warnings.size ? [...warnings].join(' ') : hint, !!warnings.size)
    } catch (err) {
      const message = /^(请一次|每个 OBJ|没有找到)/.test(err.message) ? err.message :
        '无法打开模型。请检查文件是否完整、配套资源是否齐全，或尝试导出未压缩的 GLB。'
      status(message, true)
    } finally {
      busy = false
      get('open-model').disabled = get('clear-model').disabled = false
    }
  }
  function toggle(id, action) {
    const button = get(id)
    button.onclick = () => {
      const enabled = button.getAttribute('aria-pressed') !== 'true'
      button.setAttribute('aria-pressed', String(enabled))
      action(enabled)
      render()
    }
  }
  toggle('wire', wireframe)
  toggle('grid', enabled => { grid.visible = enabled })
  toggle('spin', enabled => {
    controls.autoRotate = enabled
    renderer.setAnimationLoop(enabled ? () => controls.update() : null)
  })
  get('backdrop').oninput = e => { scene.background.set(e.target.value); render() }
  get('reset-view').onclick = reset
  get('clear-model').onclick = demo
  const expand = get('expand')
  expand.hidden = !document.fullscreenEnabled
  expand.onclick = async () => {
    try { await (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen()) }
    catch { status('当前浏览器无法进入全屏。', true) }
  }
  document.addEventListener('fullscreenchange', () => { expand.textContent = document.fullscreenElement ? '退出全屏' : '全屏' })
  get('open-model').onclick = () => picker.click()
  picker.onchange = () => { open([...picker.files]); picker.value = '' }
  window.addEventListener('dragover', e => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    panel.classList.add('dragging')
  })
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) panel.classList.remove('dragging') })
  window.addEventListener('drop', e => {
    e.preventDefault()
    panel.classList.remove('dragging')
    open([...e.dataTransfer.files])
  })
  demo()
  get('open-model').disabled = false
}
try { init() } catch (error) {
  status('无法启动 3D 渲染。请检查浏览器是否支持 WebGL 并启用硬件加速。', true)
  console.error(error)
}
