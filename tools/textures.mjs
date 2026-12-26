import { writeFileSync, unlinkSync } from 'node:fs'
// Bake seamless texture tiles with a seeded generator. Only needed when changing materials.
import { execFileSync } from 'node:child_process'
const size = 512
let seed = 296
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const signed = () => random() * 2 - 1
const at = (x, y, n = size) => ((x + n) % n) + ((y + n) % n) * n
const byte = (v) => Math.max(0, Math.min(255, Math.round(v)))
const coords = Array.from({ length: size }, (_, i) => i)
const map = (fn) =>
  Float32Array.from({ length: size * size }, (_, i) => fn(i % size, Math.floor(i / size)))
function noise(n) {
  const values = Float32Array.from({ length: n * n }, signed)
  return (x, y) => {
    x = (x * n) / size
    y = (y * n) / size
    const a = Math.floor(x),
      b = Math.floor(y),
      u = x - a,
      v = y - b
    const get = (i, j) => values[at(i, j, n)]
    return (
      (1 - v) * ((1 - u) * get(a, b) + u * get(a + 1, b)) +
      v * ((1 - u) * get(a, b + 1) + u * get(a + 1, b + 1))
    )
  }
}
function encode(name, format, buffer, args) {
  const file = '/tmp/one-wicket-' + name + '.raw'
  writeFileSync(file, buffer)
  execFileSync(
    'convert',
    [
      '-size',
      size + 'x' + size,
      '-depth',
      '8',
      format + ':' + file,
      ...args,
      'apps/web/src/assets/' + name,
    ],
    { stdio: 'inherit' },
  )
  unlinkSync(file)
}
const fibers = map(() => 0)
for (let i = 0; i < 76000; i++) {
  const x = random() * size,
    y = random() * size,
    angle = random() * Math.PI,
    length = 2 + random() * 6,
    light = signed()
  for (let j = 0; j < length; j++) {
    fibers[at(Math.floor(x + j * Math.cos(angle)), Math.floor(y + j * Math.sin(angle)))] +=
      light * (1 - j / length)
  }
}
const broad = noise(5),
  fine = noise(70),
  patch = noise(20)
const felt = map((x, y) =>
  byte(
    128 +
      signed() * 61 +
      fibers[at(x, y)] * 37 +
      broad(x, y) * 36 +
      fine(x, y) * 27 +
      patch(x, y) * 19,
  ),
)
encode('felt.webp', 'gray', Buffer.from(felt), ['-quality', '85'])

// Irregular pebbles in the hide. The distance between the two closest
// cells gives us fine creases without tiling an identifiable pattern.
function grain(n) {
  const cells = Array.from({ length: n * n }, () => [random(), random()])
  return (x, y) => {
    x *= n / size
    y *= n / size
    let first = 9,
      second = 9
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
      for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
        const [u, v] = cells[at(i, j, n)],
          d = (x - u - i) ** 2 + (y - v - j) ** 2
        if (d < first) {
          second = first
          first = d
        } else if (d < second) second = d
      }
    return Math.sqrt(Math.sqrt(second) - Math.sqrt(first))
  }
}
const g1 = grain(38),
  g2 = grain(83),
  dx = noise(20),
  dy = noise(22)
const heights = map((x, y) => {
  const u = x + 5 * dx(x, y),
    v = y + 6 * dy(x, y)
  return (
    g1(u, v) * 0.67 + g2(u, v) * 0.33 + 0.09 * signed() + fine(x, y) * 0.11 + 0.09 * patch(x, y)
  )
})
const hide = Buffer.alloc(size * size * 3)
for (const y of coords)
  for (const x of coords) {
    const i = at(x, y)
    hide[i * 3] = byte(128 + (heights[at(x - 1, y)] - heights[at(x + 1, y)]) * 265)
    hide[i * 3 + 1] = byte(128 + (heights[at(x, y - 1)] - heights[at(x, y + 1)]) * 265)
    hide[i * 3 + 2] = byte(128 + (heights[i] - 0.5) * 245)
  }
encode('hide.webp', 'rgb', hide, ['-quality', '96'])
