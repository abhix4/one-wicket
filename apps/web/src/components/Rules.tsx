import { ballIcon } from '../assets/ballIcon'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ArrowLeft, ArrowRight, Captions, Play, RotateCcw } from 'lucide-react'
import { balls, lastBall, resolve, transition, type Ball } from '@one-wicket/game-engine'
import { useReducedMotion } from 'motion/react'
import { stopEffects, type Sound } from '../lib/sound'
import './rules.css'

function Choices({
  selected,
  pick,
  example = false,
}: {
  selected: Ball | null
  pick: (n: Ball) => void
  example?: boolean
}) {
  const disabled = !example && selected !== null
  useEffect(() => {
    if (disabled) return
    function key(e: KeyboardEvent) {
      if (
        (e.target instanceof HTMLVideoElement && !e.target.hidden) ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat
      )
        return
      const n = balls.find((n) => String(n) === e.key)
      if (n) pick(n)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [disabled, pick])
  return (
    <div
      className="lesson-choices"
      role="group"
      aria-label={example ? 'Batting example' : 'Your shot'}
    >
      {balls.map((n) => (
        <button
          key={n}
          disabled={disabled}
          aria-keyshortcuts={String(n)}
          aria-pressed={selected === n}
          onClick={() => pick(n)}
          aria-label={example ? String(n) : 'Pick ' + n}
        >
          <img alt="" draggable="false" src={ballIcon(n)} />
          <span className="sr-only">{n}</span>
        </button>
      ))}
    </div>
  )
}

function Example() {
  const [shot, choose] = useState<Ball>(6)
  const { runs, wicket } = resolve(0, [shot, 3])
  return (
    <div className="lesson">
      <div>
        Try a shot against <img src={ballIcon(3)} alt="3" />
        <output data-out={wicket}>{wicket ? 'Out!' : runs === 1 ? '1 run' : runs + ' runs'}</output>
      </div>
      <Choices example selected={shot} pick={choose} />
    </div>
  )
}

type Guide = { sound: Sound; practice: () => void; close: () => void }

// Give the bot its own independent draw before the input handler exists.
function challenge() {
  const g = lastBall()
  return transition(g, {
    type: 'pick',
    seat: 1,
    number: balls[Math.floor(Math.random() * 6)],
    turn: g.turn,
  })
}

function LastBall({ sound, practice }: Pick<Guide, 'sound' | 'practice'>) {
  const [game, set] = useState(challenge)
  useEffect(() => stopEffects, [])
  const reduced = useReducedMotion()
  const retry = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const { phase, picks } = game
  const chase = game.innings[0]
  const done = phase === 'COMPLETE' || phase === 'SUDDEN_DEATH'
  const visible = done || phase === 'REVEAL'
  const tied = phase === 'SUDDEN_DEATH'
  const title = tied ? 'It’s a tie!' : game.winner === 0 ? 'You won!' : 'Mira won!'
  const fx = useRef(sound.fx)
  fx.current = sound.fx
  useEffect(() => {
    if (phase === 'PICK') {
      heading.current?.focus()
      return
    }
    if (done) {
      retry.current?.focus()
      const d = chase.history.at(-1)!
      if (!document.hidden)
        fx.current(d.wicket ? 'out' : d.runs === 6 ? 'six' : d.runs === 4 ? 'four' : 'hit')
      return
    }
    if (!document.hidden) fx.current(phase === 'LOCKED' ? 'choose' : 'bounce')
    const timer = setTimeout(
      () => {
        const next = transition(game, { type: 'advance' })
        set(next.phase === 'RESULT' ? transition(next, { type: 'advance' }) : next)
      },
      phase === 'LOCKED' ? (reduced ? 180 : 560) : 880,
    )
    return () => clearTimeout(timer)
  }, [game, phase, done, chase, reduced])
  function pick(number: Ball) {
    set((g) => transition(g, { type: 'pick', seat: 0, turn: g.turn, number }))
  }
  return (
    <div className="last-ball" data-phase={phase}>
      <h2 id="panel-title" tabIndex={-1} ref={heading}>
        Four to win
      </h2>
      <div className="mini-pitch">
        <b>You’re batting · Target 14</b>
        <strong>
          {chase.score}
          <small>{done ? 'Final score' : 'One ball left'}</small>
        </strong>
        <div className="duel">
          {['You', 'Mira'].map((label, i) => (
            <span key={label}>
              {label}
              <img
                src={ballIcon(visible ? picks[i] : 0)}
                alt={visible ? String(picks[i]) : 'Hidden'}
              />
            </span>
          ))}
        </div>
      </div>
      <div className="explanation" role="status" aria-atomic="true">
        {done ? (
          <>
            <h3>{title}</h3>
            <p>
              {picks[0] === picks[1]
                ? 'You both picked ' + picks[0] + '. You’re out for 10.'
                : 'You picked ' +
                  picks[0] +
                  ', Mira bowled ' +
                  picks[1] +
                  '. You scored ' +
                  picks[0] +
                  (picks[0] === 1 ? ' run.' : ' runs.')}{' '}
              {tied
                ? 'At 13 each, a full match goes to sudden death.'
                : 'Final score ' + chase.score + '–13.'}
            </p>
          </>
        ) : (
          <>
            <h3>
              {visible
                ? 'You picked ' + picks[0] + ' · Mira bowled ' + picks[1]
                : phase === 'LOCKED'
                  ? 'Both locked in'
                  : 'Choose your shot'}
            </h3>
            <p>Mira has already picked. A match means you’re out.</p>
          </>
        )}
      </div>
      {done ? (
        <div className="retry-actions">
          <button className="action" onClick={() => set(challenge())} ref={retry}>
            <RotateCcw size={18} />
            Retry
          </button>
          <button className="action try-last" onClick={practice}>
            Full practice <ArrowRight size={18} />
          </button>
        </div>
      ) : (
        <Choices selected={picks[0]} pick={pick} />
      )}
    </div>
  )
}

function Transcript() {
  const [script, set] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    fetch('/tutorial/transcript.txt', { signal: controller.signal })
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then(set)
      .catch(() => {
        if (!controller.signal.aborted) set('Transcript unavailable. See the short rules below.')
      })
    return () => controller.abort()
  }, [])
  return (
    <details className="transcript">
      <summary>Read transcript</summary>
      <div>{script || 'Loading transcript…'}</div>
    </details>
  )
}

