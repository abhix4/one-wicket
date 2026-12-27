// Run against a local production preview or Vite. Raw review sheets stay outside the app.
import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const baseURL = process.env.LOBBY_URL || 'http://localhost:4173'
assert.ok(['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname))
const dir = process.env.REVIEW_DIR || '/tmp/wicket/matrix'
await mkdir(dir, { recursive: true })
const sizes = [
  [320, 568],
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [844, 390],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
]
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const page = await browser.newPage({
    baseURL,
    reducedMotion: 'reduce',
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (!r.ok() && r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
  })
  await page.addInitScript(() => {
    Math.random = () => 0.55
  })
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  const act = (name) => page.getByRole('button', { name, exact: true }).tap()
  async function settle() {
    await page.evaluate(async () => {
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})))
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect.getTiming().iterations === 1)
          .map((a) => a.finished.catch(() => {})),
      )
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    })
  }
  async function inspect(label, targets, matrix = sizes, insets = {}) {
    for (const [width, height] of matrix) {
      await page.setViewportSize({ width, height })
      await settle()
      const info = await page.evaluate(
        ({ targets, insets }) => {
          const { top = 0, bottom = 0, left = 0, right = 0 } = insets
          const boxes = [...document.querySelectorAll(targets)]
            .map((el) => {
              const { x, y, width: w, height: h } = el.getBoundingClientRect()
              return {
                name: el.getAttribute('aria-label') || el.className,
                x,
                y,
                w,
                h,
                button: el.tagName === 'BUTTON',
              }
            })
            .filter((r) => r.w && r.h)
          return {
            out: boxes
              .filter(
                ({ x, y, w, h }) =>
                  x < left - 0.5 ||
                  y < top - 0.5 ||
                  x + w > innerWidth - right + 0.5 ||
                  y + h > innerHeight - bottom + 0.5,
              )
              .map((r) => r.name),
            tooSmall: boxes
              .filter(({ button, w, h }) => button && Math.min(w, h) < 43.99)
              .map((r) => r.name + ' ' + Math.min(r.w, r.h).toFixed(1)),
            over:
              document.querySelector('.panel')?.scrollWidth >
              document.querySelector('.panel')?.clientWidth,
            excess: document.documentElement.scrollWidth - innerWidth,
          }
        },
        { targets, insets },
      )
      if (info.out.length || info.tooSmall.length || info.over || info.excess > 1)
        errors.push({ label, width, height, ...info })
      await page.screenshot({
        path: dir + '/' + label + '-' + width + 'x' + height + '.jpg',
        quality: 88,
      })
    }
  }
  await inspect('lobby', '.guest,.hamburger,.match,.speaker,.ranked,.learn,.main-nav button')
  await act('How to play')
  await page.locator('.poster').waitFor()
  await inspect('guide', '.poster,.try-last,.close')
  await act('Try the last ball')
  await inspect('last', '.lesson-choices button,.close', sizes)
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await act('Play a Friend')
  await page.getByLabel('Room code').fill('ABCD')
  await page.setViewportSize({ width: 390, height: 420 })
  await page.getByLabel('Room code').focus()
  await page.keyboard.type('2345')
  await settle()
  await page.screenshot({ path: dir + '/keyboard.jpg' })
  await act('Close')
  await page.setViewportSize({ width: 390, height: 844 })
  await act('Practice with Bot')
  await act('Easy')
  await act('Even')
  await act('Pick 4')
  await act('Bat first')
  await page.locator('.runs').waitFor()
  await inspect(
    'play',
    '.shot,.runs,.over-info,.instruction,.exit,.speaker,.bot-info',
    sizes.concat([
      [390, 700],
      [390, 780],
      [320, 490],
      [720, 450],
    ]),
  )
  const cdp = await page.context().newCDPSession(page)
  for (const [size, insets] of [
    [[390, 844], { top: 47, bottom: 34 }],
    [[844, 390], { left: 47, right: 47, bottom: 21 }],
  ]) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
    await inspect(
      'cutout',
      '.shot,.runs,.over-info,.instruction,.exit,.speaker,.bot-info',
      [size],
      insets,
    )
  }
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} })
  await page.setViewportSize({ width: 390, height: 844 })
  assert.doesNotMatch(
    await page.locator('meta[name=viewport]').getAttribute('content'),
    /(?:user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*1(?:\D|$))/i,
  )
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 })
  await settle()
  assert.equal(await page.evaluate(() => visualViewport.scale), 2)
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 })
  await settle()
  const zoom = await page.addStyleTag({ content: ':root {font-size:200%!important}' })
  await inspect('zoom', '.shot,.runs,.over-info,.instruction,.exit,.speaker', [
    [390, 844],
    [1280, 720],
  ])
  await zoom.evaluate((el) => el.remove())
  await page.setViewportSize({ width: 390, height: 844 })
  await act('Pick 4')
  await act('Continue')
  await act('Pick 6')
  await page.locator('.result-sheet').waitFor()
  await inspect(
    'result',
    '.result-sheet .gold-button,.replay-links button,.line-score,.result-sheet h1',
  )
  await act('Return home')
  await act('How to play')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addStyleTag({ content: ':root {font-size:200%!important}' })
  await settle()
  await page.screenshot({ path: dir + '/zoom-guide.jpg' })
  await page.keyboard.press('Escape')
  // Delay the entire 3D chunk past first interaction. Compare both versions
  // at the exact same dimensions without pointer hover or focus motion.
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const { promise, resolve } = Promise.withResolvers()
  const pending = page.waitForRequest(/FieldCanvas[-.]/)
  await page.route(/FieldCanvas[-.]/, async (route) => {
    await promise
    await route.continue()
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await pending
  await page.evaluate(() => document.fonts.ready)
  await settle()
  await page.locator('.field-art[data-renderer=stills]').waitFor()
  await page.screenshot({ path: dir + '/svg.png' })
  await act('Practice with Bot')
  await page.getByRole('button', { name: 'Easy', exact: true }).waitFor()
  await page.keyboard.press('Escape')
  resolve()
  await page.locator('.field-art[data-renderer=webgl]').waitFor()
  await settle()
  await page.screenshot({ path: dir + '/webgl.png' })
  console.log(JSON.stringify({ dir, errors }, null, 2))
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
