// The shareable PNG is deliberately rendered from totals, never a screenshot.
window.monthCard = (() => {
  const t = phrase,
    canvas = $('#reportImage'),
    ctx = canvas.getContext('2d'),
    modal = $('#monthReport'),
    save = $('#saveMonth')
  let stamp = '',
    saving = false
  const label = (s, x, y, px, weight = 550, color = '#f7fbff', width = 930, align = 'left') => {
    ctx.fillStyle = color
    ctx.font = weight + ' ' + px + 'px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.textAlign = align
    ctx.fillText(s, x, y, width)
  }
  const circle = (x, y, r, fill) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
  }
  const stroke = (x, y, w, h, r, c) => {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fillStyle = c
    ctx.fill()
  }
  function draw({ year, month, totals }, rate, sample) {
    const [count, area, minutes] = totals
    const fmt = (n) => n.toLocaleString(bcLocale, { maximumFractionDigits: 1 })
    const date = new Date(year, month, 1).toLocaleDateString(bcLocale, { month: 'long', year: 'numeric' })
    const colors = ['#ff4572', '#a0f84f', '#27def0'],
      muted = '#a9bace'
    ctx.save()
    const bg = ctx.createRadialGradient(550, 530, 80, 540, 470, 820)
    bg.addColorStop(0, '#1f3651')
    bg.addColorStop(1, '#0e1119')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 1080, 1350)
    colors.forEach((c, i) => stroke(68 + i * 16, 100 - i * 10, 10, 16 + i * 10, 6, c))
    label('BlankClean', 130, 116, 44, 650)
    label(
      sample ? t('ДЕМО', 'DEMO') : t('ИТОГИ МЕСЯЦА', 'MONTHLY REPORT'),
      1010,
      113,
      26,
      650,
      sample ? '#ffc676' : muted,
      360,
      'right',
    )
    const x = 540,
      y = 551
    for (let i = 0; i < 3; i++) {
      const r = 361 - i * 34,
        a = -Math.PI * 0.78 + i * 0.25
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.strokeStyle = colors[i] + '27'
      ctx.lineWidth = 24
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x, y, r, a, a + Math.PI * 1.61)
      const grad = ctx.createLinearGradient(235, 310, 830, 785)
      grad.addColorStop(0, colors[i] + '62')
      grad.addColorStop(1, colors[i])
      ctx.strokeStyle = grad
      ctx.lineCap = 'round'
      ctx.stroke()
    }
    // Top-down vacuum at the end of the outer sweep.
    ctx.save()
    ctx.translate(x + 361 * Math.cos(Math.PI * 0.83), y + 361 * Math.sin(Math.PI * 0.83))
    ctx.rotate(0.95)
    ctx.shadowColor = '#080c1588'
    ctx.shadowBlur = 22
    ctx.shadowOffsetY = 12
    const metal = ctx.createLinearGradient(-53, -45, 60, 55)
    metal.addColorStop(0, '#fff')
    metal.addColorStop(1, '#aabacd')
    circle(0, 0, 65, metal)
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    circle(0, 0, 61, '#f2f6fa')
    circle(0, -20, 22, '#acbacb')
    circle(0, -22, 19, metal)
    stroke(-13, 25, 26, 9, 5, '#b3c2d3')
    circle(-6, 29, 2.4, '#397df8')
    circle(6, 29, 2.4, '#fff')
    ctx.restore()
    label(date[0].toLocaleUpperCase(bcLocale) + date.slice(1), 540, 445, 38, 500, muted, 460, 'center')
    label(fmt(area), 540, 601, 151, 675, '#ffffff', 482, 'center')
    label(t('м² убрано', 'm² cleaned'), 540, 674, 40, 520, '#d7e2ee', 460, 'center')
    const hrs = t(' ч', ' h')
    const metrics = [
      [fmt(count), t('Уборок', 'Runs')],
      [fmt(minutes / 60) + hrs, t('Время робота', 'Robot time')],
      ['≈ ' + fmt(area / rate) + hrs, t('Сэкономлено', 'Time saved')],
    ]
    metrics.forEach(([value, title], i) => {
      const left = 64 + i * 324
      stroke(left, 980, 304, 193, 35, '#ffffff0d')
      stroke(left + 25, 1009, 44, 8, 4, colors[i])
      label(value, left + 24, 1090, 52, 640, '#f9fcff', 260)
      label(title, left + 24, 1140, 27, 520, muted, 260)
    })
    label(t('По полным записям уборок', 'Based on fully recorded runs'), 68, 1241, 27, 500, '#e1eaf5')
    label(
      t('Оценка экономии при ручной уборке ', 'Time saved at a manual cleaning speed of ') +
        rate +
        t(' м²/ч', ' m²/h'),
      68,
      1286,
      26,
      450,
      muted,
    )
    ctx.restore()
  }
  function show({ year, month, totals }, rate, sample) {
    if (saving || !totals[0]) return
    stamp = year + '-' + String(month + 1).padStart(2, '0')
    draw({ year, month, totals }, rate, sample)
    $('#saveHint').textContent = t(
      'Без карты, названий комнат и данных подключения.',
      'No map, room names or connection details.',
    )
    modal.showModal()
  }
  save.onclick = async () => {
    if (saving) return
    saving = save.disabled = true
    try {
      const png = canvas.toDataURL('image/png')
      let name = 'BlankClean-' + stamp + '.png'
      if (window.__TAURI__?.core) {
        name = await invoke('save_activity', { month: stamp, image: png.split(',')[1] })
        if (!name) throw Error('export')
      } else {
        const a = document.createElement('a')
        a.download = name
        a.href = png
        a.click()
      }
      $('#saveHint').textContent = t('Сохранено в «Загрузки» · ', 'Saved to Downloads · ') + name
    } catch {
      $('#saveHint').textContent = t(
        'Не удалось записать PNG. Проверьте доступ к папке «Загрузки».',
        'Unable to save the PNG. Check Downloads permissions.',
      )
    } finally {
      saving = save.disabled = false
    }
  }
  return { show }
})()
