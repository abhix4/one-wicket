import { test, expect, type Page } from '@playwright/test'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const movie = /\/tutorial\/(landscape|portrait)\.(mp4|webm)$/
for (const phone of [true, false]) {
  test(`Four to win on ${phone ? 'touch' : 'desktop'} loads one cut, seeks, rotates and releases audio`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 },
      isMobile: phone,
      hasTouch: phone,
      reducedMotion: 'reduce',
    })
    const page = await context.newPage()
    const perform = (name: string) => button(page, name)[phone ? 'tap' : 'click']()
    const requests = new Set<string>(),
      errors: string[] = []
    page.on('request', (r) => {
      if (movie.test(r.url())) requests.add(new URL(r.url()).pathname)
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
    })
    await page.goto('/')
    if (phone) await perform('Sound')
    await perform('How to play')
    const video = page.locator('video')
    await expect(page.locator('.poster')).toBeVisible()
    await expect
      .poll(() =>
        page.locator('.poster img').evaluate((el) => (el as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(300)
    expect(requests.size).toBe(0)
    await perform('Play Four to win, 46 seconds')
    await expect(video).toHaveJSProperty('playsInline', true)
    await expect(video).toHaveJSProperty('muted', phone)
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(0.1)
    await video.evaluate((v: HTMLVideoElement) => v.pause())
    expect(await video.evaluate((v: HTMLVideoElement) => v.duration)).toBeCloseTo(46, 1)
    await perform('English captions')
    await expect(button(page, 'English captions')).toHaveAttribute('aria-pressed', 'true')
    await video.evaluate((v: HTMLVideoElement) => {
      v.currentTime = 35
    })
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.textTracks[0].activeCues?.length))
      .toBe(1)
    await page.setViewportSize(phone ? { width: 844, height: 390 } : { width: 390, height: 844 })
    await expect(video).toHaveJSProperty('paused', true)
    expect(await video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(35, 1)
    await video.evaluate((v: HTMLVideoElement) => v.requestFullscreen())
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true)
    await page.evaluate(() => document.exitFullscreen())
    await video.evaluate((v: HTMLVideoElement) => {
      v.currentTime = 45.5
      return v.play()
    })
    await expect(button(page, 'Replay')).toBeVisible()
    await perform('Replay')
    await expect(video).toHaveJSProperty('paused', false)
    expect(await video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeLessThan(5)
    expect(requests.size).toBe(1)
    expect([...requests][0]).toContain(phone ? '/portrait.' : '/landscape.')
    await page.locator('summary').click()
    await expect(page.locator('.transcript')).toContainText('14 to 13')
    const playing = await video.elementHandle()
    await perform('Try the last ball')
    expect(
      await playing!.evaluate((v: HTMLVideoElement) => v.paused && !v.hasAttribute('src')),
    ).toBe(true)
    await expect(page.locator('video')).toHaveCount(0)
    await perform('Pick 4')
    await expect(button(page, 'Retry')).toBeVisible()
    await perform('Full practice')
    await perform('Easy')
    await expect(page.locator('.game')).toHaveAttribute('data-phase', 'CALL')
    expect(errors).toEqual([])
    await context.close()
  })
}

test('the challenge draws before input, handles a tie and a wicket, and leaves stats untouched', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await button(page, 'How to play').click()
  await page.evaluate(() => {
    Math.random = () => 0.55
  })
  await button(page, 'Try the last ball').click()
  await expect(page.locator('.mini-pitch')).toContainText('Target 14')
  await expect(page.locator('.mini-pitch strong')).toContainText('10')
  for (const n of [1, 2, 3, 4, 5, 6]) {
    await expect(button(page, 'Pick ' + n)).toBeInViewport({ ratio: 1 })
    const box = await button(page, 'Pick ' + n).boundingBox()
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44)
  }
  await page.evaluate(() => {
    Math.random = () => 0.399
  })
  await page.keyboard.press('3')
  await page.keyboard.press('6')
  await expect(page.locator('.explanation')).toContainText('Mira bowled 4')
  await expect(page.locator('.explanation')).toContainText('sudden death')
  await expect(button(page, 'Retry')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('3')
  await expect(page.locator('.explanation')).toContainText('out for 10')
  await button(page, 'Retry').click()
  await page.keyboard.press('6')
  await expect(page.locator('.explanation')).toContainText('Final score 16–13')
  expect(await page.evaluate(() => localStorage.getItem('one-wicket-practice'))).toBeNull()
  await button(page, 'Back to rules').click()
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'How to play')).toBeFocused()
})

test('failed media leaves illustrated rules and the challenge available, Escape closes the panel', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route(movie, (route) => route.abort())
  await page.goto('/')
  await button(page, 'How to play').focus()
  await page.keyboard.press('Enter')
  await button(page, 'Play Four to win, 46 seconds').click()
  await expect(page.getByRole('alert')).toContainText('couldn’t load')
  await expect(page.locator('.short-rules')).toContainText('Sudden death')
  await expect(button(page, 'Try the last ball')).toBeFocused()
  await page.keyboard.press('3')
  await expect(page.locator('output')).toHaveText('Out!')
  await button(page, 'Try the last ball').click()
  await expect(page.locator('.last-ball')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'How to play')).toBeFocused()
})
