// Device-scoped, on-Mac estimates. Never mix the demonstration with measured history.
window.brain = (() => {
  const now = () => Date.now(),
    day = 86400000,
    num = (n, unit = '', digits = 1) =>
      Number.isFinite(n) ? Number(n.toFixed(digits)).toLocaleString(bcLocale) + unit : '—'
  const date = (t) => new Date(t).toLocaleDateString(bcLocale, { day: 'numeric', month: 'short' })
  const median = (values) => {
    const a = values.filter(Number.isFinite).sort((a, b) => a - b)
    return a.length ? (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2 : null
  }
  const line = (parent, tag, text, cl) => {
    const n = document.createElement(tag)
    n.textContent = text
    if (cl) n.className = cl
    parent.append(n)
    return n
  }
  let anchor = null,
    progress = null
  let unit = '',
    ledger = [],
    samples = [],
    active = null,
    lens = 'activity',
    prev = null,
    drawKey = '',
    lastRead = 0,
    latestGeo,
    diag = []
  const key = () => 'bc4.runs.' + unit
  const demoRows = () =>
    Array.from({ length: 12 }, (_, i) => ({
      id: now() - day * (i + 1),
      area: [2702, 2681, 2750, 1942, 2722, 2654][i % 6],
      time: [2340, 2040, 2460, 1800, 2150, 2400][i % 6],
      used: [21, 15, 22, 17, 14, 24][i % 6],
      mode: [3, 1, 3, 2, 1, 3][i % 6],
      job: 1,
      visited: supports('rooms') ? [[12], [10, 12], [12, 13], [11], [10, 13], [12, 14]][i % 6] : [],
      whole: true,
      route: i === 0,
    }))
  function save() {
    if (demo) return
    try {
      localStorage.setItem(
        key(),
        JSON.stringify({ ledger, active }, (k, v) => (k === 'stopPoints' ? undefined : v)),
      )
    } catch {
      toast(tr('Не удалось сохранить историю на Mac.'))
    }
  }
  function storeMap(id, op, value) {
    return new Promise((ok, no) => {
      const open = indexedDB.open('BlankCleanRoutes', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('routes')
      open.onerror = () => no(open.error)
      open.onsuccess = () => {
        const db = open.result,
          t = db.transaction('routes', op === 'get' ? 'readonly' : 'readwrite'),
          s = t.objectStore('routes')
        const req = op === 'put' ? s.put(value, id) : op === 'delete' ? s.delete(id) : s.get(id)
        t.oncomplete = () => {
          db.close()
          ok(req.result)
        }
        t.onabort = () => {
          db.close()
          no(t.error)
        }
      }
    })
  }
  function reset() {
    const next = demo ? 'sample' + modelId() : 'unit' + (data.unit || 'default')
    if (next === unit) return
    unit = next
    anchor = progress = null
    active = prev = latestGeo = null
    lastRead = 0
    ledger = []
    samples = []
    diag = []
    drawKey = ''
    if (demo) {
      ledger = demoRows()
      samples = Array.from({ length: 26 }, (_, j) => ({
        at: now() - (25 - j) * 41000,
        battery: 100 - Math.round((18 * j) / 25),
        area: Math.round(1640 * (j / 25) ** 1.11),
        time: Math.round((1092 * j) / 25),
        fan: j < 8 ? 1 : 2,
        water: 2,
        status: j === 25 ? 5 : 16,
      }))
      diag = [120, 130, 115, 157, 129, 130, 150, 119, 135, 138, 122, 126].map((delay, i) => ({
        delay,
        ok: i === 6 ? 40 : 42,
        at: now() - 15000 * (11 - i),
      }))
    } else {
      try {
        const item = JSON.parse(localStorage.getItem(key()) || '{}')
        ledger = item.ledger || []
        active = item.active || null
      } catch {}
    }
  }
  function closeRun(complete) {
    if (!active) return
    active.whole = complete && active.fromStart && !active.interrupted && active.time > 60 && active.area > 15
    const scene = latestGeo
    latestGeo = null
    if (active.area > 0 || active.time > 0) {
      const row = { ...active }
      delete row.stopPoints
      ledger.unshift(row)
      if (scene?.path?.length > 1 && localStorage.getItem('bc.record') === 'on') {
        const scope = unit
        const id = scope + '.' + row.id
        storeMap(id, 'put', { ...scene, stopPoints: active.stopPoints || [] })
          .then(() => {
            if (scope === unit && ledger.includes(row)) {
              row.route = true
              save()
              drawKey = ''
              update()
            } else if (scope === unit) storeMap(id, 'delete').catch(() => {})
          })
          .catch(() => toast(tr('Для маршрута не хватило места. Сводка сохранена.')))
      }
      for (const old of ledger.slice(20))
        if (old.route) {
          storeMap(unit + '.' + old.id, 'delete').catch(() => {})
          old.route = false
        }
      ledger = ledger.slice(0, 250)
    }
    active = null
    save()
  }
  function sample(d) {
    reset()
    const t = now()
    const { status, battery, area, time, mode, fan, water, job } = d
    const point = { at: t, status, battery, area, time, fan, water }
    const moving = [4, 16, 17].includes(status)
    if (!moving || !d.cloud || !active) anchor = null
    if (active && (t - active.last > 4 * 3600000 || (moving && time + 15 < active.time))) closeRun(false)
    if (moving && !active && Number.isFinite(time) && Number.isFinite(area)) {
      active = {
        id: t,
        last: t,
        fromStart: time <= 45,
        mode,
        job: job || 0,
        fan,
        area: 0,
        time: 0,
        used: 0,
        roomKey: some ? selected.join(',') : '',
        stops: 0,
      }
      latestGeo = null
      if (!demo && d.cloud)
        setTimeout(() => {
          if (!demo && running()) refreshMap()
        }, 400)
    }
    // With no map available, use two independent clocks. Ignore pauses, stale
    // telemetry, missing areas and any gap longer than a few device polls.
    if (
      !active ||
      d.cloud ||
      !moving ||
      job === 10 ||
      !Number.isFinite(time) ||
      !Number.isFinite(area) ||
      area < 0
    ) {
      progress = null
    } else {
      if (
        !progress ||
        progress.run !== active.id ||
        progress.area !== area ||
        t - progress.at > 45000 ||
        time < progress.time
      ) {
        progress = { run: active.id, area, start: t, time, fired: false }
      } else if (!progress.fired && t - progress.start >= 180000 && time - progress.time >= 180) {
        progress.fired = true
        const msg = phrase(
          'Три минуты без прироста площади. Проверьте, не застрял ли робот.',
          'No area progress for three minutes. Check whether the robot is stuck.',
        )
        window.macUI?.trouble(msg)
        toast(msg, 5500)
      }
      progress.at = t
    }
    if (active) {
      if (t - active.last > 95000 || active.mode !== mode) active.interrupted = true
      if (moving || status === 5) {
        if (
          prev &&
          [4, 16, 17].includes(prev.status) &&
          prev.battery != null &&
          battery != null &&
          t - prev.at < 95000
        )
          active.used += Math.max(0, prev.battery - battery)
        if (area != null) active.area = area
        if (time != null) active.time = time
        active.last = t
      }
      if (status === 15 && prev?.status !== 15) active.stops++
      if ([1, 2, 6, 9, 19, 21].includes(status)) {
        closeRun(status !== 1 && d.job !== 10)
      } else save()
    }
    lastRead = t
    prev = point
    samples.push(point)
    samples = samples.slice(-480)
    drawKey = ''
  }
  function track(scene) {
    if (!active) return
    const p = scene.bot
    if (p && running() && scene.mm > 0) {
      const t = now()
      const here =
        anchor && t - anchor.at < 52000 && Math.hypot(p[0] - anchor.x, p[1] - anchor.y) * scene.mm < 120
      if (here) {
        active.stillSince ??= now()
        if (now() - active.stillSince > 85000 && !active.stalled) {
          active.stalled = true
          window.macUI?.trouble()
          active.stops++
          if (localStorage.getItem('bc.record') === 'on') {
            active.stopPoints ??= []
            active.stopPoints.push(p.slice(0, 2))
          }
          toast(tr('Положение на карте долго не меняется. Проверьте пылесос и актуальность карты.'))
        }
      } else {
        active.stillSince = t
        anchor = { x: p[0], y: p[1] }
        active.stalled = false
      }
      anchor.at = t
    } else anchor = null
    if (scene.path?.length) latestGeo = scene
  }
  function diagnose(s) {
    reset()
    diag.push({ at: now(), delay: s.durationMs, ok: s.rows.filter((r) => r.state === 'ok').length })
    diag = diag.slice(-200)
    drawKey = ''
  }
  function chart(parent, values, color = '#187af5', timeLabels = []) {
    const valid = values.filter(Number.isFinite)
    if (!valid.length) {
      line(parent, 'p', tr('Появится после первого замера'), 'noData')
      return
    }
    const high = Math.max(...valid),
      low = Math.min(...valid),
      n = values.length
    const pts = values.map((v, i) => [
      n === 1 ? 290 : 5 + (570 * i) / (n - 1),
      high === low ? 56 : 101 - (87 * (v - low)) / (high - low),
    ])
    const ns = 'http://www.w3.org/2000/svg',
      svg = document.createElementNS(ns, 'svg')
    const node = (name, attrs) => {
      const a = document.createElementNS(ns, name)
      for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v)
      svg.append(a)
      return a
    }
    svg.setAttribute('viewBox', '0 0 580 114')
    svg.setAttribute('preserveAspectRatio', 'none')
    for (const y of [14, 57, 101])
      node('path', { d: 'M0 ' + y + 'H580', stroke: 'var(--line)', 'stroke-dasharray': '4 4' })
    for (let i = 0; i < n; i++)
      if (Number.isFinite(values[i])) {
        const [x, y] = pts[i]
        if (i && Number.isFinite(values[i - 1])) {
          const [a, b] = pts[i - 1]
          node('path', {
            d: 'M' + a + ' ' + b + 'L' + x + ' ' + y + 'V112H' + a + 'Z',
            fill: color,
            opacity: '.08',
          })
          node('line', {
            x1: a,
            x2: x,
            y1: b,
            y2: y,
            stroke: color,
            'stroke-width': 3,
            'stroke-linecap': 'round',
          })
        }
        if (n < 50 || i === n - 1) node('circle', { cx: x, cy: y, r: 4, fill: color })
      }
    parent.append(svg)
    let legend = line(parent, 'div', '', 'chartLegend')
    line(legend, 'span', timeLabels[0] || '')
    const hint = line(legend, 'span', num(low) + ' – ' + num(high))
    line(legend, 'span', timeLabels.at(-1) || '')
    svg.onmousemove = (e) => {
      const i = Math.max(0, Math.min(n - 1, Math.round((e.offsetX / svg.clientWidth) * (n - 1))))
      hint.textContent = (timeLabels[i] || '') + ' · ' + num(values[i])
    }
    svg.onmouseleave = () => (hint.textContent = num(low) + ' – ' + num(high))
  }
  function summary() {
    const past = ledger.filter((r) => r.whole),
      rate = (r) => (r.time ? (36 * r.area) / r.time : null),
      eff = (r) => (r.area > 0 ? (100 * r.used) / r.area : null)
    const filtered = past.filter(
      (r) =>
        r.mode === data.mode &&
        r.job === (data.job || 0) &&
        (r.roomKey || '') === (active?.roomKey ?? (some ? selected.join(',') : '')),
    )
    const peer = filtered.slice(0, 12)
    const area = median(peer.map((r) => r.area))
    const speed = median(peer.map(rate)),
      use = median(peer.map(eff)),
      pace = rate(data)
    const stats = $('#scores')
    stats.replaceChildren()
    for (const [k, v] of [
      [tr('Завершено'), String(past.length)],
      [tr('Площадь'), num(ledger.reduce((a, r) => a + r.area, 0) / 100, tr(' м²'))],
      [tr('Темп сейчас'), num(pace, tr(' м²/ч'))],
      [tr('Расход заряда'), num(active?.area > 100 ? eff(active) : use, tr(' %/м²'), 2)],
    ]) {
      const tile = line(stats, 'div', '', 'tile')
      line(tile, 'p', k)
      line(tile, 'strong', v)
    }
    const has = peer.length >= 2 && area && speed
    const doing = running() || data.status === 5
    const predicted = has
      ? Math.round(
          (Math.max(0, area - (doing ? data.area : 0)) * 0.6) /
            (doing && pace && data.time > 120 ? (speed + pace) / 2 : speed),
        )
      : null
    $('#estimate').textContent = has
      ? (doing ? tr('Осталось ≈ ') : tr('Обычно ≈ ')) + Math.max(1, predicted) + tr(' мин')
      : tr('Собираю данные')
    $('#forecast').textContent = has
      ? tr('По похожим уборкам (') +
        peer.length +
        tr('). Типичная площадь ') +
        num(area / 100, tr(' м²')) +
        tr('. Линия показывает длительность в минутах.')
      : tr('Для прогноза нужны две полные уборки того же типа и режима. Оставьте приложение открытым.')
    $('#spark').replaceChildren()
    if (peer.length)
      chart(
        $('#spark'),
        peer
          .slice()
          .reverse()
          .map((r) => r.time / 60),
        '#167bfc',
        peer
          .slice()
          .reverse()
          .map((r) => date(r.id)),
      )
    const notes = $('#advice')
    notes.replaceChildren()
    const note = (title, body) => {
      const row = line(notes, 'div', '', 'hintRow')
      line(row, 'h3', title)
      line(row, 'p', body)
    }
    if (active?.stalled)
      note(
        tr('Положение не меняется'),
        tr('Проверьте, не застрял ли робот. Карта может обновляться с задержкой.'),
      )
    if (data.faults?.length && data.status === 15) note(tr('Ошибка устройства'), data.faults.join(', '))
    if (
      doing &&
      has &&
      use &&
      data.battery != null &&
      (use * Math.max(0, area - data.area)) / 100 > data.battery - 15
    )
      note(tr('Возможна подзарядка'), tr('По прошлым уборкам до конца маршрута может не хватить заряда.'))
    if (has && pace && data.time > 90)
      note(
        tr('Темп уборки'),
        Math.abs(Math.round((pace / speed - 1) * 100)) +
          '% ' +
          (pace >= speed ? tr('выше') : tr('ниже')) +
          tr(' обычного для этого режима.'),
      )
    if (past.length >= 3) {
      const stats = [1, 2, 3, 4]
        .map((m) => {
          const a = past.filter((r) => r.mode === m && r.job === data.job)
          return [m, a.length >= 2 ? median(a.map(eff)) : null]
        })
        .filter((a) => a[1] > 0)
        .sort((a, b) => a[1] - b[1])
      if (stats.length >= 2)
        note(
          tr('Меньший расход заряда'),
          modes[stats[0][0] - 1][1] + ' · ' + num(stats[0][1], tr(' %/м²'), 2) + tr(' по истории.'),
        )
    }
    const stops = ledger.slice(0, 10).reduce((n, r) => n + (r.stops || 0), 0)
    if (stops)
      note(tr('Возможные задержки'), tr('За последние сеансы отмечено остановок или ошибок · ') + stops)
    if (!notes.children.length)
      note(
        tr('Наблюдение'),
        online
          ? tr('Оценки появятся по мере накопления данных на Mac.')
          : tr('Показаны последние данные до потери связи.'),
      )
    const cmp = $('#modesCompare')
    cmp.replaceChildren()
    const all = modes.map((m, i) => past.filter((r) => r.mode === i + 1)),
      speeds = all.map((a) => median(a.map(rate))),
      max = Math.max(1, ...speeds)
    all.forEach((list, i) => {
      const row = line(cmp, 'div', '', 'compareRow')
      line(row, 'span', modes[i][1])
      const bar = line(row, 'div', '', 'paceBar')
      line(bar, 'b', '').style.width = ((speeds[i] || 0) / max) * 100 + '%'
      line(row, 'strong', num(speeds[i], tr(' м²/ч')))
      line(row, 'small', num(median(list.map(eff)), tr(' %/м²'), 2))
    })
    const wear = $('#wear')
    wear.replaceChildren()
    const daily = healthUI.dailyHours(past)
    for (const [k, name] of [
      ['brush', tr('Основная щётка')],
      ['side', tr('Боковая щётка')],
      ['filter', tr('Фильтр')],
      ['mop', tr('Салфетки')],
    ]) {
      if (!(k + 'Hours' in profile().read)) continue
      const row = line(wear, 'div', '', 'between partTime')
      const h = data[k + 'Hours']
      line(row, 'span', name)
      line(
        row,
        'strong',
        num(h, tr(' ч')) +
          (Number.isFinite(h) && h >= 0 && daily > 0 && h / daily < 3650
            ? ' · ≈ ' + date(now() + day * Math.ceil(h / daily))
            : ''),
      )
    }
    line(
      wear,
      'p',
      wear.children.length
        ? tr('Оценка по часам ресурса и частоте уборок за последние 30 дней.')
        : phrase(
            'У этого профиля нет счётчиков ресурса в часах.',
            'This model profile has no remaining-hour counters.',
          ),
      'note',
    )
  }
  function history() {
    const list = $('#runs')
    list.replaceChildren()
    $('#clearHistory').disabled = demo || !ledger.length
    if (!ledger.length) line(list, 'p', tr('Нет записанных уборок. Записи появятся после завершения сеанса.'))
    for (const r of ledger) {
      const row = line(list, 'div', '', 'runRow')
      line(
        row,
        'strong',
        date(r.id) +
          ' · ' +
          new Date(r.id).toLocaleTimeString(bcLocale, { hour: '2-digit', minute: '2-digit' }),
      )
      line(
        row,
        'span',
        (modes[r.mode - 1]?.[1] || tr('Уборка')) +
          (r.whole ? '' : tr(' · фрагмент')) +
          (r.stops ? tr(' · задержки ') + r.stops : ''),
      )
      line(row, 'span', num(r.area / 100, tr(' м²'), 2))
      line(row, 'span', num(r.time / 60, tr(' мин'), 0))
      line(row, 'span', num(r.used, ' %'))
      if (r.route) {
        const b = line(row, 'button', tr('▶ Повтор'))
        b.onclick = async () => {
          try {
            const g = demo ? atlas.sample : await storeMap(unit + '.' + r.id, 'get')
            if (g) atlas.history(g)
            else toast(tr('Маршрут недоступен.'))
          } catch {
            toast(tr('Не удалось прочитать запись.'))
          }
        }
      } else line(row, 'small', tr('Без карты'))
    }
  }
  function live() {
    const plot = $('#charts')
    plot.replaceChildren()
    const time = (at) => new Date(at).toLocaleTimeString(bcLocale)
    $('#liveTime').textContent = online
      ? tr('Последний замер · ') +
        time(Math.max(lastRead, diag.at(-1)?.at || 0, samples.at(-1)?.at || 0) || now())
      : tr('Нет связи')
    for (const [label, k, m, u, series] of [
      [tr('Заряд'), 'battery', 1, ' %', samples],
      [tr('Убрано'), 'area', 0.01, tr(' м²'), samples],
      [tr('Мощность'), 'fan', 1, ' / 4', samples],
      [tr('Подача воды'), 'water', 1, ' / 3', samples],
      [tr('Время диагностики'), 'delay', 1, tr(' мс'), diag],
      [
        tr('Ответы диагностики'),
        'ok',
        1,
        ' / ' +
          (modelId() === baseModel
            ? 44
            : profile().kind === 'miio'
              ? 5
              : Object.keys(profile().read).filter((k) => !['object', 'rooms'].includes(k)).length),
        diag,
      ],
    ]) {
      const tile = line(plot, 'div', '', 'tile'),
        hdr = line(tile, 'div', '', 'between'),
        values = series.slice(-120).map((s) => (s[k] == null ? null : s[k] * m))
      line(hdr, 'h3', label)
      line(hdr, 'strong', num(values.at(-1), u, 2))
      chart(
        tile,
        values,
        k === 'battery' || k === 'ok' ? '#19a674' : '#1683fa',
        series.slice(-120).map((s) => time(s.at)),
      )
    }
  }
  function update() {
    reset()
    if (current !== 'insights') return
    const key = [
      unit,
      lens,
      lastRead,
      online,
      ledger.length,
      diag.length,
      data.mode,
      new Date().toDateString(),
    ].join('/')
    if (drawKey === key) return
    drawKey = key
    $('#brainSub').textContent = demo
      ? tr('Демо · примеры данных')
      : online
        ? tr('Расчёт на Mac · только записанные сеансы')
        : tr('Нет связи · последние показания')
    for (const b of $$('[data-lens]')) {
      const on = b.dataset.lens === lens
      b.classList.toggle('selected', on)
      b.setAttribute('aria-pressed', String(on))
      $('#' + b.dataset.lens).hidden = !on
    }
    ;({
      activity: () => activityUI.paint(ledger, unit),
      health: () => healthUI.paint(ledger),
      summary,
      ledger: history,
      live,
    })[lens]()
  }
  $('#clearHistory').onclick = async () => {
    if (
      demo ||
      !(await window.confirmAction(
        tr('Очистить историю?'),
        tr(
          'Сводки и маршруты этого устройства будут удалены. Отдельно сохранённый план останется на Mac. Это действие необратимо.',
        ),
      ))
    )
      return
    for (const row of ledger) if (row.route) await storeMap(unit + '.' + row.id, 'delete')
    ledger = []
    offline.clearHistory()
    save()
    drawKey = ''
    update()
  }
  for (const b of $$('[data-lens]'))
    b.onclick = () => {
      lens = b.dataset.lens
      $('#insights .scrollBody').scrollTop = 0
      drawKey = ''
      update()
    }
  $('#liveButton').onclick = () => {
    lens = 'live'
    tabTo('insights')
  }
  reset()
  async function lastPlan() {
    if (demo || unit !== 'unit' + data.unit) return
    const row = ledger.find((r) => r.route)
    if (!row) return
    const scene = await storeMap(unit + '.' + row.id, 'get')
    if (scene?.blocks?.length) return { scene, at: row.last || row.id, history: true }
  }
  function routes() {
    reset()
    const scope = unit
    return ledger
      .filter((row) => row.route)
      .slice(0, 20)
      .map((row) => ({
        at: row.last || row.id,
        whole: row.whole,
        job: row.job,
        read: () => storeMap(scope + '.' + row.id, 'get'),
      }))
  }
  return { sample, update, track, diagnose, storeMap, lastPlan, routes }
})()
