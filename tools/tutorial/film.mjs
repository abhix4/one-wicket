// Four to win. Two layouts on a single, deterministic 30 fps timeline.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server.browser'
import { Stumps } from '../../apps/web/src/features/practice/Pitch'
import { Mascot } from '../../apps/web/src/assets/mascots'
import { poseAt } from '../../apps/web/src/features/practice/flightPath'
import { recording } from './fixture'
import { cuts, randomStream, duration, fps, rate, rewind } from './cues.mjs'
export { soundtrack } from './cues.mjs'

const match = recording()
const deliveries = [...match.mira, ...match.chase]
const lastBall = match.chase[5].pick.innings[1]
const ink = '#0b2d31',
  cream = '#fff9e5',
  gold = '#ffce55',
  mint = '#9aebcb',
  red = '#e93442'
const pi = Math.PI
const clamp = (n) => Math.min(1, Math.max(0, n))
const progress = (t, a, d) => clamp((t - a) / d)
const ease = (p) => 1 - (1 - p) ** 3
const arc = (p) => 4 * p * (1 - p)
const mix = (a, b, t) => a + (b - a) * t
const pop = (p) => ease(p) + 0.17 * Math.sin(p * pi)
const canvas = document.createElement('canvas')
const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
const background = document.createElement('canvas')
const art = {}
let W, H, X, P, Y, D, layout

async function image(svg) {
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(svg)
  await img.decode()
  return img
}
export async function prepare({ balls, font }) {
  document.fonts.add(
    await new FontFace('Outfit', 'url(data:font/woff2;base64,' + font + ')', {
      weight: '100 900',
    }).load(),
  )
  art.balls = await Promise.all(balls.map(image))
  // The seam and number are the only paint that rotates around the sphere.
  // Keep the game's lighting, outline and shadow fixed in screen space.
  const plain = new DOMParser().parseFromString(balls[0], 'image/svg+xml')
  plain.querySelectorAll('path').forEach((p) => p.remove())
  const base = await image(new XMLSerializer().serializeToString(plain))
  art.body = pixels(base)
  art.paint = art.balls.map(pixels)
  const sprite = (Component, props) =>
    renderToStaticMarkup(createElement(Component, props))
      .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
      .replaceAll('var(--cream)', cream)
      .replaceAll('var(--deep)', ink)
      .replaceAll('var(--gold)', gold)
      .replaceAll('var(--coral)', red)
  for (const character of ['player', 'bat']) {
    for (const mood of ['idle', 'cheer', 'surprise'])
      art[character + mood] = await image(sprite(Mascot, { character, mood }))
  }
  const wood = sprite(Stumps, { seat: 1, broken: false })
  art.stumps = await image(wood)
  const pieces = new DOMParser().parseFromString(wood, 'image/svg+xml')
  const bails = pieces.querySelectorAll('.bail')
  art.bail = new Path2D(bails[0].getAttribute('d'))
  bails.forEach((path) => path.remove())
  art.broken = await image(new XMLSerializer().serializeToString(pieces))
  return { duration, fps, rate }
}

