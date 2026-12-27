// Reproducible practice walk-through. Run with the Vite dev server active.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const args = process.argv.slice(2)
const size = args.find((x) => x.includes('x') && /^\d+x\d+$/.test(x))
const sizes = size ? [size] : ['1440x900', '390x844']
try {
  for (const screen of sizes) {
    const [width, height] = screen.split('x').map(Number)
    const mobile = width <= 500
    const dir = args.includes('--save')
      ? 'artifacts/gameplay/' + (mobile ? 'mobile' : 'desktop')
      : '/tmp/practice-' + screen
    mkdirSync(dir, { recursive: true })
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
    })
    page.setDefaultTimeout(12000)
    page.on('pageerror', (err) => console.error(err))
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 330))
    })
    if (args.includes('--fallback'))
      await page.addInitScript(() =>
        Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 }),
      )
    const time = new Date('2026-12-27T07:30:00Z')
    await page.clock.install({ time })
    await page.clock.pauseAt(new Date(+time + 60000))
    await page.goto('http://localhost:5173/?practiceSeed=1')
    await page.evaluate(() => document.fonts.ready)
    const wait = async (n) => {
      await page.clock.fastForward(n)
      await page.waitForTimeout(62)
      await page.clock.runFor(34)
    }
    const click = async (name) => {
      const btn = page.getByRole('button', { name, exact: true })
      await btn.waitFor({ state: 'attached' })
      await btn.evaluate((b) => b.click())
      await page.waitForTimeout(50)
    }
    async function snap(name, animationTime = 0) {
      if (!name) return
      if (!['06-selection', '07-reveal', '08-six', '09-four', '10-wicket'].includes(name))
        await page.clock.runFor(410)
      await page.evaluate(async (n) => {
        await Promise.all(Array.from(document.images, (i) => i.decode().catch(() => {})))
        for (const anim of document.getAnimations()) {
          if (anim instanceof CSSAnimation && n) {
            anim.pause()
            anim.currentTime = n
          }
          if (!(anim instanceof CSSAnimation) && anim.effect?.getTiming().iterations !== Infinity)
            anim.finish()
        }
      }, animationTime)
      await page.waitForTimeout(245)
      console.log(
        screen,
        name,
        await page.evaluate(() => [
          document.querySelector('.game')?.dataset.phase,
          document.querySelector('.flight')?.dataset.renderer,
          document.body.scrollHeight,
        ]),
      )
      await page.screenshot({ path: dir + '/' + name + '.png' })
    }
    await wait(500)
    await page.mouse.click(1, 1)
    await click('Practice with Bot')
    await wait(400)
    await snap('01-difficulty')
    await click('Easy')
    await wait(540)
    await snap('02-toss')
    await click('Even')
    await wait(1350)
    await snap('03-toss-pick')
    async function ball(n, select, reveal, result, at = 455) {
      await click('Pick ' + n)
      await wait(212)
      await snap(select)
      await wait(333)
      await wait(405)
      await snap(reveal)
      await wait(485)
      if (result) {
        await wait(at - 34)
        await snap(result, at)
      }
      await wait(1500)
      await wait(1220)
    }
    await ball(4)
    await snap('04-role')
    await click('Bat first')
    await wait(1450)
    await snap('05-batting')
    if (!args.includes('--quick')) {
      await ball(6, '06-selection', '07-reveal', '08-six', 395)
      await ball(4, null, null, '09-four', 434)
      await ball(5, null, null, '10-wicket', 565)
      await snap('11-interval')
      await click('Continue')
      await wait(1340)
      await snap('12-bowling')
      await ball(6)
      await ball(2)
      await snap('13-victory', 1150)
      await click('Play again')
      await wait(410)
      await click('Odd')
      await wait(1230)
      await ball(3)
      await click('Bat first')
      await wait(1300)
      await ball(2)
      await click('Continue')
      await wait(1250)
      await ball(1)
      await snap('14-defeat')
    }
    await page.close()
  }
} finally {
  await browser.close()
}
