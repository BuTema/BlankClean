const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const p = await b.newPage({ locale: 'ru-RU', viewport: { width: 935, height: 640 } }),
      errors = []
    p.on('pageerror', (e) => {
      errors.push(String(e))
      console.error(e)
    })
    await p.addInitScript(() => {
      const devices = [
        {
          unit: '00000001',
          model: 'xiaomi.vacuum.ov71gl',
          status: 9,
          battery: 98,
          area: 420,
          time: 157,
          rooms: [{ name: 'Кухня', id: 10 }],
          mode: 1,
          fan: 1,
          times: 2,
          water: 0,
        },
        {
          unit: '00000002',
          model: 'xiaomi.vacuum.c102gl',
          status: 2,
          battery: 88,
          area: 1050,
          time: 400,
          rooms: [],
          fan: 2,
          water: 2,
        },
        { unit: '00000003', model: 'unknown.vacuum.123' },
      ]
      window.calls = []
      window.__TAURI__ = {
        core: {
          invoke: async (op, args = {}) => {
            const { method, slot, index, unit } = args
            window.calls.push({ op, method, slot, unit, command: args.op })
            const d = devices.find((d) => d.unit === unit)
            if (op === 'qr_read')
              return {
                devices: devices.map(({ model }, i) => ({
                  name: 'Test ' + i,
                  model,
                  supported: i < 2,
                  ip: '192.168.10.' + (1 + i),
                })),
              }
            if (op === 'pair') {
              if (!slot && method === 'saved') throw 'Нет сохранённого подключения.'
              const bot = slot ? devices.find((d) => d.unit === slot) : devices[index]
              if (window.fail || !bot) throw 'Нет связи с выбранным роботом.'
              return { ...bot, ip: '192.168.10.1', slot: bot.unit, fw: 'SIM' }
            }
            if (op === 'background' || (op === 'device' && args.op === 'poll')) return { ...d }
            if (op === 'diagnose') return { model: d.model, rows: [], durationMs: 80 }
          },
        },
      }
    })
    await p.goto(pathToFileURL('ui/index.html').href)
    const click = (s) => p.locator(s).click({ timeout: 3500 })
    const state = () => p.evaluate(() => [demo, data.unit, data.status, selected.length])
    const cmds = async () => p.evaluate(() => calls.filter((c) => c.op === 'device' && c.command !== 'poll'))
    await click('#myBots')
    await click('#catalogTab')
    assert.equal(await p.locator('#modelList button').count(), 173)
    await p.fill('#modelSearch', 'X20+')
    assert.equal(await p.locator('#modelList button').count(), 1)
    assert.equal(await p.locator('#preview canvas').count(), 1)
    assert(await p.locator('#modelCard').evaluate((e) => e.scrollHeight <= e.clientHeight + 1))
    await click('#tryModel')
    await click('#station')
    await click('[data-dock=wash]')
    await click('#doAction')
    await p.waitForFunction(() => data.status === 14, null, { timeout: 2500 })
    assert.deepEqual(await cmds(), [])
    await click('#myBots')
    await click('#addBot')
    await click('[data-tab=qr]')
    await click('#getQR')
    assert(await p.locator('#devices button').last().isDisabled())
    await click('#devices button:nth-of-type(1)')
    assert.deepEqual(await state(), [false, '00000001', 9, 0])
    await click('#quickMap')
    await click('[data-scope=some]')
    await click('#roomlist button')
    await click('[data-page=overview]')
    await click('#connect')
    await click('#addAnother')
    await click('[data-tab=qr]')
    await click('#getQR')
    await click('#devices button:nth-of-type(2)')
    assert.deepEqual(await state(), [false, '00000002', 2, 0])
    assert(await p.locator('#mode').isHidden())
    assert(await p.locator('[data-page=remote]').isHidden())
    assert.equal(await p.locator('#water button:visible').count(), 3)
    await click('#station')
    await click('[data-dock=dry]')
    await click('#cancelAction')
    assert.deepEqual(await cmds(), [])
    await click('[data-dock=dry]')
    await click('#doAction')
    await p.waitForFunction(() => calls.some((c) => c.command === 'dry'), null, { timeout: 2500 })
    assert.deepEqual(
      (await cmds()).map((c) => [c.unit, c.command]),
      [['00000002', 'dry']],
    )
    await click('[data-page=engineering]')
    await p.waitForFunction(() => document.querySelector('#eng-lines').children.length > 0)
    assert((await p.locator('#eng-lines').innerText()).includes('2.1'))
    assert((await p.locator('#eng-lines tr').count()) < 44)
    await click('[data-page=overview]')
    await click('#myBots')
    assert.equal(await p.locator('#botList .bot').count(), 2)
    await p.evaluate(() => (window.fail = true))
    await click('[data-unit="00000001"]')
    assert.equal((await state())[1], '00000002')
    assert((await p.locator('#fleetMsg').innerText()).includes('Нет связи'))
    await p.evaluate(() => (window.fail = false))
    await click('[data-unit="00000001"]')
    assert.deepEqual(await state(), [false, '00000001', 9, 0])
    assert(await p.locator('#station').isHidden())
    await p.reload()
    await p.waitForFunction(() => calls.some((c) => c.op === 'background' && c.unit === '00000002'))
    assert.deepEqual(await state(), [false, '00000001', 9, 0])
    await click('#myBots')
    await click('[data-unit="00000002"]')
    assert.deepEqual(await state(), [false, '00000002', 2, 0])
    assert.deepEqual(await cmds(), [])
    assert(!JSON.stringify(await p.evaluate(() => localStorage)).includes('192.168.10'))
    await click('#connect')
    await click('#disconnect')
    await p.reload()
    await p.waitForFunction(() => !demo)
    assert.equal((await state())[1], '00000001')
    assert(!(await p.evaluate(() => calls.some((c) => c.op === 'background' && c.unit === '00000002'))))
    assert.deepEqual(errors, [])
    console.log(
      'PASS · fleet, catalog, demo, QR, station confirmation, targeting, failed switch, two saved sessions, opt-out',
    )
  } finally {
    await b.close()
  }
})()
