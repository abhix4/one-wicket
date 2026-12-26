// Real-time browser recording. The capture tap is installed only inside this test context.
import { chromium } from '@playwright/test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'one-wicket-'))
mkdirSync('docs/gameplay', { recursive: true })
const viewport = { width: 1280, height: 720 }
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const context = await browser.newContext({ viewport, recordVideo: { dir, size: viewport } })
  const page = await context.newPage()
  const video = page.video()
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => console.error(e))
  if (process.argv.includes('--fallback'))
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 }),
    )
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (destination, ...args) {
      if (destination === this.context.destination && !window.capture) {
        const bus = this.context.createMediaStreamDestination()
        connect.call(this, bus)
        const recorder = new MediaRecorder(bus.stream, { mimeType: 'audio/webm' })
        const data = []
        recorder.ondataavailable = (e) => data.push(e.data)
        window.capture = async () =>
          new Promise((resolve) => {
            recorder.onstop = () => {
              const reader = new FileReader()
              reader.onload = () => resolve(reader.result.split(',')[1])
              reader.readAsDataURL(new Blob(data))
            }
            recorder.stop()
          })
        window.startAudio = performance.now()
        recorder.start()
      }
      return connect.call(this, destination, ...args)
    }
  })
  await page.goto('http://localhost:5173/?practiceSeed=1')
  const wait = (ms) => page.waitForTimeout(ms)
  const act = async (name, delay = 500) => {
    const button = page.getByRole('button', { name, exact: true })
    await button.waitFor()
    await wait(delay)
    await button.hover()
    await wait(175)
    await button.click()
  }
  const ball = async (n) => {
    await page.locator('[data-phase="PICK"]').waitFor()
    console.log('Choosing', n, await page.locator('.flight').getAttribute('data-renderer'))
    await act('Pick ' + n, 580)
    await page.locator('[data-phase="PICK"]').waitFor({ state: 'detached' })
  }
  await act('Practice with Bot', 1100)
  await act('Easy', 920)
  await act('Even', 850)
  await ball(4)
  await act('Bat first', 1050)
  await ball(6)
  await ball(4)
  await ball(3)
  await ball(1)
  await act('Continue', 1350)
  await ball(5)
  await ball(4)
  await page.locator('[data-phase="COMPLETE"]').waitFor()
  await page.mouse.move(1, 1)
  await wait(2700)
  const audio = join(dir, 'sound.webm')
  const [start, stop] = await page.evaluate(() => [window.startAudio, performance.now()])
  writeFileSync(audio, Buffer.from(await page.evaluate(() => window.capture()), 'base64'))
  await context.close()
  const file = await video.path()
  const duration = (file) =>
    Number(
      execFileSync('ffprobe', [
        '-v',
        'quiet',
        '-show_entries',
        'format=duration',
        '-of',
        'csv=p=0',
        file,
      ]),
    )
  const end = duration(file)
  // Chromium may skip audio packets while drawing frames. Fill the gaps from
  // their timestamps, then align both clocks at the first gesture and the end.
  const offset = Math.round((end * 1000 * start) / stop)
  const audioDuration =
    execFileSync(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-i',
        audio,
        '-af',
        'aresample=async=1:first_pts=0',
        '-ac',
        '1',
        '-ar',
        '8000',
        '-f',
        's16le',
        '-',
      ],
      { maxBuffer: 4000000 },
    ).length / 16000
  const tempo = audioDuration / (end - offset / 1000)
  const mix =
    'aresample=async=1:first_pts=0,atempo=' +
    tempo +
    ',adelay=' +
    offset +
    ':all=1,apad=whole_dur=' +
    end
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    file,
    '-i',
    audio,
    '-af',
    mix,
    '-t',
    String(end),
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-preset',
    'fast',
    '-crf',
    '17',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    'docs/gameplay/practice.mp4',
  ])
} finally {
  await browser.close()
}