function Film({
  sound,
  playLast,
  tryButton,
}: {
  sound: Sound
  playLast: () => void
  tryButton: RefObject<HTMLButtonElement | null>
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [cut, setCut] = useState('')
  const [error, failed] = useState(false)
  const [ended, finish] = useState(false)
  const [cc, captions] = useState(false)
  useLayoutEffect(() => {
    const v = video.current!
    const changed = () => captions(v.textTracks[0]?.mode === 'showing')
    v.textTracks.addEventListener('change', changed)
    return () => {
      v.textTracks.removeEventListener('change', changed)
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
  }, [])
  useLayoutEffect(() => {
    if (error) tryButton.current?.focus()
  }, [error, tryButton])
  function play() {
    stopEffects()
    const v = video.current!
    if (!v.src) {
      // Keep one source on rotation. The same decoder, caption track and clock survive.
      const orientation = matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape'
      const mp4 = v.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"')
      v.poster = '/tutorial/' + orientation + '.webp'
      v.src = '/tutorial/' + orientation + (mp4 ? '.mp4' : '.webm')
      v.muted = !sound.enabled
      setCut(orientation)
    }
    v.play().catch(() => {
      if (v.error) failed(true)
    })
    requestAnimationFrame(() => {
      if (!v.error && !v.hidden) v.focus()
    })
  }
  return (
    <div className="film" data-cut={cut}>
      {!cut && (
        <button className="poster" onClick={play} aria-label="Play Four to win, 46 seconds">
          <img width="640" height="360" src="/tutorial/landscape.webp" alt="" />
          <i>
            <Play size={25} fill="currentColor" />
          </i>
          <span>0:46</span>
        </button>
      )}
      <video
        ref={video}
        hidden={!cut || error}
        controls
        playsInline
        preload="none"
        tabIndex={0}
        aria-label="Four to win"
        onEnded={() => finish(true)}
        onPlay={() => finish(false)}
        onError={(e) => {
          if (e.currentTarget.hasAttribute('src')) failed(true)
        }}
      >
        <track kind="captions" srcLang="en" label="English" src="/tutorial/en.vtt" />
      </video>
      {error && (
        <p role="alert">
          The film couldn’t load. You can still read the rules or try the last ball.
        </p>
      )}
      <div className="film-actions">
        <button className="action try-last" onClick={playLast} ref={tryButton}>
          Try the last ball <ArrowRight size={19} />
        </button>
        {cut && !error && (
          <>
            <button
              className="toggle-cc"
              aria-pressed={cc}
              aria-label="English captions"
              onClick={() => {
                const track = video.current!.textTracks[0]
                track.mode = track.mode === 'showing' ? 'disabled' : 'showing'
              }}
            >
              <Captions />
            </button>
            {ended && (
              <button className="toggle-cc" aria-label="Replay" onClick={play}>
                <RotateCcw size={20} />
              </button>
            )}
          </>
        )}
      </div>
      <Transcript />
    </div>
  )
}

export default function Rules({ close, sound, practice }: Guide) {
  const [trying, show] = useState(false)
  const back = useRef<HTMLButtonElement>(null)
  const exit = useRef(close)
  exit.current = close
  useEffect(() => {
    // A mobile Back gesture dismisses the dialog without leaving the game.
    const previous = history.state
    history.pushState({ tutorial: true }, '')
    const pop = () => exit.current()
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('popstate', pop)
      if (history.state?.tutorial) {
        history.replaceState(previous, '')
        history.back()
      }
    }
  }, [])
  if (trying)
    return (
      <>
        <LastBall sound={sound} practice={practice} />
        <button
          className="rules-back"
          onClick={() => {
            show(false)
            requestAnimationFrame(() => back.current?.focus())
          }}
        >
          <ArrowLeft size={17} />
          Back to rules
        </button>
      </>
    )
  return (
    <>
      <h2 id="panel-title">How to play</h2>
      <div className="guide">
        <Film sound={sound} tryButton={back} playLast={() => show(true)} />
        <div className="short-rules">
          <p>
            <b>Call odd or even.</b> Both pick 1–6. If the sum matches the call, the caller wins.
            The winner chooses bat or bowl.
          </p>
          <p>
            <b>Pick in secret.</b> Different numbers score the batter’s pick. Matching numbers mean
            out.
          </p>
          <Example />
          <p>
            <b>Chase the score.</b> Quick play gives each side one over. Every over has six balls.
            One wicket ends your innings. Beat the first score to win.
          </p>
          <p>
            <b>Match setup.</b> Choose 1–20 overs. Play a single match or a series of 3, 5 or 7.
            Best of ends at a majority. Play all finishes every match. Most wins takes the series.
          </p>
          <p>
            <b>Sudden death.</b> Tied? The chaser bats first. Play one ball each until someone
            leads.
          </p>
          <button className="action" onClick={close}>
            Got it
          </button>
        </div>
      </div>
    </>
  )
}
