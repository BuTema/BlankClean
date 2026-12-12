const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
;(async () => {
  let b = await chromium.launch({
    args: ['--enable-unsafe-swiftshader'],
    headless: true,
    executablePath: process.env.CHROME_BIN,
  })
  try {
    const page = await b.newPage({ locale: 'ru-RU', viewport: { width: 1150, height: 760 } })
    const errors = []
    page.on('pageerror', (err) => errors.push(err))
    await page.goto(pathToFileURL('ui/index.html').href)
    const click = async (selector) => page.locator(selector).first().click({ timeout: 5000 })
    const state = () => page.locator('#status').textContent()
    for (const [width, height] of [
      [1150, 760],
      [935, 640],
      [1040, 701],
      [1061, 701],
      [1141, 771],
      [1151, 771],
      [1189, 771],
      [1196, 771],
      [1200, 785],
      [1240, 820],
      [1440, 850],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      const fit = await page.evaluate(() => {
        const rect = (sel) => document.querySelector(sel).getBoundingClientRect()
        const panel = document.querySelector('aside')
        return {
          extra: panel.scrollHeight - panel.clientHeight,
          navClear: rect('#nav').right <= rect('.account').left && rect('.brand').right <= rect('#nav').left,
          inside:
            rect('#home').bottom <= rect('aside').bottom &&
            rect('#stats').bottom <= innerHeight &&
            rect('.studio').height > 200,
        }
      })
      assert.deepEqual(
        fit,
        { extra: 0, navClear: true, inside: true },
        width + ' x ' + height + ' ' + JSON.stringify(fit),
      )
    }
    await page.setViewportSize({ width: 935, height: 640 })
    assert(await page.locator('#overview').isVisible())
    assert.equal(await page.locator('#heroStatus').textContent(), await state())
    await click('#theme')
    await page.reload()
    assert.equal(await page.locator('html').getAttribute('data-scheme'), 'night')
    await click('#theme')
    await click('#partsBtn')
    await click('.partImage [data-hardware="2"]')
    assert.match(await page.locator('#explanation').textContent(), /Боковая щётка/)
    await click('#hotSelect [data-hardware="3"]')
    assert.match(await page.locator('#explanation').textContent(), /ИК-кадрам/)
    await page.keyboard.press('Escape')
    assert(!(await page.locator('#partsDialog').isVisible()))
    await click('#quickMap')
    assert(await page.locator('#map').isVisible())
    await click('button[data-page=overview]')
    await page.setViewportSize({ width: 1150, height: 760 })
    await click('#go')
    assert.equal(await state(), 'Сухая и влажная')
    await click('#go')
    assert.equal(await state(), 'На паузе')
    await click('#stop')
    await click('#mode button:first-child')
    assert(await page.locator('#water button').first().isDisabled())
    await click('#fan button:last-child')
    assert.equal(await page.locator('#fanText').textContent(), 'Турбо')
    await click('#target')
    await click('#tilt')
    await click('#plane [data-room="11"] text')
    await click('#plane [data-room="12"] text')
    assert((await page.locator('#subtitle').textContent()).includes('2'))
    await click('#tilt')
    assert(await page.locator('#tilt.selected').isVisible())
    await click('button[data-page=overview]')
    assert.match(await page.locator('#target').textContent(), /2/)
    await click('#go')
    assert.equal(await state(), 'Уборка')
    await click('#stop')
    await click('[data-page="remote"]')
    await click('#arm')
    assert.equal(await state(), 'Ручное управление')
    await page.keyboard.press('KeyW')
    await page.keyboard.press('KeyD')
    await page.keyboard.press('KeyS')
    assert.equal(await state(), 'Ожидание')
    assert.equal(await page.locator('[data-page="service"]').count(), 0)
    await click('[data-page="insights"]')
    await click('[data-lens="health"]')
    assert(await page.isVisible('#health'))
    assert.equal(await page.locator('#items .ring').count(), 4)
    await click('#connect')
    await click('[data-tab="local"]')
    await page.fill('#ip', '192.168.10.2')
    await page.fill('#token', '0'.repeat(32))
    await page.evaluate(
      () =>
        (window.__TAURI__ = {
          core: {
            invoke: async (op, p) => {
              if (op === 'pair') {
                if (p.token.length !== 32) throw Error('token')
                return {
                  status: 1,
                  rooms: [{ id: 11, name: 'Room <safe>' }],
                  ip: p.ip,
                  battery: 17,
                  fw: 'SIM',
                  cloud: false,
                }
              }
              if (op === 'device') {
                if (p.op === 'poll')
                  return { status: 4, battery: 17, rooms: [{ id: 11, name: 'Room <safe>' }] }
                window.sentCommand = p
                return null
              }
            },
          },
        }),
    )
    await click('#link')
    assert.equal(await state(), 'Ожидание')
    await click('button[data-page=map]')
    await click('[data-scope=some]')
    await click('#roomlist button')
    await click('#go')
    assert.deepStrictEqual(await page.evaluate(() => window.sentCommand), {
      op: 'start',
      value: 0,
      rooms: [11],
    })
    await page.waitForTimeout(800)
    await click('#connect')
    await click('#disconnect')
    assert.equal(await state(), 'На паузе')
    assert.deepEqual(errors, [])
    console.log('PASS · layouts, theme, hardware, settings, map, remote, consumables, simulated connection')
  } finally {
    await b.close()
  }
})()
