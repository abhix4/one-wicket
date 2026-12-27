import { chromium } from '@playwright/test'
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const label = process.argv[2] || 'after'
const dir = 'docs/review/' + label
await mkdir(dir, { recursive: true })
const capture = !process.argv.includes('--profile')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  for (const [device, width, height] of [
    ['phone', 390, 844],
    ['desktop', 1440, 900],
  ]) {
    const touch = device === 'phone'
    const ctx = await browser.newContext({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      recordVideo: capture && touch ? { dir: '/tmp/wicket', size: { width, height } } : undefined,
    })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ': ' + new URL(r.url()).pathname)
    })
    await page.addInitScript(() => {
      // Easy bot always picks four. This lives only in this browser context.
      Math.random = () => 0.55
      window.stats = { long: [], frames: [], lobby: 0, renderers: [] }
      new PerformanceObserver((list) => {
        for (const t of list.getEntries()) window.stats.long.push(Math.round(t.duration))
      }).observe({ entryTypes: ['longtask'] })
      let start
      function frame(t) {
        if (!window.stats.lobby && document.querySelector('button.friend')?.offsetWidth)
          window.stats.lobby = Math.round(performance.now())
        const el = document.querySelector('.game')
        if (el?.dataset.phase === 'REVEAL') {
          if (start) window.stats.frames.push(+(t - start).toFixed(2))
          start = t
          const r = document.querySelector('.flight')?.dataset.renderer
          if (r && !window.stats.renderers.includes(r)) window.stats.renderers.push(r)
        } else start = null
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    const button = (name) => page.getByRole('button', { name, exact: true })
    const act = async (name) => button(name)[touch ? 'tap' : 'click']()
    const wait = async (phase) =>
      page.locator('.game[data-phase=' + phase + ']').waitFor({ timeout: 9000 })
    const snap = async (key) => {
      if (capture)
        await page.screenshot({ path: dir + '/' + device + '-' + key + '.jpg', quality: 91 })
    }
    await page.goto('http://localhost:4173/')
    await page.locator('.field-art[data-renderer=webgl]').waitFor({ timeout: 10000 })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForLoadState('networkidle')
    const perf = await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2')
      const r = gl?.getExtension('WEBGL_debug_renderer_info')
      const res = [
        ...performance.getEntriesByType('navigation'),
        ...performance.getEntriesByType('resource'),
      ]
      const sum = (re, key = 'transferSize') =>
        res.reduce((s, t) => s + (re.test(t.name) ? t[key] : 0), 0)
      return {
        renderer: r ? gl.getParameter(r.UNMASKED_RENDERER_WEBGL) : 'unavailable',
        browser: navigator.userAgent,
        bytes: sum(/./),
        js: sum(/\.js/),
        jsDecoded: sum(/\.js/, 'decodedBodySize'),
        images: sum(/\.(svg|webp|png)/),
        videos: sum(/\.(mp4|webm)/),
        controlsMs: window.stats.lobby,
      }
    })
    console.log(device, perf)
    await snap('lobby')
    if (capture) {
      await act('How to play')
      await page.locator('.poster img').evaluate((image) => image.decode())
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getTiming().iterations === 1)
            .map((a) => a.finished.catch(() => {})),
        ),
      )
      await snap('tutorial')
      await page.keyboard.press('Escape')
    }
    await act('Practice with Bot')
    await act('Easy')
    await act('Even')
    await act('Pick 4')
    await wait('ROLE')
    await act('Bat first')
    for (const [i, n] of [6, 4, 3, 4].entries()) {
      await wait('PICK')
      if (capture && !(i % 2)) {
        await page.waitForFunction(() =>
          document.querySelector('.bot-status')?.innerText.includes('Locked in'),
        )
        await snap(i === 0 ? 'play' : 'defense')
      }
      await act('Pick ' + n)
      await wait('REVEAL')
      if (capture && i === 0) {
        await page.waitForTimeout(560)
        await snap('reveal')
      }
      await wait('RESULT')
      if (capture && i === 1) {
        await page.waitForTimeout(400)
        await snap('out')
      }
      if (i === 1) await act('Continue')
    }
    await wait('COMPLETE')
    await page.waitForTimeout(520)
    console.log(await page.locator('.result-sheet').innerText())
    await snap('result')
    const stats = await page.evaluate(() => window.stats)
    const times = stats.frames.sort((a, b) => a - b)
    Object.assign(perf, {
      longTasks: stats.long,
      frames: times.length,
      median: times[Math.floor(times.length / 2)],
      p95: times[Math.floor(times.length * 0.95)],
      renderers: stats.renderers,
      errors,
    })
    console.log(perf)
    if (!capture)
      await writeFile(dir + '/' + device + '.json', JSON.stringify(perf, null, 2) + '\n')
    const video = page.video()
    await ctx.close()
    if (video) await video.saveAs('/tmp/wicket/' + label + '.webm')
    assert.deepEqual(errors, [])
  }
} finally {
  await browser.close()
}
