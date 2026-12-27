// Assemble two synchronized local Playwright videos, without extra player data.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const { tracks, from, to } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const args = ['-loglevel', 'error', '-y']
const filters = tracks.map(({ markerAt, file }, i) => {
  // Playwright starts each recorder independently. Find the marker after
  // the scorecard hold to measure that recorder's offset from the wall clock.
  const pixels = execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-i',
    file,
    '-vf',
    'fps=25,crop=16:16:8:8,scale=1:1',
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    'pipe:1',
  ])
  let frame = -1
  for (let j = 0; j < pixels.length; j += 3) {
    if (pixels[j] > 210 && pixels[j + 1] < 45 && pixels[j + 2] > 210) {
      frame = j / 3
      break
    }
  }
  if (frame < 0 || markerAt <= to) throw Error('Missing video calibration frame')
  const start = frame / 25 - (markerAt - from) / 1000
  args.push('-ss', String(start), '-i', file)
  return '[' + i + ':v]setpts=PTS-STARTPTS,fps=25[v' + i + '];'
})
execFileSync('ffmpeg', [
  ...args,
  '-filter_complex',
  filters.join('') +
    '[v0]pad=1290:844:0:0:color=0x082f25[left];[left][v1]hstack=inputs=2:shortest=1',
  '-t',
  String((to - from) / 1000),
  '-an',
  '-c:v',
  'libx264',
  '-pix_fmt',
  'yuv420p',
  '-crf',
  '18',
  '-preset',
  'fast',
  '-movflags',
  '+faststart',
  'docs/review/series/duel.mp4',
])
