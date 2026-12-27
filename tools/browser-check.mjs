// Use with the built app on loopback. The standalone Vite preview deliberately
// has no Worker or API proxy. Exercise only the self-contained practice game.
import { chromium, firefox, webkit } from '@playwright/test'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const requireWeb = createRequire(new URL('../apps/web/package.json', import.meta.url))
const { preview } = requireWeb('vite')
const server = await preview({
  configFile: false,
  envFile: false,
  root: new URL('../apps/web/', import.meta.url).pathname,
  preview: { host: '127.0.0.1', port: 0 },
})
const baseURL = 'http://127.0.0.1:' + server.httpServer.address().port
try {
  for (const [kind, opts] of [
    [chromium, { channel: 'chrome' }],
    [webkit, {}],
    [firefox, {}],
  ]) {
    const browser = await kind.launch(opts)
    try {
      const page = await browser.newPage({
        baseURL,
        viewport: { width: 390, height: 844 },
        reducedMotion: 'reduce',
      })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (event) => {
        if (event.type() === 'error') errors.push(event.text())
      })
      page.on('requestfailed', (request) => {
        // Seeking, switching to the poster or closing the dialog can cancel
        // a pending media range. Playback and seeking are checked separately.
        if (request.resourceType() !== 'media')
          errors.push(new URL(request.url()).pathname + ' ' + request.failure()?.errorText)
      })
      page.on('request', (r) => {
        if (new URL(r.url()).pathname.startsWith('/api/')) errors.push('API needed')
      })
      page.on('response', (r) => {
        if (r.status() >= 400) errors.push(new URL(r.url()).pathname + ' ' + r.status())
      })
      await page.addInitScript(() => {
        Math.random = () => 0.55
      })
      await page.goto('/')
      const button = (name) => page.getByRole('button', { name, exact: true })
      async function key(name) {
        const el = button(name)
        await el.waitFor()
        if (kind === chromium) {
          for (
            let tab = 0;
            tab < 32 && !(await el.evaluate((b) => b === document.activeElement));
            tab++
          )
            await page.keyboard.press('Tab')
          assert.ok(await el.evaluate((b) => b === document.activeElement), 'Tab to ' + name)
          assert.notEqual(await el.evaluate((b) => getComputedStyle(b).outlineStyle), 'none', name)
        } else await el.focus()
        await page.keyboard.press('Enter')
      }
      await key('Practice with Bot')
      await key('Match setup')
      await key('5')
      if (kind === chromium) {
        const selected = button('5')
        const background = () => selected.evaluate((el) => getComputedStyle(el).backgroundColor)
        const resting = await background()
        await selected.hover()
        assert.equal(await background(), resting, 'Keep selected option contrast on hover')
      }
      await key('3 overs')
      assert.match(await page.locator('.setup-banner').innerText(), /18 balls/)
      await key('Customize each match')
      await key('Increase Match 3 overs')
      assert.equal(await page.getByLabel('Match 3 overs', { exact: true }).inputValue(), '4')
      await key('Reset')
      await key('Apply format')
      assert.match(await button('Match setup').innerText(), /Quick play/)
      await key('Easy')
      await key('Even')
      await key('Pick 4')
      await key('Bat first')
      await key('Pick 4')
      await key('Continue')
      await key('Pick 6')
      await page.locator('.result-sheet').waitFor()
      const heading = page.locator('.result-sheet h1')
      assert.ok(await heading.evaluate((h) => h === document.activeElement))
      assert.match(await heading.ariaSnapshot(), /heading "You lost"/)
      assert.equal(await page.locator('#match-outcome').getAttribute('role'), 'status')
      assert.match(await page.locator('.result-sheet').innerText(), /Chotu won by 1 wicket/)
      await key('Return home')
      const sources = []
      page.on('request', (r) => {
        if (/\.(mp4|webm)$/.test(r.url())) sources.push(new URL(r.url()).pathname)
      })
      for (const phone of [true, false]) {
        await page.setViewportSize(
          phone ? { width: 390, height: 844 } : { width: 1280, height: 720 },
        )
        await key('How to play')
        await key('Play Four to win, 46 seconds')
        const video = page.locator('video')
        await page.waitForFunction(
          () =>
            document.querySelector('video')?.currentTime > 0.1 ||
            document.querySelector('video')?.error,
        )
        assert.equal(await video.evaluate((v) => v.error?.message), undefined)
        await video.evaluate((v) => {
          v.pause()
          v.currentTime = 37
        })
        await key('English captions')
        await page.waitForFunction(() => document.querySelector('video').textTracks[0].cues?.length)
        await page.waitForFunction(() => !document.querySelector('video').seeking)
        assert.equal(Math.round(await video.evaluate((v) => v.currentTime)), 37)
        await page.keyboard.press('Escape')
        await video.waitFor({ state: 'detached' })
      }
      console.log(
        kind.name(),
        browser.version(),
        'keyboard setup, practice, film, captions, seek and close',
        [...new Set(sources)],
        'errors',
        errors,
      )
      assert.deepEqual(errors, [])
    } catch (e) {
      console.error(kind.name(), e.message)
      process.exitCode = 1
    } finally {
      await browser.close()
    }
  }
} finally {
  await server.close()
}
