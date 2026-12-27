// Fresh setup and offline series, with a deterministic Easy bot in this browser only.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const dir = process.env.REVIEW_DIR || '/tmp/series/views'
await mkdir(dir, { recursive: true })
const baseURL = process.env.LOBBY_URL || 'http://localhost:4173'
assert.ok(['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname))
const browser = await chromium.launch()
const errors = []
try {
  const p = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  p.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/')) errors.push('Unexpected API in practice')
  })
  await p.addInitScript(() => {
    Math.random = () => 0.55
  })
  await p.goto('/')
  await p.evaluate(() => document.fonts.ready)
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const tap = (name) => btn(name).tap()
  const sizes = [
    [390, 844],
    [320, 568],
    [360, 800],
    [430, 932],
    [844, 390],
    [768, 1024],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [568, 320],
    [375, 722],
  ]
  async function snap(label, selector = '', matrix = sizes) {
    for (const [width, height] of matrix) {
      await p.setViewportSize({ width, height })
      await p.evaluate(async () => {
        await Promise.all([...document.images].map((el) => el.decode().catch(() => {})))
        await Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect.getTiming().iterations === 1)
            .map((a) => a.finished.catch(() => {})),
        )
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      })
      if (label === 'schedule')
        await p.locator('.setup-body').evaluate((el) => (el.scrollTop = el.scrollHeight))
      if (selector) {
        const failure = await p.evaluate((selector) => {
          const bad = []
          for (const b of document.querySelectorAll(selector)) {
            const r = b.getBoundingClientRect()
            if (!r.height) continue
            if (
              r.left < -0.5 ||
              r.right > innerWidth + 0.5 ||
              r.top < -0.5 ||
              r.bottom > innerHeight + 0.5 ||
              Math.min(r.width, r.height) < 43.98
            )
              bad.push([b.getAttribute('aria-label') || b.textContent, r.toJSON()])
          }
          for (const s of document.querySelectorAll('.setup-body,.series-card,.panel')) {
            if (s.scrollWidth > s.clientWidth + 2) bad.push('Overflow ' + s.className)
          }
          return bad
        }, selector)
        if (failure.length) errors.push({ label, width, height, failure })
      }
      await p.screenshot({ path: dir + '/' + label + '-' + width + '.jpg', quality: 90 })
    }
    await p.setViewportSize({ width: 390, height: 844 })
  }
  await snap('lobby', '.casual-setup,.match')
  await tap('Practice with Bot')
  await snap('picker', '.format-entry,.difficulty')
  await tap('Match setup')
  await tap('3')
  await tap('Customize each match')
  await p.getByLabel('Match 2 overs', { exact: true }).selectOption('2')
  await p.getByLabel('Match 3 overs', { exact: true }).selectOption('5')
  await p.locator('.setup-body').evaluate((el) => (el.scrollTop = 0))
  await snap('setup', '.setup-actions button,.setup-box header button')
  await p.locator('.setup-body').evaluate((el) => (el.scrollTop = el.scrollHeight))
  await snap('schedule', '.setup-actions button', [
    [320, 568],
    [390, 844],
    [844, 390],
    [1440, 900],
  ])
  await tap('Apply format')
  await tap('Easy')
  if (!process.env.SETUP_ONLY) {
    for (let m = 0; m < 2; m++) {
      await tap('Even')
      await tap('Pick 4')
      await tap('Bat first')
      if (m === 0) await snap('play', '.shot,.exit,.speaker')
      await tap('Pick 6')
      await tap('Pick 4')
      await tap('Continue')
      await tap('Pick 4')
      await p.getByTestId('series-tally').waitFor()
      const action = m ? 'Play series again' : 'Next match'
      await btn(action).waitFor()
      await snap(m ? 'result' : 'next', '.result-sheet button:not(.overs)')
      await tap(action)
    }
    await btn('Even').waitFor()
  }
  console.log(JSON.stringify({ dir, errors }, null, 2))
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
