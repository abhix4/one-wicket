import { ballIcon } from '../../assets/ballIcon'
import { balls, remaining, type Seat, type Ball } from '@one-wicket/game-engine'
import { useState, useEffect, useMemo, type CSSProperties } from 'react'
import { LockKeyhole, Check } from 'lucide-react'
import type { Match } from './controller'
import { Score, situation } from './Score'
import { SeriesProgress } from './SeriesProgress'
import type { Sound } from '../../lib/sound'

export function Stumps({ seat, broken }: { seat: Seat; broken: boolean }) {
  return (
    <svg
      className={'wood side-' + seat + (broken ? ' broken' : '')}
      viewBox="0 0 100 160"
      aria-hidden
      stroke="var(--deep)"
      strokeWidth="4"
      strokeLinejoin="round"
      fill="var(--gold)"
    >
      <g stroke="none" fill="#c08651" transform="translate(6 135) skewX(28) scale(1 .12)">
        {[18, 50, 82].map((x) => (
          <rect key={x} x={x - 9} width="18" height="153" rx="9" />
        ))}
      </g>
      {[18, 50, 82].map((x, j) => (
        <g key={x} transform={'translate(' + x + ' 0)'}>
          <g className={'post post-' + j}>
            <rect x="-9" y="16" width="18" height="134" rx="7" />
            <path d="M-9 38H9V58H-9Z" fill="var(--coral)" strokeWidth="3" />
            <path d="M-4 67v68" stroke="var(--cream)" strokeLinecap="round" strokeWidth="3" />
          </g>
        </g>
      ))}
      {[0, 1].map((j) => (
        <g key={j} transform={'translate(' + (j * 32 + 15) + ' 9)'}>
          <path
            className={'bail bail-' + j}
            d="M0 4H7V1H31V4H38V11H31V14H7V11H0Z"
            fill="var(--cream)"
          />
        </g>
      ))}
    </svg>
  )
}
function Crease() {
  return (
    <svg
      className="crease"
      viewBox="0 0 150 300"
      preserveAspectRatio="none"
      fill="var(--cream)"
      aria-hidden
    >
      <path d="M124 1l6 1 1 85-2 70 1 91-2 51-5-1 2-49-1-92 2-86Z" />
      <path d="M3 39l92-1 52 1-1 3-67 1-76-1zm0 220l86-2 59 2v3l-62-1-84 2Z" />
      <path d="M49 41h4l-1 115 2 104h-4l-1-99Z" opacity=".86" />
    </svg>
  )
}
// Hand-lettered, with a separate ink drop so the letters stay crisp in motion.
function Out() {
  return (
    <svg className="out-mark" viewBox="0 0 262 104" aria-hidden>
      <path
        fillRule="evenodd"
        strokeLinejoin="round"
        d="M43 10C-6 9 -7 89 41 90C91 92 93 11 43 10ZM42 34C58 34 56 66 41 66C25 66 26 34 42 34Z
        M85 11L110 9L111 58Q111 68 120 67Q129 67 129 57L128 10L153 9L154 58C155 100 86 103 86 59Z
        M161 10L217 7L219 30L202 31L204 85L179 86L177 32L162 33Z
        M225 10L251 12L244 56L226 55Z
        M234 64C253 64 250 91 232 90C215 89 215 64 234 64Z"
      />
    </svg>
  )
}
function callout(runs: number) {
  return runs === 0 ? 'OUT!' : runs === 4 ? 'FOUR!' : runs === 6 ? 'SIX!' : '+' + runs
}
export function Pitch({ match: m, sound }: { match: Match; sound: Sound }) {
  const [preview, show] = useState<Ball | null>(null)
  const game = m.game,
    i = game.innings.at(-1),
    bot = m.rival
  const reveal = game.phase === 'REVEAL',
    locked = game.phase === 'LOCKED',
    picking = game.phase === 'PICK'
  useEffect(() => {
    if (!picking) show(null)
  }, [picking])
  const result = game.phase === 'RESULT' ? i!.history.at(-1) : null
  const sending = m.mode !== 'PRACTICE' && !!m.sending
  const rolling = sending || reveal || locked || result
  const finalBall = !!i && remaining(i) + Number(!!result) === 1
  // A reconnect can land in the middle of a phase. Seek the CSS effects
  // once when the phase changes, alongside the flight's server timestamp.
  const phaseStart = m.mode !== 'PRACTICE' ? m.state.startedAt : 0
  const late = useMemo(
    () => (m.mode === 'PRACTICE' ? 0 : Math.max(0, m.now - phaseStart)),
    [phaseStart, game.phase],
  )
  const line = !i ? 'Pick a number' : i.batter === 0 ? 'Choose your shot' : 'Predict their shot'
  const tossSum = (game.picks[0] ?? 0) + (game.picks[1] ?? 0)
  const calling = m.mode === 'PRACTICE' || m.state.seat === 0
  const caller = calling ? 'You' : bot.name
  const odd = calling === (game.call === 'Odd')
  const details = i ? situation(i) : 'You need an ' + (odd ? 'odd' : 'even') + ' total to win.'
  const label = result ? callout(result.runs) : ''
  return (
    <div
      className={'arena' + (!i ? ' toss-arena' : '')}
      data-runs={result?.runs}
      data-batter={i?.batter}
      data-final={finalBall}
      data-series={m.series.format.matches > 1}
      style={{ '--late': -late + 'ms' } as CSSProperties}
    >
      <div className="scoring">
        <SeriesProgress match={m} />
        {i ? (
          <Score match={m} />
        ) : (
          <div className="toss-title" data-long={caller.length > 10}>
            <p className="kicker">The toss</p>
            <h1 className={reveal ? 'after-turn' : ''}>
              {reveal
                ? game.picks[0] + ' + ' + game.picks[1] + ' = ' + tossSum
                : caller + ' called ' + game.call}
            </h1>
          </div>
        )}
      </div>
      <div className="ground">
        <div className="boundary" />
        <div className="strip">
          <div className="earth">
            <Crease />
            <Crease />
          </div>
          {([0, 1] as const).map((seat) => (
            <Stumps key={seat} seat={seat} broken={!!result?.wicket && i?.batter === seat} />
          ))}
          {([0, 1] as const).map((seat) => (
            <div key={seat} className={'spot seat-' + seat}>
              <span className="side-label" title={seat ? bot.name : undefined}>
                {seat ? bot.name : 'You'}
              </span>
              <div className="drop-zone" aria-hidden>
                {seat === 0 &&
                  picking &&
                  (sending ? (
                    <LockKeyhole />
                  ) : preview ? (
                    <img src={ballIcon(preview)} alt="" />
                  ) : (
                    <b>?</b>
                  ))}
                {seat === 1 &&
                  (picking || (locked && !m.ready)) &&
                  (m.ready ? <LockKeyhole /> : <i />)}
              </div>
            </div>
          ))}
          {!result && <b className="versus">{i ? 'VS' : '+'}</b>}
        </div>
        {result && (
          <div className="shout" role="status" aria-label={label}>
            <span>{result.wicket ? <Out /> : label}</span>
          </div>
        )}
      </div>
      <div className="controls">
        <div className="instruction" aria-live="polite" aria-atomic="true">
          <h2 className={reveal ? 'after-turn' : ''}>
            {sending
              ? 'Sending your pick…'
              : picking
                ? line
                : locked
                  ? m.ready
                    ? 'Both locked in'
                    : 'Pick locked in'
                  : reveal
                    ? i
                      ? 'The reveal'
                      : (tossSum % 2 ? 'Odd' : 'Even') + ' wins!'
                    : result?.wicket
                      ? 'Wicket!'
                      : i?.batter === 0
                        ? 'You score'
                        : 'They score'}
          </h2>
          <p>
            {reveal ? (
              <span className="reveal-text after-turn">
                {m.mode !== 'PRACTICE' && m.state.automatic[m.state.seat]
                  ? 'Auto-picked '
                  : 'You picked '}
                {game.picks[0]} · {bot.name.length > 9 ? 'They' : bot.name}
                {m.mode !== 'PRACTICE' && m.state.automatic[1 - m.state.seat]
                  ? ' auto-picked '
                  : ' picked '}
                {game.picks[1]}
              </span>
            ) : sending || locked ? (
              <span className="locked-text">
                <LockKeyhole size={15} /> You picked {game.picks[0]}
                {!m.ready && locked ? ' · Waiting for them' : ''}
                {m.mode !== 'PRACTICE' && m.auto && locked && m.ready ? ' · Auto' : ''}
              </span>
            ) : result?.wicket ? (
              i?.batter === 0 ? (
                'They matched your pick. You’re out!'
              ) : (
                'You matched their pick. They’re out!'
              )
            ) : m.mode !== 'PRACTICE' && m.auto ? (
              m.auto
            ) : result && i?.target === null ? (
              result.runs + (result.runs === 1 ? ' run' : ' runs') + ' from this ball.'
            ) : (
              details
            )}
          </p>
        </div>
        <div className="rack" role="group" aria-label="Choose a number">
          {balls.map((n) => (
            <button
              className="shot"
              key={n}
              data-number={n}
              disabled={!picking || sending || (m.mode !== 'PRACTICE' && m.frozen)}
              data-selected={!!rolling && game.picks[0] === n}
              aria-keyshortcuts={String(n)}
              aria-label={'Pick ' + n}
              onPointerMove={(e) => {
                if (picking && preview !== n && e.pointerType === 'mouse') {
                  show(n)
                  sound.fx('hover')
                }
              }}
              onPointerLeave={() => show(null)}
              onFocus={(e) => {
                if (e.currentTarget.matches(':focus-visible')) show(n)
              }}
              onBlur={() => show(null)}
              onClick={() => {
                show(null)
                m.pick(n)
              }}
            >
              <img alt="" draggable="false" src={ballIcon(n)} />
              {!!rolling && game.picks[0] === n && <Check aria-hidden strokeWidth={2.6} />}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
