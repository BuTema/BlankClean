const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('url')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    for (const lang of ['ru', 'en']) {
      const p = await b.newPage({
        locale: lang,
        viewport: { width: lang === 'ru' ? 1160 : 935, height: lang === 'ru' ? 770 : 640 },
      })
      p.setDefaultTimeout(5200)
      const errors = []
      p.on('pageerror', (e) => {
        errors.push(e.message)
        console.error(e.message)
      })
      await p.addInitScript(() => {
        window.mock = {
          unit: 'ac000002',
          model: 'xiaomi.vacuum.ov71gl',
          ip: '192.168.10.8',
          status: 9,
          battery: 84,
          area: 0,
          time: 0,
          rooms: [{ name: 'Hall', id: 10 }],
          mode: 1,
          fan: 1,
          times: 2,
          water: 0,
          fw: 'SIM',
          job: 1,
          filter: 80,
          faults: [],
          cloud: false,
          hasCloud: true,
        }
        window.calls = []
        window.notes = []
        window.floorData = {
          width: 160,
          height: 120,
          bounds: [0, 0, 7950, 5950],
          mm: 50,
          blocks: [[0, 0, 160, 120, 10]],
          path: [
            [1, 16, 0],
            [158, 16, 0],
          ],
          walls: [],
          restricted: [],
          dry: [],
          bot: [44, 12, 90],
        }
        let maps = 0,
          login = 0
        window.__TAURI__ = {
          event: {
            listen: async (_, f) => {
              window.handler = f
            },
          },
          core: {
            invoke: async (op, args = {}) => {
              calls.push([op, args.op])
              if (op === 'desktop' && args.message.kind === 'notice') notes.push(args.message.text)
              if (op === 'cloud_privacy') {
                if (args.blocked != null) sessionStorage.setItem('test.mode', args.blocked ? '1' : '0')
                const blocked = sessionStorage.getItem('test.mode') === '1'
                if (blocked) mock.cloud = false
                return { blocked, login, maps }
              }
              if (op === 'discover') return [{ ip: mock.ip, unit: mock.unit, model: mock.model }]
              if (op === 'qr_begin') {
                login += 3
                return
              }
              if (op === 'qr_read')
                return { devices: [{ ip: mock.ip, name: 'Home', model: mock.model, supported: true }] }
              if (op === 'pair') {
                if (args.method === 'saved') throw 'Нет сохранённого подключения.'
                if (args.method !== 'qr') throw 'Bad method'
                mock.cloud = true
                return structuredClone(mock)
              }
              if (op === 'device' && args.op === 'poll') return structuredClone(mock)
              if (op === 'map_access') {
                mock.cloud = args.enabled
                return
              }
              if (op === 'fetch_map') {
                maps += 2
                return { png: '', scene: structuredClone(floorData) }
              }
            },
          },
        }
      })
      await p.goto(pathToFileURL('ui/index.html').href)
      const click = (s) => p.locator(s).first().click()
      const shot = async (label) => {
        if (process.env.BLANKCLEAN_PREVIEWS) {
          await p.waitForTimeout(150)
          await p.screenshot({ path: process.env.BLANKCLEAN_PREVIEWS + '/' + lang + '-' + label + '.png' })
        }
      }
      const esc = () => p.keyboard.press('Escape')
      const language = async () => {
        if (lang === 'en')
          assert.doesNotMatch((await p.innerText('body')).replaceAll('Русский', ''), /[а-яё]/i)
      }
      await click('#theme')
      await click('#nearbyCard')
      await language()
      await shot('connection')
      await click('.foundBot')
      await language()
      await click('#cardQR')
      await click('#getQR')
      await click('#devices button')
      await p.waitForFunction(() => !demo && online && !!atlas.floorPlan)
      await click('#mac')
      await click('#alerts')
      await p.selectOption('#binEvery', '1')
      await language()
      await shot('alerts')
      await click('#privacyTab')
      await p.waitForFunction(() => Number($('#requestCount').textContent) >= 5)
      await language()
      await shot('privacy')
      await click('#localOnly')
      await p.waitForFunction(() => privacyUI.blocked && !data.cloud && !mapSrc)
      await esc()
      await click('#connect')
      await click('#addAnother')
      assert(!(await p.isVisible('#easyQR')))
      assert(!(await p.isVisible('[data-tab=qr]')))
      await esc()
      const count = await p.evaluate(
        () => calls.filter(([op]) => op === 'fetch_map' || op === 'qr_begin').length,
      )
      await p.evaluate(async () => {
        await refreshMap()
        await poll()
      })
      assert.equal(
        await p.evaluate(() => calls.filter(([op]) => op === 'fetch_map' || op === 'qr_begin').length),
        count,
      )
      await p.reload()
      await p.waitForFunction(() => window.privacyUI?.blocked)
      await click('#mac')
      await click('#privacyTab')
      assert(await p.isChecked('#localOnly'))
      await click('#localOnly')
      await p.waitForFunction(() => !privacyUI.blocked)
      await esc()
      await click('#connect')
      await click('#easyQR')
      await click('#getQR')
      await click('#devices button')
      await p.waitForFunction(() => !demo && online && !!atlas.floorPlan)
      await click('#quickMap')
      await click('#roomLab')
      await language()
      await click('[data-lab=edit]')
      await click('[data-furn=sofa]')
      const box = await p.locator('#labCanvas').boundingBox()
      const point = (x, y) => p.mouse.click(box.x + box.width * x, box.y + box.height * y)
      await point(0.35, 0.38)
      await click('#turnItem')
      await click('#addPin')
      await point(0.67, 0.6)
      await language()
      await shot('editor')
      await esc()
      await click('#roomLab')
      assert.equal(
        await p.evaluate(
          () =>
            JSON.parse(localStorage['bc.layout.ac000002'])[
              Object.keys(JSON.parse(localStorage['bc.layout.ac000002']))[0]
            ].length,
        ),
        2,
      )
      await click('#labRows button')
      await click('#useRooms')
      assert.deepEqual(await p.evaluate(() => selected), [10])
      const events = await p.evaluate(async () => {
        const orig = Date.now
        let t = orig()
        Date.now = () => t
        mock.status = 4
        mock.time = 0
        mock.filter = 9
        await poll()
        for (let i = 0; i < 8; i++) {
          t += 18000
          mock.time += 18
          mock.area += 50
          await poll()
          brain.track(structuredClone(floorData))
        }
        mock.status = 15
        mock.faults = [2222]
        await poll()
        await poll()
        mock.faults = [3333]
        await poll()
        await poll()
        mock.status = 9
        mock.faults = []
        await poll()
        Date.now = orig
        return notes
      })
      console.log(lang, events)
      assert.equal(events.filter((v) => /застрял|stuck/i.test(v)).length, 1)
      assert.equal(events.filter((v) => v.includes('2222') || v.includes('3333')).length, 2)
      assert.equal(events.filter((v) => /пылесборник|dustbin/i.test(v)).length, 1)
      assert.equal(events.filter((v) => /9%/.test(v)).length, 1)
      const warningCount = await p.evaluate(async () => {
        const orig = Date.now
        let time = orig()
        Date.now = () => time
        mock.cloud = false
        mock.status = 4
        mock.time = 0
        mock.area = 0
        await poll()
        for (let i = 0; i < 8; i++) {
          time += 30000
          mock.time += 30
          await poll()
        }
        mock.status = 5
        await poll()
        time += 200000
        mock.status = 4
        mock.time += 200
        await poll()
        Date.now = orig
        return notes.filter((s) => /area progress|прироста площади/i.test(s)).length
      })
      assert.equal(warningCount, 1)
      const before = await p.evaluate(() => notes.length)
      await p.click('#mac')
      await click('#alerts')
      await esc()
      await p.evaluate(async () => {
        mock.status = 15
        mock.faults = [111]
        await poll()
        macUI.trouble()
      })
      assert.equal(await p.evaluate(() => notes.length), before)
      await p.evaluate(async () => {
        brain.routes = () => [
          { at: Date.now(), whole: true, job: 1, read: async () => structuredClone(floorData) },
          {
            at: Date.now() - 400000,
            whole: true,
            job: 1,
            read: async () => ({
              ...floorData,
              path: [
                [0, 10, 0],
                [158, 10, 0],
              ],
            }),
          },
          {
            at: Date.now() - 300000,
            whole: true,
            job: 1,
            read: async () => ({ ...floorData, bounds: [-5, 0, 6800, 5950] }),
          },
          {
            at: Date.now() - 86400000 * 15,
            whole: false,
            job: 3,
            read: async () => ({
              ...floorData,
              path: [
                [10, 10, 1],
                [158, 10, 1],
              ],
            }),
          },
        ]
      })
      await click('#roomLab')
      assert.match(await p.innerText('#labSource'), /3$/)
      assert.match(await p.innerText('#labFoot'), /1$/)
      assert.notEqual(await p.innerText('#labRows strong'), '0%')
      await p.selectOption('#labPeriod', '7')
      assert.match(await p.innerText('#labSource'), /2$/)
      await click('[data-lab=miss]')
      await language()
      await click('[data-lab=compare]')
      await language()
      assert.match(await p.innerText('#labRows strong'), /^5% \/ 5%$/)
      await esc()
      assert.deepEqual(
        await p.evaluate(() =>
          calls.filter(([op, cmd]) => (op === 'device' && cmd !== 'poll') || op === 'clean_zone'),
        ),
        [],
      )
      assert.deepEqual(errors, [])
      await p.close()
      console.log('PASS', lang, 'QR / privacy / map / notices')
    }
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
