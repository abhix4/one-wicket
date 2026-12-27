// Node 24+, Playwright Chromium and FFmpeg. No HTTP server or gameplay hooks.
import { chromium } from '@playwright/test'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = fileURLToPath(new URL('../../apps/web/', import.meta.url))
const app = createRequire(web + 'package.json')
const { build } = app('vite')
const dest = web + 'public/tutorial/'
const temp = mkdtempSync(tmpdir() + '/four-to-win-')
const review = process.argv.includes('--proof')
const remix = process.argv.includes('--remix')
const proof = [
  1.7, 2.48, 2.86, 3.53, 4.86, 5.91, 7.5, 9.85, 10.9, 11.95, 13.29, 14.6, 15.97, 17.39, 18.64,
  19.61, 20.5, 22.35, 24.44, 26.2, 27.45, 29.98, 32.6, 33.6, 35.34, 36.7, 38.3, 39.31, 40.38, 42,
  44.98, 37.37, 37.5, 37.56, 37.6, 37.65, 37.72, 37.9, 39.47, 5.1, 10.44, 34.92, 36.33,
]
const modes = ['landscape', 'portrait']

execFileSync('pnpm', ['--filter', '@one-wicket/game-engine', 'test', 'src/tutorial.test.ts'], {
  stdio: 'inherit',
})
// Build the game's actual React components, trajectories, audio synthesizer and
// pure engine with a private film entry point. Nothing is served to other clients.
const bundle = await build({
  root: web,
  configFile: false,
  envFile: false,
  logLevel: 'error',
  resolve: {
    alias: {
      react: resolve(web, 'node_modules/react'),
      'react-dom': resolve(web, 'node_modules/react-dom'),
    },
  },
  build: {
    write: false,
    copyPublicDir: false,
    target: 'es2022',
    lib: {
      entry: fileURLToPath(new URL('film.mjs', import.meta.url)),
      name: 'Film',
      formats: ['iife'],
    },
  },
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
})
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  await page.addScriptTag({ content: bundle[0].output[0].code })
  const { duration, fps, rate } = await page.evaluate(async (assets) => Film.prepare(assets), {
    balls: Array.from({ length: 7 }, (_, j) =>
      readFileSync(web + 'src/assets/pick-' + j + '.svg', 'utf8'),
    ),
    font: readFileSync(
      web + 'node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2',
      'base64',
    ),
  })
  const input = await page.evaluate(() => Film.soundtrack())
  const audio = temp + '/mix.pcm'
  const pcm = ['-f', 's16le', '-ar', String(rate), '-ac', '1']
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      ...pcm,
      '-i',
      '-',
      '-af',
      'volume=4.15,alimiter=limit=0.74:attack=3:release=77:level=false:latency=true',
      ...pcm,
      audio,
    ],
    { input: Buffer.from(input, 'base64') },
  )
  for (const mode of modes) {
    const file = temp + '/' + mode
    if (remix) {
      // Sound-only revisions preserve the existing encoded frames exactly.
      for (const suffix of ['.mp4', '.webm']) {
        const codec =
          suffix === '.mp4'
            ? ['-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart']
            : ['-c:a', 'libopus', '-b:a', '80k']
        execFileSync('ffmpeg', [
          '-v',
          'error',
          '-i',
          dest + mode + suffix,
          ...pcm,
          '-i',
          audio,
          '-map',
          '0:v:0',
          '-map',
          '1:a:0',
          '-c:v',
          'copy',
          ...codec,
          file + suffix,
        ])
      }
      continue
    }
    const size = await page.evaluate((mode) => Film.setup(mode), mode)
    const frame = async (time, poster = false) =>
      Buffer.from(
        await page.evaluate(([t, poster]) => Film.draw(t, poster), [time, poster]),
        'base64',
      )
    writeFileSync(file + '.webp', await frame(1.7, true))
    if (review) {
      for (const [j, time] of proof.entries())
        writeFileSync(file + '-' + String(j).padStart(2, '0') + '.png', await frame(time))
      console.log('Proofs in', temp)
      continue
    }
    const output = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-threads',
        '2',
        '-f',
        'image2pipe',
        '-c:v',
        'png',
        '-r',
        String(fps),
        '-i',
        '-',
        ...pcm,
        '-i',
        audio,
        '-metadata',
        'title=Four to win • One Wicket',
        '-vf',
        'scale=out_color_matrix=bt709,format=yuv420p',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-c:v',
        'libx264',
        '-threads',
        '3',
        '-crf',
        '19',
        '-preset',
        'fast',
        '-g',
        String(fps * 2),
        '-c:a',
        'aac',
        '-b:a',
        '112k',
        '-movflags',
        '+faststart',
        file + '.mp4',
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    )
    const finish = once(output, 'close')
    let last
    for (let i = 0; i < duration * fps; i++) {
      if (i % (fps * 10) === 0) console.log(mode, size, i, '/', duration * fps)
      // Hold frames still count toward the frame clock, but need no extra browser transport.
      const image = await page.evaluate((t) => {
        const png = Film.draw(t, false)
        if (png === window.lastFrame) return
        window.lastFrame = png
        return png
      }, i / fps)
      if (image) last = Buffer.from(image, 'base64')
      if (!output.stdin.write(last)) await once(output.stdin, 'drain')
    }
    output.stdin.end()
    if ((await finish)[0]) throw new Error('MP4 encoding failed')
    // The bundled open-source Chromium can't decode H.264/AAC on some systems.
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-threads',
      '2',
      '-i',
      file + '.mp4',
      ...pcm,
      '-i',
      audio,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-vf',
      mode === 'portrait' ? 'scale=720:1280' : 'scale=1280:720',
      '-c:v',
      'libvpx-vp9',
      '-crf',
      '31',
      '-b:v',
      '0',
      '-threads',
      '3',
      '-speed',
      '4',
      '-row-mt',
      '1',
      '-g',
      String(fps * 2),
      '-c:a',
      'libopus',
      '-b:a',
      '80k',
      file + '.webm',
    ])
    for (const suffix of ['.mp4', '.webm'])
      execFileSync(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'stream=codec_name,width,height,pix_fmt,r_frame_rate,sample_rate:format=duration,size',
          file + suffix,
        ],
        { stdio: 'inherit' },
      )
  }
  if (!review)
    for (const mode of modes)
      for (const suffix of remix ? ['.webm', '.mp4'] : ['.webp', '.webm', '.mp4'])
        copyFileSync(temp + '/' + mode + suffix, dest + mode + suffix)
} finally {
  await browser.close()
  if (!review) rmSync(temp, { recursive: true, force: true })
}
