const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)]
const icon = (n) => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + glyphs[n] + '</svg>'
$$('i').forEach((e) => (e.outerHTML = icon(e.textContent)))
let awaiting = false,
  current = 'overview',
  demo = true,
  online = true,
  selected = [],
  some = false,
  armed = false,
  busy = false
const initial = () => ({
  status: 5,
  fan: 2,
  water: 2,
  mode: 3,
  times: 1,
  battery: 82,
  route: 2,
  avoid: 0,
  carpet: 0,
  boost: true,
  deep: false,
  first: false,
  brushSwing: true,
  padSwing: true,
  volume: 55,
  brushHours: 264,
  sideHours: 148,
  filterHours: 93,
  mopHours: 164,
  job: 1,
  time: 1092,
  area: 1640,
  brush: 88,
  side: 74,
  filter: 62,
  mop: 91,
  rooms: rooms.map(([id, name]) => ({ id, name })),
})
let data = initial()
const states = [
  tr('Неизвестный режим'),
  tr('Ожидание'),
  tr('Заряжается'),
  tr('Подзарядка'),
  tr('Уборка'),
  tr('На паузе'),
  tr('Едет на базу'),
  tr('Промывка'),
  tr('Ручное управление'),
  tr('На базе'),
  tr('Строит карту'),
  tr('Обновление'),
  tr('Работа станции'),
  tr('На подзарядке'),
  tr('Работа станции'),
  tr('Ошибка'),
  tr('Сухая и влажная'),
  tr('Влажная уборка'),
  tr('Пауза карты'),
  tr('Едет на зарядку'),
  tr('Промывка'),
  tr('Едет на базу'),
  tr('Станция помогает уборке'),
  tr('Станция завершила работу'),
  tr('Едет на базу'),
]
const levels = {
  fan: ['', tr('Тихо'), tr('Стандарт'), tr('Сильно'), tr('Турбо')],
  water: [tr('Выкл.'), tr('Низкая'), tr('Средняя'), tr('Высокая')],
}
const modes = [
  ['wind', tr('Сухая')],
  ['droplet', tr('Влажная')],
  ['layers-2', tr('Сухая + влажная')],
  ['waves', tr('По очереди')],
]
function settings() {
  $('#mode').innerHTML = modes
    .map(([g, name], i) => '<button data-value="' + (i + 1) + '">' + icon(g) + name + '</button>')
    .join('')
  $('#times').innerHTML = [1, 2, 3].map((i) => '<button data-value="' + i + '">' + i + '×</button>').join('')
  for (const k in levels)
    $('#' + k).innerHTML = levels[k]
      .map((n, i) =>
        n
          ? '<button title="' +
            n +
            '" aria-label="' +
            n +
            '" data-value="' +
            i +
            '">' +
            (k === 'fan'
              ? '<span>' +
                [0, 1, 2, 3]
                  .map(
                    (j) => '<b style="height:' + (7 + j * 3) + 'px;opacity:' + (j < i ? 1 : 0.24) + '"></b>',
                  )
                  .join('') +
                '</span>'
              : i
                ? icon('droplet').repeat(i)
                : icon('droplet-off')) +
            '</button>'
          : '',
      )
      .join('')
}
let zoom = 1,
  tilted = true,
  dx = 0,
  dy = 0,
  mapSrc = ''