function group(x, y, draw, scale = 1, angle = 0, alpha = 1) {
  if (alpha <= 0 || scale <= 0) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(scale, scale)
  ctx.globalAlpha *= clamp(alpha)
  draw()
  ctx.restore()
}
function text(
  value,
  x,
  y,
  size,
  color = cream,
  weight = 800,
  slant = 0,
  max = W * 0.9,
  shadow = false,
) {
  ctx.font = weight + ' ' + size + 'px Outfit'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.letterSpacing = -size * 0.022 + 'px'
  const actual = ctx.measureText(value).width
  group(
    x,
    y,
    () => {
      if (slant) ctx.transform(1, 0, -slant, 1, 0, 0)
      if (shadow) {
        ctx.fillStyle = ink
        ctx.fillText(value, 0, size * 0.405)
      }
      ctx.fillStyle = color
      ctx.fillText(value, 0, size * 0.34)
    },
    Math.min(1, max / actual),
  )
  return Math.min(actual, max)
}
function ellipse(x, y, rx, ry, fill, stroke, width = 0) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * pi)
  paint(fill, stroke, width)
}
function box(x, y, w, h, r, fill, stroke, width) {
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y - h / 2, w, h, r)
  paint(fill, stroke, width)
}
function paint(fill, stroke, width) {
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
  }
}
function stroke(x0, y0, x1, y1, width, color, curve = 0) {
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + curve, x1, y1)
  paint(null, color, width)
}
function underline(x, y, w, p) {
  if (p <= 0) return
  const start = x - w / 2
  stroke(start, y, start + w * p, y - 6 * p, 8, gold, -10 * p)
  if (p > 0.4) stroke(start + w * 0.4, y + 10, start + w * (p + 0.04), y + 3, 3.5, gold, -4)
}
function rays(x, y, scale = 1, angle = 0, color = gold) {
  group(
    x,
    y,
    () => {
      stroke(1, -10, 28, -63, 11, color, 3)
      stroke(16, 1, 72, -30, 11, color, -5)
      stroke(20, 18, 64, 24, 9, color, -5)
    },
    scale,
    angle,
  )
}
function title(value, y, size, age, color = cream, rule = true) {
  if (age < 0) return
  const p = progress(age, 0, 0.25)
  group(
    X,
    y + (1 - ease(p)) * 38,
    () => {
      const w = text(value, 0, 0, size, color, 850, 0.08, W * 0.87, true)
      if (rule) underline(0, size * 0.61, w * 0.86, progress(age, 0.18, 0.36))
    },
    0.9 + 0.1 * pop(p),
    0,
    0.38 + 0.62 * p,
  )
}
function mascot(id, x, y, size, age = 4, mood = 'idle') {
  const hop = arc(progress(age, 0.1, 0.46))
  const squash = arc(progress(age, 0, 0.12)) - hop * 0.35
  group(
    x,
    y - size * 0.22 * hop,
    () => {
      ctx.drawImage(
        art[id + mood],
        -size * 0.5,
        -size * 0.5 + size * 0.09 * squash,
        size,
        size * (1 - 0.09 * squash),
      )
    },
    1,
    -0.13 * hop,
  )
}
// Inverse orthographic projection lets the two SVG prints turn together on the
// exact angles from poseAt, including on a headless renderer without WebGL.
const globe = document.createElement('canvas')
const resolution = 420
globe.width = globe.height = resolution
const print = globe.getContext('2d', { willReadFrequently: true })
function pixels(img) {
  print.clearRect(0, 0, resolution, resolution)
  print.drawImage(img, 0, 0, resolution, resolution)
  return print.getImageData(0, 0, resolution, resolution)
}
function turn(n, angle) {
  if (Math.abs(angle) < 0.002) return art.balls[n]
  if (Math.abs(Math.abs(angle) - pi) < 0.002) return art.balls[0]
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const raster = new ImageData(art.body.data.slice(), resolution, resolution)
  const r = resolution / 2
  for (let y = 0; y < resolution; y++) {
    const dy = y + 0.5 - r
    for (let x = 0; x < resolution; x++) {
      const dx = x + 0.5 - r,
        d2 = dx * dx + dy * dy
      if (d2 >= r * r * 0.92) continue
      const z = Math.sqrt(r * r - d2)
      const front = z * c + dx * s > 0
      const mapped = (front ? 1 : -1) * (dx * c - z * s)
      const i = 4 * (resolution * y + Math.floor(mapped + r))
      const opacity = clamp((art.paint[front ? n : 0].data[i + 1] - 150) / 90)
      if (opacity < 0.04) continue
      const j = 4 * (resolution * y + x)
      raster.data[j] = mix(raster.data[j], 255, opacity)
      raster.data[j + 1] = mix(raster.data[j + 1], 249, opacity)
      raster.data[j + 2] = mix(raster.data[j + 2], 229, opacity)
    }
  }
  print.putImageData(raster, 0, 0)
  return globe
}
function ball(n, x, y, s, spin = 0, lift = 0, squash = 0, flip = 0) {
  const b = 1 / (1 + lift / 110)
  ellipse(x + s * 0.04, y + s * 0.46, s * 0.43 * b, s * 0.09 * b, 'rgba(4,36,34,' + 0.32 * b + ')')
  group(x, y - lift + s * 0.5 * squash, () => {
    ctx.scale(1 + squash, 1 - squash)
    ctx.rotate(spin)
    ctx.drawImage(turn(n, flip), -s * 0.5, -s * 0.5, s, s)
  })
}
function wood(x, y, size, after = -1) {
  group(
    x,
    y,
    () => {
      ctx.drawImage(after >= 0 ? art.broken : art.stumps, -50, -80, 100, 160)
      if (after < 0) return
      for (const j of [-1, 1]) {
        const d = j === 1 ? 0.58 : 0.68
        const p = progress(after, 0, d)
        const bounce = arc(progress(after, d, 0.23))
        group(
          j * (16 + (P ? 45 : 61) * p + 12 * bounce),
          -64 + 132 * p * p - 214 * arc(p) - 34 * bounce,
          () => {
            ctx.translate(-19, -7)
            ctx.fillStyle = cream
            ctx.lineWidth = 4
            ctx.strokeStyle = ink
            ctx.fill(art.bail)
            ctx.stroke(art.bail)
          },
          1,
          j * (p * 9.9 + bounce * 0.44),
        )
      }
    },
    size / 100,
    after >= 0 ? 0.07 * arc(progress(after, 0, 0.18)) : 0,
  )
}

