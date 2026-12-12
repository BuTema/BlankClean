// A procedural illustration, not a component diagram. Render only on demand.
const showroom = (() => {
  const T = THREE
  const views = new WeakMap()
  function show(el, model) {
    if (views.get(el)?.model === model) return
    clear(el)
    let renderer
    try {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
    } catch {
      const icon = document.createElement('img')
      icon.src = 'robot.svg'
      icon.alt = tr('Робот-пылесос')
      el.append(icon)
      return
    }
    const scene = new T.Scene(),
      group = new T.Group(),
      camera = new T.OrthographicCamera(-3, 3, 2, -2, 0.1, 80)
    scene.add(group)
    const p = models[model],
      tower = !!p.actions.dust,
      brand = model.split('.')[0],
      graphite = ['dreame', 'roborock', 'roidmi'].includes(brand),
      body = graphite ? 0x32353c : 0xe0e4ea,
      top = graphite ? 0x424650 : 0xf3f5f7,
      accent = brand === 'roborock' ? 0xc12d22 : brand === 'dreame' ? 0xb99864 : 0xaeb8c7
    const make = (shape, color, x, y, z, shine = false) => {
      const mesh = new T.Mesh(
        shape,
        new T.MeshStandardMaterial({ color, roughness: shine ? 0.26 : 0.48, metalness: shine ? 0.48 : 0.12 }),
      )
      mesh.position.set(x, y, z)
      group.add(mesh)
      return mesh
    }
    const cyl = (r, h, c, y, x = 0, z = 0, shine = false) =>
      make(new T.CylinderGeometry(r, r, h, 128), c, x, y, z, shine)
    const box = (w, h, d, r, c, x, y, z) => make(new T.RoundedBoxGeometry(w, h, d, 4, r), c, x, y, z)
    const rim = (r, y, w, c) => {
      const a = make(new T.RingGeometry(r - w, r, 128), c, 0, y, 0, true)
      a.rotation.x = -Math.PI / 2
    }
    if (tower) {
      box(3.96, 3.54, 1.96, 0.28, body, 0, 1.82, -2.16)
      box(3.96, 0.15, 4.2, 0.075, body, 0, 0.03, -1.15)
      box(3.7, 1.12, 0.32, 0.14, 0x191f28, 0, 0.72, -1.27)
      box(3.86, 0.035, 1.84, 0.018, accent, 0, 3.57, -2.16)
      box(3.83, 0.12, 1.81, 0.06, top, 0, 3.62, -2.16)
      box(0.59, 0.024, 0.03, 0.01, 0x58acf4, 0, 2.81, -1.17)
      box(3.91, 0.042, 1.94, 0.021, accent, 0, 1.68, -2.16)
      for (const mesh of group.children) mesh.position.z -= 0.96
    }
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 - 0.17
      const brush = box(
        1.13,
        0.034,
        0.108,
        0.017,
        0x374150,
        -1.18 + Math.cos(a) * 0.52,
        0.157,
        1.07 + Math.sin(a) * 0.52,
      )
      brush.rotation.y = -a
    }
    if (p.read.mop) for (const x of [-0.79, 0.79]) cyl(0.76, 0.11, 0x888f97, 0.17, x, -0.92)
    cyl(1.88, 0.18, 0x1e222b, 0.253)
    cyl(1.99, 0.26, body, 0.41)
    cyl(2, 0.035, 0x656e77, 0.549)
    cyl(2, 0.33, body, 0.728)
    cyl(1.97, 0.043, accent, 0.902, 0, 0, true)
    cyl(1.953, 0.04, top, 0.938)
    rim(1.86, 0.96, 0.012, 0x888f97)
    box(3.36, 0.006, 0.012, 0.002, 0x858d97, 0, 0.96, -0.748)
    box(0.96, 0.232, 0.088, 0.044, 0x121720, 0, 0.735, 1.987)
    box(0.25, 0.077, 0.022, 0.011, 0x30374c, 0, 0.73, 2.036)
    box(0.45, 0.113, 0.054, 0.027, 0x20252d, -1.964, 0.7, 0).rotation.y = Math.PI / 2
    const offset = model.includes('ov71') ? -0.31 : -0.49
    cyl(0.535, 0.068, accent, 1, 0, offset, true)
    cyl(0.479, 0.153, 0x161b22, 1.097, 0, offset)
    cyl(0.518, 0.035, accent, 1.176, 0, offset, true)
    cyl(0.525, 0.08, top, 1.232, 0, offset)
    cyl(0.489, 0.012, body, 1.278, 0, offset)
    box(0.696, 0.038, 0.286, 0.018, accent, 0, 0.974, 1.16)
    for (const x of [-0.16, 0.16]) {
      cyl(0.119, 0.022, top, 1, x, 1.16)
      cyl(0.033, 0.007, x > 0 ? 0x448edf : 0x8992a1, 1.014, x, 1.16)
    }
    scene.add(new T.HemisphereLight(0xffffff, 0x71819b, 1.37))
    for (const [x, y, z, power, color] of [
      [-5, 8, 3, 1.49, 0xfffcf6],
      [3, 4, -4, 1.1, 0xecf5ff],
      [4, 1, 4, 0.58, 0xd4e7ff],
    ]) {
      const light = new T.DirectionalLight(color, power)
      light.position.set(x, y, z)
      scene.add(light)
    }
    const canvas = renderer.domElement
    el.append(canvas)
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    canvas.setAttribute('aria-label', tr('Условная 3D-модель. Тяните для поворота.'))
    let angle = tower ? -0.49 : -0.67,
      start = null
    const draw = () => {
      const w = el.clientWidth,
        h = el.clientHeight
      if (!w || !h) return
      const height = Math.max(tower ? 7.2 : 3.55, ((tower ? 7.95 : 5.15) * h) / w),
        width = (height * w) / h
      Object.assign(camera, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 })
      camera.position.set(0, tower ? 6 : 8, 12)
      camera.lookAt(0, tower ? 1.38 : 0.57, 0)
      camera.updateProjectionMatrix()
      group.rotation.y = angle
      group.position.set(tower ? Math.sin(angle) * 1.04 : 0, 0, tower ? Math.cos(angle) * 1.04 : 0)
      renderer.setSize(w, h, false)
      renderer.render(scene, camera)
    }
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      start = e.clientX
    }
    canvas.onpointermove = (e) => {
      if (start != null) {
        angle += (e.clientX - start) * 0.011
        start = e.clientX
        draw()
      }
    }
    canvas.onlostpointercapture = () => (start = null)
    const obs = new ResizeObserver(draw)
    obs.observe(el)
    draw()
    views.set(el, {
      model,
      dispose: () => {
        obs.disconnect()
        group.traverse((m) => {
          m.geometry?.dispose()
          m.material?.dispose()
        })
        renderer.dispose()
        renderer.forceContextLoss()
      },
    })
  }
  function clear(el) {
    views.get(el)?.dispose()
    views.delete(el)
    el.replaceChildren()
  }
  return { show, clear }
})()