function transform() {
  $('#plane').style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + zoom + ')'
  $('#scale').textContent = Math.round(zoom * 100) + '%'
  atlas.sync()
}
function mapView() {
  const plane = $('#plane')
  if (demo) {
    plane.innerHTML = plan(selected, some)
    paintRobot()
  } else if (mapSrc) {
    const img = new Image()
    img.src = mapSrc
    img.alt = offline.active ? tr('План с Mac') : tr('Карта из Xiaomi Home')
    plane.replaceChildren(img)
  } else plane.replaceChildren()
  $('#empty').hidden = !!(demo || mapSrc)
  $('.mapbar').hidden = !$('#empty').hidden
  $('#title').textContent = demo ? tr('Моя квартира') : tr('Карта уборки')
  $('#subtitle').textContent = some
    ? selected.length
      ? tr('Выбрано комнат · ') + selected.length
      : tr('Выберите комнаты')
    : demo
      ? tr('67,6 м²  ·  5 комнат  ·  Демо-карта')
      : data.rooms?.length
        ? tr('Комнат · ') + data.rooms.length
        : ''
  offline.paint()
  $$('#scope button').forEach((e) => e.classList.toggle('selected', (e.dataset.scope === 'some') === some))
  $('#roomlist').hidden = demo || !some
  $('#map').classList.toggle('picking', !demo && some)
  $('#map').classList.toggle('nomap', !demo && !mapSrc)
  $('#roomlist').replaceChildren()
  if (!demo && some)
    for (let { id, name } of data.rooms || []) {
      const e = document.createElement('button')
      e.textContent = name
      e.dataset.room = id
      e.classList.toggle('selected', selected.includes(id))
      $('#roomlist').append(e)
    }
  transform()
}
const running = () => [4, 16, 17].includes(data.status)
function update() {
  $('main').classList.toggle('diagnostic', current === 'engineering')
  document.body.dataset.screen = current
  const s = data.status,
    paused = s === 5,
    can = online && !busy && !armed && !awaiting && !authBusy
  $('#status').textContent = online ? states[s] || tr('Состояние ') + s : tr('Нет связи')
  studio.update(data, online, running(), some, selected)
  for (let k of ['mode', 'fan', 'water', 'times']) {
    $$('#' + k + ' button').forEach((e) => {
      e.classList.toggle('selected', +e.dataset.value === data[k])
      e.setAttribute('aria-pressed', String(+e.dataset.value === data[k]))
      e.disabled = !can || (k === 'water' && data.mode === 1) || (k === 'fan' && data.mode === 2)
    })
    if (levels[k]) $('#' + k + 'Text').textContent = levels[k][data[k]] || '—'
  }
  $('#go').innerHTML =
    icon(running() ? 'pause' : 'play') +
    (running() ? tr('Пауза') : paused && !some ? tr('Продолжить') : tr('Начать уборку'))
  $('#go').disabled = !can || (!running() && ((some && !selected.length) || ![1, 2, 3, 5, 9].includes(s)))
  $('#stop').disabled = !can || [1, 2, 9, 11].includes(s)
  $('#home').disabled = !can || [2, 6, 9, 11].includes(s)
  $('#locate').disabled = !can
  $('#advanced').disabled = !can
  $('main').classList.toggle('analysisPage', current === 'insights')
  $('aside').inert = current === 'map' && (atlas.showingHistory || atlas.editing)
  $('#badge').textContent = demo ? tr('Демо') : online ? 'Wi-Fi' : tr('Нет связи')
  $('#badge').classList.toggle('live', online && !demo)
  $('#connect span').textContent = demo ? tr('Подключить') : tr('Подключение')
  $$('#nav button').forEach((e) => {
    e.classList.toggle('selected', e.dataset.page === current)
    e.setAttribute('aria-pressed', String(e.dataset.page === current))
  })
  $$('.page').forEach((e) => (e.hidden = e.id !== current))
  $('#arm').textContent = armed ? tr('Выйти из режима') : tr('Включить пульт')
  $('#arm').disabled = busy || awaiting || !online || (!armed && !demo && ![1, 8].includes(s))
  $$('.pad button').forEach((e) => (e.disabled = !armed || (busy && e.dataset.dir !== 'stop')))
  $('#direction').textContent = armed
    ? tr('Пульт активен')
    : demo
      ? tr('Демонстрация')
      : s === 8
        ? tr('Пульт включён на роботе')
        : s !== 1
          ? tr('Нужен режим ожидания')
          : tr('Пульт выключен')
  fleet.paint()
  window.compatUI?.paint()
  lanUI.paint()
  window.brain?.update()
  window.macUI?.update()
}

const invoke = (name, args = {}) =>
  window.__TAURI__?.core?.invoke(name, args) ?? Promise.reject(tr('Откройте приложение BlankClean на Mac.'))
const command = (op, value = 0, rooms = []) =>
  invoke('device', { op, value, rooms, ...(data.unit ? { unit: data.unit } : {}) })