export function setup(mode) {
  P = mode === 'portrait'
  W = canvas.width = background.width = P ? 1080 : 1920
  H = canvas.height = background.height = P ? 1920 : 1080
  X = W / 2
  // Shorter crease, larger ball-to-viewport ratio and a two-row rack on a phone.
  Y = P ? 858 : 483
  D = P ? 260 : 242
  const dx = P ? 205 : 283
  layout = {
    width: W,
    // The game considers the whole field. Reserve space for an enlarged score
    // and markers when sizing the highest shot for these two cuts.
    height: H * 0.52,
    pads: [-1, 1].map((dir) => ({ x: X + dir * dx, y: Y, size: D })),
    wickets: [-1, 1].map((dir) => ({
      x: X + dir * (P ? 431 : 641),
      y: Y - 22,
      size: P ? 94 : 123,
    })),
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.fillStyle = '#106253'
  ctx.fillRect(0, 0, W, H)
  for (let x = -H; x < W; x += 530) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + 257, 0)
    ctx.lineTo(x + 257 + H * 0.42, H)
    ctx.lineTo(x + H * 0.42, H)
    ctx.fillStyle = '#0f5b50'
    ctx.fill()
  }
  const random = randomStream(99)
  for (let j = 0; j < 5500; j++) {
    ctx.fillStyle = j % 2 ? '#fff9e512' : '#06322f12'
    ctx.fillRect(random() * W, random() * H, random() * 3, 1.6)
  }
  ellipse(X, H * 0.48, W * 0.64, H * 0.503, null, '#b4edcb22', 5)
  ctx.setLineDash([18, 32])
  ellipse(X, H * 0.47, W * 0.48, H * 0.48, null, '#bef2ce4a', 5)
  ctx.setLineDash([])
  background.getContext('2d').drawImage(canvas, 0, 0)
  return W + 'x' + H
}

function pitch(y = Y, after = -1, opening = false) {
  group(X, y, () => {
    const w = P ? 531 : 804,
      h = P ? 249 : 196
    ctx.beginPath()
    ctx.moveTo(-w + 38, -h - 56)
    ctx.lineTo(w - 38, -h - 56)
    ctx.lineTo(w, h - 16)
    ctx.lineTo(-w, h - 16)
    ctx.closePath()
    paint('#ffdc9b', ink, 7)
    ctx.save()
    ctx.clip()
    stroke(-w, h - 22, w, h - 22, 13, '#de9857')
    stroke(-w, -h - 54, w, -h - 54, 14, '#fff1c0')
    for (const j of [-1, 1]) {
      stroke(j * (w * 0.88 - 35), -h - 66, j * w * 0.9, h, w * 0.27, '#f6b86a66')
      const cx = P ? 374 : 531
      stroke(j * (cx - 26), -h - 34, j * cx, h - 32, 9, cream, -9)
      stroke(j * (cx - 44), -h + 28, j * (w - 62), -h + 27, 6, cream, 1)
      stroke(j * (cx - 26), h - 88, j * (w - 36), h - 91, 6, cream, 2)
    }
    ctx.restore()
    if (opening && P) return
    for (const [i, post] of layout.wickets.entries()) {
      wood(post.x - X, -22, post.size, i ? after : -1)
    }
  })
}

