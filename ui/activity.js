// Runs belong to the local calendar day on which recording started. Use civil
// dates for boundaries so a clock change cannot add or drop a day.
window.activityUI = (() => {
  const t = phrase
  const fmt = (n, d = 1) => n.toLocaleString(bcLocale, { maximumFractionDigits: d })
  const sq = t(' м²', ' m²'),
    hr = t(' ч', ' h'),
    min = t(' мин', ' min')
  const labels = [t('Уборки', 'Runs'), t('Площадь', 'Area'), t('Время', 'Time')]
  const palette = ['#ff4572', '#83d945', '#24cadf']
  const defaults = [7, 200, 300, 45],
    inputs = ['#goalCount', '#goalArea', '#goalTime', '#manualRate'].map($)
  let scope = '',
    goals,
    month,
    selectedDay,
    log = [],
    snapshot,
    signature = '',
    lastToday
  const routeCache = new WeakMap()
  const first = (d) => new Date(d.getFullYear(), d.getMonth(), 1)
  const textDate = (d, opts) => d.toLocaleDateString(bcLocale, opts)
  const short = (d) => textDate(d, { day: 'numeric', month: 'short' })
  const totals = (rs) => [
    rs.length,
    rs.reduce((s, r) => s + r.area, 0) / 100,
    rs.reduce((s, r) => s + r.time, 0) / 60,
  ]
  const node = (p, tag, text = '', cls = '') => {
    const n = document.createElement(tag)
    n.textContent = text
    if (cls) n.className = cls
    p.append(n)
    return n
  }
  function valid(r, now) {
    return (
      r.whole === true &&
      r.job !== 10 &&
      Number.isFinite(r.id) &&
      r.id > 0 &&
      r.id <= now &&
      Number.isFinite(r.area) &&
      r.area > 0 &&
      Number.isFinite(r.time) &&
      r.time > 0
    )
  }
  function calculate(rows, period, today) {
    const now = today.getTime(),
      year = period.getFullYear(),
      m = period.getMonth()
    const start = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - ((today.getDay() + 6) % 7),
    )
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
    const complete = rows.filter((r) => valid(r, now))
    const annual = complete.filter((r) => new Date(r.id).getFullYear() === year)
    const entries = annual.filter((r) => new Date(r.id).getMonth() === m)
    const days = Array.from({ length: new Date(year, m + 1, 0).getDate() }, () => [])
    for (const r of entries) days[new Date(r.id).getDate() - 1].push(r)
    return {
      start,
      end,
      week: totals(complete.filter((r) => r.id >= start)),
      entries,
      annual: totals(annual),
      totals: totals(entries),
      days,
      year,
      month: m,
    }
  }
  const key = () => 'bc12.goals.' + scope
  function loadGoals() {
    try {
      const values = JSON.parse(localStorage.getItem(key()))
      if (
        Array.isArray(values) &&
        values.length === 4 &&
        values.every((v, i) => Number.isInteger(v) && v > 0 && v <= Number(inputs[i].max))
      )
        return values
    } catch {}
    return defaults.slice()
  }
  $('#editGoals').onclick = () => {
    inputs.forEach((field, i) => (field.value = goals[i]))
    $('#rateHint').textContent = t(
      'Делим убранную площадь на вашу скорость ручной уборки. Получаем примерную экономию времени. Цели сохраняются отдельно для каждого робота.',
      'Estimated time saved is area divided by your manual cleaning speed. Goals are saved per robot.',
    )
    $('#goalEditor').showModal()
  }
  $('#goalForm').onsubmit = (e) => {
    e.preventDefault()
    if (!$('#goalForm').reportValidity()) return
    const values = inputs.map((field) => field.valueAsNumber)
    try {
      localStorage.setItem(key(), JSON.stringify(values))
    } catch {
      return toast(t('Не удалось сохранить цели.', 'Could not save goals.'))
    }
    goals = values
    $('#goalEditor').close()
    render()
  }
  function rings(a) {
    $('#weekRange').textContent = short(a.start) + ' – ' + short(a.end)
    const key = $('#goalsKey')
    key.replaceChildren()
    const arcs = a.week
      .map((v, i) => {
        const r = 93 - 23 * i,
          len = 2 * Math.PI * r,
          p = Math.min(v / goals[i], 1),
          color = palette[i]
        const row = node(key, 'div')
        row.style.setProperty('--tone', color)
        node(row, 'span', labels[i])
        const metric = node(row, 'strong', fmt(v, i === 2 ? 0 : 1))
        node(metric, 'small', ' / ' + fmt(goals[i]) + ['', sq, min][i])
        const track = '<circle cx="110" cy="110" r="' + r + '" stroke="' + color + '" opacity=".15"/>'
        if (!p) return track
        return (
          track +
          '<circle cx="110" cy="110" r="' +
          r +
          '" stroke="' +
          color +
          '" stroke-dasharray="' +
          len * p +
          ' ' +
          len +
          '" stroke-linecap="round"/>'
        )
      })
      .join('')
    $('#goalRings').innerHTML =
      '<svg viewBox="0 0 220 220" aria-hidden="true"><g fill="none" stroke-width="18" transform="rotate(-90 110 110)">' +
      arcs +
      '</g></svg>'
  }
  function dayInfo() {
    const a = snapshot,
      rs = a.days[selectedDay - 1] || [],
      values = totals(rs)
    const date = new Date(a.year, a.month, selectedDay)
    $('#dayInfo').textContent =
      short(date) +
      '  ·  ' +
      (values[0]
        ? t('Уборок ', 'Runs ') +
          values[0] +
          '  ·  ' +
          fmt(values[1]) +
          sq +
          '  ·  ' +
          fmt(values[2], 0) +
          min
        : t('Нет полных записей', 'No complete runs'))
    for (const b of $$('#dayGrid button'))
      b.setAttribute('aria-pressed', String(+b.dataset.day === selectedDay))
  }
  function calendar(a, today) {
    const grid = $('#dayGrid')
    const focus = document.activeElement?.dataset.day
    grid.replaceChildren()
    $('#monthLabel').textContent = textDate(month, { month: 'long', year: 'numeric' })
    $('#nextMonth').disabled = month >= first(today)
    const oldest = log.reduce((d, r) => (valid(r, today.getTime()) && r.id < d ? r.id : d), today.getTime())
    $('#prevMonth').disabled = month <= first(new Date(oldest))
    const start = (month.getDay() + 6) % 7
    for (let j = 0; j < 7; j++) node(grid, 'span', textDate(new Date(2024, 0, j + 1), { weekday: 'short' }))
    const max = Math.max(1, ...a.days.map((rs) => rs.length))
    a.days.forEach((runs, i) => {
      const d = new Date(a.year, a.month, i + 1)
      const b = node(grid, 'button', String(i + 1))
      b.dataset.day = i + 1
      if (!i) b.style.gridColumnStart = start + 1
      b.disabled = d > today
      b.setAttribute('aria-label', short(d) + ' · ' + t('Уборок ', 'Runs ') + runs.length)
      if (d.toDateString() === today.toDateString()) b.setAttribute('aria-current', 'date')
      if (runs.length) {
        b.classList.add('dayActive')
        b.style.setProperty('--power', (0.16 + (0.27 * runs.length) / max).toFixed(2))
      }
      b.onclick = () => {
        selectedDay = i + 1
        dayInfo()
      }
    })
    if (focus) grid.querySelector('[data-day="' + focus + '"]')?.focus({ preventScroll: true })
    if (!selectedDay)
      selectedDay =
        Number(month) === Number(first(today))
          ? today.getDate()
          : a.days.findLastIndex((d) => d.length) + 1 || 1
    dayInfo()
  }
  async function topRoom(a, box) {
    // Only stored routes are used. No floorplan or names are copied to summaries.
    const counts = new Map()
    const source = demo ? null : brain.routes()
    const names = new Map((data.rooms || []).map((r) => [r.id, r.name]))
    for (const row of a.entries) {
      if (snapshot !== a) return
      let ids = demo ? row.visited : null
      if (!demo && row.route) {
        const route = source.find((s) => s.at === (row.last || row.id))
        if (route) {
          if (!routeCache.has(row))
            routeCache.set(
              row,
              route
                .read()
                .then((scene) => coverageUI.visitedRooms(scene))
                .catch(() => []),
            )
          ids = await routeCache.get(row)
        }
      }
      for (const id of new Set(ids || [])) counts.set(id, (counts.get(id) || 0) + 1)
    }
    if (snapshot !== a) return
    const best = [...counts].sort((a, b) => b[1] - a[1])
    if (!best.length) return
    const hits = best[0][1]
    const winners = best.filter((item) => item[1] === hits)
    const label = winners.map(([id]) => names.get(id) || t('Комната ', 'Room ') + id).join(', ')
    box.textContent = label + ' · ' + hits + '×'
    box.title = box.textContent
  }
  function render() {
    const today = new Date()
    const a = (snapshot = calculate(log, month, today))
    rings(a)
    calendar(a, today)
    const title = textDate(month, { month: 'long', year: 'numeric' })
    $('#monthTitle').textContent = t('Итоги · ', 'Totals · ') + title
    const stats = $('#periodStats')
    stats.replaceChildren()
    const [n, area, minutes] = a.totals
    const values = [fmt(n), fmt(area) + sq, fmt(minutes / 60) + hr, '≈ ' + fmt(area / goals[3]) + hr]
    const names = [...labels, t('Сэкономлено', 'Time saved')]
    values.forEach((v, i) => {
      const box = node(stats, 'div')
      node(box, 'span', names[i])
      node(box, 'strong', v)
    })
    const year = $('#yearStats')
    year.replaceChildren()
    const annual = node(year, 'div'),
      rooms = node(year, 'div')
    node(annual, 'span', t('За ', 'Year ') + a.year + t(' год', ''))
    node(annual, 'strong', fmt(a.annual[1]) + sq + '  ·  ' + fmt(a.annual[2] / 60) + hr)
    node(rooms, 'span', t('Чаще всего по маршрутам', 'Most visits on saved routes'))
    topRoom(a, node(rooms, 'strong', t('Нет данных о комнатах', 'No room data'), 'topRoom'))
    $('#historyHint').textContent =
      (log.length >= 250 ? t('Из последних 250 записей. ', 'From the last 250 records. ') : '') +
      (log.some((r) => valid(r, today.getTime()))
        ? t('Только полные записи. ', 'Complete records only. ')
        : t('Оставьте приложение открытым на время уборки. ', 'Keep the app open during a run. ')) +
      t('Экономия времени при ручной уборке ', 'Time saved at a manual pace of ') +
      goals[3] +
      t(' м²/ч.', ' m²/h.')
    $('#reportBtn').disabled = !n
  }
  function paint(rows, unit) {
    const today = new Date()
    if (unit !== scope) {
      scope = unit
      goals = loadGoals()
      month = first(today)
      selectedDay = null
      signature = ''
      $('#goalEditor').close()
      $('#monthReport').close()
    } else if (
      lastToday &&
      first(lastToday).getTime() !== first(today).getTime() &&
      month.getTime() === first(lastToday).getTime()
    ) {
      month = first(today)
      selectedDay = null
    }
    if (!rows.length) {
      month = first(today)
      selectedDay = null
    }
    lastToday = today
    log = rows
    const next = JSON.stringify([
      unit,
      today.toDateString(),
      rows.length,
      rows[0]?.id,
      rows.filter((r) => r.route).map((r) => r.id),
      data.rooms,
    ])
    if (signature === next) return
    signature = next
    render()
  }
  const shift = (n) => {
    month = new Date(month.getFullYear(), month.getMonth() + n, 1)
    selectedDay = null
    render()
  }
  $('#prevMonth').onclick = () => shift(-1)
  $('#nextMonth').onclick = () => shift(1)
  $('#reportBtn').onclick = () => monthCard.show(snapshot, goals[3], demo)
  return { paint, calculate }
})()