let toastTimer,
  authTimer,
  loadTimer,
  version = 0,
  authVersion = 0,
  authBusy = false,
  polling = false,
  mapBusy = false,
  driveStop = false,
  tab = 'nearby'
function toast(msg, timeout = 3500) {
  clearTimeout(toastTimer)
  $('#toast').textContent = localizedError(msg)
  $('#toast').hidden = false
  toastTimer = setTimeout(() => ($('#toast').hidden = true), timeout)
}
function response(text) {
  $('#response').textContent = localizedError(text || '')
}
function resetView() {
  dx = dy = 0
  zoom = 1
  atlas.center()
  transform()
}
function setZoom(z) {
  zoom = Math.min(3, Math.max(0.65, z))
  if (zoom <= 1) {
    dx = dy = 0
  }
  transform()
}
$('#center').onclick = resetView
$('#tilt').onclick = () => atlas.toggle()
$$('[data-zoom]').forEach(
  (b) =>
    (b.onclick = () =>
      b.dataset.zoom === 'reset' ? resetView() : setZoom(zoom + (b.dataset.zoom === 'out' ? -0.2 : 0.2))),
)
const vp = $('#viewport')
vp.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    setZoom(zoom - e.deltaY * 0.003)
  },
  { passive: false },
)
let drag = null,
  moved = false
vp.onpointerdown = (e) => {
  moved = false
  if (zoom <= 1) return
  drag = [e.clientX, e.clientY, dx, dy]
  $('#plane').style.transition = 'none'
}
vp.onpointermove = (e) => {
  if (!drag) return
  const x = e.clientX - drag[0],
    y = e.clientY - drag[1]
  if (Math.hypot(x, y) > 4 && !moved) {
    moved = true
    vp.setPointerCapture(e.pointerId)
  }
  if (!moved) return
  const maxX = (vp.clientWidth * (zoom - 0.7)) / 2,
    maxY = (vp.clientHeight * (zoom - 0.7)) / 2
  dx = Math.min(maxX, Math.max(-maxX, drag[2] + x))
  dy = Math.min(maxY, Math.max(-maxY, drag[3] + y))
  transform()
}
vp.onpointerup = vp.onpointercancel = () => {
  drag = null
  $('#plane').style.transition = ''
}
$('#map').onclick = (e) => {
  if (atlas.showingHistory || atlas.editing) return
  const b = e.target.closest('[data-room]')
  if (!b || !supports('rooms') || (moved && vp.contains(b))) return
  const id = +b.dataset.room
  some = true
  selected = selected.includes(id) ? selected.filter((v) => v !== id) : [...selected, id]
  mapView()
  update()
}
$$('[data-scope]').forEach(
  (b) =>
    (b.onclick = () => {
      if (b.dataset.scope === 'some' && !data.rooms?.length) {
        toast(tr('Робот пока не передал список комнат. Сохраните карту в Xiaomi Home.'))
        return
      }
      some = b.dataset.scope === 'some'
      if (!some) selected = []
      mapView()
      update()
    }),
)
const panel = $('#modal')
async function tabTo(name) {
  if (name === 'map' && !profile().map) return toast(tr('Для этой модели пока нет декодера карты.'))
  if (name === 'engineering' && profile().kind === 'dreamehome') return
  if (name === 'remote' && !supports('drive')) return
  if (current === 'remote' && armed && name !== 'remote') {
    await run('exit')
    if (armed) return
  }
  if (name === 'engineering' && (busy || awaiting || authBusy)) {
    toast(tr('Дождитесь завершения команды.'))
    return
  }
  if (current === 'map' && name !== 'map') atlas.leave()
  current = name
  update()
  engineering.show(name)
  atlas.sync()
}
$$('[data-page]').forEach((b) => (b.onclick = () => tabTo(b.dataset.page)))

// Simulation is separate from the transport. Only pair() switches to a real device.
let demoBox = null,
  demoPos = [151, 267],
  angle = 0,
  stage = 0,
  demoTimer,
  trail = walk,
  demoOrder = [10]
