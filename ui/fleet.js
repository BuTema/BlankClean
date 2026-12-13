for (const [id, name] of Object.entries(dreameModels)) {
  models[id] = {
    name,
    kind: 'dreamehome',
    actions: {
      start: [2, 1],
      pause: [2, 2],
      resume: [2, 1],
      stop: [4, 2],
      home: [3, 1],
      locate: [7, 1],
      dust: [15, 1],
      wash: [4, 4],
      dry: [4, 4],
      stopWash: [4, 4],
      stopDry: [4, 4],
    },
    read: {
      status: [2, 1],
      battery: [3, 1],
      area: [4, 3],
      time: [4, 2],
      faults: [2, 2],
      fan: [4, 4],
      mode: [4, 23],
      water: [28, 1],
      brush: [9, 2],
      side: [10, 2],
      filter: [11, 1],
      mop: [18, 1],
    },
    writes: { mode: [1, 2, 3, 4], fan: [1, 2, 3, 4], water: [1, 2, 3] },
  }
}
const protocolName = (p) =>
  p.kind === 'dreamehome' ? 'Dreamehome · Beta' : p.kind === 'miot' ? 'MIoT' : 'miIO'
const baseModel = 'xiaomi.vacuum.ov71gl'
const modelId = () => data.model || baseModel
const profile = () => models[modelId()]
const supports = (key) => !!profile()?.actions[key]
const wasRead = (key) => (Array.isArray(data.reported) ? data.reported.includes(key) : data[key] != null)
const writable = (key, v) =>
  wasRead(key) &&
  data[key] != null &&
  !!profile()?.writes[key] &&
  (v === undefined || key === 'volume' || profile().writes[key].includes(v))
