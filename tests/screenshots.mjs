import { chromium } from '@playwright/test'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const sizes = [
  '1440x900',
  '390x844',
  '320x568',
  '375x812',
  '430x932',
  '768x1024',
  '844x390',
  '1280x720',
  '1920x1080',
]
try {
  const selected = process.argv.slice(2).filter((s) => /^\d+x\d+$/.test(s))
  const fallback = process.argv.includes('--still')
  const scratch = process.argv.includes('--scratch')
  const dir = scratch ? '/tmp' : 'docs/screenshots'
  const page = await browser.newPage({
    reducedMotion: fallback ? 'reduce' : 'no-preference',
    deviceScaleFactor: 1,
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  page.on('pageerror', (e) => console.error(e))
  const port = process.argv.includes('--build') ? 4173 : 5173
  await page.goto(process.env.LOBBY_URL || 'http://localhost:' + port + '/')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForSelector(fallback ? '[data-renderer=stills]' : '[data-renderer=webgl]', {
    timeout: 15000,
  })
  for (const size of selected.length ? selected : sizes) {
    const [width, height] = size.split('x').map(Number)
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(650)
    console.log(
      size,
      await page.evaluate(() => [
        document.body.scrollWidth,
        document.body.scrollHeight,
        document.querySelector('.field-art').dataset.renderer,
      ]),
    )
    await page.screenshot({
      path: dir + '/one-wicket-' + size + '.png',
      fullPage: true,
      animations: 'disabled',
    })
    if (process.argv.includes('--dialogs')) {
      for (const control of ['.ranked', '.view-all', '.guest', '.rules']) {
        if (control === '.rules')
          await page.getByRole('button', { name: 'How to play', exact: true }).click()
        else await page.locator(control).click()
        await page.waitForTimeout(400)
        await page.screenshot({ path: dir + '/one-wicket-' + size + control + '.png' })
        await page.keyboard.press('Escape')
      }
      await page.mouse.move(0, 0)
    }
  }
} finally {
  await browser.close()
}
