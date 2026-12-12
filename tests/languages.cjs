const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    for (const agent of ['Windows NT 10.0; Win64; x64', 'X11; Linux x86_64', 'Macintosh; Intel Mac OS X']) {
      const mac = agent.startsWith('Mac')
      const p = await b.newPage({
        locale: 'en-US',
        viewport: { width: 935, height: 640 },
        userAgent: 'Mozilla/5.0 (' + agent + ') AppleWebKit/605.1.15',
      })
      p.setDefaultTimeout(5200)
      const errors = []
      p.on('pageerror', (e) => {
        errors.push(e.message)
        console.error(e)
      })
      const click = (sel) => p.locator(sel).first().click()
      await p.goto(pathToFileURL('ui/index.html').href)
      assert.equal(await p.getAttribute('html', 'lang'), 'en')
      const check = async (name) => {
        const lines = (await p.innerText('body'))
          .split('\n')
          .filter((t) => /[а-яё]/i.test(t) && !t.includes('Русский'))
        assert.deepEqual(lines, [], name + ' · ' + agent + ' · ' + JSON.stringify(lines))
        assert(
          await p.evaluate(
            () =>
              document.querySelector('#nav').getBoundingClientRect().right <=
              document.querySelector('.account').getBoundingClientRect().left,
          ),
        )
      }
      await check('Overview')
      assert.match(await p.textContent('#heroStatus'), /Paused/)
      for (const id of ['map', 'remote', 'insights', 'engineering']) {
        await click('[data-page="' + id + '"]')
        await check(id)
        if (id === 'insights') {
          for (const lens of ['health', 'summary', 'ledger', 'activity']) {
            await click('[data-lens=' + lens + ']')
            await check(lens)
          }
        }
      }
      assert.match(await p.innerText('#eng-lines'), /Battery level/)
      await click('[data-view=actions]')
      await check('Commands')
      await click('[data-page=overview]')
      for (const id of ['connect', 'partsBtn', 'mac', 'advanced', 'myBots']) {
        await click('#' + id)
        await check(id)
        if (id === 'mac') {
          assert.equal(await p.isVisible('#voice'), mac)
          assert.equal(await p.isVisible('#recordMaps'), true)
          assert.equal(await p.isVisible('#away'), mac)
          if (!mac) assert.doesNotMatch(await p.innerText('#macPanel'), /\bMac\b|macOS/)
        }
        if (id === 'connect') {
          await click('[data-tab=local]')
          await check('local')
          await click('[data-tab=qr]')
          await check('QR')
        }
        await p.keyboard.press('Escape')
      }
      assert.equal(
        await p.evaluate(() => localizedError('Команда отклонена, код -42.')),
        'Command rejected, code -42.',
      )
      await click('#mac')
      await p.selectOption('#language', 'ru')
      await p.locator('html[lang=ru] #mac').waitFor()
      await p.reload()
      assert.equal(await p.getAttribute('html', 'lang'), 'ru')
      assert.match(await p.textContent('#heroStatus'), /На паузе/)
      await click('#mac')
      if (!mac) assert.doesNotMatch(await p.innerText('#macPanel'), /\bMac\b|macOS/)
      await p.selectOption('#language', 'en')
      await p.locator('html[lang=en] #mac').waitFor()
      assert.deepEqual(errors, [])
      console.log('PASS · English, Russian, persistence, platform settings · ' + agent)
      await p.close()
    }
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
