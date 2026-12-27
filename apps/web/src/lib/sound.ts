import { useEffect, useState } from 'react'
const key = 'one-wicket-sound'
let context: AudioContext | undefined
let output: GainNode | undefined
let last = -Infinity
const playing = new Set<AudioScheduledSourceNode>()

function track(source: AudioScheduledSourceNode, ...chain: AudioNode[]) {
  // Keep the offline renderer isolated from interaction and visibility events.
  if (source.context !== context) return
  playing.add(source)
  source.onended = () => {
    playing.delete(source)
    source.disconnect()
    for (const node of chain) node.disconnect()
  }
}

export function stopEffects() {
  for (const source of playing) source.stop()
  playing.clear()
}

// Short, non-musical transients. The audio context is only created after a user gesture.
function play(bounce = false) {
  try {
    const audio = (context ??= new AudioContext())
    if (!output) {
      output = audio.createGain()
      output.connect(audio.destination)
    }
    output.gain.value = 1
    if (audio.state === 'suspended') void audio.resume()
    const now = audio.currentTime
    const volume = now - last < 0.18 ? 0.034 : 0.071
    last = now
    function pop(delay: number, peak: number, level: number) {
      const oscillator = audio.createOscillator(),
        gain = audio.createGain(),
        at = now + delay
      oscillator.type = 'triangle'
      oscillator.frequency.setValueAtTime(peak, at)
      oscillator.frequency.exponentialRampToValueAtTime(65, at + 0.072)
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(volume * level, at + 0.003)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.108)
      oscillator.connect(gain).connect(output!)
      track(oscillator, gain)
      oscillator.start(at)
      oscillator.stop(at + 0.12)
    }
    pop(0, bounce ? 235 : 460, 1)
    if (bounce) {
      pop(0.475, 184, 0.8)
      pop(0.7, 160, 0.35)
      pop(0.806, 140, 0.14)
    }
  } catch {
    /* A muted browser still supports the full lobby. */
  }
}

export function useSound() {
  const [enabled, set] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'off'
    } catch {
      return true
    }
  })
  useEffect(() => {
    const quiet = () => {
      if (document.hidden) stopEffects()
    }
    document.addEventListener('visibilitychange', quiet)
    return () => {
      document.removeEventListener('visibilitychange', quiet)
      stopEffects()
    }
  }, [])
  function toggle() {
    set(!enabled)
    if (!enabled) play()
    else {
      stopEffects()
      if (output) output.gain.value = 0
    }
    try {
      localStorage.setItem(key, enabled ? 'off' : 'on')
    } catch {
      /* Session only */
    }
  }
  return {
    enabled,
    fx: (cue: Cue) => {
      if (enabled) effect(cue)
    },
    toggle,
    bounce: () => {
      if (enabled) play(true)
    },
    tap: () => {
      if (enabled) play()
    },
  }
}

export type Cue =
  | 'final'
  | 'hover'
  | 'choose'
  | 'bounce'
  | 'toss'
  | 'hit'
  | 'out'
  | 'four'
  | 'six'
  | 'break'
  | 'won'
  | 'lost'
let previousHover = 0
// Short impacts from resonances, a filtered friction bed and layered, pitched
// crowd noise. No samples, audio downloads or background transport.
function effect(cue: Cue) {
  if (!context || !output) return
  if (cue === 'hover') {
    if (context.currentTime - previousHover < 0.095) return
    previousHover = context.currentTime
  }
  playCue(context, output, cue)
}

// The local explainer renders the same effects with an OfflineAudioContext.
export function playCue(audio: BaseAudioContext, bus: GainNode, cue: Cue, t = audio.currentTime) {
  function knock(start: number, freq: number, end: number, length: number, volume: number) {
    const osc = audio.createOscillator(),
      amp = audio.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, t + start)
    osc.frequency.exponentialRampToValueAtTime(end, t + start + length)
    envelope(osc, amp, start, length, volume, 0.003)
    track(osc, amp)
    osc.start(t + start)
    osc.stop(t + start + length)
  }
  function envelope(
    source: AudioNode,
    amp: GainNode,
    start: number,
    length: number,
    volume: number,
    attack: number,
  ) {
    amp.gain.setValueAtTime(0.0001, t + start)
    amp.gain.exponentialRampToValueAtTime(volume, t + start + attack)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + start + length)
    source.connect(amp).connect(bus)
  }
  function noise(start: number, freq: number, length: number, volume: number, attack = 0.006) {
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate)
    const channel = buffer.getChannelData(0)
    for (let j = 0; j < channel.length; j++) channel[j] = Math.random() * 2 - 1
    const src = audio.createBufferSource(),
      filter = audio.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 1.6
    filter.frequency.setValueAtTime(freq, t + start)
    filter.frequency.linearRampToValueAtTime(freq * 0.63, t + start + length)
    src.buffer = buffer
    src.connect(filter)
    const amplitude = audio.createGain()
    envelope(filter, amplitude, start, length, volume, attack)
    track(src, filter, amplitude)
    src.start(t + start)
  }
  function crowd() {
    noise(0.055, 1550, 1.14, 0.134, 0.22)
    noise(0.075, 580, 1.25, 0.17, 0.27)
    for (let i = 0; i < 12; i++) knock(0.1 + i * 0.013, 480 + i * 23, 1050 + i * 21, 0.46, 0.004)
  }
  switch (cue) {
    case 'final':
      noise(0, 650, 0.65, 0.073, 0.21)
      knock(0.04, 130, 61, 0.18, 0.09)
      knock(0.23, 108, 50, 0.19, 0.067)
      break
    case 'hover':
      knock(0, 350, 205, 0.051, 0.026)
      break
    case 'choose':
      knock(0, 285, 75, 0.13, 0.16)
      noise(0, 2700, 0.09, 0.09)
      noise(0.04, 540, 0.36, 0.14, 0.14)
      for (let j = 1; j < 5; j++) knock(j * 0.069, 143, 82, 0.087, 0.043)
      break
    case 'toss':
      knock(0.17, 870, 1510, 0.32, 0.071)
      noise(0.13, 3800, 0.14, 0.07)
      break
    case 'bounce':
      knock(0.185, 203, 85, 0.14, 0.105)
      knock(0.24, 152, 80, 0.11, 0.07)
      break
    case 'out':
      for (const offset of [0.32, 0.343, 0.405, 0.55]) {
        noise(offset, 3200, 0.17, 0.27)
        knock(offset, 747, 350, 0.14, 0.1)
        knock(offset, 371, 210, 0.19, 0.11)
      }
      break
    case 'six':
    case 'four':
    case 'hit':
      knock(0, 450, 138, 0.16, 0.18)
      noise(0.002, 2300, 0.136, 0.27)
      knock(0.008, 920, 590, 0.059, 0.083)
      noise(0.04, 550, 0.4, 0.11, 0.14)
      if (cue === 'six') crowd()
      if (cue === 'four') {
        noise(0.15, 1900, 0.6, 0.15, 0.1)
        knock(0.09, 720, 1260, 0.19, 0.042)
      }
      break
    case 'break':
      noise(0, 1320, 0.45, 0.095, 0.12)
      knock(0.04, 285, 520, 0.25, 0.075)
      break
    case 'won':
      crowd()
      knock(0.04, 338, 1050, 0.39, 0.093)
      noise(0.19, 4500, 0.44, 0.12)
      break
    case 'lost':
      knock(0.03, 295, 100, 0.56, 0.099)
      noise(0, 560, 0.6, 0.045)
      break
  }
}
export type Sound = ReturnType<typeof useSound>
