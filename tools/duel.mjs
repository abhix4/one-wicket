// Assemble two synchronized local Playwright videos, without extra player data.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const { tracks, from, to, end } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const args = ['-loglevel', 'error', '-y']
const filters = tracks.map(({ start, file }, i) => {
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
  const ratio = (duration * 1000) / (end - start)
  args.push('-ss', String(((from - start) * ratio) / 1000), '-i', file)
  return '[' + i + ':v]setpts=(PTS-STARTPTS)/' + ratio + ',fps=25[v' + i + '];'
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
  'docs/review/duel.mp4',
])
