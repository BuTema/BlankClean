window.macUI = (() => {
  const native = window.__TAURI__?.event
  const send = (kind, text = '', other = {}) => {
    if (!platform.isMac && kind !== 'notice') return
    if (!native) {
      if (kind === 'widget' || kind === 'voice') $('#macMsg').textContent = tr('Откройте приложение macOS.')
      return
    }
    invoke('desktop', { message: { kind, text, language: bcLanguage, ...other } }).catch(() =>
      toast(tr('Не удалось выполнить системное действие.')),
    )
  }
  const dialog = $('#macPanel'),
    pref = (k) => 'bc.' + k + (k === 'away' ? '.' + (data.unit || 'demo') : ''),
    read = (k) => localStorage.getItem(pref(k)) === 'on'
  let lastRobot,
    previous = null,
    last = '',
    intent = 0
  const message = (s) => ($('#macMsg').textContent = s)
  function update() {
    if (lastRobot !== data.unit) {
      lastRobot = data.unit
      previous = null
      intent++
      $('#away').checked = read('away') && !demo
      send('away', $('#away').checked ? 'on' : 'off')
    }
    $('#away').disabled = demo
    const status =
      (demo
        ? tr('Демо · ')
        : profile().name + (fleet.bots.size > 1 ? ' · ' + data.unit.slice(-4) : '') + ' · ') +
      (online ? states[data.status] || tr('Робот') : tr('Нет связи'))
    const detail =
      (data.battery ?? '—') +
      '%  ·  ' +
      (data.area == null ? '—' : (data.area / 100).toLocaleString(bcLocale)) +
      tr(' м²  ·  ') +
      Math.floor((data.time || 0) / 60) +
      tr(' мин')
    const hash = status + detail
    if (hash !== last) {
      send('state', status, {
        charge: (data.battery ?? '—') + '%',
        detail,
        short: demo
          ? tr('Демо')
          : (states[data.status] || tr('Робот')) + (fleet.bots.size > 1 ? ' · ' + data.unit.slice(-4) : ''),
        playing: running(),
        live: online && !demo,
      })
      if (!demo && online && read('alerts') && previous != null && previous !== data.status) {
        if (data.status === 15) send('notice', tr('Проверьте пылесос · ') + (data.faults || []).join(', '))
        if ([4, 16, 17, 6, 21].includes(previous) && [1, 2, 9].includes(data.status))
          send('notice', tr('Уборка завершена или остановлена. ') + detail)
      }
      last = hash
    }
    previous = demo || !online ? null : data.status
  }
  function show() {
    if (dialog.open || document.querySelector('dialog[open]') || armed || busy || authBusy) return
    message('')
    dialog.showModal()
  }
  $('#mac').onclick = show
  $('#widget').onclick = () => send('widget')
  const speak = () => {
    if (!dialog.open) return
    message(tr('Готовлю микрофон…'))
    send('voice')
  }
  $('#voice').onclick = speak
  dialog.onclose = () => send('endVoice')
  for (const [id, k] of [
    ['recordMaps', 'record'],
    ['alerts', 'alerts'],
    ['away', 'away'],
  ]) {
    const n = $('#' + id)
    n.checked = read(k)
    n.onchange = async () => {
      if (
        n.checked &&
        id === 'away' &&
        !(await confirmAction(
          tr('Разрешить уборку по сигналу AWAY?'),
          tr(
            'Свежая запись в Shortcuts/BlankClean.txt сможет запустить уборку всей квартиры без дальнейшего подтверждения, если робот на базе.',
          ),
        ))
      ) {
        n.checked = false
        return
      }
      const value = n.checked ? 'on' : 'off'
      localStorage.setItem(pref(k), value)
      if (k !== 'record') send(k, value)
      message(n.checked ? tr('Включено') : tr('Выключено'))
    }
    if (n.checked && k !== 'record') send(k, 'on')
  }
  function blocked() {
    return (
      busy ||
      authBusy ||
      awaiting ||
      armed ||
      !online ||
      engineering.reading ||
      current === 'engineering' ||
      atlas.showingHistory ||
      atlas.editing ||
      !!document.querySelector('dialog[open]')
    )
  }
  async function action(payload) {
    if (payload === 'network') return lanUI.wake()
    if (payload === 'denied') {
      $('#alerts').checked = false
      localStorage.setItem('bc.alerts', 'off')
      message(tr('Проверьте разрешение на уведомления в macOS.'))
      return
    }
    if (payload === 'speechError')
      return message(tr('Проверьте разрешения речи и микрофона и локальную диктовку на русском в macOS.'))
    if (payload === 'listening') return message(tr('Слушаю до 5 секунд…'))
    if (payload === 'open') return
    if (payload === 'voice') {
      show()
      return speak()
    }
    if (payload === 'away') {
      if (!read('away') || demo || blocked() || ![2, 9].includes(data.status)) return
      const seq = ++intent,
        epoch = version
      if (!(await poll())) return
      if (
        demo ||
        seq !== intent ||
        epoch !== version ||
        blocked() ||
        ![2, 9].includes(data.status) ||
        !read('away') ||
        data.faults?.length ||
        !Number.isFinite(data.battery) ||
        data.battery < 30
      )
        return
      some = false
      selected = []
      mapView()
      run('start')
      return
    }
    if (payload.startsWith('heard:')) {
      if (!dialog.open) return
      const words = payload
        .slice(6)
        .toLowerCase()
        .replace(/[.,!?]/g, '')
        .trim()
      const op = {
        'start cleaning': 'start',
        start: 'start',
        pause: 'pause',
        dock: 'home',
        'return to dock': 'home',
        map: 'map',
        resume: 'resume',
        'начать уборку': 'start',
        начать: 'start',
        пауза: 'pause',
        'на базу': 'home',
        карта: 'map',
        продолжить: 'resume',
      }[words]
      if (!op) return message(tr('Команда не распознана. Попробуйте ещё раз.'))
      dialog.close()
      payload = op
    }
    if (payload === 'map' && !document.querySelector('dialog[open]')) return tabTo('map')
    if (blocked()) return toast(tr('Закройте активное окно или режим управления и проверьте связь.'))
    const op = payload === 'toggle' ? (running() ? 'pause' : data.status === 5 ? 'resume' : 'start') : payload
    const label = {
      start: tr('Начать уборку'),
      home: tr('На базу'),
      resume: tr('Продолжить'),
      pause: tr('Пауза'),
    }[op]
    if (
      !label ||
      !supports(op) ||
      (op === 'pause' && !running()) ||
      (op === 'resume' && data.status !== 5) ||
      (op === 'home' && $('#home').disabled) ||
      (op === 'start' && ![1, 2, 9].includes(data.status))
    )
      return toast(tr('Команда недоступна в этом состоянии.'))
    const v = version,
      st = data.status
    if (
      (await confirmAction(
        label + '?',
        (demo ? tr('Демонстрация · ') : profile().name + ' · ') +
          (op === 'start' ? (some ? tr('Выбрано комнат · ') + selected.length : tr('Вся квартира')) : label),
      )) &&
      v === version &&
      st === data.status &&
      !blocked()
    ) {
      if (op === 'start' && some && !selected.length) return toast(tr('Выберите комнаты.'))
      run(op, 0, op === 'start' && some ? selected : [])
    }
  }
  if (!platform.isMac) {
    let lastTick = Date.now()
    setInterval(() => {
      const now = Date.now()
      if (now - lastTick > 16000) lanUI.wake()
      lastTick = now
    }, 5000)
  }
  if (native)
    native
      .listen('desktop-action', (e) => action(e.payload))
      .catch(() => toast(tr('Проверьте доступ к меню Mac.')))
  update()
  return { update }
})()
