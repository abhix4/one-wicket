import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const practice = process.argv.includes('--play')
  for (const number of practice ? [0, 1, 2, 3, 4, 5, 6] : [6, 3, 1]) {
    const size = practice ? 416 : number === 6 ? 960 : 736
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log(msg.text())
    })
    page.on('pageerror', (err) => console.log(err))
    await page.goto(
      'http://localhost:5173/material-proof?ball=' + number + (practice ? '&play' : ''),
    )
    await page.waitForSelector('body[data-ready]', { timeout: 15000 })
    await page.waitForTimeout(500)
    const data = await page.screenshot({ omitBackground: true })
    execFileSync(
      'convert',
      [
        'png:-',
        '-define',
        'webp:lossless=true',
        'apps/web/public/' + (practice ? 'pick-' : 'ball-') + number + '.webp',
      ],
      { input: data },
    )
    await page.close()
  }
} finally {
  await browser.close()
}