function markers(history, x, y, step, pulse, current = true) {
  for (let j = 0; j < 6; j++) {
    const d = history[j],
      active = current && j === history.length
    const highlight = typeof pulse === 'function' ? pulse(j) : active ? pulse : 0
    const color = d?.wicket ? '#ff7e74' : d?.runs >= 4 ? gold : cream
    group(
      x + (j - 2.5) * step,
      y,
      () => {
        ellipse(
          0,
          0,
          0.404 * step,
          0.404 * step,
          d ? color : ink,
          active || highlight ? gold : '#73aa94',
          active || highlight ? 5 : 3,
        )
        if (d) text(d.wicket ? 'W' : d.runs, 0, 0, step * 0.56, ink)
        else
          ellipse(
            0,
            0,
            step * (active ? 0.12 : 0.065),
            step * (active ? 0.12 : 0.065),
            active ? gold : '#80b89e',
          )
        if (highlight) ellipse(0, 0, step * 0.5, step * 0.5, null, gold, 4)
      },
      1 + highlight * 0.2,
    )
  }
}
function plate(x, y, value, caption, size, pulse = 0) {
  group(
    x,
    y,
    () => {
      box(0, 8, 228, 194, 28, '#0a292b')
      box(0, 0, 228, 194, 28, ink, '#69ab94', 6)
      for (const dir of [-1, 1]) box(dir * 106, -6, 11, 33, 6, '#69ab94')
      text(value, 0, -23, 124, cream, 850)
      text(caption, 0, 57, 35, gold, 680)
    },
    size * (1 + 0.08 * pulse),
  )
}
const scoreY = () => (P ? 237 : 124)
function scoreboard(i, pulse) {
  const second = i.target !== null
  const sideX = P ? 252 : 484
  const labels = second ? ['2nd innings', 'You bat'] : ['1st innings', 'Mira bats']
  const y = scoreY()
  text(labels[0], X - sideX, y - 32, P ? 43 : 37, gold, 700)
  text(labels[1], X - sideX, y + 27, P ? 58 : 55, cream)
  plate(
    X + (P ? 213 : 0),
    y,
    i.score,
    second ? 'Target ' + i.target : i.score === 1 ? 'run' : 'runs',
    P ? 1.42 : 0.9,
    pulse,
  )
  markers(i.history, P ? X : X + sideX, P ? 466 : y, P ? 115 : 79, 0, !i.history.at(-1)?.wicket)
}

// Opening, return cut and poster share the same camera mark. The play button
// sits between the ball and the score on the poster.
function opener(age) {
  const y = P ? 966 : 558,
    radius = P ? 138 : 148
  const p = ease(progress(age, -0.07, 1.2))
  const side = P ? 276 : 329
  const x = mix(-radius, X - side, p)
  pitch(y, -1, true)
  title('Four to win.', P ? 300 : 120, P ? 155 : 148, age + 0.3, cream, false)
  rays(X + (P ? 391 : 436), P ? 251 : 84, 0.99 * pop(progress(age, 0.15, 0.3)), 0.1)
  title('One ball left.', P ? 488 : 246, P ? 90 : 73, age - 0.38, gold, false)
  ctx.setLineDash([13, 32])
  stroke(-120, y + 92, x, y + 74, 12, cream, -88)
  ctx.setLineDash([])
  plate(X + side, y, lastBall.score, 'Target ' + lastBall.target, P ? 1.2 : 1.44)
  ball(0, x, y, 2 * radius, 0.32 + (p - 1) * 6.3, 53 * arc(p), 0.07 * arc(progress(age, 1.1, 0.17)))
  markers(lastBall.history, X, P ? 1425 : 847, P ? 125 : 100, arc(progress(age, 1.36, 0.56)))
}

