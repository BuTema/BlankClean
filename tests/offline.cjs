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
    p.setDefaultTimeout(4800)
    p.on('pageerror', (err) => {
      errors.push(err)
      console.error(err)
    })
    await p.addInitScript(() => {
      const mock = (window.mock = {
        unit: 'ac000002',
        model: 'xiaomi.vacuum.ov71gl',
        ip: '192.168.10.8',
        status: 9,
        battery: 98,
        area: 420,
        time: 157,
        rooms: [
          { name: 'Кухня', id: 10 },
          { name: 'Гостиная', id: 11 },
        ],
        mode: 1,
        fan: 1,
        times: 2,
        water: 0,
        fw: 'SIM',
        cloud: false,
        hasCloud: true,
      })
      window.calls = []
      window.__TAURI__ = {
        event: { listen: async () => {} },
        core: {
          invoke: async (op, args = {}) => {
            calls.push([op, args.op])
            if (op === 'pair' || args.op === 'poll') return { ...mock }
            if (op === 'map_access') {
              mock.cloud = args.enabled
              return
            }
            if (op === 'fetch_map')
              return {
                png: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvpmQAAAABJRU5ErkJggg==',
                scene: { ...atlas.sample, sample: false, stamp: 999 },
              }
            if (op === 'plan_report') return { 1: { bytes: 57, keys: ['obj_name'] } }
          },
        },
      }
    })
    const click = (s) => p.locator(s).first().click()
    const shot = async (n) => {
      if (process.env.BLANKCLEAN_PREVIEWS) {
        await p.waitForTimeout(300)
        await p.screenshot({ path: process.env.BLANKCLEAN_PREVIEWS + '/' + n + '.png' })
      }
    }
    const local = async () =>
      assert(
        await p.evaluate(
          () =>
            !calls.some(
              ([op, c]) =>
                ['map_access', 'fetch_map', 'qr_begin', 'clean_zone'].includes(op) ||
                (op === 'device' && c !== 'poll'),
            ),
        ),
      )
    const start = async () => {
      await p.waitForFunction(() => !demo && online && !authBusy)
      await click('#quickMap')
    }
    const remove = async () => {
      await click('#managePlan')
      await click('#removePlan')
      await click('#doAction')
      await p.locator('#empty').waitFor()
    }
    await p.goto(pathToFileURL('ui/index.html').href)
    await start()
    await shot('no-plan')
    await click('[data-scope=some]')
    await click('#roomlist button')
    assert.deepEqual(await p.evaluate(() => selected), [10])
    await shot('wifi-rooms')
    await click('[data-scope=all]')
    await click('#choosePlan')
    await shot('plan-options')
    await click('#mapReport')
    await p.locator('#mapFields p').first().waitFor()
    assert.match(await p.textContent('#mapFields'), /obj_name/)
    await click('#mapDiagnostics .dismiss')
    await p.setInputFiles('#planFile', { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('bad') })
    await p.locator('#planError:not(:empty)').waitFor()
    const pic = await p.evaluate(() => {
      const c = document.createElement('canvas'),
        ctx = c.getContext('2d')
      c.width = 640
      c.height = 340
      for (const [x, y, w, h, k] of [
        [0, 0, 640, 340, '#475569'],
        [5, 5, 280, 330, '#bcd6ee'],
        [290, 5, 345, 330, '#d7e4d1'],
        [280, 225, 25, 60, '#d7e4d1'],
      ]) {
        ctx.fillStyle = k
        ctx.fillRect(x, y, w, h)
      }
      return c.toDataURL().split(',')[1]
    })
    await p.setInputFiles('#planFile', {
      name: 'plan.png',
      mimeType: 'image/png',
      buffer: Buffer.from(pic, 'base64'),
    })
    await p.locator('#plane img').waitFor()
    await shot('local-plan')
    await click('#roomLab')
    await click('#addPin')
    await click('#labCanvas')
    await click('[data-lab=heat]')
    await click('#labRows button')
    await click('#useRooms')
    assert.deepEqual(await p.evaluate(() => selected), [10])
    await click('[data-scope=all]')
    assert(await p.locator('#atlasTools').isHidden())
    await local()
    await p.reload()
    await start()
    await p.locator('#plane img').waitFor()
    assert.match(await p.textContent('#subtitle'), /Снимок/)
    await click('#roomLab')
    await click('[data-lab=heat]')
    assert.equal(await p.locator('#labRows button').count(), 1)
    await p.keyboard.press('Escape')
    assert(await p.isDisabled('#zone'))
    await local()
    await p.evaluate(async () => {
      mock.unit = 'ac000003'
      await pair('switch')
    })
    await p.waitForFunction(() => data.unit === 'ac000003' && !mapSrc)
    await click('#choosePlan')
    await p.waitForFunction(() => !$('#pickPlan').disabled)
    assert(await p.locator('#removePlan').isHidden())
    await click('#mapOptions .dismiss')
    await p.evaluate(async () => {
      mock.unit = 'ac000002'
      await pair('switch')
    })
    await p.locator('#plane img').waitFor()
    await remove()
    await local()
    await click('#connect')
    await click('#mapAccess')
    await click('#close')
    await p.locator('#arena canvas').waitFor()
    await p.waitForFunction(() => !$('#zone').disabled)
    assert.equal(await p.evaluate(() => brain.storeMap('plan.' + data.unit, 'get')), undefined)
    await click('#managePlan')
    await shot('save-plan')
    await click('#savePlan')
    await p.locator('#mapOptions').waitFor({ state: 'hidden' })
    await click('#connect')
    await click('#mapAccess')
    await click('#close')
    await p.waitForFunction(() => !data.cloud && offline.active)
    assert(await p.isDisabled('#zone'))
    await p.reload()
    await start()
    await p.waitForFunction(() => offline.active)
    assert.match(await p.textContent('#subtitle'), /Копия/)
    assert(await p.isDisabled('#zone'))
    assert.equal(await p.locator('#sceneLabels button').count(), 0)
    const copy = await p.evaluate(() => brain.storeMap('plan.' + data.unit, 'get'))
    assert(!copy.scene.stamp && !copy.scene.bot && !copy.scene.path.length)
    await click('#theme')
    await shot('copy3d')
    await click('#tilt')
    assert(await p.isDisabled('#zone'))
    await click('[data-scope=some]')
    await click('#roomlist button')
    await shot('copy-flat')
    await remove()
    await p.evaluate(async () => {
      const id = Date.now() - 960000
      localStorage.setItem(
        'bc4.runs.unit' + data.unit,
        JSON.stringify({ ledger: [{ id, route: true, time: 1000, area: 500 }] }),
      )
      await brain.storeMap('unit' + data.unit + '.' + id, 'put', { ...atlas.sample, sample: false })
    })
    await local()
    await p.reload()
    await start()
    await p.waitForFunction(() => offline.active)
    assert.match(await p.textContent('#subtitle'), /Из истории/)
    assert(await p.isDisabled('#zone'))
    await local()
    assert.deepEqual(errors, [])
    console.log(
      'PASS · Wi-Fi rooms and report, image validation, per-unit restore and delete, opt-in 3D copy, offline restart, route fallback, zones locked',
    )
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
