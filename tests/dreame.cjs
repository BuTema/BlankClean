const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    for (const locale of ['ru-RU', 'en-US']) {
      const p = await b.newPage({
        locale,
        viewport: locale === 'ru-RU' ? { width: 1200, height: 775 } : { width: 935, height: 640 },
      })
      const errors = []
      p.setDefaultTimeout(4500)
      p.on('pageerror', (e) => {
        errors.push(String(e))
        console.error(e)
      })
      await p.addInitScript(() => {
        let local = false
        const model = 'dreame.vacuum.r502ka'
        const robot = {
          provider: 'dreamehome',
          unit: 'dh0123456789abcdef',
          model,
          mqtt: true,
          status: 9,
          battery: 93,
          area: 1200,
          time: 1140,
          faults: [],
          rooms: [],
          cloud: false,
          hasCloud: false,
          fan: 2,
          mode: 3,
          water: 2,
          brush: 91,
          side: 80,
          filter: 55,
          mop: 40,
        }
        window.activityCalls = []
        window.__TAURI__ = {
          core: {
            invoke: async (op, a = {}) => {
              if (op === 'cloud_privacy') {
                if (a.blocked != null) local = a.blocked
                return { blocked: local, login: 0, maps: 0, dreame: 4 }
              }
              if (op === 'dreame_begin') {
                if (a.account !== 'user@example.invalid' || a.password !== 'synthetic-pass' || local)
                  throw Error('unexpected login')
                if (window.failLogin) throw 'Проверьте аккаунт и регион Dreamehome.'
                return
              }
              if (op === 'qr_read')
                return {
                  provider: 'dreamehome',
                  devices: [
                    { name: 'Robot', model, supported: true },
                    { name: '<img src=x>', model: 'dreame.vacuum.r5039x', supported: false },
                  ],
                }
              if (op === 'pair') {
                if (a.method === 'saved') throw 'Нет сохранённого подключения.'
                if (a.method !== 'dreame' || a.index !== 0 || a.save || a.token || a.ip)
                  throw 'Incorrect provider'
                return { ...robot }
              }
              if (op === 'device') {
                if (a.unit !== robot.unit || local) throw Error('wrong unit')
                window.activityCalls.push(a.op)
                if (a.op === 'poll' || a.op === 'refresh') return { ...robot }
                if (['fan', 'mode', 'water'].includes(a.op)) robot[a.op] = a.value
                else robot.status = { start: 4, pause: 5, resume: 4, stop: 1, home: 6 }[a.op] ?? robot.status
              }
            },
          },
        }
      })
      const shot = async (label) => {
        if (process.env.DH_SHOTS)
          await p.screenshot({ path: process.env.DH_SHOTS + '/' + locale + '-' + label + '.png' })
      }
      const click = (sel) => p.click(sel)
      const enter = async () => {
        await p.fill('#dhAccount', 'user@example.invalid')
        await p.fill('#dhPassword', 'synthetic-pass')
        await click('#dhSubmit')
        assert.equal(await p.inputValue('#dhPassword'), '')
      }
      await p.goto(pathToFileURL('ui/index.html').href)
      if (locale === 'ru-RU') await click('#theme')
      await click('#myBots')
      await click('#catalogTab')
      await p.fill('#modelSearch', 'L50s')
      assert.equal(await p.locator('#modelList button').count(), 8)
      assert.match(await p.textContent('#modelId'), /Dreamehome/)
      await click('#fleetPanel .dismiss')
      await click('#connect')
      await click('[data-tab=dreame]')
      assert(!(await p.isVisible('#saveline')))
      await shot('form')
      if (locale === 'en-US') assert(!/[а-яё]/i.test(await p.innerText('#modal')))
      await p.evaluate(() => (window.failLogin = true))
      await enter()
      assert.match(await p.textContent('#response'), /Dreamehome/)
      await p.evaluate(() => (window.failLogin = false))
      await enter()
      await p.waitForSelector('#dhList button')
      assert.equal(await p.locator('#dhList img').count(), 0)
      assert(await p.locator('#dhList button').last().isDisabled())
      await shot('devices')
      await click('#dhList button:first-child')
      await p.waitForFunction(() => !demo && !$('#modal').open && online && data.provider === 'dreamehome')
      assert(
        !(await p.evaluate(
          () =>
            savedLogin ||
            Object.values(localStorage).some(
              (v) => v.includes('synthetic-pass') || v.includes('user@example'),
            ),
        )),
      )
      assert.deepEqual(await p.evaluate(() => activityCalls), [])
      for (const sel of [
        '[data-page=map]',
        '[data-page=engineering]',
        '[data-page=remote]',
      ])
        assert(!(await p.isVisible(sel)), sel)
      for (const sel of ['#station', '#locate', '#mode', '#fan', '#water']) assert(await p.isVisible(sel), sel)
      assert.equal(await p.textContent('#badge'), 'Dreamehome')
      await p.waitForTimeout(300)
      await shot('overview')
      await click('#connect')
      assert.match(await p.textContent('#pairedInfo'), /MQTT/)
      assert(!(await p.isVisible('#autoLogin')))
      await shot('paired')
      await click('#refresh')
      await click('#close')
      for (const [sel, state] of [
        ['#go', 4],
        ['#go', 5],
        ['#go', 4],
        ['#stop', 1],
        ['#home', 6],
      ]) {
        await click(sel)
        await p.waitForFunction((n) => !busy && !awaiting && data.status === n, state)
      }
      assert.deepEqual(await p.evaluate(() => activityCalls.filter((op) => op !== 'poll')), [
        'refresh',
        'start',
        'pause',
        'resume',
        'stop',
        'home',
      ])
      for (const [sel, op] of [
        ['#fan [data-value="4"]', 'fan'],
        ['#water [data-value="3"]', 'water'],
        ['#mode [data-value="1"]', 'mode'],
        ['#locate', 'locate'],
      ]) {
        await p.waitForFunction(() => !busy && !awaiting)
        await click(sel)
        await p.waitForFunction((n) => !busy && activityCalls.includes(n), op)
      }
      assert.deepEqual(await p.evaluate(() => [data.fan, data.water, data.mode]), [4, 3, 1])
      await p.waitForTimeout(900)
      await shot('controls')
      await click('[data-page=insights]')
      await p.waitForTimeout(600)
      await shot('care')
      await click('[data-page=overview]')
      await click('#mac')
      await click('#privacyTab')
      await p.waitForFunction(() => $('#privacyLink').textContent === 'Dreamehome')
      assert.equal(await p.textContent('#requestCount'), '4')
      await shot('privacy')
      await click('#localOnly')
      await p.waitForFunction(() => privacyUI.blocked && demo)
      await p.keyboard.press('Escape')
      await click('#connect')
      for (const sel of ['[data-tab=dreame]', '[data-tab=qr]']) assert(!(await p.isVisible(sel)))
      assert.deepEqual(errors, [])
      await p.close()
      console.log('PASS · Dreamehome', locale)
    }
  } finally {
    await b.close()
  }
})()