function tabs(a, b, y, age, selected) {
  for (const [i, label] of [a, b].entries()) {
    const lit = selected === i && age >= 0
    const bounce = lit ? arc(progress(age, 0, 0.35)) : 0
    group(
      X + (i ? 1 : -1) * (P ? 210 : 199),
      y,
      () => {
        box(0, 10, 350, 113, 40, ink)
        box(0, 0, 350, 113, 40, lit ? gold : cream, ink, 6)
        text(label, 0, 0, 68, ink, 780)
        if (lit) {
          rays(i ? 153 : -153, -57, 0.82 * pop(progress(age, 0, 0.24)), i ? 0 : -1.78)
          underline(0, 89, 247, progress(age, 0, 0.32))
        }
      },
      1 + bounce * 0.08,
    )
  }
}
function pads(labels, symbol = 'vs', pending = true) {
  for (const [i, pad] of layout.pads.entries()) {
    const { x, y } = pad
    text(labels[i], x, y - (P ? 213 : 178), P ? 54 : 49, ink, 760, 0, P ? 327 : 430)
    if (!pending) continue
    ctx.setLineDash([11, 15])
    ellipse(x, y, D * 0.5, D * 0.5, '#efba72', '#996235', 5)
    ctx.setLineDash([])
    text('?', x, y, 128, '#925529')
  }
  if (pending) text(symbol, X, Y, 68, '#7c4b2a', 830, 0.1)
}
// Keep the top of a rising ball below the player’s name on both pitches.
function entryLift(p) {
  return arc(p) * (P ? 50 : 29)
}
// Two beats on the setup sheet. The highlight and the following toss share
// the same Quick play format from the engine.
function setupInsert(t) {
  const age = t - rewind.setup
  const { matches, overs } = match.format
  title('Match setup', P ? 268 : 127, P ? 122 : 116, age + 0.15)
  title('Single or series · Choose your overs', P ? 444 : 262, P ? 61 : 66, age, gold, false)
  const row = (label, values, current, at, second) => {
    const col = (P ? 826 : 860) / values.length
    const y = (second ? 1 : -1) * (P ? 143 : 84)
    text(label, P ? 0 : -450, P ? y - 80 : y, P ? 56 : 57, ink, 760)
    for (const [j, n] of values.entries()) {
      const active = n === current && t >= at
      const x = (P ? 0 : 176) + (j - (values.length - 1) / 2) * col
      group(
        x,
        P ? y + 42 : y,
        () => {
          box(0, 6, col - 17, 104, 26, ink)
          box(
            0,
            0,
            col - 17,
            104,
            26,
            active ? gold : '#fffdf5',
            active ? ink : '#95b8a9',
            active ? 6 : 3,
          )
          text(n === 1 && !second ? 'Single' : n, 0, 0, P ? 56 : 57, ink)
        },
        active ? 1 + 0.11 * arc(progress(t, at, 0.26)) : 1,
      )
    }
  }
  group(
    X,
    P ? 872 : 514,
    () => {
      const w = P ? 942 : 1328,
        h = P ? 595 : 375
      box(0, 11, w, h, 55, ink)
      box(0, 0, w, h, 55, cream, ink, 8)
      row('Matches', [1, 3, 5, 7], matches, rewind.single, false)
      row('Overs each', [1, 2, 3, 5, 10, 20], overs[0], rewind.over, true)
    },
    0.94 + 0.06 * pop(progress(age, 0, 0.25)),
  )
  const p = ease(progress(t, rewind.quick - 0.26, 0.45))
  const y = P ? 1370 : 814
  const x = mix(-110, X - (P ? 358 : 428), p)
  ball(overs[0], x, y, P ? 134 : 128, (p - 1) * 4.1, arc(p) * 34)
  if (t >= rewind.quick) {
    group(
      X + (P ? 75 : 58),
      y,
      () => {
        text('Quick play · 1 over each', 0, 0, P ? 67 : 78, cream, 840, 0.07, P ? 703 : 837, true)
        rays(P ? 345 : 404, -33, 0.69)
      },
      pop(progress(t, rewind.quick, 0.24)),
    )
  }
}
function toss(t) {
  const revealed = t >= rewind.sum,
    pick = t >= rewind.role
  const { reveal, result } = match.toss
  pitch()
  pads(['You', 'Mira'], '+', t < rewind.flip)
  if (t >= rewind.flip) text('+', X, Y, 86, '#7c4b2a')
  if (!revealed) title('You call odd.', P ? 331 : 124, 108, t - rewind.toss)
  else {
    const [a, b] = reveal.picks
    title(
      a + ' + ' + b + ' = ' + result.toss.sum,
      P ? 253 : 121,
      P ? 165 : 119,
      t - rewind.sum,
      cream,
      false,
    )
    if (P) title('Odd wins!', 461, 85, t - rewind.sum, gold, false)
  }
  if (t >= rewind.flip - 0.35) {
    const p = progress(t, rewind.flip - 0.35, 0.35)
    for (const j of [0, 1]) {
      const b = poseAt(reveal, j, layout, (t - rewind.flip) * 1000, 0, false)
      ball(
        reveal.picks[j],
        b.x,
        b.y,
        b.size * ease(p),
        b.spin,
        b.lift + entryLift(p),
        b.squash,
        b.flip,
      )
    }
  }
  if (revealed && !pick)
    title('You win the toss!', P ? 1372 : 794, P ? 96 : 103, t - rewind.sum, gold)
  else {
    const label = pick ? 'Pick bat or bowl.' : 'The toss'
    title(label, P ? 1242 : 721, P ? 78 : 65, t - (pick ? rewind.role : rewind.toss), cream, false)
    tabs(
      pick ? 'Bat' : 'Odd',
      pick ? 'Bowl' : 'Even',
      P ? 1456 : 838,
      t - (pick ? rewind.bowl : rewind.call),
      pick ? 1 : 0,
    )
  }
}
function button(n) {
  const j = n - 1
  return {
    x: X + (P ? (j % 3) - 1 : j - 2.5) * (P ? 227 : 192),
    y: P ? 1328 + Math.floor(j / 3) * 204 : 835,
    size: P ? 177 : 132,
  }
}
function rack(chosen, age, heading) {
  title(heading, P ? 1182 : 709, P ? 69 : 63, 1, cream, false)
  for (let n = 1; n <= 6; n++) {
    const { x, y, size } = button(n)
    const lit = chosen === n && age >= -0.25
    group(
      x,
      y,
      () => {
        if (lit) ellipse(0, 0, size * 0.56, size * 0.56, '#ffce5540', gold, 8)
        if (!lit || age < 0) ball(n, 0, 0, size, 0, lit ? arc(progress(age, -0.25, 0.25)) * 24 : 0)
        else {
          stroke(-31, -3, -8, 21, 10, gold)
          stroke(-8, 21, 31, -22, 10, gold)
        }
      },
      1,
      0,
      age >= 0 && !lit ? 0.46 : 1,
    )
  }
}