function paintRobot() {
  if (!demo) return
  $('#bot')?.setAttribute('transform', 'translate(' + demoPos.join(' ') + ') rotate(' + angle + ')')
  $('#trace')?.setAttribute('d', trail)
  atlas.moved()
}
function moveDemo() {
  const id = demoOrder[0]
  if (!id) return
  const [x, y, w, h] =
    demoBox ||
    {
      10: [93, 126, 259, 160],
      11: [444, 123, 224, 90],
      12: [115, 354, 160, 79],
      13: [352, 356, 112, 74],
      14: [546, 307, 74, 89],
    }[id]
  const row = Math.floor(stage / 13),
    col = stage % 13
  demoPos = [x + ((row % 2 ? 12 - col : col) * w) / 12, y + ((row % 7) * h) / 6]
  angle = row % 2 ? 225 : 45
  trail += (stage ? 'L' : 'M') + demoPos.join(' ')
  stage++
  paintRobot()
  if (stage === 91) {
    stage = 0
    demoOrder.shift()
    if (!demoOrder.length) simulate('home')
  }
}
function simulate(op, v = 0, list = []) {
  if (['water', 'fan', 'mode', 'times'].includes(op)) {
    data[op] = v
    return
  }
  if (op === 'locate') {
    toast(tr('Демо · Сигнал поиска'))
    return
  }
  if (op === 'home') {
    data.status = 6
    clearTimeout(demoTimer)
    demoTimer = setTimeout(() => {
      if (!demo || data.status !== 6) return
      data.status = 2
      demoPos = [94, 257]
      paintRobot()
      update()
    }, 2000)
  }
  if (op === 'start' || op === 'resume') {
    if (op === 'start') {
      demoBox = null
      data.area = data.time = stage = 0
      demoOrder = list.length ? [...list] : rooms.map((r) => r[0])
      trail = ''
    }
    data.status = [4, 4, 17, 16, 16][data.mode] || 4
  }
  if (op === 'pause') data.status = 5
  if (op === 'stop' || op === 'exit') data.status = 1
  if (op === 'enter') data.status = 8
  if (['left', 'right', 'forward'].includes(op)) {
    if (op === 'left') angle -= 25
    if (op === 'right') angle += 25
    if (op === 'forward') {
      const a = ((angle - 90) * Math.PI) / 180
      demoPos = [
        Math.min(390, Math.max(76, demoPos[0] + Math.cos(a) * 13)),
        Math.min(305, Math.max(62, demoPos[1] + Math.sin(a) * 13)),
      ]
    }
    paintRobot()
  }
}
setInterval(() => {
  if (!demo || !running()) return
  data.time++
  data.area += 2
  moveDemo()
  window.brain?.sample(data)
  update()
}, 1000)
async function poll(manual = false) {
  if (demo || authBusy || polling || busy || armed || engineering.reading) return
  const epoch = version
  polling = true
  lanUI.paint()
  try {
    const fresh = await command(manual && data.provider === 'dreamehome' ? 'refresh' : 'poll')
    if (demo || epoch !== version || busy || armed || authBusy) return
    const changed = JSON.stringify(fresh.rooms) !== JSON.stringify(data.rooms)
    data = fresh
    window.brain?.sample(fresh)
    const back = !online || fresh.relocated
    if (back) engineering.connection(true)
    online = true
    lanUI.resetRetry()
    if (back) {
      if (fresh.relocated && atlas.editing) atlas.leave()
      const message = fresh.relocated
        ? tr('Робот найден по новому адресу. Связь восстановлена.')
        : fresh.provider === 'dreamehome'
          ? phrase('Связь с Dreamehome восстановлена.', 'Dreamehome reconnected.')
          : tr('Связь восстановлена по Wi-Fi.')
      if (panel.open) response(message)
      else toast(message)
      if (fresh.cloud) refreshMap()
    }
    if (fresh.saveFailed) toast(tr('Адрес изменился. Не удалось обновить запись в Связке ключей.'))
    if (changed) {
      selected = selected.filter((id) => data.rooms.some((r) => r.id === id))
      if (!data.rooms.length) some = false
      mapView()
    }
    if (manual && !back) response(tr('Получены свежие данные.'))
    window.macUI?.faultToast()
    return true
  } catch (err) {
    if (epoch !== version || authBusy) return
    if (manual) response(err)
    else if (online)
      toast(
        data.provider === 'dreamehome'
          ? localizedError(err)
          : tr('Нет ответа. Восстанавливаю связь по Wi-Fi…'),
      )
    if (online) engineering.connection(false)
    online = false
    lanUI.retry()
  } finally {
    polling = false
    update()
  }
}
setInterval(() => {
  if (online && !engineering.reading) poll()
  else if (!demo && !online) lanUI.ensureRetry()
}, 8500)
async function run(op, val = 0, ids = []) {
  if ((current === 'engineering' || authBusy || atlas.showingHistory || atlas.editing) && op !== 'exit')
    return
  if (busy) {
    if (op === 'exit') driveStop = true
    return
  }
  if ((!online || awaiting) && op !== 'exit') return
  busy = true
  update()
  let ok = false
  try {
    if (demo) simulate(op, val, ids)
    else {
      await command(op, val, ids)
      engineering.ack(op, ids, true)
    }
    if (op === 'enter') {
      armed = true
      data.status = 8
      if (current !== 'remote') driveStop = true
    }
    if (op === 'exit') {
      armed = false
      data.status = 1
    }
    if (!demo && dockNames[op]) toast(tr('Команда станции принята'))
    if (!demo && op === 'locate') toast(tr('Команда поиска принята'))
    if (!demo && ['mode', 'water', 'fan', 'times'].includes(op)) data[op] = val
    if (!demo && ['start', 'stop', 'home', 'pause', 'resume'].includes(op)) {
      awaiting = true
      toast(tr('Команда принята. Обновляю статус…'), 1500)
    }
    ok = true
  } catch (err) {
    if (!demo) engineering.ack(op, ids, false)
    toast(err, 6000)
    if (['left', 'right', 'forward'].includes(op)) armed = false
  } finally {
    busy = false
    update()
    if (driveStop) {
      driveStop = false
      if (armed) await run('exit')
    }
    if (!demo && !armed) {
      if (awaiting) {
        await new Promise((resolve) => setTimeout(resolve, 700))
        await poll()
        awaiting = false
        update()
      } else if (!ok) poll()
      else setTimeout(poll, 640)
    }
  }
}
for (const k of ['mode', 'fan', 'water', 'times']) {
  $('#' + k).onclick = (e) => {
    const b = e.target.closest('button')
    if (b && !b.disabled) run(k, +b.dataset.value)
  }
}
$('#go').onclick = () =>
  run(running() ? 'pause' : data.status === 5 && !some ? 'resume' : 'start', 0, some ? selected : [])
