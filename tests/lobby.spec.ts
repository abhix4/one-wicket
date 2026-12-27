import { test, expect, type Page } from '@playwright/test'
const sizes = [
  [320, 568],
  [375, 667],
  [375, 812],
  [390, 844],
  [430, 932],
  [568, 320],
  [844, 390],
  [768, 1024],
  [1024, 1366],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
]
const byName = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('fits every target viewport with readable controls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('.match-list').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('.stadium .floodlights')).toHaveCount(2)
  await expect(page.locator('.match .mascot')).toHaveCount(3)
  await expect(page.locator('canvas')).toHaveCount(0)
  const repo = page.getByRole('link', { name: 'One Wicket on GitHub' })
  await expect(repo).toHaveAttribute('href', 'https://github.com/abhix4/one-wicket')
  await expect(repo).toHaveAttribute('target', '_blank')
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(() =>
        page.evaluate(() => [
          document.documentElement.scrollWidth,
          document.documentElement.scrollHeight,
        ]),
      )
      .toEqual([width, height])
    await expect(page.locator('.match strong')).toHaveText([
      'Casual Match',
      'Play a Friend',
      'Practice with Bot',
    ])
    await expect(page.getByText(/rankings?|ranked match|leaderboard/i)).toHaveCount(0)
    await expect(byName(page, 'How to play')).toBeInViewport({ ratio: 0.99 })
    await expect(repo).toBeInViewport({ ratio: 1 })
    const logoEnd = await page
      .locator('.brand span')
      .evaluate((el) => el.getBoundingClientRect().right)
    const repoStart = await repo.evaluate((el) => el.getBoundingClientRect().left)
    expect(logoEnd, `Header overlap at ${width}px`).toBeLessThanOrEqual(repoStart)
    await repo.click({ trial: true })
    await expect(page.locator('.stadium svg.grandstand')).toBeVisible()
    for (const light of await page.locator('.floodlights').all()) await expect(light).toBeVisible()
    for (const n of [6, 3, 1]) {
      await byName(page, 'Bounce ball ' + n).click({ trial: true })
    }
    for (const element of await page
      .locator('.headline h1, .headline p, .match, .casual-setup, footer, .anchor')
      .all()) {
      await expect(element).toBeInViewport({ ratio: 0.99 })
    }
    expect(
      await page
        .locator('.match-copy>span')
        .evaluateAll((els) =>
          els.map((el) =>
            Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)),
          ),
        ),
      String(width),
    ).toEqual([1, 1, 1])
  }
})
test('practice, instructions, focus return and guest data', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const dialog = page.getByRole('dialog')
  await byName(page, 'Practice with Bot').click()
  await expect(dialog).toContainText('Choose your difficulty')
  const setup = byName(page, 'Match setup')
  await setup.click()
  await byName(page, '3').click()
  await page.keyboard.press('Escape')
  await expect(setup).toBeFocused()
  await expect(setup).toContainText('Quick play')
  await expect(dialog).toHaveAccessibleName('Practice with Bot')
  await page.keyboard.press('Escape')
  await expect(byName(page, 'Practice with Bot')).toBeFocused()
  await byName(page, 'Guest profile').click()
  await expect(dialog).toContainText('Guest profile')
  await dialog.getByRole('button', { name: 'How to play' }).click()
  await expect(dialog).toContainText('Chase the score')
  await byName(page, 'Got it').click()
  await expect(dialog).toHaveCount(0)
})
test('sound persists and footer dialogs open and close', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await byName(page, 'Sound').click()
  await page.reload()
  await expect(byName(page, 'Sound')).toHaveAttribute('aria-pressed', 'false')
  for (const title of ['About', 'Terms', 'Privacy', 'Feedback']) {
    await byName(page, title).click()
    await expect(page.getByRole('dialog')).toHaveAccessibleName(title)
    await expect(page.getByRole('dialog')).not.toContainText(/rankings?|ranked match|leaderboard/i)
    await page.keyboard.press('Escape')
  }
})
test('mobile navigation and touch', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  await page.goto('/')
  await byName(page, 'Bounce ball 6').tap()
  await byName(page, 'How to play').tap()
  await byName(page, '3').tap()
  await expect(page.locator('output')).toHaveText('Out!')
  await byName(page, 'Got it').tap()
  await byName(page, 'Open menu').tap()
  const menu = page.getByRole('dialog')
  await expect(menu.locator('.menu-link')).toHaveText(['Play', 'How to play'])
  await menu.getByRole('button', { name: 'Play', exact: true }).tap()
  await expect(menu).toHaveCount(0)
  await byName(page, 'Guest profile').tap()
  await expect(menu).toHaveAccessibleName('Guest profile')
  await menu.getByRole('button', { name: 'How to play' }).tap()
  await expect(menu).toContainText('Chase the score')
  await byName(page, 'Got it').tap()
  await expect(menu).toHaveCount(0)
  await context.close()
})
// The high part of the first arc lasts only a fraction of a second.
// Observe it on animation frames, including on slow software renderers.
function waitForBounce(page: Page) {
  return page.waitForFunction(
    () => Number(getComputedStyle(document.querySelector('.ball-6 .shadow-bed')!).opacity) < 0.8,
    undefined,
    { polling: 'raf', timeout: 5000 },
  )
}

test('single WebGL scene responds to keyboard and survives a context loss', async ({ page }) => {
  const errors: Error[] = []
  page.on('pageerror', (e) => errors.push(e))
  await page.goto('/')
  const stage = page.locator('.field-art')
  await expect(stage).toHaveAttribute('data-renderer', 'webgl', { timeout: 15000 })
  await expect(page.locator('canvas')).toHaveCount(1)
  const six = byName(page, 'Bounce ball 6')
  await six.focus()
  await Promise.all([waitForBounce(page), page.keyboard.press('Enter')])
  await page
    .locator('canvas')
    .evaluate((canvas) =>
      (canvas as HTMLCanvasElement)
        .getContext('webgl2')!
        .getExtension('WEBGL_lose_context')!
        .loseContext(),
    )
  await expect(stage).toHaveAttribute('data-renderer', 'stills')
  await expect(six.locator('img')).toBeVisible()
  expect(errors).toEqual([])
})
test('unavailable WebGL keeps an animated, clickable fallback', async ({ page }) => {
  const errors: Error[] = []
  page.on('pageerror', (e) => errors.push(e))
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type, ...args) {
      if (type.startsWith('webgl')) return null
      return Reflect.apply(getContext, this, [type, ...args])
    } as typeof getContext
  })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const six = byName(page, 'Bounce ball 6')
  await Promise.all([waitForBounce(page), six.click()])
  await expect(six.locator('img')).toBeVisible()
  expect(errors).toEqual([])
})

test('try a shot from the lobby with pointer and keyboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await byName(page, 'How to play').click()
  const example = page.getByRole('group', { name: 'Batting example' })
  await expect(example).toBeInViewport({ ratio: 1 })
  await expect(page.locator('output')).toHaveText('6 runs')
  await example.getByRole('button', { name: '3' }).click()
  await expect(page.locator('output')).toHaveText('Out!')
  await page.keyboard.press('1')
  await expect(example.getByRole('button', { pressed: true })).toHaveText('1')
  await expect(page.locator('output')).toHaveText('1 run')
  await byName(page, 'Got it').click()
  await expect(byName(page, 'How to play')).toBeFocused()
})