function lock(n, x, y, size, spin, p, squeeze) {
  ball(n, x, y, size, spin, entryLift(p), 0.06 * squeeze, n ? pi * p : 0)
  if (p === 1) {
    ctx.beginPath()
    ctx.arc(x + 13, y - 16, 22, pi, pi * 2)
    paint(null, cream, 13)
    box(x + 13, y + 12, 70, 57, 12, cream)
    ellipse(x + 13, y + 12, 9, 9, ink)
  }
}
function choose(j, t, picks) {
  const late = j === 9
  const times = late ? [36.05, 34.74] : [9.67, 10.3]
  const [n] = picks
  if (t < times[0] + 0.49)
    rack(n, t - times[0], late ? 'Four to win. Your pick?' : 'Both pick 1–6 in secret.')
  else if (t >= Math.max(...times) + 0.4)
    title(
      'Both locked in.',
      P ? 1364 : 789,
      P ? 101 : 96,
      t - Math.max(...times) - 0.4,
      gold,
      false,
    )
  else title('Your pick is locked.', P ? 1364 : 789, P ? 88 : 84, t - times[0] - 0.49, cream, false)
  for (const [seat, to] of layout.pads.entries()) {
    const start = times[seat]
    if (t < start) continue
    const from = seat ? { x: to.x + 85, y: Y + 92, size: D * 0.65 } : button(n)
    const v = progress(t, start, 0.4)
    const p = ease(v)
    lock(
      seat ? 0 : n,
      mix(from.x, to.x, p),
      mix(from.y, to.y, p),
      mix(from.size, D, p) * (seat ? ease(progress(v, 0, 0.36)) : 1),
      arc(v) * (seat ? -2 : 2),
      v,
      arc(progress(t, cuts[j][1] - 0.2, 0.2)),
    )
  }
}

function burst(x, y, after) {
  const p = progress(after, 0, 0.38)
  if (p === 0 || p === 1) return
  for (let i = 0; i < 11; i++) {
    const a = (i * 2 * pi) / 11
    const r = 86 + ease(p) * (97 + (i % 3) * 29)
    group(
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
      () => {
        ellipse(0, 0, 28, 10, i % 2 ? cream : gold)
      },
      (1 - p) * 1.6,
      a,
    )
  }
}

function transfer(pose, p) {
  const endX = X + (P ? 213 : 0),
    endY = scoreY() - 23 * (P ? 1.42 : 0.9)
  const x = mix(pose.x, endX, p) + Math.sin(pi * p) * (P ? 127 : 174)
  const y = mix(pose.y, endY, p)
  const size = mix(D, P ? 208 : 136, p)
  ctx.setLineDash([8, 21])
  stroke(pose.x, pose.y, x, y, 10, cream, -69)
  ctx.setLineDash([])
  ball(4, x, y, size, -0.18 * arc(p))
}

function confetti(age) {
  const rand = randomStream(52)
  for (let j = 0; j < 74; j++) {
    const p = progress(age, rand() * 0.65, 2.5 + rand())
    const x = rand() * W
    const y = -90 + H * 1.24 * p
    const scale = 0.5 + 0.64 * rand()
    if (x > X - W * 0.24 && x < X + W * 0.24) continue
    group(
      x + Math.sin(p * 6 + j) * 88,
      y,
      () => {
        box(0, 0, 16, 31, 3, [cream, gold, mint, '#ff816a'][j % 4])
      },
      scale,
      j + p * 7,
    )
  }
}
function wicketStamp(after) {
  const p = pop(progress(after, 0, 0.206))
  group(
    X,
    Y,
    () => {
      ctx.transform(1, 0, -0.13, 1, 0, 0)
      ctx.font = '900 ' + (P ? 153 : 212) + 'px Outfit'
      ctx.textAlign = 'center'
      ctx.strokeStyle = ink
      ctx.lineWidth = 22
      ctx.strokeText('OUT!', 0, 62)
      ctx.fillStyle = cream
      ctx.fillText('OUT!', 0, 62)
      rays(P ? 179 : 247, -52, 0.86, -0.11, red)
    },
    p,
    -0.14,
  )
}

