// Only non-secret hints are returned by discovery. Credentials never come back from Keychain.
const lanUI = (() => {
  let hits = [],
    searchTask,
    error = '',
    lastSearch = 0,
    choice = null
  let offlineTimer,
    networkTimer,
    attempts = 0
  const searching = () => !!searchTask
  const finderOpen = () => panel.open && !$('#pairing').hidden && tab === 'nearby'
  function renderSearch() {
    if (!finderOpen()) return
    const looking = searching()
    $('#nearby').classList.toggle('scanning', looking)
    $('#rescan').disabled = looking || authBusy
    const count = hits.length
    $('#searchTitle').textContent = looking
      ? tr('Ищу устройства…')
      : error
        ? tr('Поиск недоступен')
        : count
          ? tr('Найдено в сети · ') + count
          : tr('Устройств пока не видно')
    $('#searchHint').textContent = looking
      ? tr('Проверяю домашнюю сеть')
      : error ||
        (count
          ? tr('Выберите робота для настройки')
          : tr('Проверьте Wi-Fi робота и доступ приложения к локальной сети.'))
    const list = $('#nearbyList')
    list.replaceChildren()
    if (looking) return
    for (const entry of hits) {
      const known = fleet.bots.get(entry.unit)
      const same = !demo && entry.unit === data.unit
      const model = known?.model || entry.model
      const name = models[model]?.name
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'foundBot'
      b.dataset.unit = entry.unit
      b.innerHTML =
        (name ? '<img src="vacuum.svg" alt="">' : icon('robot-vacuum')) +
        '<span><strong></strong><small></small></span><em></em>' +
        icon('chevron-right')
      b.querySelector('strong').textContent = name || tr('Устройство miIO')
      b.querySelector('small').textContent = entry.ip + ' · ' + entry.unit.slice(-4).toUpperCase()
      b.querySelector('em').textContent =
        same && online ? tr('Подключён') : known?.live || known?.slot ? tr('Подключить') : tr('Выбрать')
      b.disabled = authBusy
      b.onclick = () => {
        if (authBusy) return
        if (same && online) {
          panel.close()
          return
        }
        if (same) {
          openPanel()
          return poll(true)
        }
        if (known?.live || known?.slot)
          return pair(known.live ? 'switch' : 'saved', 0, '', false, known.live ? entry.unit : known.slot)
        changeTab('local')
        choice = entry
        $('#ip').value = entry.ip
        $('#chosenRobot').hidden = false
        $('#chosenRobot strong').textContent = name || tr('Устройство miIO')
        $('#chosenRobot small').textContent = entry.ip
        $('#tokenHelp').textContent = window.privacyUI?.blocked
          ? tr('Для локального подключения введите токен miIO владельца.')
          : tr('Вход по QR получит ключ у Xiaomi. Для подключения без облака введите токен ниже.')
        if (window.privacyUI?.blocked) $('#token').focus()
        else $('#cardQR').focus()
      }
      list.append(b)
    }
    $('#localNote').textContent = window.privacyUI?.blocked
      ? tr('Для локального подключения введите токен miIO владельца.')
      : tr('Не знаете токен? Войдите по QR-коду и выберите робота из списка Xiaomi Home.')
  }
  function search(force = false) {
    if (force) response('')
    if (searchTask) {
      renderSearch()
      return searchTask
    }
    if (!force && Date.now() - lastSearch < 8000) {
      renderSearch()
      return
    }
    error = ''
    searchTask = invoke('discover')
      .then((rows) => {
        hits = Array.isArray(rows)
          ? rows.filter((r) => typeof r.ip === 'string' && /^[a-f0-9]{8}$/.test(r.unit))
          : []
      })
      .catch((e) => {
        hits = []
        error = localizedError(e)
      })
      .finally(() => {
        lastSearch = Date.now()
        searchTask = null
        renderSearch()
        paint()
        if (demo && !fleet.bots.size && !document.querySelector('dialog[open]') && !authBusy && hits.length) {
          window.privacyUI?.suggest(hits)
        }
      })
    renderSearch()
    return searchTask
  }
  function resetChoice() {
    choice = null
    $('#chosenRobot').hidden = true
    $('#localCheck').textContent = ''
    $('#token').value = ''
    $('#tokenHelp').textContent = tr(
      'Укажите локальный адрес и токен miIO. Управление и диагностика работают без входа в Xiaomi Home.',
    )
  }
  function chosen() {
    return choice && $('#ip').value.trim() === choice.ip ? choice.unit : null
  }
  function paint() {
    if (demo) {
      $('#badge').classList.remove('retrying')
      if (!authBusy && hits.length) $('#connect span').textContent = tr('Рядом · ') + hits.length
      else if (!authBusy) $('#connect span').textContent = tr('Подключить')
      if (!authBusy && retries > 0) $('#badge').textContent = tr('Повтор…')
      return
    }
    $('#mapReport').hidden = modelId() !== baseModel
    $('#badge').classList.toggle('retrying', !online)
    if (!online) $('#badge').textContent = polling ? tr('Поиск…') : tr('Нет связи')
    const dh = data.provider === 'dreamehome'
    if (dh && online) $('#badge').textContent = 'Dreamehome'
    if (!panel.open || $('#paired').hidden) return
    $('#autoLogin').parentElement.hidden = dh
    const indicator = $('#paired .radioIcon')
    const symbol = dh ? 'cloud' : 'wifi'
    if (indicator.dataset.symbol !== symbol) {
      indicator.innerHTML = icon(symbol)
      indicator.dataset.symbol = symbol
    }
    if (dh) {
      $('#connectionState').textContent = online ? 'Dreamehome · Beta' : tr('Нет связи')
      $('#pairedInfo').textContent = data.model + ' · ' + (data.mqtt ? 'MQTT' : 'HTTPS')
      $('#paired .lanStatus').classList.toggle('scanning', polling)
      $('#refresh').disabled = authBusy || polling
      $('#loginInfo').textContent = phrase(
        'Вход действует до смены робота или выхода из приложения.',
        'Signed in until you switch robots or quit the app.',
      )
      $('#mapSwitch').hidden = true
      $('#cloudInfo').textContent = phrase(
        'Команды передаются через облако Dreame. Карты пока недоступны.',
        'Commands go through the Dreame cloud. Maps are not available yet.',
      )
      return
    }
    $('#connectionState').textContent = online
      ? tr('Подключён по Wi-Fi')
      : polling
        ? tr('Восстанавливаю связь…')
        : tr('Повторю подключение автоматически')
    $('#paired .lanStatus').classList.toggle('scanning', !online || polling)
    $('#pairedInfo').textContent = (data.ip || '') + ' · ' + (data.fw || '—')
    $('#refresh').disabled = authBusy || polling
    $('#loginInfo').textContent = savedLogin
      ? tr('При смене адреса BlankClean сам найдёт робота в домашней сети.')
      : tr('Для автовхода сохраните подключение в Связке ключей.')
    $('#mapSwitch').hidden = !!window.privacyUI?.blocked || !data.hasCloud || !profile().map
    $('#mapAccess').checked = !!data.cloud
    $('#cloudInfo').textContent = data.cloud
      ? tr('Карта загружается через Xiaomi Home. Команды идут напрямую по Wi-Fi.')
      : tr('Только локальная сеть. BlankClean не обращается к Xiaomi Cloud.')
  }
  const pref = (unit) => 'bc6.map.' + unit
  function saveMap(d) {
    try {
      localStorage.setItem(pref(d.unit), d.cloud ? 'on' : 'off')
    } catch {}
  }
  async function restoreMap(d, method) {
    if (window.privacyUI?.blocked || !d.hasCloud || !models[d.model]?.map) return
    if (method === 'qr') {
      saveMap(d)
      return
    }
    let enabled = false
    try {
      enabled = localStorage.getItem(pref(d.unit)) === 'on'
    } catch {}
    if (!enabled || d.cloud) return
    try {
      await invoke('map_access', { unit: d.unit, enabled })
      d.cloud = true
    } catch {
      d.cloud = false
    }
  }
  function localMap() {
    if (!profile().map) return
    $('#loadMap').hidden = !!window.privacyUI?.blocked
    mapMessage(
      (data.rooms?.length && supports('rooms') ? tr('Комнаты доступны по Wi-Fi. ') : '') +
        (window.privacyUI?.blocked
          ? tr('Включён режим «Только локальная сеть».')
          : tr('Откройте план с Mac или загрузите актуальную карту из Xiaomi Home.')),
    )
    $('#loadMap').textContent = data.hasCloud ? tr('Настроить Xiaomi Home') : tr('Войти в Xiaomi Home')
  }
  async function toggleMap() {
    if (authBusy || demo) return
    const enabled = $('#mapAccess').checked
    pausePanel(true)
    try {
      await invoke('map_access', { unit: data.unit, enabled })
      data.cloud = enabled
      saveMap(data)
      version++
      clearTimeout(loadTimer)
      mapBusy = false
      if (enabled) refreshMap(true)
      else {
        offline.reset()
        mapSrc = ''
        atlas.reset()
        mapView()
        localMap()
        offline.restore()
      }
      response(enabled ? tr('Загрузка карты включена.') : tr('Осталось только локальное подключение.'))
    } catch (e) {
      response(e)
    } finally {
      pausePanel(false)
      update()
    }
  }
  function resetRetry() {
    clearTimeout(offlineTimer)
    offlineTimer = null
    attempts = 0
  }
  function ensureRetry() {
    if (!offlineTimer && !polling) retry()
  }
  function retry() {
    clearTimeout(offlineTimer)
    const unit = data.unit
    const delay = [3000, 7000, 15000, 30000, 60000][Math.min(4, attempts++)]
    const check = () => {
      offlineTimer = null
      if (demo || online || unit !== data.unit) return
      if (authBusy || polling || busy || armed || engineering.reading) {
        offlineTimer = setTimeout(check, 1700)
        return
      }
      poll()
    }
    offlineTimer = setTimeout(check, delay)
  }
  function wake() {
    clearTimeout(networkTimer)
    networkTimer = setTimeout(() => {
      if (demo && !authBusy && autoEnabled() && (fleet.preferred() || retries > 0)) {
        clearTimeout(restoreTimer)
        restore()
      } else if (!demo && !armed && !busy && !authBusy) poll()
      if (finderOpen() || (demo && !fleet.bots.size && !panel.open)) search(true)
      fleet.scan()
    }, 1100)
  }
  async function inspect() {
    if (demo || modelId() !== baseModel || armed || busy || authBusy) return
    const unit = data.unit,
      out = $('#mapFields')
    $('#mapDiagnostics').showModal()
    out.textContent = tr('Читаю данные робота…')
    try {
      const answer = await invoke('plan_report', { unit })
      if (unit !== data.unit || !$('#mapDiagnostics').open) return
      out.replaceChildren()
      for (const [id, title] of [
        [1, tr('Карта')],
        [4, tr('Положение')],
        [5, tr('Управление картами')],
        [6, tr('Номер карты')],
        [9, tr('3D-информация')],
      ]) {
        const row = document.createElement('p'),
          d = answer?.[id]
        row.textContent =
          title +
          ' · 10.' +
          id +
          ' · ' +
          (d
            ? d.bytes +
              tr(' Б · ') +
              (d.keys.join(', ') ||
                { list: tr('список'), object: tr('объект'), number: tr('число'), text: tr('строка') }[d.kind])
            : tr('нет данных'))
        out.append(row)
      }
    } catch (err) {
      out.textContent = localizedError(err)
    }
  }
  function init() {
    $('#mapReport').onclick = inspect
    $('#mapAccess').onchange = toggleMap
    $('#manual').onclick = () => {
      changeTab('local')
      $('#ip').focus()
    }
    $('#rescan').onclick = () => search(true)
    $('#ip').oninput = () => {
      if (choice && choice.ip !== $('#ip').value.trim()) resetChoice()
      if ($('#token').value) window.privacyUI?.validate()
    }
    window.addEventListener('online', wake)
    if (window.__TAURI__?.core && fleet.bots.size === 0) search()
  }
  return {
    init,
    search,
    chosen,
    resetChoice,
    paint,
    renderSearch,
    restoreMap,
    localMap,
    resetRetry,
    ensureRetry,
    retry,
    wake,
  }
})()
