import { balls, type Seat, type Ball } from '@one-wicket/game-engine'
import { useRef, useState, useEffect } from 'react'
import { LockKeyhole, Check } from 'lucide-react'
import type { Match } from './controller'
import { Score, situation } from './Score'
import type { Sound } from '../../lib/sound'
import { Flight } from './Flight'

function Stumps({ seat, broken }: { seat: Seat; broken: boolean }) {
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
function callout(runs: number) {
  return runs === 0 ? 'OUT!' : runs === 4 ? 'FOUR!' : runs === 6 ? 'SIX!' : '+' + runs
}
export function Pitch({
  match: m,
  sound,
  reduced,
  paused,
}: {
  match: Match
  sound: Sound
  reduced: boolean
  paused: boolean
}) {
  const field = useRef<HTMLDivElement>(null)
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
  const rolling = reveal || locked || result
  const line = !i ? 'Pick a number' : i.batter === 0 ? 'Choose your shot' : 'Predict their shot'
  const tossSum = (game.picks[0] ?? 0) + (game.picks[1] ?? 0)
  const caller = m.mode === 'PRACTICE' || m.state.seat === 0 ? 'You' : bot.name
  const details = i ? situation(i, bot.name) : 'Both picks count toward the sum.'
  const label = result ? callout(result.runs) : ''
  return (
    <div ref={field} className={'arena' + (!i ? ' toss-arena' : '')} data-runs={result?.runs}>
      <div className="scoring">
        {i ? (
          <Score match={m} />
        ) : (
          <div className="toss-title">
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
            <div className="crease" />
            <div className="crease" />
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
                  (preview ? <img src={'/pick-' + preview + '.webp'} alt="" /> : <b>?</b>)}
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
            <span>{label}</span>
          </div>
        )}
      </div>
      <div className="controls">
        <div className="instruction" aria-live="polite">
          <h2 className={reveal ? 'after-turn' : ''}>
            {picking
              ? line
              : locked
                ? m.ready
                  ? 'Both locked in'
                  : 'Waiting for ' + bot.name
                : reveal
                  ? i
                    ? 'The reveal'
                    : (tossSum % 2 ? 'Odd' : 'Even') + ' wins!'
                  : result?.wicket
                    ? 'Wicket!'
                    : i?.batter === 0
                      ? 'You score'
                      : bot.name + ' scores'}
          </h2>
          <p>
            {reveal ? (
              <span className="reveal-text after-turn">
                You picked {game.picks[0]} · {bot.name} picked {game.picks[1]}
              </span>
            ) : locked ? (
              <span className="locked-text">
                <LockKeyhole size={15} /> You picked {game.picks[0]}
              </span>
            ) : result?.wicket ? (
              'Matching numbers. No runs.'
            ) : m.mode !== 'PRACTICE' && m.auto ? (
              m.auto
            ) : result && i?.target === null ? (
              result.runs + (result.runs === 1 ? ' run' : ' runs') + ' from this ball.'
            ) : (
              details
            )}
          </p>
        </div>
        <div className="rack" aria-label="Choose a number">
          {balls.map((n) => (
            <button
              className="shot"
              key={n}
              data-number={n}
              disabled={!picking || (m.mode !== 'PRACTICE' && m.frozen)}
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
              <img alt="" draggable="false" src={'/pick-' + n + '.webp'} />
              {!!rolling && game.picks[0] === n && <Check aria-hidden strokeWidth={2.6} />}
            </button>
          ))}
        </div>
      </div>
      <Flight match={m} field={field} reduced={reduced} paused={paused} />
    </div>
  )
}