for (const op of ['stop', 'home', 'locate']) $('#' + op).onclick = () => run(op)
$('#arm').onclick = () => run(armed ? 'exit' : 'enter')
function move(dir) {
  if (!armed || current !== 'remote' || panel.open) return
  if (dir === 'stop') {
    run('exit')
    return
  }
  if (busy) return
  const b = $('[data-dir="' + dir + '"]')
  b.classList.add('held')
  setTimeout(() => b.classList.remove('held'), 230)
  run(dir)
}
$$('[data-dir]').forEach((b) => (b.onclick = () => move(b.dataset.dir)))
document.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || panel.open || current !== 'remote' || !armed) return
  const dir = {
    KeyW: 'forward',
    KeyA: 'left',
    KeyD: 'right',
    KeyS: 'stop',
    Escape: 'stop',
    ArrowUp: 'forward',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowDown: 'stop',
  }[e.code]
  if (dir) {
    e.preventDefault()
    move(dir)
  }
})
window.addEventListener('blur', () => {
  if (armed || (busy && current === 'remote')) run('exit')
})

function mapMessage(msg) {
  $('#empty p').textContent = localizedError(msg)
  $('#loadMap').textContent = data.cloud ? tr('Обновить карту') : tr('Настроить подключение')
  $('#loadMap').disabled = mapBusy
}
async function refreshMap(manual = false) {
  if (window.privacyUI?.blocked || demo || !profile().map || !data.cloud || mapBusy) return
  mapBusy = true
  const epoch = version
  clearTimeout(loadTimer)
  mapMessage(tr('Загружаю карту из Xiaomi Home…'))
  let msg = ''
  try {
    const { png, scene } = await invoke('fetch_map', { unit: data.unit })
    if (demo || version !== epoch) return
    mapSrc = 'data:image/png;base64,' + png
    offline.live(scene)
    atlas.load(scene)
    window.brain?.track(scene)
    mapView()
  } catch (err) {
    if (version !== epoch) return
    msg = String(err)
    if (mapSrc) {
      if (!offline.active) $('#subtitle').textContent = tr('Последняя карта · обновление не удалось')
      if (manual || msg.includes('истёк')) toast(msg)
    }
  } finally {
    if (version === epoch) {
      mapBusy = false
      mapMessage(msg)
      loadTimer = setTimeout(() => refreshMap(), running() && mapSrc ? 18000 : 65000)
    }
  }
}
$('#loadMap').onclick = () => {
  if (data.cloud) return refreshMap(true)
  openPanel(!data.hasCloud)
  if (panel.open && !data.hasCloud) changeTab('qr')
}
function cancelQR() {
  authVersion++
  window.dreameUI?.reset()
  clearTimeout(authTimer)
  $('#qrPic').hidden = true
  $('#qrPic').replaceChildren()
  $('#devices').replaceChildren()
  $('#getQR').disabled = false
  $('#getQR').textContent = tr('Получить QR-код')
  invoke('cancel').catch(() => {})
}
function changeTab(next) {
  if (authBusy) return
  if (['qr', 'dreame'].includes(next) && window.privacyUI?.blocked) next = 'local'
  cancelQR()
  response('')
  tab = next
  for (let b of $$('[data-tab]')) b.classList.toggle('selected', b.dataset.tab === tab)
  lanUI.resetChoice()
  $('#nearby').hidden = tab !== 'nearby'
  $('#local').hidden = tab !== 'local'
  $('#qr').hidden = tab !== 'qr'
  $('#dreame').hidden = tab !== 'dreame'
  $('#saveline').hidden = tab === 'dreame'
  if (tab === 'nearby' && panel.open && !$('#pairing').hidden) lanUI.search()
}
function openPanel(add = false) {
  if (authBusy) {
    toast(tr('Проверяю подключение…'))
    return
  }
  if (busy || armed || awaiting) {
    toast(tr('Завершите управление перед подключением.'))
    return
  }
  const pairing = demo || add
  $('#modalTitle').textContent = pairing ? tr('Добавить робота') : profile().name
  $('#pairing').hidden = !pairing
  $('#paired').hidden = pairing
  $('#forget').hidden = pairing || !savedLogin
  $('#recall').hidden = add
  $('#autoLogin').checked = savedLogin && autoEnabled()
  $('#autoLogin').disabled = !savedLogin
  $('#nearbyCard').hidden = true
  panel.showModal()
  changeTab('nearby')
  lanUI.paint()
}
$('#connect').onclick = () => openPanel()
panel.oncancel = (e) => {
  if (authBusy) e.preventDefault()
}
panel.onclose = () => {
  cancelQR()
  lanUI.resetChoice()
  response('')
}
$('#close').onclick = () => {
  if (!authBusy) panel.close()
}
$$('[data-tab]').forEach((b) => (b.onclick = () => changeTab(b.dataset.tab)))
$('#region').onchange = () => changeTab('qr')
async function readQR(epoch) {
  if (epoch !== authVersion || !panel.open) return
  try {
    const info = await invoke('qr_read')
    if (epoch !== authVersion) return
    if (info?.provider === 'dreamehome') {
      if (tab === 'dreame') dreameUI.show(info.devices)
      return
    }
    if (tab === 'dreame' && info) throw tr('Сеанс подключения завершён.')
    if (info?.qr) {
      let img = new Image()
      img.src = 'data:image/png;base64,' + info.qr
      img.alt = tr('QR-код Xiaomi Home')
      $('#qrPic').replaceChildren(img)
      $('#qrPic').hidden = false
      response(tr('Ожидаю подтверждения на телефоне…'))
      $('#getQR').textContent = tr('Запросить новый код')
      $('#getQR').disabled = false
    }
    if (info?.devices) {
      $('#qrPic').hidden = true
      response(
        phrase(
          'Выберите робота. Если IP изменился, исправьте его перед подключением.',
          'Choose your robot. Update its IP first if the address has changed.',
        ),
      )
      info.devices.forEach((d, i) => {
        const label = document.createElement('label'),
          ip = document.createElement('input'),
          b = document.createElement('button')
        label.textContent = (d.name || tr('Робот')) + (d.model ? ' · ' + d.model : '')
        ip.value = d.ip
        ip.placeholder = tr('IP-адрес')
        b.textContent = d.supported === false ? tr('Нет профиля для этой модели') : tr('Подключить')
        if (d.supported === false) {
          b.disabled = true
          b.dataset.unsupported = '1'
          ip.hidden = true
        }
        b.className = 'primary'
        b.onclick = () => pair('qr', i, ip.value)
        label.append(ip)
        $('#devices').append(label, b)
      })
      return
    }
    authTimer = setTimeout(() => readQR(epoch), 650)
  } catch (err) {
    if (epoch === authVersion) {
      cancelQR()
      response(err)
    }
  }
}
$('#getQR').onclick = async () => {
  if (window.privacyUI?.blocked) return
  cancelQR()
  const epoch = authVersion
  $('#getQR').disabled = true
  response(tr('Запрашиваю QR-код у Xiaomi…'))
  try {
    await invoke('qr_begin', { region: $('#region').value })
    readQR(epoch)
  } catch (err) {
    if (epoch === authVersion) {
      response(err)
      $('#getQR').disabled = false
    }
  }
}
function pausePanel(flag) {
  authBusy = flag
  $$('#modal button,#modal input,#modal select').forEach(
    (e) => (e.disabled = flag || !!e.dataset.unsupported),
  )
  $('#autoLogin').disabled = flag || !savedLogin
  lanUI.renderSearch()
  window.privacyUI?.paint()
}
let savedLogin = false,
  restoreTimer,
  retries = 0
