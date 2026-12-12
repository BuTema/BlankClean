const engineering = (() => {
  let fields = catalog.fields,
    actions = catalog.actions
  const clock = (iso) => new Date(iso).toLocaleTimeString('ru-RU', { hour12: false })
  const now = () => new Date().toISOString()
  const table = $('#eng-lines'),
    filter = $('#eng-group'),
    search = $('#eng-search'),
    box = $('#gridbox')
  const notices = {
    error: 'Код ошибки',
    empty: 'Пустой ответ',
    missing: 'Нет поля',
    invalid: 'Неверный формат',
    failed: 'Нет ответа',
    skipped: 'Пропущено',
    waiting: 'Нет замера',
  }
  let view = 'props',
    snapshot = null,
    events = [],
    acks = {},
    changes = new Set(),
    pending = false,
    lastError = '',
    timer,
    generation = 0
  const demoExtras = {
    charging: 2,
    pads: true,
    sleep: false,
    positioning: true,
    faults: [0],
    phase: 0,
    job: 1,
    resumeAfter: true,
    route: 2,
    avoid: 0,
    padSwing: true,
    brushSwing: true,
    boost: true,
    skipCarpet: false,
    showCarpet: true,
    carpet: 0,
    deep: false,
    detect: true,
    first: false,
    alarm: true,
    volume: 55,
    lock: false,
    locked: false,
    dnd: true,
    quiet: false,
    switchMap: 1,
    noUploads: false,
    brushHours: 264,
    sideHours: 148,
    filterHours: 93,
    mopHours: 164,
  }
  function fixture() {
    const example = { ...demoExtras, ...data }
    return {
      model: modelId(),
      firmware: 'DEMO',
      hardware: 'DEMO',
      rssi: null,
      durationMs: null,
      rows: fields.map(([id, , , key]) =>
        key === 'voltage'
          ? { id, state: 'empty' }
          : key === 'switchMap'
            ? { id, state: 'missing' }
            : { id, state: 'ok', value: example[key] },
      ),
    }
  }
  function textNode(tag, text, cls = '') {
    const n = document.createElement(tag)
    n.textContent = text
    n.className = cls
    return n
  }
  function log(event, message) {
    events.unshift({ at: now(), event, message })
    events.length = Math.min(120, events.length)
  }
  function valueString(v) {
    return Array.isArray(v) ? '[' + v.join(', ') + ']' : String(v)
  }
  function format(field, row) {
    if (row.state !== 'ok') return notices[row.state] || 'Нет данных'
    const [, , , key, unit] = field,
      v = row.value
    if (key === 'charging' && v === 5) return 'Едет на зарядку'
    if (key === 'charging' && v === 4) return 'Заряжен'
    if (key === 'status') return states[v] || 'Код ' + v
    if (unit === 'bool') return v === 1 || v === true ? 'Да' : v === 0 || v === false ? 'Нет' : 'Код ' + v
    if (unit === 'area') return (v / 100).toLocaleString('ru-RU') + ' м²'
    if (unit === 'time') return Math.floor(v / 60) + ' мин ' + (v % 60) + ' с'
    if (unit === 'codes') {
      const active = v.filter((n) => n !== 0 && (modelId() !== baseModel || n !== 100027))
      return active.length ? 'События · ' + active.length : v.includes(100027) ? 'Код станции¹' : 'Нет ошибок'
    }
    if (typeof unit === 'object') return unit[v] || 'Код ' + v
    return valueString(v) + (unit ? ' ' + unit : '')
  }
  function mode(next) {
    view = next
    search.value = ''
    box.dataset.view = view
    box.scrollTop = 0
    const choices =
      view === 'props'
        ? ['Все параметры', ...new Set(fields.map((f) => f[2])), 'Без данных', 'Изменились']
        : view === 'actions'
          ? ['Все команды', 'В приложении', 'По спецификации', 'Ответ получен']
          : ['Все события', 'Опрос', 'Изменение', 'Команда', 'Связь']
    filter.replaceChildren(...choices.map((c) => textNode('option', c)))
    search.placeholder = view === 'events' ? 'Поиск по событиям' : 'Поиск по названию или адресу'
    render()
  }
  function paintRows() {
    const active = filter.selectedIndex > 0 ? filter.value : ''
    const q = search.value.toLowerCase().trim()
    const headers =
      view === 'props'
        ? [
            profile().kind === 'miio' ? 'Поле' : 'SIID.PIID',
            'Параметр',
            'Значение',
            modelId() === baseModel ? 'Ответ' : 'В приложении',
          ]
        : view === 'actions'
          ? [profile().kind === 'miio' ? 'Метод' : 'SIID.AIID', 'Команда', 'Источник', 'В этом сеансе']
          : ['Время', 'Событие', 'Описание']
    const head = document.createElement('tr')
    head.append(...headers.map((h) => textNode('th', h)))
    $('#eng-columns').replaceChildren(head)
    const fragment = document.createDocumentFragment()
    function line(parts, classes = [], changed = false, extra = '') {
      if (q && !parts.concat(extra).join(' ').toLowerCase().includes(q)) return
      const tr = document.createElement('tr')
      if (changed) tr.classList.add('diff')
      parts.forEach((v, i) => tr.append(textNode('td', v, classes[i] || '')))
      fragment.append(tr)
    }
    if (view === 'props')
      for (const field of fields) {
        const [id, name, group, key] = field
        const r = snapshot?.rows.find((r) => r.id === id) || { id, state: 'waiting' }
        const ok = r.state === 'ok',
          changed = changes.has(id)
        if (
          active &&
          active !== group &&
          !(active === 'Без данных' && !ok) &&
          !(active === 'Изменились' && changed)
        )
          continue
        const warn =
          key === 'faults' &&
          Array.isArray(r.value) &&
          r.value.some((v) => v !== 0 && (modelId() !== baseModel || v !== 100027))
        line(
          [id, name, format(field, r), ok ? valueString(r.value) : (r.code ?? '—')],
          ['', '', '' + (warn || !ok ? 'alert' : 'response'), 'raw'],
          changed,
          key + ' ' + group,
        )
      }
    if (view === 'actions')
      for (const [id, name, key, tab] of actions) {
        const ack = key && acks[key]
        if (
          (active === 'В приложении' && !key) ||
          (active === 'По спецификации' && key) ||
          (active === 'Ответ получен' && !ack?.ok)
        )
          continue
        const status = !key
          ? 'Не проверялась'
          : ack
            ? ack.ok
              ? 'Принята'
              : 'Не подтверждена'
            : 'Не отправлялась'
        line(
          [id, name, tab || 'Спецификация', status],
          ['', '', '', ack ? (ack.ok ? 'response' : 'alert') : 'raw'],
        )
      }
    if (view === 'events')
      for (const item of events) {
        if (active && active !== item.event) continue
        line([clock(item.at), item.event, item.message], ['', 'response', ''])
      }
    table.replaceChildren(fragment)
    $('#notfound').hidden = !!table.childElementCount
    $('#notfound').textContent =
      q || active ? 'Нет совпадений. Измените поиск или фильтр.' : 'В этом сеансе ещё нет записей.'
  }
  function render() {
    const live = snapshot,
      good = live?.rows.filter((v) => v.state === 'ok').length || 0,
      total = fields.length
    const stamp = live ? 'Замер в ' + clock(live.at) : 'Нет замеров'
    const outdated = !demo && (!online || lastError)
    $('#measurement').classList.toggle('warning', !!outdated)
    $('#measurement').textContent = pending
      ? 'Запрашиваю параметры по Wi-Fi…'
      : outdated
        ? stamp + ' · ' + (lastError || 'Нет связи. Показаны прошлые данные.')
        : demo
          ? 'Демо · Пример ответов, без подключения'
          : stamp + ' · Только локальный опрос'
    $('#read').disabled = pending
    $('#read span').textContent = pending ? 'Опрос…' : 'Обновить'
    $('#read').classList.toggle('waiting', pending)
    $('#report').disabled = !live || pending
    $('#source').textContent = demo ? 'Демонстрация' : online ? 'По Wi-Fi' : 'Связь потеряна'
    $('#source').classList.toggle('sim', demo || !online)
    const meta = [
      ['Модель', live?.model || modelId()],
      ['Прошивка', live?.firmware || (demo ? 'DEMO' : data.fw) || '—'],
      ['Аппаратная версия', live?.hardware || '—'],
      ['Wi-Fi · RSSI', live?.rssi != null ? live.rssi + ' дБм' : '—'],
    ]
    $('#specs').replaceChildren(
      ...meta.map(([label, v]) => {
        const row = document.createElement('div')
        row.append(textNode('dt', label), textNode('dd', v))
        return row
      }),
    )
    $('#received').textContent = live ? good + ' / ' + total : '—'
    $('#valid').textContent = live ? good : '—'
    $('#missing').textContent = live ? total - good : '—'
    $('#delay').textContent = live?.durationMs != null ? live.durationMs + ' мс' : '—'
    $('#bars').replaceChildren(
      ...fields.map(([id, name]) => {
        const row = live?.rows.find((r) => r.id === id)
        const b = textNode('b', '', row ? (row.state === 'ok' ? 'good' : 'bad') : '')
        b.title = id + ' · ' + name
        return b
      }),
    )
    const counts = { props: total, actions: actions.length, events: events.length }
    $$('.tabs button[data-view]').forEach((b) => {
      b.classList.toggle('selected', view === b.dataset.view)
      b.querySelector('span').textContent = counts[b.dataset.view]
    })
    let info = ''
    if (view === 'actions')
      info =
        'Список справочный. «Принята» означает ответ робота на вашу команду в этом сеансе. Опрос не выполняет команды.'
    if (view === 'events')
      info =
        'Последние 120 событий этого сеанса. Подсветка в параметрах показывает изменения между двумя замерами.'
    if (
      modelId() === baseModel &&
      view === 'props' &&
      live?.rows.find((r) => r.id === '2.66')?.value?.includes(100027)
    )
      info = '¹ Служебный код 100027 относится к баку станции. У штатной базы S40 Pro такого бака нет.'
    $('#eng-notice').hidden = !info
    $('#eng-notice').textContent = info
    paintRows()
  }
  function capture(result) {
    const next = { ...result, at: now() }
    changes.clear()
    const obtained = next.rows.filter((r) => r.state === 'ok').length
    log('Опрос', (demo ? 'Демо · ' : '') + 'Получено ' + obtained + ' из ' + fields.length + ' параметров')
    if (snapshot)
      for (const field of fields) {
        const [id, name] = field
        const a = snapshot.rows.find((x) => x.id === id),
          b = next.rows.find((x) => x.id === id)
        if (a && b && JSON.stringify(a) !== JSON.stringify(b)) {
          changes.add(id)
          const show = (r) => (r.state === 'ok' ? valueString(r.value) : (r.code ?? notices[r.state]))
          log('Изменение', name + ' · ' + show(a) + ' → ' + show(b))
        }
      }
    window.brain?.diagnose(next)
    snapshot = next
    lastError = ''
  }
  function reschedule() {
    clearTimeout(timer)
    if (current === 'engineering' && $('#autoScan').checked)
      timer = setTimeout(() => {
        if (document.hidden || panel.open || $('#reportView').open) reschedule()
        else read()
      }, 15000)
  }
  async function read() {
    if (pending || authBusy || current !== 'engineering' || armed || busy || awaiting) return
    const runId = generation
    pending = true
    clearTimeout(timer)
    render()
    try {
      const next = demo ? fixture() : await invoke('diagnose', { unit: data.unit })
      if (runId !== generation) return
      capture(next)
      if (!demo) {
        online = true
        const status = next.rows.find((r) => r.id === fields.find((f) => f[3] === 'status')?.[0])
        if (status?.state === 'ok') data.status = status.value
        update()
      }
    } catch (err) {
      if (runId !== generation) return
      lastError = 'Не удалось обновить. ' + String(err)
      log('Связь', 'Нет свежих данных. Повторите опрос.')
    } finally {
      if (runId === generation) {
        pending = false
        render()
        reschedule()
      }
    }
  }
  function show(name) {
    clearTimeout(timer)
    if (name === 'engineering') read()
  }
  function reset() {
    fields = catalog.fields
    actions = catalog.actions
    if (modelId() !== baseModel) {
      const p = profile()
      fields = catalog.fields
        .filter((f) =>
          p.kind === 'miio' ? ['status', 'battery', 'time', 'area', 'faults'].includes(f[3]) : f[3] in p.read,
        )
        .map((f) => [p.read[f[3]]?.join('.') || f[3], ...f.slice(1)])
      actions = Object.entries(p.actions).map(([key, id]) => {
        const item = catalog.actions.find((a) => a[2] === key)
        return [
          Array.isArray(id) ? id.join('.') : id,
          item?.[1] || dockNames[key] || key,
          key,
          item?.[3] || 'Станция',
        ]
      })
    }
    ++generation
    pending = false
    snapshot = null
    acks = {}
    events = []
    lastError = ''
    changes.clear()
    clearTimeout(timer)
    $('#autoScan').checked = false
    $('#reportText').value = ''
    mode('props')
  }
  function ack(op, ids, ok) {
    const key =
      op === 'start' && ids.length ? 'rooms' : ['left', 'right', 'forward'].includes(op) ? 'drive' : op
    const a = actions.find((a) => a[2] === key)
    if (a) acks[key] = { at: now(), ok }
    const name =
      a?.[1] || { fan: 'Мощность', water: 'Подача воды', times: 'Проходы', mode: 'Режим уборки' }[key]
    if (name) log('Команда', name + ' · ' + (ok ? 'принята' : 'нет подтверждения'))
  }
  function connection(back) {
    log('Связь', back ? 'Связь восстановлена' : 'Робот недоступен')
    if (current === 'engineering') render()
  }
  $('.tabs').onclick = (e) => {
    const b = e.target.closest('button')
    if (b) mode(b.dataset.view)
  }
  filter.onchange = search.oninput = () => {
    box.scrollTop = 0
    paintRows()
  }
  $('#read').onclick = read
  $('#autoScan').onchange = reschedule
  $('#report').onclick = () => {
    if (!snapshot) return
    const report = {
      application: 'BlankClean 1.0.0',
      source: demo ? 'simulation' : 'device',
      lastReadFailed: !!lastError || !online,
      ...snapshot,
      rows: snapshot.rows.map((r) => ({ ...r, parameter: fields.find((f) => f[0] === r.id)?.[1] })),
      commands: acks,
      events,
    }
    $('#reportText').value = JSON.stringify(report, null, 2)
    $('#copied').textContent = ''
    $('#reportView').showModal()
  }
  $('#exitReport').onclick = () => $('#reportView').close()
  $('#reportView').onclose = () => {
    $('#reportText').value = ''
  }
  $('#copyReport').onclick = async () => {
    const text = $('#reportText')
    text.focus()
    text.select()
    try {
      if (!document.execCommand('copy')) await navigator.clipboard.writeText(text.value)
      $('#copied').textContent = 'Отчёт скопирован'
    } catch {
      $('#copied').textContent = 'Текст выделен. Нажмите ⌘C, чтобы скопировать.'
    }
  }
  mode('props')
  return {
    show,
    reset,
    ack,
    connection,
    get reading() {
      return pending
    },
  }
})()
