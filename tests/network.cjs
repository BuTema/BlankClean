const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN })
  try {
    const p = await b.newPage({ locale: 'ru-RU', viewport: { width: 935, height: 640 } }),
      errors = []
    p.setDefaultTimeout(5800)
    p.on('pageerror', (e) => {
      errors.push(String(e))
      console.error(e)
    })
    await p.addInitScript(() => {
      const mock = {
        unit: 'ac000002',
        model: 'xiaomi.vacuum.ov71gl',
        ip: '192.168.10.8',
        status: 9,
        battery: 98,
        area: 420,
        time: 157,
        rooms: [{ name: 'Кухня', id: 10 }],
        mode: 1,
        fan: 1,
        times: 2,
        water: 0,
        fw: 'SIM',
        cloud: false,
        hasCloud: false,
      }
      window.calls = []
      window.hits = [
        { ip: mock.ip, unit: mock.unit, model: mock.model },
        { ip: '192.168.10.25', unit: 'bed22100' },
      ]
      window.__TAURI__ = {
        event: { listen: async (_, handle) => (window.handler = handle) },
        core: {
          invoke: async (op, args = {}) => {
            const { method, slot, unit } = args
            window.calls.push({ op, method, slot, unit, command: args.op })
            if (op === 'discover') return hits
            if (op === 'pair') {
              if (method === 'saved') {
                if (!sessionStorage.hasKey) throw 'Нет сохранённого подключения.'
                if (sessionStorage.failedStart) {
                  delete sessionStorage.failedStart
                  throw 'На этом IP уже другое устройство. Подключитесь заново.'
                }
                mock.hasCloud = sessionStorage.cloud === 'yes'
              } else {
                if (
                  method !== 'local' ||
                  slot !== mock.unit ||
                  args.ip !== mock.ip ||
                  args.token !== 'a'.repeat(32)
                )
                  throw 'Неправильный выбор'
                if (args.save) sessionStorage.hasKey = 'ok'
              }
              return { ...mock, slot: mock.unit }
            }
            if (op === 'map_access') {
              mock.cloud = args.enabled
              return
            }
            if (op === 'fetch_map') throw 'Карта в тесте отключена.'
            if (op === 'device' && args.op === 'poll') {
              if (window.fail) {
                window.fail = false
                throw 'Нет сети'
              }
              if (window.move) {
                mock.ip = '192.168.10.33'
                window.move = false
                return { ...mock, relocated: true }
              }
              return { ...mock }
            }
          },
        },
      }
    })
    await p.goto(pathToFileURL('ui/index.html').href)
    const click = (s) => p.locator(s).click()
    const shot = async (n) => {
      if (process.env.BLANKCLEAN_PREVIEWS) {
        await p.waitForTimeout(280)
        await p.screenshot({ path: process.env.BLANKCLEAN_PREVIEWS + '/' + n + '.png' })
      }
    }
    const shown = async () => p.waitForFunction(() => !demo && online && !polling && !authBusy)
    const clean = async () =>
      assert(
        !(await p.evaluate(() =>
          calls.some(
            (c) =>
              (c.op === 'device' && c.command !== 'poll') ||
              ['qr_begin', 'fetch_map', 'map_access'].includes(c.op),
          ),
        )),
      )
    const fit = async () =>
      assert(await p.locator('#modal').evaluate((d) => d.scrollHeight <= d.clientHeight + 1))
    await p.waitForFunction(() => calls.some((c) => c.op === 'discover'))
    await click('#connect')
    await p.locator('#nearbyList button').first().waitFor()
    await shot('search')
    await fit()
    assert.equal(await p.locator('#nearbyList button').count(), 2)
    assert.equal(await p.locator('#nearbyList button strong').last().textContent(), 'Устройство miIO')
    await p.evaluate(() => (window.hits = []))
    await click('#rescan')
    await p.waitForFunction(() => !document.querySelector('#nearbyList button'))
    await shot('empty')
    await p.evaluate(() => hits.push({ ip: '192.168.10.8', unit: 'ac000002', model: 'xiaomi.vacuum.ov71gl' }))
    await click('#rescan')
    await click('.foundBot')
    assert.equal(await p.inputValue('#ip'), '192.168.10.8')
    await shot('token')
    await fit()
    await p.fill('#token', 'a'.repeat(32))
    await click('#link')
    await shown()
    await clean()
    assert(!JSON.stringify(await p.evaluate(() => localStorage)).includes('192.168.'))
    assert(!JSON.stringify(await p.evaluate(() => localStorage)).includes('a'.repeat(32)))
    await click('#connect')
    await shot('paired')
    await fit()
    assert(await p.locator('#mapSwitch').isHidden())
    await p.evaluate(() => {
      window.fail = true
      window.move = true
    })
    await click('#refresh')
    await p.waitForFunction(() => !online)
    await shot('offline')
    await shown()
    assert.equal(await p.evaluate(() => data.ip), '192.168.10.33')
    assert((await p.textContent('#pairedInfo')).includes('.33'))
    await clean()
    await p.evaluate(() => {
      sessionStorage.failedStart = 'yes'
      sessionStorage.cloud = 'yes'
    })
    await p.reload()
    await p.waitForFunction(() => retries > 0)
    await p.evaluate(() => handler({ payload: 'network' }))
    await shown()
    await clean()
    await click('#connect')
    await shot('cloudOptional')
    await fit()
    assert(!(await p.isChecked('#mapAccess')))
    await click('#mapAccess')
    await p.waitForFunction(() => data.cloud && calls.some((c) => c.op === 'fetch_map'))
    await p.evaluate(() => {
      window.fail = true
    })
    await click('#refresh')
    await p.waitForFunction(() => !online)
    await click('#mapAccess')
    await p.waitForFunction(() => !data.cloud && !mapBusy)
    await shown()
    await p.reload()
    await shown()
    await clean()
    await p.evaluate(() => handler({ payload: 'network' }))
    await p.waitForFunction(() => calls.some((c) => c.command === 'poll'))
    await clean()
    await click('#connect')
    await click('#disconnect')
    await p.reload()
    await p.evaluate(() => handler({ payload: 'network' }))
    await p.waitForTimeout(1400)
    assert(!(await p.evaluate(() => calls.some((c) => c.op === 'pair'))))
    await click('#connect')
    await click('[data-unit="ac000002"]')
    await shown()
    await clean()
    assert.deepEqual(errors, [])
    console.log(
      'PASS · Wi-Fi discovery, unknown device, identity binding, offline recovery, wake, map opt-in, disconnect, saved card',
    )
  } finally {
    await b.close()
  }
})()
