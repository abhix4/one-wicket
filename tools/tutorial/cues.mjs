import { playCue } from '../../apps/web/src/lib/sound'

// Absolute edit points, in seconds. The film never depends on requestAnimationFrame.
export const cuts = [
  // enter, flip, impact, score. Special cuts hold for a beat before the reveal.
  [8, 11.05, 12.81, 13.48],
  [15, 15.02, 15.65, 15.78],
  [16.45, 16.46, 17.07, 17.19],
  [17.88, 18.04, 19.2, 19.2],
  ...Array.from({ length: 5 }, (_, j) => {
    const at = 27 + 1.14 * j
    return [at, at, at + 0.68, at + 0.76]
  }),
  [34, 37.43, 39.03, 39.44],
]
export const duration = 46
export const fps = 30
export const rate = 48000
export const rewind = {
  setup: 2.16,
  single: 2.47,
  over: 2.83,
  quick: 3.09,
  toss: 4.33,
  call: 4.62,
  flip: 5.24,
  sum: 5.5,
  role: 6.62,
  bowl: 7.18,
}

export function randomStream(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

export async function soundtrack() {
  const ctx = new OfflineAudioContext(1, rate * duration, rate)
  const bus = ctx.createGain()
  bus.connect(ctx.destination)
  // Same cue generator as the app, on a fixed audio clock. Seed the noise for repeatable mixes.
  const old = Math.random
  Math.random = randomStream(67)
  const echo = ctx.createDelay(0.16)
  echo.delayTime.value = 0.073
  const reflected = ctx.createGain()
  reflected.gain.value = 0.16
  echo.connect(reflected).connect(bus)
  function fx(when, cue, amount = 1) {
    const level = ctx.createGain()
    level.gain.value = amount
    level.connect(bus)
    level.connect(echo)
    playCue(ctx, level, cue, when)
  }
  // Low stadium murmur. Let it rise as the chase progresses,
  // then drop to silence for the last guess.
  const ambience = ctx.createGain()
  const distant = ctx.createGain()
  distant.gain.value = 0.32
  ambience.connect(distant).connect(bus)
  for (const [t, v] of [
    [0, 0],
    [0.4, 0.026],
    [2, 0.057],
    [3, 0.016],
    [7, 0.023],
    [12, 0.044],
    [14, 0.028],
    [18.5, 0.058],
    [19.15, 0.014],
    [21, 0.034],
    [22, 0.02],
    [27, 0.03],
    [32, 0.067],
    [35, 0.045],
    [36.6, 0.035],
    [36.98, 0],
    [37.72, 0],
    [39, 0.025],
    [39.5, 0.125],
    [41, 0.074],
    [43, 0.022],
    [45.95, 0],
  ])
    ambience.gain.linearRampToValueAtTime(v, t)
  const room = ctx.createBuffer(1, rate * duration, rate)
  const noise = room.getChannelData(0)
  for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1
  const stands = ctx.createBufferSource()
  stands.buffer = room
  for (const f of [325, 545, 890]) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = f
    filter.Q.value = 3
    stands.connect(filter).connect(ambience)
  }
  stands.start()
  // Staggered, unvoiced-to-voiced shouts in the stands. Two drifting vowel
  // resonances make a group cheer without using samples from an actual crowd.
  function cheer(at, count, length, level) {
    for (let j = 0; j < count; j++) {
      const t = at + Math.random() * 0.34
      const span = length * (0.36 + Math.random() * 0.76)
      const voice = ctx.createOscillator()
      voice.type = 'sawtooth'
      const f = 143 + Math.random() * 160
      voice.frequency.setValueAtTime(f, t)
      voice.frequency.linearRampToValueAtTime(f * (1.17 + Math.random() * 0.65), t + 0.28 * span)
      voice.frequency.linearRampToValueAtTime(f * (0.65 + Math.random() * 0.55), t + span)
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(level * (0.5 + Math.random() * 0.5), t + 0.23 * span)
      gain.gain.exponentialRampToValueAtTime(0.00001, t + span)
      for (const f of [575, 1040]) {
        const filter = ctx.createBiquadFilter()
        filter.type = 'bandpass'
        filter.frequency.value = f * (0.8 + 0.4 * Math.random())
        filter.Q.value = 5
        voice.connect(filter).connect(gain)
      }
      gain.connect(bus)
      voice.start(t)
      voice.stop(t + span)
    }
  }
  cheer(13.25, 33, 1.6, 0.006)
  cheer(15.75, 56, 2.1, 0.007)
  cheer(19.26, 42, 1.7, 0.007)
  cheer(32.25, 38, 2.5, 0.005)
  cheer(39.37, 107, 3.8, 0.01)
  fx(0, 'choose', 0.75)
  fx(0.96, 'bounce')
  fx(1.63, 'hover')
  fx(rewind.setup - 0.22, 'break')
  fx(rewind.single, 'hover', 2)
  fx(rewind.over, 'hover', 2)
  fx(rewind.quick, 'bounce')
  fx(rewind.call, 'choose')
  fx(rewind.flip, 'toss')
  fx(rewind.role, 'break')
  fx(rewind.bowl, 'choose')
  fx(9.67, 'choose')
  fx(10.3, 'choose', 0.7)
  fx(21, 'break')
  fx(22.15, 'bounce')
  for (let j = 0; j < 6; j++) fx(23 + j * 0.19, 'hover', 1.6)
  fx(25.05, 'choose')
  fx(32.7, 'break')
  fx(34, 'final', 1.12)
  fx(34.74, 'choose', 0.7)
  fx(36.05, 'choose', 1.1)
  fx(39.55, 'won', 0.9)
  fx(41, 'break')
  fx(43.1, 'choose')
  fx(44.03, 'bounce')
  fx(44.63, 'toss', 0.75)
  for (const [j, [, flip, hit, score]] of cuts.entries()) {
    fx(flip, 'bounce', j === 9 ? 1.25 : 0.8)
    if (j === 3) fx(hit - 0.32, 'out')
    else fx(hit, j === 0 || j === 9 ? 'four' : j === 1 ? 'six' : 'hit', j === 9 ? 1.3 : 0.85)
    fx(score, 'hover', 1.2)
  }
  Math.random = old
  const samples = (await ctx.startRendering()).getChannelData(0)
  // Normalize conservatively, leaving headroom for the AAC and Opus encoders.
  let peak = 0
  for (const s of samples) peak = Math.max(peak, Math.abs(s))
  const data = Int16Array.from(samples, (s) => Math.round((s / peak) * 22400))
  let binary = ''
  for (let k = 0; k < data.byteLength; k += 16384)
    binary += String.fromCharCode(
      ...new Uint8Array(data.buffer, k, Math.min(16384, data.byteLength - k)),
    )
  return btoa(binary)
}
