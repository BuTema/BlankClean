// Device geometry uses the same top-down frame as the flat map. X goes right, Z goes down.
const atlas = (() => {
  const T = THREE,
    el = (s) => document.getElementById(s),
    stageEl = el('arena'),
    labels = el('sceneLabels')
  let real,
    archive,
    renderer,
    scene,
    cam,
    frame,
    bot,
    layer,
    zoneMesh,
    mode = 'live',
    dragState,
    playing = false,
    tick = 0,
    pos = 1,
    start,
    box,
    az = -0.38,
    alt = 0.89,
    pan = [0, 0],
    dirty = true,
    broken = false,
    stamp = 0,
    paintId
  const home = () => {
    az = -0.38
    alt = 0.89
    pan = [0, 0]
  }
  const night = () => document.documentElement.dataset.scheme === 'night'
  const colors = ['#c5d6e5', '#d6d2c9', '#c9dad2', '#d1d6df', '#c4d2e3']
  const darkColors = ['#3c5066', '#505360', '#395958', '#424b5e', '#35506a']
  const rect = (x, y, w, h, id) => [x, y, w, h, id]
  function sample() {
    let pts = [],
      p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p.setAttribute('d', trail || 'M0 0')
    let length = p.getTotalLength()
    for (let n = 0; n < length; n += 5) {
      const pt = p.getPointAtLength(n)
      pts.push([pt.x, pt.y, 0])
    }
    pts.push([...demoPos, 0])
    return {
      width: 760,
      height: 530,
      mm: 16,
      bounds: [0, 0, 12144, 8464],
      sample: true,
      bot: [...demoPos, angle],
      dock: [65, 257],
      path: pts,
      walls: [
        [
          [533, 420],
          [585, 420],
        ],
      ],
      restricted: [
        [
          [651, 286],
          [690, 286],
          [690, 352],
          [651, 352],
        ],
      ],
      dry: [],
      zones: [],
      blocks: [
        rect(53, 40, 358, 287, 10),
        rect(411, 40, 296, 217, 11),
        rect(53, 327, 265, 165, 12),
        rect(318, 327, 189, 165, 13),
        rect(411, 257, 96, 70, 13),
        rect(507, 257, 200, 184, 14),
        ...[
          [48, 35, 664, 10],
          [48, 40, 10, 452],
          [702, 40, 10, 401],
          [48, 487, 464, 10],
          [502, 436, 210, 10],
          [502, 441, 10, 51],
          [406, 40, 10, 234],
          [406, 315, 10, 17],
          [285, 322, 126, 10],
          [53, 322, 179, 10],
          [313, 327, 10, 21],
          [313, 394, 10, 98],
          [411, 252, 23, 10],
          [484, 252, 223, 10],
          [502, 257, 10, 51],
          [502, 358, 10, 83],
        ].map((a) => [...a, -1]),
      ],
    }
  }
  function dispose(group) {
    if (!group) return
    group.traverse((o) => {
      o.shadow?.dispose()
      o.geometry?.dispose()
      o.material?.map?.dispose()
      o.material?.dispose()
      if (o.isInstancedMesh) o.dispose()
    })
    group.removeFromParent()
  }
  function material(color) {
    return new T.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.06 })
  }
  function mesh(g, col, x, y, z, parent = scene) {
    const o = new T.Mesh(g, material(col))
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    parent.add(o)
    return o
  }
  function cub(x, z, w, d, h, c, y = 0, r = 0, parent) {
    return mesh(
      r ? new T.RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y + h / 2,
      z,
      parent,
    )
  }
  function cylinder(x, z, r, h, c, y = 0, parent) {
    return mesh(new T.CylinderGeometry(r, r * 1.02, h, 48), c, x, y + h / 2, z, parent)
  }
  function furniture() {
    const ivory = '#e9e9eb',
      linen = '#acbace',
      slate = '#4d5e75',
      wood = '#b59577'
    cub(214, 157, 184, 129, 1, '#93a9bf', 0, 0.6)
    cub(220, 82, 192, 62, 20, linen, 1, 6)
    cub(220, 59, 192, 13, 39, ivory, 0, 5)
    for (const x of [161, 220, 279]) cub(x, 88, 56, 47, 10, ivory, 20, 5)
    for (const x of [131, 309]) cub(x, 85, 12, 59, 31, ivory, 0, 4)
    cub(156, 132, 62, 46, 26, ivory, 0, 5)
    cylinder(234, 185, 29, 13, wood)
    cylinder(234, 185, 30, 4, '#fbede3', 13)
    cub(383, 184, 26, 125, 17, wood, 0, 3)
    cub(387, 184, 6, 104, 50, '#273445', 17, 2)
    cub(558, 126, 134, 157, 17, wood, 0, 5)
    cub(558, 127, 129, 150, 17, ivory, 17, 7)
    cub(558, 166, 130, 82, 11, '#8294ad', 31, 5)
    cub(558, 127, 129, 16, 6, linen, 41, 3)
    for (const x of [528, 588]) cub(x, 80, 54, 30, 12, '#fcf9f8', 32, 6)
    for (const x of [457, 658]) {
      cub(x, 73, 36, 38, 21, wood, 0, 3)
      cylinder(x, 73, 10, 14, ivory, 22)
    }
    cub(81, 409, 34, 143, 41, ivory, 0, 3)
    cub(175, 464, 175, 34, 41, ivory, 0, 2)
    cub(81, 386, 27, 48, 1, slate, 41)
    cylinder(204, 389, 34, 26, wood)
    cylinder(204, 389, 36, 4, ivory, 26)
    for (const x of [149, 258]) cub(x, 391, 29, 36, 19, slate, 0, 5)
    cub(645, 229, 97, 26, 31, wood, 0, 3)
    cub(561, 285, 70, 32, 31, ivory, 0, 4)
    cylinder(561, 285, 12, 4, linen, 31)
    cub(466, 462, 64, 28, 35, wood, 0, 1.5)
    for (let [x, z] of [
      [85, 73],
      [378, 293],
      [356, 456],
      [672, 185],
      [278, 464],
    ]) {
      const y = z === 464 ? 41 : 0
      cylinder(x, z, 11, 20, ivory, y)
      for (let i = 0; i < 7; i++) {
        let a = i * 2.39
        let leaf = mesh(
          new T.SphereGeometry(10, 10, 7),
          i % 2 ? '#519678' : '#31765e',
          x + Math.cos(a) * 9,
          y + 29 + (i % 3) * 3,
          z + Math.sin(a) * 9,
        )
        leaf.scale.set(0.7, 1.55, 0.65)
        leaf.rotation.z = -Math.cos(a) * 0.75
        leaf.rotation.x = Math.sin(a) * 0.75
      }
    }
  }
  function floor() {
    const u = Math.max(frame.width, frame.height) / 740,
      walls = frame.blocks.filter((b) => b[4] < 0),
      floors = frame.blocks.filter((b) => b[4] >= 0)
    const centers = new Map(),
      pal = night() ? darkColors : colors
    for (const [blocks, isWall] of [
      [floors, false],
      [walls, true],
    ]) {
      if (!blocks.length) continue
      const inst = new T.InstancedMesh(new T.BoxGeometry(), material(0xffffff), blocks.length)
      blocks.forEach(([x, z, w, d, k], i) => {
        const h = (isWall ? (frame.sample ? 40 : 28) : 10) * u,
          midX = x + w / 2,
          midZ = z + d / 2
        const base = k ? pal[Math.abs(k) % 5] : pal[0]
        const tx = new T.Matrix4().makeScale(w + 0.04, h, d + 0.04)
        tx.setPosition(midX, isWall ? h / 2 : -h / 2, midZ)
        inst.setMatrixAt(i, tx)
        inst.setColorAt(
          i,
          new T.Color(
            isWall
              ? night()
                ? '#9caec6'
                : '#f9fcff'
              : !archive && some && selected.includes(k)
                ? '#439dfd'
                : base,
          ),
        )
        if (k > 0) {
          const old = centers.get(k)
          if (!old || w * d > old[2]) centers.set(k, [midX, midZ, w * d])
        }
      })
      inst.castShadow = isWall
      inst.receiveShadow = true
      scene.add(inst)
    }
    labels.replaceChildren()
    if (frame.stopPoints)
      for (const [x, z] of frame.stopPoints) {
        cylinder(x, z, 9 * u, 4 * u, '#fb593b', 4 * u)
        cylinder(x, z, 3 * u, 6 * u, '#ffffff', 5 * u)
      }
    if (!archive && !frame.offline)
      for (let { id, name } of data.rooms || []) {
        const anchor = frame.sample ? rooms.find((a) => a[0] === id)?.slice(3, 5) : centers.get(id)
        if (!anchor) continue
        const b = document.createElement('button')
        b.textContent = name
        b.dataset.room = id
        b.className = 'mapTag' + (some && selected.includes(id) ? ' chosen' : '')
        b.anchor = new T.Vector3(anchor[0], 26 * u, anchor[1])
        labels.append(b)
      }
    if (frame.sample) furniture()
    if (!archive) window.coverageUI?.decorate(frame, { cub, cylinder, u })
    if (frame.dock) {
      const [x, z] = frame.dock
      cub(x, z, 14 * u, 48 * u, 25 * u, '#263543', 0, 3 * u)
      cub(x, z, 4 * u, 27 * u, 2 * u, '#65f6ca', 25 * u)
    }
    for (const [group, color] of [
      [frame.restricted, '#ef4644'],
      [frame.dry, '#ec921f'],
      [frame.zones, '#167ffd'],
    ])
      for (const pts of group || []) polygon(pts, color)
    for (const [[x, z], [a, b]] of frame.walls || []) {
      const wall = cub((x + a) / 2, (z + b) / 2, Math.hypot(a - x, b - z), 3 * u, 17 * u, '#fd4c4a')
      wall.rotation.y = -Math.atan2(b - z, a - x)
    }
    bot = new T.Group()
    scene.add(bot)
    bot.scale.setScalar(Math.max(175 / frame.mm / 17, u * (frame.sample ? 1.18 : 0.82)))
    cylinder(0, 0, 17, 6, '#1c2431', 1, bot)
    cylinder(0, 0, 17, 4, '#ffffff', 7, bot)
    cylinder(0, -6, 5, 3, '#ff4328', 11, bot)
    cylinder(0, -6, 5, 2, '#f3f5ff', 14, bot)
    const ring = mesh(new T.RingGeometry(21, 23, 64), '#087fff', 0, 1.2, 0, bot)
    ring.rotation.x = -Math.PI / 2
    const halo = mesh(new T.RingGeometry(17, 34, 64), '#298cff', 0, 0.9, 0, bot)
    halo.rotation.x = -Math.PI / 2
    halo.material.transparent = true
    halo.material.opacity = 0.27
  }
  function polygon(pts, color) {
    const sh = new T.Shape()
    pts.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)))
    sh.closePath()
    const obj = new T.Mesh(
      new T.ShapeGeometry(sh),
      new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.46 }),
    )
    obj.rotation.x = -Math.PI / 2
    obj.position.y = (2 * frame.width) / 740
    scene.add(obj)
    obj.add(
      new T.Line(
        new T.BufferGeometry().setFromPoints([...pts, pts[0]].map(([x, z]) => new T.Vector3(x, -z, 0.05))),
        new T.LineBasicMaterial({ color }),
      ),
    )
    return obj
  }
  function plot() {
    if (!frame || !scene) return
    const pts = frame.path || [],
      n = mode === 'replay' ? Math.max(1, Math.round(pts.length * pos)) : pts.length
    const end = mode === 'replay' ? pts[n - 1] : frame.bot
    bot.visible = !!end
    if (end) {
      bot.position.set(end[0], 0, end[1])
      bot.rotation.y = (-(mode === 'replay' ? 0 : end[2] || 0) * Math.PI) / 180
    }
    if (!layer) {
      const canv = document.createElement('canvas'),
        s = Math.min(4, 2048 / Math.max(frame.width, frame.height))
      canv.width = Math.ceil(frame.width * s)
      canv.height = Math.ceil(frame.height * s)
      const tex = new T.CanvasTexture(canv)
      tex.colorSpace = T.SRGBColorSpace
      layer = new T.Mesh(
        new T.PlaneGeometry(frame.width, frame.height),
        new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
      )
      layer.rotation.x = -Math.PI / 2
      layer.position.set(frame.width / 2, (0.45 * frame.width) / 740, frame.height / 2)
      scene.add(layer)
    }
    const tex = layer.material.map,
      c = tex.image.getContext('2d'),
      w = tex.image.width,
      h = tex.image.height
    c.clearRect(0, 0, w, h)
    c.lineJoin = c.lineCap = 'round'
    const dot = (p) => [(p[0] * w) / frame.width, (p[1] * h) / frame.height]
    function path() {
      c.beginPath()
      for (let i = 0; i < n; i++)
        if (i === 0 || pts[i][2] || pts[i - 1][2]) c.moveTo(...dot(pts[i]))
        else c.lineTo(...dot(pts[i]))
      c.stroke()
    }
    if (mode === 'heat') {
      const cell = Math.max(2, Math.round(w * 0.022)),
        hits = new Map()
      for (let i = 1; i < n; i++) {
        if (pts[i][2] || pts[i - 1][2]) continue
        const [a, b] = dot(pts[i - 1]),
          [x, y] = dot(pts[i]),
          dist = Math.hypot(x - a, y - b),
          k = Math.min(300, Math.ceil((dist / cell) * 2))
        for (let j = 0; j < k; j++) {
          const h =
            Math.floor((a + ((x - a) * j) / k) / cell) + Math.floor((b + ((y - b) * j) / k) / cell) * 1024
          hits.set(h, (hits.get(h) || 0) + dist / k)
        }
      }
      for (const [h, val] of hits) {
        c.fillStyle = val > cell * 1.65 ? '#ef5422df' : val > cell * 0.94 ? '#f6b223e0' : '#12c2debe'
        c.fillRect((h % 1024) * cell, Math.floor(h / 1024) * cell, cell, cell)
      }
    }
    c.lineWidth = w * 0.007
    c.strokeStyle = '#ffffff86'
    path()
    c.lineWidth = w * 0.0036
    c.strokeStyle = night() ? '#59baff' : '#007bfa'
    path()
    tex.needsUpdate = true
    el('scrubPct').textContent = Math.round(pos * 100) + '%'
    el('seek').value = Math.round(pos * 1000)
  }
  function draw() {
    paintId = 0
    if (!scene || stageEl.hidden || current !== 'map') return
    const w = stageEl.clientWidth,
      h = stageEl.clientHeight
    if (!w || !h) return
    if (
      renderer.domElement.clientWidth !== w ||
      renderer.domElement.clientHeight !== h ||
      renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())
    )
      renderer.setSize(w, h)
    const fw = frame.width,
      fh = frame.height,
      s = Math.abs(Math.sin(az)),
      c = Math.abs(Math.cos(az))
    const ratio =
      (Math.max((fw * c + fh * s) / w, ((fh * c + fw * s) * Math.sin(alt) + fw * 0.07) / h) *
        (frame.sample ? 0.95 : 1.04)) /
      zoom
    const cx = fw / 2 + pan[0],
      cz = fh / 2 + pan[1],
      r = Math.max(fw, fh) * 3
    Object.assign(cam, {
      left: (-w * ratio) / 2,
      right: (w * ratio) / 2,
      top: (h * ratio) / 2,
      bottom: (-h * ratio) / 2,
      near: 0.01,
      far: r * 4,
    })
    cam.position.set(
      cx + r * Math.sin(az) * Math.cos(alt),
      r * Math.sin(alt),
      cz + r * Math.cos(az) * Math.cos(alt),
    )
    cam.lookAt(cx, 0, cz)
    cam.updateProjectionMatrix()
    renderer.render(scene, cam)
    const shown = []
    for (const tag of labels.children) {
      const v = tag.anchor.clone().project(cam),
        x = (w * (1 + v.x)) / 2,
        y = (h * (1 - v.y)) / 2
      tag.style.left = x + 'px'
      tag.style.top = y + 'px'
      tag.hidden =
        mode === 'zone' ||
        mode === 'replay' ||
        shown.some((p) => Math.abs(p[0] - x) < 88 && Math.abs(p[1] - y) < 29)
      if (!tag.hidden) shown.push([x, y])
    }
  }
  function paint() {
    if (!paintId) paintId = requestAnimationFrame(draw)
  }
  function build() {
    if (!renderer) {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = T.PCFSoftShadowMap
      stageEl.prepend(renderer.domElement)
      new ResizeObserver(paint).observe(stageEl)
    }
    dispose(scene)
    layer = zoneMesh = null
    frame = archive || (demo ? sample() : real)
    const r = Math.max(frame.width, frame.height)
    scene = new T.Scene()
    cam = new T.OrthographicCamera()
    const key = new T.DirectionalLight('#fff8ef', 2)
    key.position.set(-r * 0.15, r, r * 0.18)
    key.target.position.set(frame.width / 2, 0, frame.height / 2)
    key.castShadow = true
    key.shadow.mapSize.set(1536, 1536)
    Object.assign(key.shadow.camera, {
      left: -r * 0.83,
      right: r * 0.83,
      bottom: -r * 0.8,
      top: r * 0.8,
      near: 0.1,
      far: r * 4,
    })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.bias = -0.0003
    key.shadow.normalBias = r * 0.0006
    scene.add(key, key.target, new T.HemisphereLight('#f0f7ff', '#b6c8e5', 1.72))
    floor()
    plot()
    dirty = false
    paint()
  }
  let last = ''
  function sync() {
    const has = Boolean(archive || demo || real),
      show = has && tilted && !broken
    if (broken) tilted = false
    for (const id of ['rotate', 'zone', 'replay', 'heat']) if (broken) el(id).disabled = true
    el('atlasTools').hidden = !has
    el('labButton').hidden = !!archive || mode === 'zone' || mode === 'replay' || (!has && !offline.active)
    el('zone').disabled = broken || !has || !!archive || !!real?.offline || !supports('zone')
    el('viewport').hidden = show
    stageEl.hidden = !show
    el('tilt').classList.toggle('selected', show)
    el('tilt').disabled = broken || mode === 'replay' || mode === 'zone'
    el('rotate').disabled = !show || mode === 'zone'
    el('map').classList.toggle('historyView', !!archive)
    if (current !== 'map') {
      pause()
      return
    }
    if (!show) return
    const key = [night(), some, selected.join(','), JSON.stringify(data.rooms)].join('/')
    if (last !== key) {
      dirty = true
      last = key
    }
    try {
      if (dirty) build()
      paint()
    } catch (e) {
      console.error(e)
      broken = true
      setMode('live')
      sync()
      toast(tr('3D недоступно. Включён вид сверху.'))
      return
    }
    for (const k of ['heat', 'zone', 'replay']) {
      el(k).disabled =
        (k === 'zone' && (frame.offline || !supports('zone'))) ||
        (k !== 'zone' && !frame.path?.length) ||
        (!!archive && k !== 'replay')
      el(k).classList.toggle('selected', k === mode)
    }
  }
  function pause() {
    playing = false
    cancelAnimationFrame(tick)
    el('playback').innerHTML = icon('play')
  }
  function hint(text) {
    el('mapHint').textContent = text
    el('mapHint').hidden = !text
  }
  function setMode(next) {
    pause()
    dispose(zoneMesh)
    zoneMesh = null
    box = null
    start = null
    dragState = null
    if (mode === 'zone') home()
    if (archive && next !== 'replay') {
      archive = null
      dirty = true
      mapView()
    }
    mode = next
    pos = mode === 'replay' ? 0 : 1
    el('map').classList.toggle('drawing', mode === 'zone')
    document.querySelector('aside').inert = mode === 'zone' || !!archive
    el('zoneConfirm').hidden = true
    el('scrub').hidden = mode !== 'replay'
    if (mode !== 'live') tilted = true
    if (mode === 'zone') {
      az = 0
      alt = 1.569
      pan = [0, 0]
      zoom = 1
      transform()
    }
    hint(
      mode === 'zone'
        ? tr('Потяните мышью по полу, чтобы выделить зону')
        : mode === 'heat'
          ? tr('Плотность проходов  ·  голубой → жёлтый → красный')
          : mode === 'replay'
            ? archive
              ? tr('Архив  ·  только просмотр')
              : tr('Повтор  ·  только просмотр')
            : '',
    )
    if (!broken) {
      sync()
      plot()
      paint()
    }
  }
  function playback() {
    if (playing) return pause()
    if (pos >= 1) pos = 0
    playing = true
    el('playback').innerHTML = icon('pause')
    let prev = performance.now()
    function go(now) {
      if (!playing) return
      pos = Math.min(1, pos + (now - prev) / 14500)
      prev = now
      plot()
      paint()
      if (pos >= 1) pause()
      else tick = requestAnimationFrame(go)
    }
    tick = requestAnimationFrame(go)
  }
  function floorPoint(e) {
    const r = stageEl.getBoundingClientRect(),
      ray = new T.Raycaster()
    ray.setFromCamera(
      { x: (2 * (e.clientX - r.left)) / r.width - 1, y: 1 - (2 * (e.clientY - r.top)) / r.height },
      cam,
    )
    const p = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3())
    return [Math.max(0, Math.min(frame.width - 1, p.x)), Math.max(0, Math.min(frame.height - 1, p.z))]
  }
  function highlight(e) {
    const [x, y] = start,
      [a, b] = floorPoint(e)
    dispose(zoneMesh)
    zoneMesh = polygon(
      [
        [x, y],
        [x, b],
        [a, b],
        [a, y],
      ],
      '#067afa',
    )
    paint()
    const w = Math.abs(x - a),
      h = Math.abs(y - b)
    const left = Math.min(x, a),
      top = Math.min(y, b)
    const valid =
      w * frame.mm >= 500 &&
      h * frame.mm >= 500 &&
      frame.blocks.some(
        ([i, j, k, l, v]) => v >= 0 && i < left + w && i + k > left && j < top + h && j + l > top,
      )
    box = valid ? [left, top, w, h] : null
    el('zoneConfirm').hidden = false
    el('zoneConfirm').querySelector('span').textContent = valid
      ? ((w * h * frame.mm ** 2) / 1e6).toFixed(1) + tr(' м²')
      : tr('Выберите пол от 50 × 50 см')
    el('sendZone').disabled =
      !valid || !online || busy || awaiting || (!demo && ![1, 2, 9].includes(data.status))
    hint(!demo && ![1, 2, 9].includes(data.status) ? tr('Нужен режим ожидания или зарядки') : '')
  }
  stageEl.onpointerdown = (e) => {
    if (e.target.closest('button') || e.button !== 0) return
    stageEl.setPointerCapture(e.pointerId)
    if (mode === 'zone') {
      start = floorPoint(e)
      stamp = frame.stamp
    } else dragState = [e.clientX, e.clientY, az, alt, ...pan, e.shiftKey]
  }
  stageEl.onpointermove = (e) => {
    if (start) return highlight(e)
    if (!dragState) return
    const [x, y, a, b, px, py, shift] = dragState
    if (shift) {
      let u = (cam.right - cam.left) / stageEl.clientWidth,
        v = (x - e.clientX) * u,
        w = ((y - e.clientY) * u) / Math.sin(alt)
      pan = [px + v * Math.cos(az) + w * Math.sin(az), py - v * Math.sin(az) + w * Math.cos(az)]
    } else {
      az = a - (e.clientX - x) * 0.008
      alt = Math.max(0.31, Math.min(1.565, b + (e.clientY - y) * 0.007))
    }
    paint()
  }
  stageEl.onpointerup = (e) => {
    if (start) highlight(e)
    dragState = start = null
  }
  stageEl.onpointercancel = () => {
    dragState = start = null
  }
  stageEl.onwheel = (e) => {
    e.preventDefault()
    if (mode !== 'zone') setZoom(zoom * Math.exp(-e.deltaY * 0.003))
  }
  el('sendZone').onclick = async () => {
    if (frame?.offline || !box || !online || busy || awaiting || mode !== 'zone' || stamp !== frame.stamp)
      return
    const [x, y, w, h] = box,
      [l, , , u] = frame.bounds,
      unit = frame.mm
    const area = [l + x * unit, u - (y + h) * unit, l + (x + w) * unit, u - y * unit].map(Math.round)
    if (!demo && ![1, 2, 9].includes(data.status)) return toast(tr('Проверьте состояние робота.'))
    if (
      !demo &&
      !(await window.confirmAction(
        tr('Запустить уборку зоны?'),
        tr('Робот начнёт движение в выделенной области. Проверьте карту и освободите пол.'),
      ))
    )
      return
    if (mode !== 'zone' || stamp !== frame.stamp || current !== 'map' || busy || awaiting || !online) return
    busy = true
    update()
    try {
      if (demo) {
        simulate('start', 0, [10])
        demoBox = [x, y, w, h]
      } else {
        await invoke('clean_zone', { stamp, area, unit: data.unit })
        engineering.ack('zone', [], true)
      }
      setMode('live')
      some = false
      selected = []
      mapView()
      toast(demo ? tr('Демо · Уборка зоны') : tr('Команда принята. Проверьте движение робота.'))
    } catch (err) {
      engineering.ack('zone', [], false)
      toast(err)
    } finally {
      busy = false
      update()
      if (!demo) poll()
    }
  }
  for (const id of ['replay', 'heat', 'zone'])
    el(id).onclick = () => {
      if (id === 'zone' && real?.offline) return
      setMode(mode === id ? 'live' : id)
      if (mode === 'replay') playback()
    }
  el('playback').onclick = playback
  el('seek').oninput = (e) => {
    pause()
    pos = +e.target.value / 1000
    plot()
    paint()
  }
  el('quitZone').onclick = el('doneReplay').onclick = () => setMode('live')
  el('rotate').onclick = () => {
    az += Math.PI / 6
    paint()
  }
  new MutationObserver(() => {
    dirty = true
    sync()
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-scheme'] })
  return {
    sync,
    invalidate() {
      dirty = true
      sync()
    },
    leave() {
      if (mode !== 'live' || archive) setMode('live')
    },
    center() {
      home()
      if (mode === 'zone') setMode('live')
      paint()
    },
    toggle() {
      tilted = !tilted
      if (!tilted) setMode('live')
      transform()
    },
    load(g) {
      real = g
      if (!archive) {
        if (mode === 'zone') {
          setMode('live')
          toast(tr('Карта обновлена. Выделите зону снова.'))
        }
        dirty = true
      }
    },
    moved() {
      if (!frame || !demo || archive || mode === 'replay' || !scene) return
      if (!frame.sample) return
      const sampleData = sample()
      frame.path = sampleData.path
      frame.bot = sampleData.bot
      plot()
      paint()
    },
    reset() {
      pause()
      archive = real = frame = null
      dispose(scene)
      scene = layer = zoneMesh = null
      mode = 'live'
      dirty = true
      labels.replaceChildren()
      el('scrub').hidden = el('zoneConfirm').hidden = true
      el('map').classList.remove('drawing')
      document.querySelector('aside').inert = false
      hint('')
      home()
    },
    history(g) {
      if (broken) return toast(tr('Для повтора требуется поддержка 3D.'))
      archive = g
      dirty = true
      tilted = true
      home()
      zoom = 1
      tabTo('map')
      setMode('replay')
      playback()
    },
    get floorPlan() {
      return demo ? sample() : real
    },
    get sample() {
      return sample()
    },
    get showingHistory() {
      return !!archive
    },
    get editing() {
      return mode === 'zone'
    },
  }
})()