function action(j, t) {
  const { pick, locked, reveal, result } = deliveries[j]
  const [start, flip, hit, score] = cuts[j]
  const before = pick.innings.at(-1),
    after = result.innings.at(-1)
  const { wicket, runs } = after.history.at(-1)
  const final = j === 9,
    first = j === 0
  const current = t >= score ? after : before
  const time = t - hit
  const tick = arc(progress(t, score, 0.34))
  if (final && t >= score) confetti(t - score)
  scoreboard(current, tick)
  pitch(Y, wicket ? time : -1)
  pads(before.batter ? ['You bowl', 'Mira bats'] : ['You bat', 'Mira bowls'], 'vs', t < flip)
  if (t >= flip && t < hit) text('vs', X, Y, 68, '#7c4b2a', 830, 0.1)
  if ((first || final) && t < flip) return choose(j, t, locked.picks)
  if (final && t >= hit - 0.34) {
    const p = ease(progress(t, hit - 0.34, 0.3))
    const x = W - (P ? 32 : 98)
    stroke(x, Y - 107, x - 62 * p, Y - 107 + 413 * p, 22, ink, 46)
    stroke(x, Y - 107, x - 62 * p, Y - 107 + 413 * p, 16, cream, 46)
    ctx.setLineDash([9, 26])
    stroke(x, Y - 107, x - 62 * p, Y - 107 + 413 * p, 16, red, 46)
    ctx.setLineDash([])
    burst(W - 88, Y + 137, time - 0.36)
  }
  for (const seat of [0, 1]) {
    // Wicket and boundary trajectories use the game's own world-space motion.
    const moving = (wicket && time >= -0.32) || ((j === 1 || final) && time >= 0)
    const g = moving ? result : reveal
    const elapsed = moving ? (time + (wicket ? 0.32 : 0)) * 1000 : (t - flip) * 1000
    const b = poseAt(g, seat, layout, elapsed, 0, false)
    if (first && seat === 1 && t >= hit) {
      if (t < score) transfer(b, progress(t, hit, score - hit))
      else {
        text('+4', b.x, Y, 152, ink, 840, 0.1)
        rays(b.x + 85, Y - 46, 0.84 * pop(progress(t, score, 0.32)), 0.02, red)
      }
      continue
    }
    if (wicket && seat === 0) burst(layout.wickets[1].x, Y - 41, time)
    if (moving && seat === before.batter && !wicket) {
      for (const k of [-1, 0, 1]) {
        const sample = poseAt(g, seat, layout, Math.max(0, elapsed - 84 - 16 * k), 0, false)
        stroke(
          sample.x,
          sample.y - sample.lift + b.size * k * 0.18,
          b.x,
          b.y - b.lift + b.size * k * 0.18,
          k ? 7 : 17,
          cream,
        )
      }
    }
    const impact = arc(progress(t, flip + 0.29, 0.16))
    if (wicket && seat === before.batter && moving) {
      const rest = ease(progress(time, -0.26, 0.58))
      b.x -= rest * D * (P ? 1.13 : 0.8)
      b.spin *= 1 - rest
    }
    ball(g.picks[seat], b.x, b.y, b.size, b.spin, b.lift, b.squash ?? impact * 0.067, b.flip)
  }
  if (first) {
    title('Different numbers?', P ? 1251 : 745, P ? 88 : 91, t - flip - 0.28, cream, false)
    title('The batter scores their pick.', P ? 1411 : 856, P ? 80 : 71, t - flip - 0.58, gold)
  } else if (wicket) {
    if (time >= 0) wicketStamp(time)
    title(
      time < 0 ? 'Match their number…' : '…and they’re out!',
      P ? 1367 : 799,
      P ? 90 : 104,
      time < 0 ? t - start : time,
      time < 0 ? cream : gold,
    )
  } else if (final) {
    if (t >= score) {
      title('You win!', P ? 1352 : 781, P ? 157 : 144, t - score, gold)
      group(
        X,
        Y,
        () => text('FOUR!', 0, 0, P ? 136 : 178, ink, 900, 0.13),
        pop(progress(t, score, 0.24)),
        -0.1,
      )
    } else {
      title('You picked four.', P ? 1262 : 747, P ? 102 : 92, t - flip - 0.31, cream, false)
      title('Mira guessed six.', P ? 1419 : 855, P ? 94 : 78, t - flip - 0.48, gold, false)
    }
  } else {
    const plus = t >= hit
    const label = 'Ball ' + (before.history.length + 1)
    title(
      plus ? '+' + runs : label,
      P ? 1358 : 793,
      plus ? 151 : 92,
      t - (plus ? hit : start),
      plus ? gold : cream,
      false,
    )
  }
}

