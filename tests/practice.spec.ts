import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const state = (page: Page, expected: string) =>
  expect(page.locator('.game')).toHaveAttribute('data-phase', expected)
async function open(page: Page, seed = 1, reducedMotion = true, track = false) {
  const start = new Date('2026-12-27T00:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(+start + 60000))
  await page.emulateMedia({ reducedMotion: reducedMotion ? 'reduce' : 'no-preference' })
  await page.goto('/?practiceSeed=' + seed)
  await button(page, 'Practice with Bot').click()
  if (track) await page.getByRole('checkbox').check()
  await button(page, 'Easy').click()
  await state(page, 'CALL')
  await expect(page.locator('.bot-info .mascot-figure')).toHaveAttribute('data-character', 'chotu')
}
async function advance(page: Page, n = 1500) {
  await page.clock.fastForward(n)
  await page.clock.runFor(34)
  await page.waitForTimeout(44)
}
async function play(
  page: Page,
  n: number,
  phase = 'PICK',
  method: 'click' | 'tap' | 'key' = 'click',
) {
  await state(page, 'PICK')
  await advance(page, 1250)
  await expect(page.locator('.bot-status')).toContainText('Locked in')
  await expect(page.locator('.bot-info .mascot-figure')).toHaveAttribute('data-mood', 'ready')
  if (method === 'key') await page.keyboard.press(String(n))
  else await button(page, 'Pick ' + n)[method]()
  await state(page, 'LOCKED')
  await expect(button(page, 'Pick ' + n)).toBeDisabled()
  await page.keyboard.press(String(n === 1 ? 6 : 1))
  await advance(page)
  await state(page, 'REVEAL')
  await expect(page.locator('.reveal-text')).toContainText('You picked ' + n)
  await advance(page)
  if (phase !== 'ROLE') {
    await state(page, 'RESULT')
    await advance(page)
  }
  await state(page, phase)
}
async function start(page: Page, role: 'Bat' | 'Bowl') {
  await button(page, 'Even').click()
  await play(page, 4, 'ROLE', 'key')
  await expect(page.getByRole('heading', { name: 'You won the toss!' })).toBeVisible()
  await button(page, role + ' first').click()
  await state(page, 'PICK')
}
test('bat first, boundaries, defend, rematch, lose, switch opponents and exit', async ({
  page,
}) => {
  await open(page, 1, true, true)
  await start(page, 'Bat')
  await expect(page.locator('.instruction h2')).toHaveText('Choose your shot')
  await expect(page.locator('.over [aria-current]')).toHaveAccessibleName('Ball 1, Current')
  await button(page, 'Pick 2').hover()
  await expect(page.locator('.seat-0 img')).toHaveAttribute('src', '/pick-2.svg')
  await play(page, 6, 'PICK', 'key')
  await expect(page.locator('.seat-0 img')).toHaveCount(0)
  await expect(page.locator('.over [aria-current]')).toHaveAccessibleName('Ball 2, Current')
  await play(page, 4)
  await expect(page.locator('.runs strong')).toHaveText('10')
  await play(page, 5, 'BREAK')
  await expect(page.locator('.intermission')).toContainText('Chotu needs 11 to win.')
  await button(page, 'Continue').click()
  await expect(page.locator('.instruction h2')).toHaveText('Predict their shot')
  await play(page, 6)
  await play(page, 2, 'COMPLETE')
  await expect(page.locator('.result-sheet')).toContainText('You won by 9 runs.')
  await expect(page.locator('.scorecard')).toContainText('2 boundaries')
  await button(page, 'Play again').click()
  await button(page, 'Odd').click()
  await play(page, 3, 'ROLE')
  await button(page, 'Bat first').click()
  await play(page, 2, 'BREAK')
  await advance(page, 5100)
  await state(page, 'PICK')
  await play(page, 1, 'COMPLETE')
  // A six chasing one on the first ball is a decisive loss.
  await expect(page.getByRole('heading', { name: 'You lost' })).toBeFocused()
  await expect(page.locator('.result-sheet')).toContainText('Chotu won by 1 wicket.')
  await expect(page.locator('.finish-line')).toHaveText('Chase complete with 5 balls left.')
  await button(page, 'Change difficulty').click()
  await expect(page.locator('.practice-total')).toHaveText('1W · 1L')
  await page.getByRole('checkbox').uncheck()
  await expect(page.locator('.practice-total')).toHaveCount(0)
  await button(page, 'Hard').click()
  await expect(page.locator('.bot-info')).toContainText('Hard bot')
  await button(page, 'Exit match').click()
  await button(page, 'Keep playing').click()
  await state(page, 'CALL')
  await page.keyboard.press('Escape')
  await button(page, 'Leave match').click()
  await expect(button(page, 'Practice with Bot')).toBeVisible()
})
test('first innings and the final pick explain a one-run defeat', async ({ page }) => {
  await open(page)
  await start(page, 'Bowl')
  await expect(page.locator('.batting-info strong')).toHaveText('You’re bowling')
  await play(page, 6)
  await play(page, 1, 'BREAK')
  await button(page, 'Continue').click()
  await expect(page.locator('.instruction p')).toHaveText('You need 5 from 6 balls to win.')
  await play(page, 3)
  await expect(page.locator('.instruction p')).toHaveText('You need 2 from 5 balls to win.')
  await play(page, 1, 'COMPLETE')
  await expect(page.getByRole('heading', { name: 'So close!' })).toBeFocused()
  await expect(page.locator('#match-outcome')).toContainText('Chotu won by 1 run.')
  await expect(page.locator('.finish-line')).toHaveText('You were out on ball 2.')
})
test('bowl first, chase, toggle sound, and return to the lobby', async ({ page }) => {
  await open(page)
  await start(page, 'Bowl')
  await button(page, 'Sound').click()
  await expect(button(page, 'Sound')).toHaveAttribute('aria-pressed', 'false')
  await play(page, 4, 'BREAK')
  await expect(page.locator('.intermission')).toContainText('You need 1 to win.')
  await button(page, 'Continue').click()
  await play(page, 2, 'COMPLETE')
  await expect(page.locator('.result-sheet')).toContainText('You won by 1 wicket.')
  expect(await page.evaluate(() => localStorage.getItem('one-wicket-practice'))).toBeNull()
  await button(page, 'Return home').click()
  await expect(button(page, 'Sound')).toHaveAttribute('aria-pressed', 'false')
})
test('bot calls its own role after winning toss and exit pauses the reveal', async ({ page }) => {
  await open(page)
  await button(page, 'Odd').click()
  await play(page, 2, 'ROLE')
  await expect(page.locator('.toss')).toContainText('Chotu chose to bat first.')
  await advance(page, 2800)
  await expect(page.locator('.instruction')).toContainText('Predict their shot')
  await button(page, 'Pick 5').click()
  await button(page, 'Exit match').click()
  await advance(page, 8000)
  await state(page, 'LOCKED')
  await button(page, 'Keep playing').click()
  await advance(page)
  await state(page, 'REVEAL')
})
async function firstTieBreak(page: Page) {
  await open(page)
  await start(page, 'Bat')
  await play(page, 4, 'BREAK')
  await button(page, 'Continue').click()
  await play(page, 1, 'SUDDEN_DEATH')
  await expect(page.locator('.intermission')).toContainText('One delivery each')
  await button(page, 'Continue').click()
  await expect(page.locator('.scoreboard li')).toHaveCount(1)
  await play(page, 5, 'BREAK')
  await button(page, 'Continue').click()
}
test('the first tie-break fits alongside both innings after rotation', async ({ page }) => {
  await firstTieBreak(page)
  await play(page, 6, 'COMPLETE')
  await page.clock.resume()
  await expect(page.locator('.result-sheet')).toHaveCSS('opacity', '1')
  const rows = page.locator('.line-score')
  await expect(rows).toHaveCount(4)
  for (const [width, height] of [
    [1024, 768],
    [375, 722],
    [320, 568],
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height })
    for (const item of [
      rows.first(),
      rows.last(),
      button(page, 'Play again'),
      button(page, 'Return home'),
    ]) {
      await expect(item).toBeInViewport({ ratio: 0.99 })
    }
    if (process.env.REVIEW_DIR)
      await page.screenshot({ path: process.env.REVIEW_DIR + '/tie-' + width + '.jpg' })
  }
})
test('tied scores trigger repeated one-ball rounds', async ({ page }) => {
  await firstTieBreak(page)
  await play(page, 1, 'SUDDEN_DEATH')
  await button(page, 'Continue').click()
  await play(page, 6, 'BREAK')
  await button(page, 'Continue').click()
  await play(page, 4, 'COMPLETE')
  await page.clock.resume()
  await expect(page.locator('.result-sheet')).toHaveCSS('opacity', '1')
  await expect(page.locator('.line-score')).toHaveCount(6)
  await expect(page.locator('.result-sheet')).toContainText('You won by 6 runs in sudden death.')
  await expect(page.locator('.score-hint')).toContainText('2 tie-breaks')
  await page.setViewportSize({ width: 320, height: 568 })
  await expect(page.locator('.line-score').last()).toBeInViewport({ ratio: 0.99 })
  await expect(button(page, 'Return home')).toBeInViewport({ ratio: 0.99 })
  const scores = page.getByRole('region', { name: 'Innings scores' })
  await scores.focus()
  await page.keyboard.press('Home')
  await expect(page.locator('.line-score').first()).toBeInViewport({ ratio: 0.99 })
})
test('mobile touch with no WebGL uses the same rules', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  const page = await context.newPage()
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 }),
  )
  await open(page, 1, false)
  await button(page, 'Even').tap()
  await expect(page.locator('.flight')).toHaveAttribute('data-renderer', 'stills')
  await play(page, 4, 'ROLE', 'tap')
  await button(page, 'Bowl first').tap()
  await play(page, 4, 'BREAK', 'tap')
  await button(page, 'Continue').tap()
  await play(page, 2, 'COMPLETE', 'tap')
  await button(page, 'Return home').tap()
  await expect(button(page, 'Practice with Bot')).toBeVisible()
  await context.close()
})
test('all practice opponents fit on short landscape phones', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 568, height: 320 })
  await page.goto('/')
  await button(page, 'Practice with Bot').click()
  for (const name of ['Easy', 'Medium', 'Hard']) {
    await expect(button(page, name)).toBeInViewport({ ratio: 1 })
  }
  await expect(page.getByRole('checkbox')).toBeInViewport({ ratio: 1 })
})
test('all six selectors and the scoreboard stay inside the viewport', async ({ page }) => {
  await open(page)
  await start(page, 'Bat')
  await expect(page.locator('canvas')).toHaveCount(0)
  for (const [width, height] of [
    [320, 568],
    [360, 800],
    [568, 320],
    [700, 850],
    [375, 812],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.shot')).toHaveCount(6)
    const boxes = await page
      .locator('.shot,.runs,.over-info,.batting-info,.instruction,.exit')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    const targets = await page
      .locator('.shot,.speaker,.exit')
      .evaluateAll((hits) =>
        hits.map((hit) =>
          Math.min(hit.clientWidth + hit.clientLeft * 2, hit.clientHeight + hit.clientTop * 2),
        ),
      )
    expect(targets).toHaveLength(8)
    expect(Math.min(...targets), String(width)).toBeGreaterThanOrEqual(44)
    for (const [i, rect] of boxes.entries()) {
      expect(rect.left).toBeGreaterThanOrEqual(0)
      expect(rect.right).toBeLessThanOrEqual(width + 1)
      expect(rect.bottom).toBeLessThanOrEqual(height + 1)
      for (const b of boxes.slice(i + 1)) {
        expect(
          rect.right <= b.left ||
            b.right <= rect.left ||
            rect.bottom <= b.top ||
            b.bottom <= rect.top,
          JSON.stringify([width, rect, b]),
        ).toBeTruthy()
      }
    }
    expect(await page.evaluate(() => document.body.scrollHeight)).toBe(height)
  }
})
