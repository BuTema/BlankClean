const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN })
  try {
    const p = await b.newPage({ locale: 'ru-RU' }),
      errors = []
    p.on('pageerror', (err) => errors.push(err))
    await p.addInitScript(() => {
      window.calls = []
      window.__TAURI__ = {
        core: {
          invoke: async (op, args = {}) => {
            window.calls.push(op + ':' + (args.method || args.op || ''))
            if (op === 'pair') {
              if (args.method === 'saved' && !sessionStorage.sim) throw 'Нет сохранённого подключения.'
              if (args.save) sessionStorage.sim = 'ok'
              return {
                status: 9,
                battery: 98,
                area: 2702,
                time: 2340,
                rooms: [],
                cloud: true,
                fw: 'SIM',
                ip: '192.168.10.1',
                unit: 'test',
              }
            }
            if (op === 'qr_read') return { devices: [{ ip: '192.168.10.1', name: 'SIM' }] }
            if (op === 'fetch_map') throw 'Карта пока не готова'
          },
        },
      }
    })
    await p.goto(pathToFileURL('ui/index.html').href)
    const click = (s) => p.locator(s).click({ timeout: 3000 })
    await click('#connect')
    await click('[data-tab=qr]')
    await click('#getQR')
    await click('#devices button')
    await p.locator('#badge.live').waitFor({ timeout: 2000 })
    assert.equal(await p.evaluate(() => localStorage.getItem('bc.auto')), 'on')
    await p.reload()
    await p.locator('#badge.live').waitFor({ timeout: 2000 })
    const calls = await p.evaluate(() => window.calls)
    assert(calls.includes('pair:saved') && calls.includes('fetch_map:'))
    assert(!calls.some((s) => s.startsWith('device:')))
    assert(!JSON.stringify(await p.evaluate(() => localStorage)).includes('192.168.10.1'))
    await click('#connect')
    await click('#disconnect')
    await p.reload()
    assert.equal(await p.locator('#badge').textContent(), 'Демо')
    assert(!(await p.evaluate(() => calls.includes('pair:saved'))))
    assert.deepEqual(errors, [])
    console.log('PASS · first login, restart with map session, no actions, disconnect suspends auto-login')
  } finally {
    await b.close()
  }
})()
