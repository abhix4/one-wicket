import { opponents } from './opponents'
import type { Game } from '@one-wicket/game-engine'
import { recordMatch } from './stats'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type Action, type Ball } from '@one-wicket/game-engine'
import { begin, randomSource, update, type Session } from './session'
import type { Difficulty } from './bot'
import { stopEffects, type Cue } from '../../lib/sound'

export function duration(s: Session, lag: number, reduced: boolean) {
  const g = s.game
  const innings = g.innings.at(-1)
  const finalBall = !!innings && innings.limit - innings.history.length === 1
  const last = innings?.history.at(-1)
  switch (g.phase) {
    case 'PICK':
      return s.delay
    case 'LOCKED':
      return lag + (reduced ? 210 : finalBall ? 775 : 585)
    case 'REVEAL':
      return reduced ? 670 : finalBall ? 1080 : g.innings.length ? 940 : 1040
    case 'RESULT':
      return reduced
        ? 700
        : last?.wicket
          ? 1400
          : last?.runs === 6
            ? 1190
            : last?.runs === 4
              ? 1020
              : 820
    case 'ROLE':
      return g.toss?.winner === 1 ? 2700 : null
    case 'BREAK':
    case 'SUDDEN_DEATH':
      return 5000
    default:
      return null
  }
}
type State = { session: Session; since: number; lag: number; ready: boolean }
function start(level: Difficulty): State {
  return { session: begin(level), since: performance.now(), lag: 0, ready: false }
}

// This is the only clock in the local match. Engine transitions never read a clock.
export function useMatch(
  level: Difficulty,
  reduced: boolean,
  paused: boolean,
  fx: (cue: Cue) => void,
) {
  const [state, render] = useState(() => start(level))
  const ref = useRef(state)
  const rng = useRef(randomSource())
  const set = useCallback((next: State) => {
    ref.current = next
    render(next)
  }, [])
  const { game, delay } = state.session
  const send = useCallback(
    (action: Action) => {
      const current = ref.current
      const session = update(current.session, action, rng.current)
      if (session === current.session) return
      const since = performance.now()
      const game = session.game
      if (game.phase === 'COMPLETE') recordMatch(session.level, game.winner === 0)
      const lag = game.phase === 'LOCKED' ? Math.max(0, session.delay - (since - current.since)) : 0
      set({ session, since, lag, ready: game.phase === 'LOCKED' && current.ready })
    },
    [set],
  )
  const pick = useCallback(
    (number: Ball) => send({ type: 'pick', seat: 0, number, turn: game.turn }),
    [game.turn, send],
  )
  const next = useCallback(() => send({ type: 'advance' }), [send])
  const reset = useCallback((difficulty: Difficulty) => set(start(difficulty)), [set])
  const timer = duration(state.session, state.lag, reduced)
  const [count, countdown] = useState(5)
  const pauseStart = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (paused) pauseStart.current = performance.now()
    else if (pauseStart.current !== null) {
      set({ ...ref.current, since: ref.current.since + performance.now() - pauseStart.current })
      pauseStart.current = null
    }
  }, [paused, set])
  useEffect(() => {
    if (paused || timer === null || ref.current !== state) return
    const elapsed = () => performance.now() - state.since
    const ready = () => {
      if (ref.current === state) set({ ...state, ready: true })
    }
    if (game.phase === 'PICK') {
      if (state.ready) return
      const id = window.setTimeout(ready, delay - elapsed())
      return () => clearTimeout(id)
    }
    const lock =
      game.phase === 'LOCKED' && !state.ready
        ? window.setTimeout(ready, state.lag - elapsed())
        : undefined
    const interval =
      game.phase === 'BREAK' || game.phase === 'SUDDEN_DEATH'
        ? window.setInterval(() => {
            countdown(Math.max(1, Math.ceil((timer - elapsed()) / 1000)))
          }, 100)
        : undefined
    const id = window.setTimeout(() => {
      if (ref.current !== state) return
      if (game.phase === 'ROLE') send({ type: 'role', seat: 1, role: state.session.botRole })
      else next()
    }, timer - elapsed())
    return () => {
      clearTimeout(id)
      clearTimeout(lock)
      clearInterval(interval)
      if (interval) countdown(5)
    }
  }, [paused, timer, state, game, delay, next, send, set])

  useEffect(() => {
    if (paused) return
    function key(e: KeyboardEvent) {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
      if (game.phase === 'PICK' && /^[1-6]$/.test(e.key)) {
        e.preventDefault()
        pick(Number(e.key) as Ball)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [game.phase, paused, pick])

  useCues(game, fx)
  return {
    mode: 'PRACTICE' as const,
    rival: opponents[state.session.level],
    game,
    lag: state.lag,
    level: state.session.level,
    botRole: state.session.botRole,
    ready: state.ready || !['PICK', 'LOCKED'].includes(game.phase),
    count,
    send,
    pick,
    next,
    reset,
  }
}
export function useCues(game: Game, fx: (cue: Cue) => void) {
  const sound = useRef(fx)
  sound.current = fx
  useEffect(() => {
    const innings = game.innings.at(-1)
    const last = innings?.history.at(-1)
    if (document.hidden) return
    if (game.phase === 'CALL' || game.phase === 'COMPLETE') stopEffects()
    switch (game.phase) {
      case 'PICK':
        if (innings && innings.limit - innings.history.length === 1) sound.current('final')
        break
      case 'LOCKED':
        sound.current('choose')
        break
      case 'REVEAL':
        sound.current(game.innings.length ? 'bounce' : 'toss')
        break
      case 'RESULT':
        sound.current(
          last!.wicket ? 'out' : last!.runs === 6 ? 'six' : last!.runs === 4 ? 'four' : 'hit',
        )
        break
      case 'BREAK':
      case 'SUDDEN_DEATH':
        sound.current('break')
        break
      case 'COMPLETE':
        sound.current(game.winner === 0 ? 'won' : 'lost')
        break
    }
  }, [game.phase, game.turn])
  useEffect(() => stopEffects, [])
}
