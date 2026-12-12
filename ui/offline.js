// One reference plan per robot, stored separately from optional cleaning history.
// Never turn a stored floor plan into a coordinate-bearing command source.
const offline = (() => {
  let saved,
    visible,
    currentMap,
    pending = false,
    generation = 0
  const key = () => 'plan.' + data.unit
  const label = (plan) =>
    (plan.history ? tr('Из истории') : plan.scene ? tr('Копия') : tr('Снимок')) +
    ' · ' +
    new Date(plan.at).toLocaleString(bcLocale, {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  function geometry({ width, height, mm, blocks, walls, restricted, dry, dock, bounds }) {
    return {
      width,
      height,
      mm,
      blocks,
      walls,
      restricted,
      dry,
      dock,
      bounds,
      offline: true,
      path: [],
      zones: [],
    }
  }
  // Rasterise the same static floor geometry for the flat view, without old robot markers.
  function flat({ width, height, blocks }) {
    const canvas = document.createElement('canvas'),
      scale = 1600 / Math.max(width, height)
    canvas.width = Math.ceil(width * scale)
    canvas.height = Math.ceil(height * scale)
    const ctx = canvas.getContext('2d')
    for (const walls of [false, true])
      for (const [x, y, w, h, room] of blocks) {
        if (walls !== room < 0) continue
        ctx.fillStyle = walls ? '#637287' : ['#c5d6e5', '#d6d2c9', '#c9dad2', '#d1d6df', '#c4d2e3'][room % 5]
        ctx.fillRect(
          Math.floor(x * scale),
          Math.floor(y * scale),
          Math.ceil(w * scale) + 1,
          Math.ceil(h * scale) + 1,
        )
      }
    return canvas.toDataURL()
  }
  function show(plan) {
    if (currentMap || demo) return
    const scene = plan?.scene && geometry(plan.scene)
    const src = scene ? flat(scene) : plan?.src || ''
    if (atlas.showingHistory) atlas.leave()
    atlas.reset()
    visible = plan
    mapSrc = src
    if (scene) atlas.load(scene)
    resetView()
    mapView()
    if (!plan && !data.cloud) lanUI.localMap()
    update()
  }
  function reset() {
    generation++
    saved = visible = currentMap = null
    pending = false
    $('#mapOptions').close()
    $('#mapDiagnostics').close()
  }
  async function restore() {
    if (!data.unit || demo || !profile().map) return
    const id = ++generation
    pending = true
    try {
      const row = await brain.storeMap(key(), 'get')
      if (generation !== id) return
      saved = row
      const plan = saved || (!currentMap && (await brain.lastPlan()))
      if (id === generation && plan && !currentMap) show(plan)
    } catch {
      if (id === generation) toast(tr('Не удалось открыть план с Mac.'))
    } finally {
      if (id === generation) {
        pending = false
        options()
      }
    }
  }
  function live(scene) {
    visible = null
    currentMap = { at: Date.now(), scene, src: scene?.blocks?.length ? null : mapSrc }
    options()
  }
  function paint() {
    $('#map').classList.toggle('referencePlan', !!visible && !demo)
    $('#planTools').hidden = demo || !mapSrc
    if (visible && !demo) {
      const info = $('#subtitle')
      info.textContent =
        label(visible) + (some ? tr('  ·  Выбрано ') + selected.length : tr('  ·  Без обновлений'))
    }
  }
  function options() {
    const d = $('#mapOptions')
    if (!d.open) return
    $('#planStatus').textContent = saved
      ? label(saved) + tr(' · на этом Mac')
      : visible?.history
        ? label(visible) + tr(' · план из сохранённой уборки')
        : tr('Можно сохранить один план для этого робота. Он откроется автоматически при подключении.')
    $('#planNote').textContent =
      (currentMap
        ? tr('Чтобы видеть копию без облака, выключите «Карта из Xiaomi Home» в настройках подключения. ')
        : tr('Подойдёт скриншот карты в PNG, JPEG или WebP до 10 МБ. ')) +
      tr('План хранится на этом Mac. Он не обновляется, выделение зон отключено.')
    $('#planCloud').hidden = !!window.privacyUI?.blocked || !visible || !!currentMap
    $('#planCloud').textContent = data.cloud
      ? tr('Обновить из Xiaomi Home')
      : data.hasCloud
        ? tr('Настроить Xiaomi Home')
        : tr('Войти в Xiaomi Home')
    $('#removePlan').hidden = !saved
    $('#pickPlan').hidden = !!currentMap
    $('#savePlan').hidden = !currentMap
    $('#savePlan').textContent = saved ? tr('Обновить копию на Mac') : tr('Сохранить текущую карту')
    $('#pickPlan').textContent = saved ? tr('Заменить изображение…') : tr('Выбрать изображение…')
    for (const id of ['pickPlan', 'savePlan', 'removePlan']) $('#' + id).disabled = pending
  }
  async function write(plan) {
    if (pending || demo || !data.unit) return
    const id = generation
    pending = true
    options()
    try {
      if (
        saved &&
        !(await confirmAction(
          plan ? tr('Заменить копию?') : tr('Удалить копию с Mac?'),
          tr('План этого робота в BlankClean будет ') +
            (plan ? tr('заменён.') : tr('удалён.')) +
            tr(' Исходный файл и карта в Xiaomi Home сохранятся.') +
            (!plan
              ? phrase(
                  ' Привязанные метки и мебель этого плана будут удалены.',
                  ' Pins and furniture linked to this plan will be deleted.',
                )
              : ''),
        ))
      )
        return
      if (id !== generation) return
      await brain.storeMap(key(), plan ? 'put' : 'delete', plan)
      if (id !== generation) return
      if (saved && !plan) window.coverageUI?.erase(saved)
      saved = plan
      if (!currentMap) show(plan)
      $('#mapOptions').close()
      toast(plan ? tr('План сохранён на этом Mac.') : tr('Копия удалена с Mac.'))
    } catch {
      if (id === generation)
        $('#planError').textContent = tr('Не удалось изменить копию на Mac. Проверьте свободное место.')
    } finally {
      if (id === generation) {
        pending = false
        options()
      }
    }
  }
  async function importFile(e) {
    const file = e.target.files[0],
      id = generation
    e.target.value = ''
    if (!file || pending || currentMap || demo) return
    $('#planError').textContent = ''
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)
        throw Error()
      const src = await new Promise((ok, no) => {
        const reader = new FileReader()
        reader.onload = () => ok(reader.result)
        reader.onerror = no
        reader.readAsDataURL(file)
      })
      const img = new Image()
      img.src = src
      await img.decode()
      if (!img.naturalWidth || img.naturalWidth * img.naturalHeight > 40000000) throw Error()
      if (id === generation && !currentMap && $('#mapOptions').open) await write({ src, at: Date.now() })
    } catch {
      if (id === generation)
        $('#planError').textContent = tr(
          'Не удалось открыть файл. Выберите PNG, JPEG или WebP до 10 МБ и 40 Мп.',
        )
    }
  }
  function init() {
    $('#choosePlan').onclick = $('#managePlan').onclick = () => {
      if (demo || !data.unit || atlas.editing || atlas.showingHistory) return
      $('#planError').textContent = ''
      $('#mapOptions').showModal()
      options()
    }
    $('#planCloud').onclick = () => {
      $('#mapOptions').close()
      $('#loadMap').click()
    }
    $('#pickPlan').onclick = () => $('#planFile').click()
    $('#planFile').onchange = importFile
    $('#savePlan').onclick = () => {
      if (!currentMap) return
      const { at, scene, src } = currentMap
      write(src ? { at, src } : { at, scene: geometry(scene) })
    }
    $('#removePlan').onclick = () => write(null)
  }
  return {
    init,
    restore,
    reset,
    paint,
    live,
    clearHistory() {
      if (visible?.history) show(null)
    },
    get savedPlan() {
      return !!saved
    },
    get shown() {
      return visible
    },
    get active() {
      return !!visible
    },
  }
})()
