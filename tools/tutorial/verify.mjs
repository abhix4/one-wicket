// Decode every frame, check audio levels, and save a contact sheet for each cut.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const folder = new URL('../../apps/web/public/tutorial/', import.meta.url)
const sheets = mkdtempSync(tmpdir() + '/four-to-win-review-')
const times = [
  1.56, 4, 5.58, 7.7, 8.67, 10.92, 12.7, 13.39, 14.68, 16, 17.62, 18.59, 19.64, 22.6, 24, 26.2,
  29.16, 32.6, 33.4, 35.33, 36.92, 37.61, 38.42, 39.39, 40.36, 42.66, 43.82, 45.02,
]
const select = times.map((t) => 'eq(n\\,' + Math.round(t * 30) + ')').join('+')
const modes = ['landscape', 'portrait']

function verify(mode, mp4) {
  const name = mode + (mp4 ? '.mp4' : '.webm')
  const file = fileURLToPath(new URL(name, folder))
  const { streams, format } = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]),
  )
  const [picture, sound] = streams
  const size = mp4 ? [1920, 1080] : [1280, 720]
  if (mode === 'portrait') size.reverse()
  assert.deepEqual([picture.width, picture.height], size)
  assert.equal(picture.codec_name, mp4 ? 'h264' : 'vp9')
  assert.equal(picture.pix_fmt, 'yuv420p')
  assert.equal(picture.r_frame_rate, '30/1')
  assert.equal(sound.codec_name, mp4 ? 'aac' : 'opus')
  assert.equal(sound.sample_rate, '48000')
  assert.ok(Math.abs(Number(format.duration) - 46) < 0.05)
  assert.ok(Number(format.size) < 10_000_000)
  if (mp4) {
    const data = readFileSync(file)
    assert.ok(data.indexOf('moov') > 0 && data.indexOf('moov') < data.indexOf('mdat'))
  }
  const sheet = mode === 'portrait' ? 'scale=228:406,tile=7x4' : 'scale=400:225,tile=4x7'
  const args = [
    '-hide_banner',
    '-xerror',
    '-threads',
    '2',
    '-filter_threads',
    '2',
    '-i',
    file,
    '-af',
    'silencedetect=n=-55dB:d=0.25,ebur128=peak=true',
    '-vf',
    'blackdetect=d=0.1:pix_th=0.04',
    '-f',
    'null',
    '-',
  ]
  if (mp4)
    args.push(
      '-an',
      '-vf',
      'select=' + select + ',' + sheet,
      '-frames:v',
      '1',
      '-q:v',
      '2',
      sheets + '/' + mode + '.jpg',
    )
  const { status, stderr } = spawnSync('ffmpeg', args, { encoding: 'utf8' })
  assert.equal(status, 0, stderr.slice(-1500))
  assert.ok(!stderr.includes('black_start:'), name + ' contains black frames')
  const db = Number(stderr.match(/Peak:\s+([-\d.]+) dBFS/)?.[1])
  const loudness = Number(stderr.match(/^\s+I:\s+([-\d.]+) LUFS/m)?.[1])
  const dips = Array.from(stderr.matchAll(/silence_start: ([\d.]+)/g), (m) => Number(m[1]))
  assert.ok(db < 0 && db > -6 && loudness > -26 && loudness < -15)
  // The Opus rendition crosses -55 dB during the intentional end fade. AAC
  // reaches the same threshold too late to log a full quarter-second there.
  assert.equal(dips.length, mp4 ? 1 : 2)
  if (!mp4) assert.ok(dips[1] > 45.65 && dips[1] < 45.8)
  assert.ok(dips[0] > 36.8 && dips[0] < 37.1)
  assert.ok(stderr.includes('silence_end: 37.6'))
  console.log(
    name,
    size.join('x'),
    format.duration + 's',
    format.size + ' B',
    picture.codec_name,
    sound.codec_name,
    loudness + ' LUFS',
    db + ' dBTP',
  )
}

for (const mode of modes) for (const mp4 of [true, false]) verify(mode, mp4)
console.log('Review decoded frames in', sheets)

// Optional uninterrupted real-time playback with an installed H.264-capable Chrome.
// Alternate audible and muted cuts, one of each at a time.
if (process.argv.includes('--play')) {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    for (const pass of [0, 1]) {
      await Promise.all(
        modes.map(async (mode, j) => {
          const muted = pass === j
          const page = await browser.newPage()
          await page.goto(new URL('transcript.txt', folder).href)
          await page.setContent('<video controls src="' + mode + '.mp4"></video>')
          const video = page.locator('video')
          await video.evaluate((v, m) => {
            v.muted = m
            return v.play()
          }, muted)
          await page.waitForFunction(() => document.querySelector('video').ended, undefined, {
            timeout: 65000,
          })
          const result = await video.evaluate((v) => ({
            muted: v.muted,
            time: v.currentTime,
            error: v.error?.code,
            quality: v.getVideoPlaybackQuality().totalVideoFrames,
          }))
          assert.equal(result.muted, muted)
          assert.equal(result.error, undefined)
          assert.ok(Math.abs(result.time - 46) < 0.05 && result.quality > 1300)
          console.log(browser.version(), mode, result)
          await page.close()
        }),
      )
    }
  } finally {
    await browser.close()
  }
}
