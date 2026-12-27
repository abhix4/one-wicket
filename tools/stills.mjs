// Orthographic paper cutouts, including the reverse used before a reveal.
// Node 24 can import the renderer’s TypeScript design directly.
import { writeFileSync } from 'node:fs'
import {
  designs,
  playingDesign,
  ballPalette,
  lettering,
  seamTilt,
  stitchCount,
} from '../apps/web/src/scenes/design.ts'

const { face, edge, paper, line } = ballPalette
const { sin, cos, PI } = Math
const round = (n) => Math.round(n * 100) / 100
function draw({ value, seamAngle, tilt, offset }, back) {
  // Rotate the same circle of stitches as the mesh. A half turn around Y
  // exposes the other half of the seam and conceals the number.
  const a = back ? -seamAngle : seamAngle
  function point(t, v = 0) {
    const x = sin(t) * cos(v)
    const y = sin(v) * cos(seamTilt) - cos(t) * cos(v) * sin(seamTilt)
    return [round(50 + 50 * (x * sin(a) + y * cos(a))), round(50 + 50 * (x * cos(a) - y * sin(a)))]
  }
  const curve = Array.from({ length: 33 }, (_, i) => point((i / 32 - 0.5) * PI))
  const stitches = []
  for (const side of [-1, 1]) {
    for (let i = -5; i <= 5; i++) {
      const t = ((i + (back ? 0.5 : 0)) * PI * 2) / stitchCount
      if (Math.abs(t) > 1.3) continue
      const row = 0.092 * side
      stitches.push('M' + point(t - 0.065, row) + 'L' + point(t + 0.065, row))
    }
  }
  const highlight = tilt === 0 ? 52 : value === 6 ? 60 : 36
  const print = back
    ? ''
    : `<path transform="translate(${round(offset[0] * 50)} ${round(-offset[1] * 50)}) rotate(${round((-tilt * 180) / PI)} 50 50)" fill="${paper}" fill-rule="evenodd" d="${lettering[value]}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="800" height="800">
  <clipPath id="body"><circle cx="50" cy="50" r="49"/></clipPath>
  <g clip-path="url(#body)">
    <circle cx="50" cy="50" r="50" fill="${edge}"/>
    <circle cx="43.75" cy="41" r="49.5" fill="${face}"/>
    <ellipse cx="${highlight}" cy="11.25" rx="7" ry="2.25" fill="#ff9790" transform="rotate(-10 ${highlight} 11.25)"/>
    <g stroke="${paper}" fill="none" stroke-linecap="round">
      <path stroke-width="2.1" d="M${curve.join('L')}"/>
      <path stroke-width="2.8" d="${stitches.join('')}"/>
    </g>
    ${print}
  </g>
  <circle cx="50" cy="50" r="49" stroke-width="2" fill="none" stroke="${line}"/>
</svg>
`
}
const save = (name, svg) =>
  writeFileSync(
    new URL(
      '../apps/web/' + (name.startsWith('pick-') ? 'src/assets/' : 'public/') + name + '.svg',
      import.meta.url,
    ),
    svg,
  )
for (const design of designs) save('ball-' + design.value, draw(design, false))
for (let n = 0; n <= 6; ++n) save('pick-' + n, draw(playingDesign(n || 6), !n))
