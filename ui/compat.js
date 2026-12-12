// Display the registry alongside successful poll fields. No action probes.
window.compatUI = (() => {
  const t = phrase,
    modal = $('#compat'),
    list = $('#capList')
  const fields = {
    status: t('Состояние', 'State'),
    battery: t('Заряд', 'Charge'),
    area: t('Площадь', 'Area'),
    time: t('Время', 'Duration'),
    faults: t('Коды ошибок', 'Fault codes'),
    charging: t('Зарядка', 'Charging'),
    voltage: t('Напряжение', 'Voltage'),
    pads: t('Установка салфеток', 'Mop pads installed'),
    positioning: t('Ориентация', 'Positioning'),
    sleep: t('Сон', 'Sleep'),
    lock: t('Блокировка', 'Lock'),
    locked: t('Состояние блокировки', 'Lock state'),
    job: t('Задание', 'Task'),
    brush: tr('Основная щётка'),
    side: tr('Боковая щётка'),
    filter: tr('Фильтр'),
    mop: tr('Салфетки'),
    mode: t('Режим уборки', 'Cleaning mode'),
    fan: tr('Мощность'),
    water: tr('Подача воды'),
    times: t('Проходы', 'Passes'),
    volume: tr('Громкость'),
    carpet: tr('Ковры'),
    boost: tr('Усиление на коврах'),
    avoid: tr('Обход препятствий'),
    first: tr('Сначала ковры'),
    deep: tr('Глубокая чистка ковров'),
    brushSwing: tr('Выдвигать боковую щётку'),
    padSwing: tr('Выдвигать салфетку'),
    route: tr('Маршрут'),
    rooms: t('Список комнат', 'Room list'),
    object: t('Ссылка на карту', 'Map reference'),
  }
  let page = 'control'
  const row = (name, value, level = '', id = '') => {
    const div = document.createElement('div')
    if (id) div.dataset.key = id
    div.className = 'capRow'
    const label = document.createElement('span'),
      status = document.createElement('b')
    label.textContent = name
    status.textContent = value
    status.className = level
    div.append(label, status)
    list.append(div)
  }
  function paint() {
    if (!modal.open) return
    const p = profile(),
      blocked = privacyUI.blocked
    $('#compatHead h3').textContent = p.name
    $('#compatHead p').textContent = modelId() + ' · ' + protocolName(p) + (data.fw ? ' · ' + data.fw : '')
    $('#compatHead b').textContent = demo
      ? tr('Демо')
      : online
        ? p.kind === 'dreamehome'
          ? 'Dreamehome'
          : 'Wi-Fi'
        : tr('Нет связи')
    for (const b of $$('[data-cap]')) {
      const on = page === b.dataset.cap
      b.classList.toggle('selected', on)
      b.setAttribute('aria-pressed', String(on))
    }
    const scroll = list.scrollTop
    list.replaceChildren()
    const no = t('Нет в профиле', 'Not in profile'),
      profileOnly = t('По профилю', 'In profile'),
      missing = t('Нет данных', 'No reading'),
      local = t('По Wi-Fi', 'Local Wi-Fi')
    const group = (title, keys) => {
      const values = Object.entries(keys)
        .filter(([k]) => supports(k))
        .map(([, label]) => label)
      row(title, values.length ? values.join(' · ') : no, values.length ? 'available' : '')
    }
    if (page === 'control') {
      group(t('Основные команды', 'Basic controls'), {
        start: t('Старт', 'Start'),
        pause: tr('Пауза'),
        resume: tr('Продолжить'),
        stop: tr('Стоп'),
        home: tr('На базу'),
      })
      group(t('Другие команды', 'Other controls'), {
        locate: t('Поиск', 'Locate'),
        drive: t('Пульт', 'Remote'),
        spot: t('Точечно', 'Spot clean'),
        skip: t('Пропуск комнаты', 'Skip room'),
      })
      group(t('Станция', 'Dock'), dockNames)
      const available = Object.keys(p.writes).filter((k) => writable(k))
      row(
        t('Настройки', 'Settings'),
        available.length
          ? available.map((k) => fields[k]).join(' · ')
          : Object.keys(p.writes).length
            ? missing
            : no,
        available.length ? 'available' : '',
      )
      const waiting = Object.keys(p.writes).filter((k) => !writable(k))
      if (waiting.length)
        row(t('Без ответа', 'No response'), waiting.map((k) => fields[k]).join(' · '), 'pending')
      $('#capNote').textContent = t(
        'Команды указаны по профилю. Их выполнение зависит от прошивки и состояния робота. Пробных запусков нет.',
        'Commands come from the model profile. Availability depends on firmware and robot state. No commands were sent to test support.',
      )
    } else if (page === 'read') {
      const keys =
        p.kind === 'miio'
          ? ['status', 'battery', 'area', 'time', 'faults']
          : Object.keys(fields).filter((k) => k in p.read)
      for (const k of keys) {
        const measured = wasRead(k)
        const value = demo
          ? profileOnly
          : !measured
            ? missing
            : online
              ? t('Получено', 'Received')
              : t('Последний опрос', 'Last poll')
        row(fields[k], value, demo ? 'listed' : !measured ? 'pending' : online ? 'available' : '', k)
        if (k + 'Hours' in p.read)
          row(
            fields[k] + t(' · часы', ' · hours'),
            demo
              ? profileOnly
              : wasRead(k + 'Hours')
                ? online
                  ? t('Получено', 'Received')
                  : t('Последний опрос', 'Last poll')
                : missing,
            demo ? 'listed' : wasRead(k + 'Hours') && online ? 'available' : '',
            k + 'Hours',
          )
      }
      $('#capNote').textContent = demo
        ? t(
            'Демо показывает поля профиля. Подключите устройство, чтобы проверить реальные ответы.',
            'Demo lists profile fields. Connect the robot to see actual responses.',
          )
        : t(
            'Ответы последнего опроса. Отсутствие значения не доказывает, что в роботе нет такого датчика.',
            'Latest poll results. A missing value does not mean the sensor is absent.',
          )
    } else if (p.kind === 'dreamehome') {
      row(t('Управление', 'Control'), 'Dreamehome · HTTPS', blocked ? 'pending' : 'available')
      row(t('Показания', 'Readings'), demo ? 'MQTT / HTTPS' : data.mqtt ? 'MQTT' : 'HTTPS')
      row(tr('Карта'), no)
      $('#capNote').textContent = t(
        'Нужны аккаунт Dreamehome и интернет. Поддержка модели экспериментальная.',
        'Requires a Dreamehome account and internet. Experimental model support.',
      )
    } else {
      row(t('Управление и показания', 'Controls and readings'), local, 'available')
      row(
        t('Уборка по комнатам', 'Room cleaning'),
        !supports('rooms') ? no : data.rooms?.length ? local : t('Нет списка комнат', 'No room list'),
        supports('rooms') && data.rooms?.length ? 'available' : '',
      )
      row(
        t('Зоны', 'Zones'),
        !supports('zone') ? no : t('Нужна актуальная карта', 'Needs a live map'),
        supports('zone') ? 'listed' : '',
      )
      row(
        t('Локальный план', 'Offline plan'),
        !p.map ? no : offline.savedPlan ? t('Сохранён', 'Saved') : t('Можно добавить', 'Can be imported'),
        p.map ? 'available' : '',
      )
      row(
        t('Свежая карта', 'Live map'),
        !p.map
          ? no
          : blocked
            ? t('Облако заблокировано', 'Cloud blocked')
            : data.cloud
              ? t('Xiaomi Home включён', 'Xiaomi Home enabled')
              : t('Нужен Xiaomi Home', 'Needs Xiaomi Home'),
        p.map ? 'listed' : '',
      )
      row(
        t('Вход по QR-коду', 'QR sign-in'),
        blocked ? t('Заблокирован', 'Blocked') : 'Xiaomi Home',
        blocked ? 'pending' : 'listed',
      )
      $('#capNote').textContent = t(
        'Для прямого управления нужен локальный токен. Поддержка карт зависит от формата карты и региона аккаунта.',
        'Direct control requires a local token. Map availability depends on the map format and account region.',
      )
    }
    list.scrollTop = scroll
  }
  function show() {
    if (!modal.open) {
      page = 'control'
      modal.showModal()
    }
    paint()
    list.scrollTop = 0
  }
  $('#featuresBtn').onclick = show
  for (const b of $$('[data-cap]'))
    b.onclick = () => {
      page = b.dataset.cap
      paint()
      list.scrollTop = 0
    }
  return { paint, show }
})()
