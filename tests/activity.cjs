const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN })
  try {
    const p = await b.newPage({
      locale: 'ru-RU',
      timezoneId: 'Europe/Moscow',
      viewport: { width: 935, height: 640 },
    })
    const errors = []
    p.on('pageerror', (err) => errors.push(err.message))
    p.setDefaultTimeout(6000)
    const click = (s) => p.locator(s).click(),
      text = (s) => p.locator(s).innerText()
    await p.clock.setFixedTime(new Date('2027-01-03T11:00:00+03:00'))
    await p.goto(pathToFileURL('ui/index.html').href)
    // Calendar totals span a Monday-Sunday week across two years, even at local midnight.
    const result = await p.evaluate(() => {
      const row = (id, change = {}) => ({ id: +new Date(id), whole: true, time: 1800, area: 2500, ...change })
      const test = activityUI.calculate(
        [
          row('2027-01-03T08:00'),
          row('2027-01-01T00:01'),
          row('2026-12-31T23:59'),
          row('2026-12-27T23:59'),
          row('2027-01-03T11:01'),
          row('2027-01-02T10:00', { whole: false }),
          row('2027-01-02T11:00', { job: 10 }),
        ],
        new Date(),
        new Date(),
      )
      return [
        test.week,
        test.totals,
        test.annual,
        test.days[0].length,
        test.days[1].length,
        test.days[2].length,
      ]
    })
    assert.deepEqual(result, [[3, 75, 90], [2, 50, 60], [2, 50, 60], 1, 0, 1])
    await click('[data-page=insights]')
    assert.equal(await p.locator('#dayGrid button').count(), 31)
    await click('#prevMonth')
    assert.match(await text('#monthLabel'), /2026/)
    await click('#nextMonth')
    await click('#editGoals')
    await p.fill('#goalCount', '0')
    await click('#goalForm button[type=submit]')
    assert(await p.isVisible('#goalEditor'))
    await p.fill('#goalCount', '5')
    await click('#goalForm button[type=submit]')
    await p.reload()
    await click('[data-page=insights]')
    assert.match(await text('#goalsKey'), /\/ 5/)
    await p.evaluate(async () => {
      window.actions = []
      window.__TAURI__ = {
        core: {
          invoke: async (op, args) => {
            actions.push([op, args.op])
            if (op === 'save_activity') {
              window.exported = args
              return 'BlankClean-2027-01.png'
            }
          },
        },
      }
      const id = +new Date('2027-01-02T11:21')
      const ledger = [
        { id, area: 3045, time: 3000, used: 22, whole: true, route: true },
        { id: id - 3600000, area: 1505, time: 2000, used: 3, whole: false },
      ]
      localStorage.setItem('bc4.runs.unitrobotA', JSON.stringify({ ledger }))
      await brain.storeMap('unitrobotA.' + id, 'put', {
        mm: 50,
        width: 160,
        height: 120,
        blocks: [
          [0, 0, 75, 120, 10],
          [75, 0, 85, 120, 11],
        ],
        path: [
          [1, 10, 0],
          [64, 10, 0],
          [140, 10, 1],
        ],
      })
      demo = false
      online = true
      data = {
        model: baseModel,
        unit: 'robotA',
        status: 9,
        battery: 82,
        fan: 2,
        water: 1,
        brush: 80,
        filter: 10,
        rooms: [
          { id: 10, name: 'PRIVATE ROOM' },
          { id: 11, name: 'SKIPPED' },
        ],
        faults: [],
        reported: ['status', 'battery', 'fan', 'brush', 'filter', 'rooms'],
      }
      brain.sample(data)
      update()
    })
    assert.match(await text('#goalsKey'), /\/ 7/)
    assert.match(await text('#periodStats'), /30,5/)
    await p.waitForFunction(() => document.querySelector('.topRoom').textContent.includes('PRIVATE ROOM'))
    assert.doesNotMatch(await text('.topRoom'), /SKIPPED/)
    await click('[data-day="2"]')
    assert.match(await text('#dayInfo'), /50 мин/)
    await click('#editGoals')
    await p.fill('#manualRate', '30')
    await click('#goalForm button[type=submit]')
    assert.match(await text('#periodStats'), /≈ 1 ч/)
    await p.evaluate(() => {
      const proto = CanvasRenderingContext2D.prototype,
        orig = proto.fillText
      window.printed = []
      proto.fillText = function (s, ...args) {
        if (this.canvas.id === 'reportImage') printed.push(s)
        return orig.call(this, s, ...args)
      }
    })
    await click('#reportBtn')
    await click('#saveMonth')
    const details = await p.evaluate(() => [
      exported.month,
      Object.keys(exported).sort(),
      exported.image.slice(0, 8),
      printed.join(' '),
    ])
    assert.deepEqual(details.slice(0, 3), ['2027-01', ['image', 'month'], 'iVBORw0K'])
    assert.doesNotMatch(details[3], /PRIVATE ROOM|robotA|SKIPPED|ДЕМО/)
    assert.match(details[3], /30,5/)
    await click('#monthReport .dismiss')
    await click('[data-lens=health]')
    assert.equal(await text('#lifeDial strong'), '45%')
    assert.match(await text('#healthText'), /Фильтр/)
    assert(await p.isHidden('#batteryTrend'))
    await click('#healthProfile')
    await click('[data-cap=read]')
    assert.match(await text('#capList [data-key=water]'), /Нет данных/)
    assert.match(await text('#capList [data-key=fan]'), /Получено/)
    assert.match(await text('#capList [data-key=faults]'), /Нет данных/)
    await click('#compat .dismiss')
    await click('[data-page=overview]')
    assert(await p.isHidden('#water'))
    assert(await p.isVisible('#fan'))
    await p.evaluate(() => {
      data.reported.push('water')
      update()
    })
    assert(await p.isVisible('#water'))
    await p.evaluate(() => {
      data = { model: 'roborock.vacuum.a08', unit: 'robotB', status: 1, battery: 49, rooms: [], faults: [] }
      brain.sample(data)
      update()
    })
    assert(await p.isHidden('[data-page=map]'))
    assert(await p.isHidden('#station'))
    await click('[data-page=insights]')
    assert.equal(await text('#lifeDial strong'), '—')
    assert.equal(await text('#batteryCard span'), '49%')
    assert(await p.isHidden('#items'))
    await click('[data-lens=activity]')
    assert(await p.isDisabled('#reportBtn'))
    assert.match(await text('#historyHint'), /45 м²/)
    assert.doesNotMatch(await text('#activity'), /PRIVATE ROOM/)
    await p.evaluate(() => {
      data = {
        model: 'xiaomi.vacuum.c102gl',
        unit: 'robotC',
        status: 15,
        battery: 73,
        rooms: [],
        faults: [4201],
      }
      brain.sample(data)
      update()
    })
    await click('[data-lens=health]')
    assert.match(await text('#healthText'), /4201/)
    await click('[data-page=overview]')
    assert(await p.isVisible('#station'))
    await click('#featuresBtn')
    assert.match(await text('#capList'), /салфетки/)
    assert.deepEqual(
      await p.evaluate(() => actions.filter(([op, cmd]) => op === 'device' && cmd !== 'poll')),
      [],
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS · year boundary, weeks, partial runs, goals, route hits, private PNG, readings, health, robot switch',
    )
  } finally {
    await b.close()
  }
})()