function autoEnabled() {
  try {
    if (!demo && fleet.bots.has(data.unit)) return fleet.bots.get(data.unit).auto
    if (fleet.bots.size) return !!fleet.preferred()
    return localStorage.getItem('bc.auto') !== 'off'
  } catch {
    return true
  }
}
function setAuto(v) {
  clearTimeout(restoreTimer)
  try {
    if (!demo) fleet.setAuto(v)
    localStorage.setItem('bc.auto', (fleet.bots.size ? !!fleet.preferred() : v) ? 'on' : 'off')
  } catch {}
}
$('#autoLogin').onchange = () => setAuto($('#autoLogin').checked)
function retryLater() {
  clearTimeout(restoreTimer)
  restoreTimer = setTimeout(restore, Math.min(60000, 4000 * 2 ** Math.min(4, retries++)))
}
function restore() {
  if (!demo || !autoEnabled() || !window.__TAURI__?.core) return
  if (
    document.querySelector('dialog[open]') ||
    busy ||
    armed ||
    running() ||
    authBusy ||
    current === 'engineering'
  )
    return retryLater()
  pair('saved', 0, '', true, fleet.preferred()?.slot)
}
async function pair(method, index = 0, ip = '', automatic = false, slot = null) {
  if (authBusy) return
  clearTimeout(restoreTimer)
  pausePanel(true)
  if (automatic) {
    update()
    $('#badge').textContent = tr('Вход…')
  }
  response(tr('Проверяю модель и читаю состояние…'))
  try {
    const result = await invoke('pair', {
      method,
      index,
      ip: ip.trim(),
      token: method === 'local' ? $('#token').value.trim() : '',
      save: method !== 'dreame' && $('#save').checked,
      slot,
    })
    await lanUI.restoreMap(result, method)
    lanUI.resetRetry()
    fleet.remember(
      result,
      method,
      method === 'saved' || (method !== 'dreame' && $('#save').checked && !result.saveFailed),
    )
    savedLogin =
      !!fleet.bots.get(result.unit)?.slot ||
      (!result.unit && (method === 'saved' || ($('#save').checked && !result.saveFailed)))
    retries = 0
    version++
    clearTimeout(demoTimer)
    data = result
    $('#nearbyCard').hidden = true
    demo = false
    mapBusy = false
    clearTimeout(loadTimer)
    selected = []
    some = false
    if (!['switch', 'dreame'].includes(method)) setAuto(savedLogin)
    window.brain?.sample(result)
    online = true
    const keepEngine = current === 'engineering' && profile().kind !== 'dreamehome'
    current = keepEngine ? 'engineering' : current === 'map' && profile().map ? 'map' : 'overview'
    engineering.reset()
    armed = false
    offline.reset()
    mapSrc = ''
    atlas.reset()
    resetView()
    panel.close()
    $('#fleetPanel').close()
    mapView()
    update()
    if (keepEngine) queueMicrotask(() => engineering.show(current))
    offline.restore()
    if (data.cloud) refreshMap()
    else lanUI.localMap()
    toast(
      result.saveFailed
        ? tr('Подключено. Сохранить вход в Связке ключей не удалось.')
        : automatic
          ? profile().name + tr(' · соединение восстановлено')
          : profile().name + tr(' · подключено'),
    )
  } catch (err) {
    if ($('#fleetPanel').open) $('#fleetMsg').textContent = localizedError(err)
    else if (!automatic) {
      if (method === 'dreame') cancelQR()
      response(err)
      const hint = method !== 'dreame' && window.privacyUI?.hint(err)
      if (hint) $('#response').textContent += ' ' + hint
      if (demo && autoEnabled() && fleet.preferred()) retryLater()
    } else if (!String(err).startsWith('Нет сохранённого')) {
      if (!retries) toast(String(err), 5500)
      if (!String(err).includes('Связке ключей') && !String(err).includes('вручную')) retryLater()
    }
  } finally {
    pausePanel(false)
    update()
    if (automatic) fleet.scan()
  }
}
$('#local').onsubmit = (e) => {
  e.preventDefault()
  if (window.privacyUI?.validate()) pair('local', 0, $('#ip').value, false, lanUI.chosen())
}
$('#recall').onclick = () => pair('saved', 0, '', false, fleet.preferred(false)?.slot)
$('#forget').onclick = async () => {
  try {
    await invoke('forget', { slot: fleet.bots.get(data.unit)?.slot || null })
    fleet.offline(true)
    $('#forget').hidden = true
    if (data.provider !== 'dreamehome') setAuto(false)
    savedLogin = false
    $('#autoLogin').checked = false
    $('#autoLogin').disabled = true
    $('#loginInfo').textContent = tr('Автовход отключён.')
    response(tr('Запись BlankClean удалена из Связки ключей.'))
  } catch (err) {
    response(err)
  }
}
$('#refresh').onclick = async () => {
  await poll(true)
  if (data.cloud) refreshMap(true)
}
$('#disconnect').onclick = () => disconnectRobot()
async function disconnectRobot(closedByPrivacy = false) {
  pausePanel(true)
  try {
    if (!closedByPrivacy) await command('disconnect')
    fleet.offline()
    lanUI.resetRetry()
    if (data.provider !== 'dreamehome') setAuto(false)
    savedLogin = false
    clearTimeout(loadTimer)
    version++
    mapBusy = false
    demo = true
    online = true
    armed = false
    selected = []
    some = false
    offline.reset()
    mapSrc = ''
    atlas.reset()
    demoBox = null
    data = initial()
    demoPos = [151, 267]
    stage = angle = 0
    trail = walk
    demoOrder = [10]
    current = 'overview'
    engineering.reset()
    panel.close()
    resetView()
    mapView()
    update()
  } catch (err) {
    response(err)
  } finally {
    pausePanel(false)
  }
}
settings()
mapView()
update()

window.addEventListener('DOMContentLoaded', () => {
  offline.init()
  lanUI.init()
  restore()
})