function interval(t) {
  const age = t - 21
  const target = lastBall.target
  const p = progress(t, 21, 0.46)
  title(
    t < 23 ? 'Change ends.' : 'One over here.',
    P ? 315 : 134,
    P ? 132 : 117,
    t < 23 ? age : t - 23,
  )
  pitch()
  for (const [seat, { x }] of layout.pads.entries()) {
    const j = seat ? 1 : -1
    const role = (p > 0.5 ? ['You bat', 'Mira bowls'] : ['You bowl', 'Mira bats'])[seat]
    const dx = P ? j * 38 * ease(progress(t, 24.74, 0.45)) : 0
    mascot(
      seat ? 'bat' : 'player',
      x + dx,
      Y + 22,
      D * (P ? 0.93 : 1.03),
      age,
      seat ? 'idle' : 'cheer',
    )
    text(role, x, Y - (P ? 216 : 176), P ? 52 : 54, ink)
    const from = x - j * D * 0.17
    if (p > 0 && p < 1) ball(0, mix(from, X - j * D * 0.82, p), Y, 68, p * 5, arc(p) * 90)
  }
  if (age < 2)
    title('Mira scored ' + match.interval.innings[0].score + '.', P ? 1348 : 780, 96, age, gold)
  else {
    markers([], X, P ? 1258 : 746, P ? 123 : 95, (j) => arc(progress(t, 23 + j * 0.19, 0.4)), false)
    title(
      t < 25 ? 'Six balls each.' : 'Beat 13 to win.',
      P ? 1452 : 858,
      87,
      t < 25 ? t - 23 : t - 25,
      gold,
      false,
    )
    if (t >= 25) group(X, Y, () => plate(0, 0, target, 'Target', 1), pop(progress(t, 25, 0.31)))
  }
}
function end(t) {
  const age = t - 41
  const [theirs, ours] = match.final.innings
  if (t < 43.08) {
    confetti(age + 1)
    title('You win!', P ? 300 : 156, 156, age, gold)
    const dx = P ? 241 : 454
    const y = P ? 700 : 415
    for (const j of [-1, 1]) {
      const x = X + j * dx
      mascot(j < 0 ? 'player' : 'bat', x, y, P ? 298 : 227, age, j < 0 ? 'cheer' : 'surprise')
      text(j < 0 ? 'You' : 'Mira', x, y + (P ? 202 : 145), P ? 86 : 72)
      text(
        j < 0 ? ours.score : theirs.score,
        x,
        y + (P ? 483 : 325),
        P ? 339 : 284,
        j < 0 ? gold : cream,
        870,
        0.06,
        W * 0.39,
        true,
      )
    }
    text('–', X, y + (P ? 463 : 314), 160, mint)
    return
  }
  const p = ease(progress(t, 43.08, 1.12))
  const x = P ? X : X - 503,
    y = P ? 625 : 450
  const bx = mix(-287, x, p)
  const size = P ? 401 : 284
  ctx.setLineDash([21, 32])
  stroke(-30, y + 53, bx, y + 37, 15, cream)
  ctx.setLineDash([])
  ball(0, bx, y, size, (p - 1) * 4.15 + 0.27, 84 * arc(p), 0.086 * arc(progress(t, 44.11, 0.19)))
  if (t > 43.45) {
    const at = P ? X : X + 164
    const top = P ? 980 : y
    group(
      at,
      top,
      () => {
        const width = text('One Wicket', 0, 0, P ? 157 : 166, cream, 885, 0.14, W * 0.85, true)
        rays(width / 2 + 2, -66, 0.85)
      },
      pop(progress(t, 43.45, 0.53)),
    )
  }
  if (t >= 44.35) title('Your turn.', P ? 1312 : 725, P ? 145 : 113, t - 44.35, gold)
}

export function draw(t, poster) {
  ctx.drawImage(background, 0, 0)
  if (t < rewind.setup) opener(t)
  else if (t < rewind.toss) setupInsert(t)
  else if (t < 8) toss(t)
  else if (t >= 21 && t < 27) interval(t)
  else if (t >= 32.7 && t < 34) opener(1.22 + (t - 32.7))
  else if (t >= 41) end(t)
  else
    action(
      cuts.findLastIndex(([start]) => t >= start),
      t,
    )
  // A single close rolling seam carries the cut back to the match setup.
  if (Math.abs(t - rewind.setup) < 0.26) {
    const p = progress(t, rewind.setup - 0.26, 0.52)
    ball(0, mix(2.18 * W, -1.18 * W, p), H * 0.5, 2440, -3.75 * p)
  }
  return canvas.toDataURL(poster ? 'image/webp' : 'image/png', 0.94).split(',')[1]
}