const dockNames = {
  dust: tr('Очистить пылесборник'),
  wash: tr('Промыть салфетки'),
  dry: tr('Начать сушку'),
  stopWash: tr('Остановить промывку'),
  stopDry: tr('Остановить сушку'),
}
const fleet = (() => {
  const byId = (id) => document.getElementById(id)
  const panel = byId('fleetPanel'),
    list = byId('botList'),
    directory = byId('directory')
  const bots = new Map(),
    storage = 'bc5.robots'
  let active = '',
    selectedModel = '',
    lastViewer = '',
    scanning = false
  try {
    const cache = JSON.parse(localStorage.getItem(storage) || '{}')
    active = cache.active
    for (const entry of cache.robots || [])
      if (Object.hasOwn(models, entry.model) && entry.unit) bots.set(entry.unit, entry)
  } catch {}
  function persist() {
    const robots = Array.from(bots.values())
      .filter((b) => b.slot)
      .map(({ unit, slot, model, auto }) => ({ unit, slot, model, auto }))
    try {
      localStorage.setItem(storage, JSON.stringify({ robots, active }))
    } catch {}
  }
  function remember(d, method, saved) {
    if (!d.unit) return
    // A Dreamehome session ends when the selected account or robot changes.
    for (const [key, bot] of bots) if (models[bot.model]?.kind === 'dreamehome') bots.delete(key)
    const old = bots.get(d.unit)
    const slot =
      method === 'switch'
        ? old?.slot
        : saved
          ? d.slot || old?.slot || (method === 'saved' ? 'legacy' : d.unit)
          : old?.slot
    bots.set(d.unit, {
      unit: d.unit,
      model: d.model || baseModel,
      slot,
      live: true,
      auto: method === 'switch' ? !!old?.auto : saved,
    })
    active = d.unit
    persist()
  }
  function preferred(auto = true) {
    const choices = [...bots.values()].filter((b) => b.slot && (!auto || b.auto))
    return choices.find((b) => b.unit === active) || choices[0]
  }
  function setAuto(enabled) {
    const b = bots.get(data.unit)
    if (b) {
      b.auto = enabled
      persist()
    }
  }
  function offline(forget = false) {
    const b = bots.get(data.unit)
    if (!b) return
    b.auto = false
    if (forget) delete b.slot
    else {
      b.live = false
      b.online = false
      if (!b.slot) bots.delete(data.unit)
    }
    persist()
  }
  async function scan() {
    if (scanning || authBusy || !window.__TAURI__?.core) return
    scanning = true
    try {
      for (const b of Array.from(bots.values())) {
        if (demo && !b.live && b.unit === preferred()?.unit) continue
        if (b.unit === data.unit || (!b.live && (!b.auto || !b.slot))) continue
        try {
          const d = await invoke('background', { unit: b.unit, slot: b.live ? null : b.slot })
          if (demo && !b.live && b.unit === preferred()?.unit) continue
          if (b.unit === data.unit || d?.unit !== b.unit) continue
          Object.assign(b, { status: d.status, battery: d.battery, online: true, live: true })
        } catch {
          b.online = false
        }
      }
    } finally {
      scanning = false
      if (panel.open && directory.hidden) cards()
    }
  }
  function cards() {
    list.replaceChildren()
    const rows = [...bots.values()]
    if (!rows.length) rows.push({ model: modelId(), sample: true })
    for (const bot of rows) {
      const on = !demo && bot.unit === data.unit,
        p = models[bot.model]
      const b = document.createElement('button')
      b.className = 'bot' + (on ? ' active' : '')
      b.dataset.unit = bot.unit || 'example'
      b.innerHTML = icon('robot-vacuum') + '<strong></strong><small></small><span></span><em></em>'
      b.querySelector('strong').textContent = p.name
      b.querySelector('small').textContent = bot.sample
        ? tr('Пример устройства')
        : (bot.slot ? tr('Сохранён') : tr('До закрытия')) + ' · ' + bot.unit.slice(-4).toUpperCase()
      b.querySelector('span').textContent = bot.sample
        ? tr('Посмотреть все профили')
        : bot.online
          ? (states[bot.status] || tr('Подключён')) + ' · ' + bot.battery + '%'
          : bot.live
            ? tr('Нет связи')
            : tr('Нажмите для подключения')
      b.querySelector('em').textContent = bot.sample
        ? tr('Демо')
        : on
          ? tr('Выбран')
          : bot.online
            ? tr('В сети')
            : ''
      b.onclick = async () => {
        if (authBusy) return
        if (bot.sample) return catalogPage()
        if (on) {
          panel.close()
          return tabTo('overview')
        }
        byId('fleetMsg').textContent = tr('Подключаю ') + p.name + '…'
        await pair(bot.live ? 'switch' : 'saved', 0, '', false, bot.live ? bot.unit : bot.slot)
      }
      list.append(b)
    }
  }
  function owned() {
    directory.hidden = true
    byId('owned').hidden = false
    byId('ownedTab').classList.add('selected')
    byId('catalogTab').classList.remove('selected')
    byId('fleetMsg').textContent = ''
    showroom.clear(byId('preview'))
    cards()
  }
  const highlights = ['ov71gl', 'c102gl', 'b108gl', 'd109gl', 'e101gb', 's5', 'a15', 'v1']
  const order = (id) => {
    const i = highlights.indexOf(id.split('.')[2])
    return i < 0 ? 100 : i
  }
  const keys = Object.keys(models).sort(
    (a, b) => order(a) - order(b) || models[a].name.localeCompare(models[b].name),
  )
  function describe(p) {
    return [
      tr('Уборка'),
      p.actions.pause && tr('Пауза'),
      tr('На базу'),
      p.writes.fan && tr('Мощность'),
      p.writes.water && tr('Подача воды'),
      p.map && tr('Карта'),
      p.actions.rooms && tr('Комнаты'),
      p.actions.zone && tr('Зоны'),
      p.actions.drive && tr('Пульт'),
      Object.keys(dockNames).some((k) => p.actions[k]) && tr('Станция'),
      p.read.brush && tr('Ресурс'),
      p.actions.locate && tr('Поиск'),
    ].filter(Boolean)
  }
  function choose(id) {
    selectedModel = id
    const p = models[id]
    for (const b of byId('modelList').children) b.classList.toggle('selected', b.dataset.model === id)
    byId('modelCard').hidden = !p
    if (!p) return
    byId('modelName').textContent = p.name
    byId('modelId').textContent = id + ' · ' + protocolName(p)
    byId('features').replaceChildren(
      ...describe(p).map((t) => {
        const e = document.createElement('span')
        e.textContent = t
        return e
      }),
    )
    byId('tryModel').hidden = !demo
    showroom.show(byId('preview'), id)
  }
  function filter() {
    const search = byId('modelSearch').value.toLowerCase().trim()
    const shown = keys.filter((k) => (k + ' ' + models[k].name).toLowerCase().includes(search))
    const target = byId('modelList')
    target.replaceChildren(
      ...shown.map((id) => {
        const b = document.createElement('button')
        b.dataset.model = id
        b.innerHTML = '<strong></strong><small></small>'
        b.firstChild.textContent = models[id].name
        b.lastChild.textContent = id
        b.onclick = () => choose(id)
        return b
      }),
    )
    if (!shown.length) target.textContent = tr('Такого профиля пока нет.')
    choose(shown.includes(selectedModel) ? selectedModel : shown[0])
    target.scrollTop = 0
    target.querySelector('.selected')?.scrollIntoView({ block: 'nearest' })
  }
  function catalogPage() {
    byId('fleetMsg').textContent = ''
    directory.hidden = false
    byId('owned').hidden = true
    byId('ownedTab').classList.remove('selected')
    byId('catalogTab').classList.add('selected')
    byId('modelSearch').value = ''
    selectedModel = modelId()
    filter()
  }
  function open(catalog = false) {
    if (authBusy || busy || armed || awaiting || atlas.editing || engineering.reading)
      return toast(tr('Дождитесь завершения управления.'))
    panel.showModal()
    if (catalog) catalogPage()
    else owned()
  }
  function tryModel() {
    if (!demo || authBusy || !models[selectedModel]) return
    clearTimeout(restoreTimer)
    clearTimeout(demoTimer)
    version++
    selected = []
    some = false
    current = 'overview'
    demoBox = null
    stage = angle = 0
    demoOrder = [10]
    demoPos = [151, 267]
    trail = walk
    data = { ...initial(), model: selectedModel, faults: [], status: selectedModel === baseModel ? 5 : 9 }
    for (const key of Object.keys(data)) {
      if (
        !['faults', 'status', 'battery', 'model', 'rooms'].includes(key) &&
        !(key in profile().read) &&
        !(profile().kind === 'miio' && ['area', 'time'].includes(key))
      )
        delete data[key]
    }
    if (!supports('rooms')) data.rooms = []
    for (const [key, allowed] of Object.entries(profile().writes))
      if (key !== 'volume' && typeof data[key] === 'number' && !allowed.includes(data[key]))
        data[key] = allowed[0]
    atlas.reset()
    engineering.reset()
    resetView()
    mapView()
    panel.close()
    update()
    toast(tr('Демо · команды остаются на Mac'))
  }
  function paint() {
    const p = profile(),
      id = modelId(),
      original = id === baseModel
    if (!demo && data.unit && bots.has(data.unit))
      Object.assign(bots.get(data.unit), { online, battery: data.battery, status: data.status })
    if (panel.open && directory.hidden) cards()
    const many = !demo && bots.size > 1
    const shortId = data.unit?.slice(-4).toUpperCase()
    byId('brandName').textContent = many
      ? p.name.replace(/^Xiaomi (Robot Vacuum )?/, '') + ' · ' + shortId
      : 'BlankClean'
    byId('fleetBtn').title = many
      ? tr('Выбран ') + p.name + ' · ' + shortId + tr(' — Мои роботы')
      : tr('Мои роботы')
    byId('robotName').textContent = p.name
    $('.model h2').textContent = p.name
    const show = byId('showroom')
    if (id !== lastViewer) {
      lastViewer = id
      $('.product').hidden = !original
      show.hidden = original
      if (original) showroom.clear(show)
      else showroom.show(show, id)
      byId('partsBtn').innerHTML = icon('scan') + (original ? tr('Устройство') : tr('Профиль'))
      byId('partsBtn').title = original
        ? tr('Посмотреть устройство и датчики')
        : tr('Посмотреть профиль робота')
    }
    const hasMap = !!p.map
    for (const el of [byId('quickMap'), $('[data-page=map]'), byId('target')]) el.hidden = !hasMap
    $('[data-page=engineering]').hidden = p.kind === 'dreamehome'
    $('[data-page=remote]').hidden = !supports('drive')
    byId('scope').hidden = !supports('rooms') || !data.rooms?.length
    byId('zone').hidden = !supports('zone')
    byId('locate').hidden = !supports('locate')
    byId('station').hidden = !Object.keys(dockNames).some(supports)
    byId('station').disabled = busy || !online || authBusy || armed || awaiting
    const action = running() ? 'pause' : data.status === 5 && !some ? 'resume' : 'start'
    byId('go').disabled ||=
      !supports(action) ||
      (action === 'start' &&
        some &&
        (!supports('rooms') || !selected.every((id) => data.rooms?.some((r) => r.id === id))))
    if (!supports(action))
      byId('go').textContent = running() ? tr('Пауза недоступна') : tr('Продолжение недоступно')
    let visible = 0
    for (const k of ['mode', 'fan', 'water', 'times']) {
      const box = byId(k),
        hide = !writable(k)
      if (!hide) visible++
      if (k === 'times') box.parentElement.hidden = hide
      else {
        box.hidden = hide
        box.previousElementSibling.hidden = hide
      }
      for (const e of box.children) e.hidden = !writable(k, +e.dataset.value)
      if (k === 'fan' || k === 'water')
        box.style.gridTemplateColumns = 'repeat(' + (p.writes[k]?.length || 1) + ',1fr)'
    }
    byId('profileInfo').hidden = visible > 1
    $('#profileInfo p').textContent = describe(p).join(' · ')
    byId('advanced').hidden =
      !Object.keys(p.writes).some((k) => writable(k)) && !['zone', 'spot', 'skip'].some(supports)
    if (byId('stationPanel').open) station()
  }
  function station() {
    const panel = byId('stationPanel')
    if (!panel.open) panel.showModal()
    byId('dockNote').textContent =
      profile().name +
      ' · ' +
      (online ? states[data.status] || tr('Неизвестный режим') : tr('Нет связи')) +
      tr(' · Для запуска робот должен быть на базе.')
    byId('dockControls').replaceChildren(
      ...Object.entries(dockNames)
        .filter(([key]) => supports(key))
        .map(([key, title]) => {
          const b = document.createElement('button')
          b.textContent = title
          b.dataset.dock = key
          const valid = () =>
            online &&
            !busy &&
            !awaiting &&
            !authBusy &&
            (key.startsWith('stop') ? [2, 7, 9, 12, 14, 20] : [2, 9]).includes(data.status)
          b.disabled = !valid()
          b.onclick = async () => {
            const epoch = version
            if (
              !(await confirmAction(
                title + '?',
                profile().name +
                  ' · ' +
                  (demo ? tr('Только демонстрация') : tr('Команда будет отправлена на станцию.')),
              ))
            )
              return
            if (epoch !== version || !valid()) return
            panel.close()
            if (demo) {
              data.status = key.startsWith('stop') ? 9 : 14
              update()
              toast(tr('Демо · ') + title)
              return
            }
            await run(key)
          }
          return b
        }),
    )
  }
  byId('catalogTab').textContent = tr('Профили · ') + keys.length
  byId('fleetBtn').onclick = byId('myBots').onclick = () => open()
  byId('seeProfile').onclick = () => open(true)
  byId('ownedTab').onclick = owned
  byId('catalogTab').onclick = catalogPage
  byId('modelSearch').oninput = filter
  byId('tryModel').onclick = tryModel
  byId('station').onclick = station
  panel.oncancel = (e) => {
    if (authBusy) e.preventDefault()
  }
  panel.onclose = () => showroom.clear(byId('preview'))
  byId('addBot').onclick = byId('addAnother').onclick = () => {
    if (authBusy) return
    panel.close()
    byId('ip').value = ''
    openPanel(true)
  }
  setInterval(scan, 35000)
  return { open, remember, setAuto, offline, preferred, paint, scan, bots }
})()
