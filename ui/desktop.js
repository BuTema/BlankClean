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
    last = '',
    intent = 0
  const message = (s) => ($('#macMsg').textContent = s)
  const reminder = $('#binEvery')
  const options = $('#alertOptions')
  const activeNotices = () => !demo && online && read('alerts') && !!data.unit
  const sendIssue = (s) => {
    if (activeNotices()) send('notice', profile().name + ' · ' + s)
  }
  let lastIssue = '',
    lastToast = '',
    cleaning = false
  const codeList = () =>
    Array.isArray(data.faults) ? data.faults.filter(Number.isInteger).filter(Boolean).join(', ') : ''
  function faultToast() {
    const code = data.status === 15 ? codeList() || '?' : ''
    if (code && code !== lastToast) toast(tr('Проверьте пылесос · ') + code, 5000)
    lastToast = code
  }
  function trouble(message) {
    if ($('#stuckAlerts').checked)
      sendIssue(
        message ||
          phrase(
            'Возможно, робот застрял. Положение на карте не меняется.',
            'The robot may be stuck. Its map position has not changed.',
          ),
      )
  }
  function notify(detail) {
    if (!activeNotices()) {
      cleaning = false
      lastIssue = ''
      return
    }
    const issue = codeList() || (data.status === 15 ? '—' : '')
    if (issue && issue !== lastIssue) sendIssue(tr('Проверьте пылесос · ') + issue)
    lastIssue = issue
    if ([4, 16, 17].includes(data.status) && data.job !== 10) cleaning = true
    if (cleaning && [1, 2, 9].includes(data.status)) {
      cleaning = false
      send('notice', tr('Уборка завершена или остановлена. ') + detail)
      const n = Number(reminder.value),
        key = 'bc.bin.' + data.unit
      if (n) {
        const next = (Number(localStorage.getItem(key)) || 0) + 1
        localStorage.setItem(key, String(next % n))
        if (next >= n)
          sendIssue(
            phrase(
              'Напоминание по числу уборок. Проверьте и при необходимости опустошите пылесборник.',
              'Run-count reminder. Check the dustbin and empty it if needed.',
            ),
          )
      }
    }
    const parts = []
    for (const [key, name] of [
      ['filter', 'Фильтр'],
      ['brush', 'Основная щётка'],
      ['side', 'Боковая щётка'],
      ['mop', 'Салфетки'],
    ]) {
      const percent = data[key],
        id = 'bc.service.' + data.unit + '.' + key
      if (!Number.isFinite(percent) || percent < 0 || percent > 100) continue
      if (percent > 10) {
        if (localStorage.getItem(id)) localStorage.removeItem(id)
      } else if ($('#supplyAlerts').checked && !localStorage.getItem(id)) {
        parts.push(tr(name) + ' ' + percent + '%')
        localStorage.setItem(id, 'seen')
      }
    }
    if (parts.length) sendIssue(phrase('Остаток ресурса · ', 'Remaining life · ') + parts.join(', '))
  }
  for (const id of ['supplyAlerts', 'stuckAlerts']) {
    const control = $('#' + id)
    control.checked = localStorage.getItem(pref(id)) !== 'off'
    control.onchange = () => localStorage.setItem(pref(id), control.checked ? 'on' : 'off')
  }
  options.hidden = !read('alerts')
  reminder.value = localStorage.getItem(pref('binEvery')) || '0'
  reminder.onchange = () => {
    localStorage.setItem(pref('binEvery'), reminder.value)
    for (const k of Object.keys(localStorage)) if (k.startsWith('bc.bin.')) localStorage.removeItem(k)
  }
  function update() {
    if (lastRobot !== data.unit) {
      lastRobot = data.unit
      lastIssue = lastToast = last = ''
      cleaning = false
      intent++
      $('#away').checked = read('away') && !demo && data.provider !== 'dreamehome'
      send('away', $('#away').checked ? 'on' : 'off')
    }
    $('#away').disabled = demo || data.provider === 'dreamehome'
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

      last = hash
    }
    notify(detail)
  }
  function show() {
    if (dialog.open || document.querySelector('dialog[open]') || armed || busy || authBusy) return
    message('')
    dialog.showModal()
    privacyUI.tab(false)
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
      if (k === 'alerts') {
        options.hidden = !n.checked
        if (!n.checked) {
          lastIssue = ''
          cleaning = false
        }
      }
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
      options.hidden = true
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
      if (
        data.provider === 'dreamehome' ||
        !read('away') ||
        demo ||
        blocked() ||
        ![2, 9].includes(data.status)
      )
        return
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
  return { update, trouble, faultToast }
})()
