// Capture two independent guests playing on the local development server.
import { chromium } from '@playwright/test'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const root = 'docs/multiplayer'
const dir = mkdtempSync(join(tmpdir(), 'wicket-online-'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const baseURL = process.env.LOBBY_URL || 'http://localhost:5173'
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function player(name, avatar, mobile = false) {
  const viewport = { width: mobile ? 390 : 1280, height: 844 }
  const context = await browser.newContext({
    baseURL,
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    recordVideo: { dir, size: viewport },
  })
  await context.request.post('/api/guest')
  await context.request.put('/api/guest', { data: { name, avatar } })
  if (process.argv.includes('--fallback'))
    await context.addInitScript(() =>
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 }),
    )
  const page = await context.newPage()
  page.setDefaultTimeout(14000)
  page.on('pageerror', (e) => console.error(e.stack))
  const video = page.video()
  const start = Date.now()
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  const folder = root + (mobile ? '/mobile' : '/desktop')
  mkdirSync(folder, { recursive: true })
  const click = (label) => page.getByRole('button', { name: label, exact: true }).click()
  const snap = (key) => page.screenshot({ path: folder + '/' + key + '.png' })
  const phase = (p) =>
    page.waitForFunction((phase) => document.querySelector('.game')?.dataset.phase === phase, p)
  return { page, context, click, phase, start, video, snap }
}
try {
  const a = await player('SilentSix', 'player'),
    b = await player('CoverDrive', 'bat', true)
  const pair = [a, b]
  const phase = async (p) => {
    await Promise.all(pair.map((x) => x.phase(p)))
    console.log(p)
  }
  const shots = async (key, ms = 450) => {
    await wait(ms)
    await Promise.all(pair.map((x) => x.snap(key)))
  }
  await Promise.all(pair.map((x) => x.page.locator('button.friend').click()))
  await shots('01-friend')
  await a.click('Create room')
  await a.page.locator('.invite-code').waitFor()
  await b.page.goto(a.page.url())
  await b.page.getByRole('button', { name: 'Accept & play' }).waitFor()
  await shots('02-invite')
  await b.click('Close')
  await a.click('Leave room')
  await wait(1150)
  const begin = Date.now() - 630
  await a.page.locator('button.casual').click()
  await a.page.locator('.waiting-time').waitFor()
  await wait(650)
  await a.snap('03-search')
  await wait(550)
  await b.page.locator('button.casual').click()
  await b.page.locator('.starting').waitFor()
  await shots('04-found')
  await phase('CALL')
  await shots('05-toss', 620)
  await wait(650)
  await a.click('Even')
  async function turn(x, y, label) {
    await phase('PICK')
    if (label === 'six') await shots('06-first')
    if (label === 'four') await shots('10-chase')
    await wait(680)
    await a.click('Pick ' + x)
    await wait(480)
    await b.click('Pick ' + y)
    await phase('REVEAL')
    if (label === 'toss') return
    const scored = phase('RESULT')
    if (label === 'six') await shots('07-reveal', 335)
    await scored
    if (label === 'wicket') await shots('08-out', 520)
  }
  await turn(4, 2, 'toss')
  await phase('ROLE')
  await wait(1200)
  await a.click('Bat first')
  await turn(6, 3, 'six')
  await turn(2, 2, 'wicket')
  await phase('BREAK')
  await shots('09-interval')
  await turn(1, 4, 'four')
  await turn(5, 5)
  await phase('COMPLETE')
  await shots('11-result', 950)
  await wait(820)
  await b.click('Rematch')
  await shots('12-rematch')
  await wait(720)
  await a.page.getByRole('button', { name: /Accept rematch/ }).click()
  await phase('CALL')
  await wait(850)
  const finish = Date.now()
  await Promise.all(pair.map((x) => x.context.close()))
  const inputs = []
  // The two screencast clocks can drift under software rendering. Fit each
  // track to the wall clock of the shared match before stacking them.
  const tracks = []
  for (const x of pair) {
    const file = await x.video.path()
    const duration = Number(
      execFileSync('ffprobe', [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'csv=p=0',
        file,
      ]),
    )
    const rate = (duration * 1000) / (finish - x.start)
    inputs.push('-ss', String((rate * (begin - x.start)) / 1000), '-i', file)
    const i = tracks.length
    tracks.push('[' + i + ':v]setpts=(PTS-STARTPTS)/' + rate + ',fps=25[v' + i + '];')
  }
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    ...inputs,
    '-filter_complex',
    tracks.join('') +
      '[v0]pad=1290:844:0:0:color=0x082f25[left];[left][v1]hstack=inputs=2:shortest=1',
    '-t',
    String((finish - begin) / 1000),
    '-an',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '17',
    '-preset',
    'fast',
    '-movflags',
    '+faststart',
    root + '/match.mp4',
  ])
  console.log(dir)
} finally {
  await browser.close()
}
