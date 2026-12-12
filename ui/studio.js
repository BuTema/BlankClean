const studio = (() => {
  const byId = (id) => document.getElementById(id)
  const chooseTheme = (dark) => {
    document.documentElement.dataset.scheme = dark ? 'night' : 'day'
    const button = byId('theme')
    button.title = dark ? tr('Светлая тема') : tr('Тёмная тема')
    button.setAttribute('aria-label', button.title)
    button.innerHTML =
      '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + glyphs[dark ? 'sun' : 'moon'] + '</svg>'
  }
  let dark = false
  try {
    dark = localStorage.getItem('blankclean.appearance') === 'night'
  } catch {}
  chooseTheme(dark)
  byId('theme').onclick = () => {
    dark = !dark
    chooseTheme(dark)
    try {
      localStorage.setItem('blankclean.appearance', dark ? 'night' : 'day')
    } catch {}
  }
  const partInfo = [
    [
      tr('Лазерная навигация LDS'),
      tr(
        'Верхний модуль сканирует помещение на 360° и помогает строить карту. Свежая карта загружается из Xiaomi Home. Без входа можно открыть сохранённый план с Mac. Исходные точки лазерного сканирования недоступны.',
      ),
    ],
    [
      tr('Вращающиеся салфетки'),
      tr(
        'Два диска моют пол. Установку салфеток и настройку выдвижения можно проверить в диагностике по адресам 2.11 и 2.79.',
      ),
    ],
    [
      tr('Боковая щётка'),
      tr(
        'Выдвигается для уборки вдоль стен и в углах. В диагностике параметр 2.91 показывает настройку выдвижения, а 13.1 — оставшийся ресурс.',
      ),
    ],
    [
      tr('ИК-датчик и структурированный свет'),
      tr(
        'ИК-датчик расположен на переднем бампере. Для объезда препятствий робот использует структурированный свет с углом 129°. Профиль MIoT не даёт доступа к ИК-кадрам.',
      ),
    ],
  ]
  function inspect(index) {
    const [label, body] = partInfo[index]
    document.querySelectorAll('[data-hardware]').forEach((b) => {
      b.classList.toggle('selected', Number(b.dataset.hardware) === index)
      b.setAttribute('aria-pressed', String(Number(b.dataset.hardware) === index))
    })
    const h = document.createElement('h3'),
      p = document.createElement('p')
    h.textContent = label
    p.textContent = body
    byId('explanation').replaceChildren(h, p)
  }
  document
    .querySelectorAll('[data-hardware]')
    .forEach((b) => (b.onclick = () => inspect(+b.dataset.hardware)))
  byId('partsBtn').onclick = () => {
    if (modelId() !== baseModel) return fleet.open(true)
    inspect(0)
    byId('partsDialog').showModal()
  }
  byId('closeParts').onclick = () => byId('partsDialog').close()
  byId('quickMap').onclick = byId('target').onclick = () => tabTo('map')
  function update(d, online, cleaning, byRoom, picked) {
    document.body.dataset.motion =
      online && cleaning
        ? 'active'
        : !online || d.status === 15
          ? 'fault'
          : d.status === 5
            ? 'paused'
            : 'idle'
    byId('heroStatus').textContent = byId('status').textContent
    byId('miniCharge').textContent = d.battery == null ? '' : ' · ' + d.battery + '%'
    byId('target').querySelector('span').textContent = byRoom
      ? picked.length
        ? tr('Выбрано комнат · ') + picked.length
        : tr('Выбрать комнаты')
      : tr('Вся квартира')
    const stats = [
      ['battery-full', tr('Заряд'), d.battery, '%'],
      [
        'scan',
        tr('Площадь'),
        d.area == null ? null : (d.area / 100).toLocaleString(bcLocale, { maximumFractionDigits: 2 }),
        tr('м²'),
      ],
      ['clock-3', tr('Время'), d.time == null ? null : Math.floor(d.time / 60), tr('мин')],
    ]
    const metrics = stats.map(([glyph, label, value, unit]) => {
      const block = document.createElement('div'),
        num = document.createElement('strong'),
        suffix = document.createElement('small'),
        caption = document.createElement('span')
      num.textContent = value ?? '—'
      suffix.textContent = value == null ? '' : unit
      num.append(suffix)
      caption.innerHTML = icon(glyph) + label
      block.append(num, caption)
      return block
    })
    byId('stats').replaceChildren(...metrics)
  }
  return { update }
})()
