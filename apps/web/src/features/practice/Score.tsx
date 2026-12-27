import { useLayoutEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { needed, remaining, type Innings, type Game, margin } from '@one-wicket/game-engine'
import { ArrowRight, Home, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Mascot } from '../../assets/mascots'
import bat from '../../assets/bat.svg'
import type { Match } from './controller'

export function History({ innings: i, live = false }: { innings: Innings; live?: boolean }) {
  return (
    <ol className="over" aria-label="Delivery history">
      {Array.from({ length: i.limit }, (_, j) => {
        const d = i.history[j]
        const current = live && j === i.history.length
        const label = d
          ? d.wicket
            ? 'Wicket'
            : plural(d.runs)
          : current
            ? 'Current'
            : live
              ? 'Upcoming'
              : 'Unused'
        return (
          <li
            key={j}
            data-runs={d?.runs}
            aria-current={current ? 'step' : undefined}
            aria-label={'Ball ' + (j + 1) + ', ' + label}
          >
            {d ? d.wicket ? 'W' : d.runs : current ? <i /> : '–'}
          </li>
        )
      })}
    </ol>
  )
}
function inningsTitle(g: Game) {
  return g.innings.length > 2
    ? 'Sudden death · ' + Math.floor((g.innings.length - 1) / 2)
    : g.innings.length === 1
      ? '1st innings'
      : '2nd innings'
}
export function Score({ match: m }: { match: Match }) {
  const g = m.game,
    i = g.innings.at(-1)!,
    left = remaining(i)
  const role = i.batter === 0 ? 'You’re batting' : 'You’re bowling'
  return (
    <div className="scoreboard">
      <div className="batting-info">
        <span className="kicker">{inningsTitle(g)}</span>
        <strong>
          <img alt="" src={i.batter === 0 ? bat : '/pick-0.svg'} />
          {role}
        </strong>
      </div>
      <div className="runs" role="status" aria-atomic="true">
        <motion.strong
          key={i.score}
          initial={{ rotateX: -75, y: 5 }}
          animate={{ rotateX: 0, y: 0 }}
          transition={{ duration: 0.21 }}
        >
          {i.score}
        </motion.strong>
        <span>{i.target === null ? (i.score === 1 ? 'run' : 'runs') : 'Target ' + i.target}</span>
      </div>
      <div className="over-info">
        <span className="kicker">
          {i.history.at(-1)?.wicket ? 'Wicket' : left === 1 ? 'Final ball' : left + ' balls left'}
        </span>
        <History innings={i} live={g.phase !== 'RESULT'} />
      </div>
    </div>
  )
}
export function situation(i: Innings) {
  const need = needed(i)
  if (need === null)
    return i.batter === 0
      ? 'Score your pick. If they match it, you’re out.'
      : 'Match their number to take the wicket.'
  const left = remaining(i)
  if (!need) return i.batter === 0 ? 'You reached the target!' : 'They reached the target.'
  if (!left || i.history.at(-1)?.wicket) return need === 1 ? 'Scores level!' : 'Target defended!'
  const from = left === 1 ? 'the final ball' : left + ' balls'
  return (i.batter === 0 ? 'You need ' : 'They need ') + need + ' from ' + from + ' to win.'
}
const plural = (score: number) => (score === 1 ? '1 run' : score + ' runs')
export function Interval({ match: m }: { match: Match }) {
  const i = m.game.innings.at(-1)!
  const name = m.rival.name
  const tied = m.game.phase === 'SUDDEN_DEATH'
  return (
    <motion.div
      className="intermission center-scene"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <p className="kicker">{tied ? 'Scores level at ' + i.score : inningsTitle(m.game)}</p>
      <h1>{tied ? 'Sudden death' : 'End of innings'}</h1>
      <h2>
        {tied
          ? 'One delivery each. Highest score wins.'
          : (i.batter === 0 ? 'You' : name) + ' scored ' + plural(i.score) + '.'}
      </h2>
      <History innings={i} />
      <p>
        {tied
          ? (i.batter === 0 ? 'You bat first' : name + ' bats first') + ' this round.'
          : (i.batter === 0 ? name + ' needs ' : 'You need ') + (i.score + 1) + ' to win.'}
      </p>
      {m.mode !== 'PRACTICE' ? (
        <p className="kicker">Next innings in {m.count}</p>
      ) : (
        <button aria-label="Continue" className="gold-button" onClick={m.next}>
          Continue <span>({m.count})</span>
          <ArrowRight size={20} />
        </button>
      )}
    </motion.div>
  )
}
function Confetti() {
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 30 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37) % 98) + '%',
            background: ['#ffce5e', '#fff7da', '#fa694e'][i % 3],
            animationDelay: ((i * 21) % 59) * 0.01 + 's',
            animationDuration: 1.6 + (i % 5) * 0.25 + 's',
          }}
        />
      ))}
    </div>
  )
}
function finishLine(i: Innings, won: boolean, chasing: boolean) {
  if (chasing) {
    const left = remaining(i)
    return left
      ? 'Chase complete with ' + left + (left === 1 ? ' ball' : ' balls') + ' left.'
      : 'Chase complete on the last ball!'
  }
  if (i.history.at(-1)?.wicket) {
    const when = i.history.length === 1 ? 'the first ball' : 'ball ' + i.history.length
    return (won ? 'You took the wicket' : 'You were out') + ' on ' + when + '.'
  }
  return won ? 'You defended your score.' : 'You ran out of balls.'
}

export function Result({
  match: m,
  change,
  home,
}: {
  match: Match
  change: () => void
  home: () => void
}) {
  const g = m.game,
    won = g.winner === 0,
    bot = m.rival
  const online = m.mode !== 'PRACTICE'
  const reason = online ? m.state.forfeit : null
  const rounds = Math.max(0, Math.ceil(g.innings.length / 2) - 1)
  const reduced = useReducedMotion()
  const finish = g.innings.at(-1)
  const chasing = finish?.batter === g.winner
  // Reserve a narrow loss for sudden death, a last-ball chase or a margin of at most two runs.
  const close =
    !reason &&
    finish &&
    (rounds > 0 || (chasing ? remaining(finish) === 0 : finish.target! - finish.score <= 3))
  const scores = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true })
    const list = scores.current
    if (!list || rounds < 2) return
    const showFinish = () => {
      list.scrollTop = list.scrollHeight
    }
    showFinish()
    const resize = new ResizeObserver(showFinish)
    resize.observe(list)
    return () => resize.disconnect()
  }, [])
  const rivalLeft = online && (m.state.notice === 'left' || reason === 'left')
  const boundaries = g.innings
    .flatMap((i) => i.history)
    .filter((d) => d.runs === 4 || d.runs === 6).length
  return (
    <motion.div
      className="result-sheet center-scene"
      initial={reduced ? false : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
    >
      {won && !reduced && <Confetti />}
      <motion.div
        className="result-art"
        initial={reduced ? false : { rotate: won ? -20 : 0, y: 5 }}
        animate={{ rotate: 0, y: 0 }}
        transition={{ type: 'spring', stiffness: 155, damping: 10 }}
      >
        <Mascot character={won ? 'cup' : bot.character} mood="cheer" />
      </motion.div>
      <h1 ref={heading} tabIndex={-1} aria-describedby="match-outcome">
        {won ? 'You won!' : close ? 'So close!' : 'You lost'}
      </h1>
      <p id="match-outcome" role="status" aria-atomic="true">
        {reason ? (
          (won ? 'You won' : bot.name + ' won') +
          ' by forfeit. ' +
          (reason === 'left'
            ? won
              ? 'Your opponent has left.'
              : 'You left the match.'
            : reason === 'disconnect'
              ? 'Connection timed out.'
              : 'Three missed decisions.')
        ) : (
          <>
            {won ? 'You won' : bot.name + ' won'} by {margin(g)}
            {rounds > 0 ? ' in sudden death' : ''}.
            {finish && <span className="finish-line">{finishLine(finish, won, chasing)}</span>}
          </>
        )}
      </p>
      {g.innings.length > 0 && (
        <div className="scorecard" data-tiebreak={rounds > 0}>
          {rounds > 1 && <div className="score-hint">↕ Scroll for all {rounds} tie-breaks</div>}
          <div
            ref={scores}
            className="all-innings"
            role="region"
            aria-label="Innings scores"
            tabIndex={rounds > 1 ? 0 : undefined}
          >
            {g.innings.map((i, index) => (
              <div
                className="line-score"
                key={index}
                data-winner={index >= rounds * 2 && i.batter === g.winner}
              >
                <strong>
                  {i.batter === 0 ? 'You' : bot.name}
                  {index > 1 && <small>SD {Math.floor(index / 2)}</small>}
                </strong>
                <History innings={i} />
                <b>{i.score}</b>
              </div>
            ))}
          </div>
          <div className="card-foot">
            <span>
              {online ? (m.mode === 'FRIEND' ? 'Friend match' : 'Casual match') : m.level + ' bot'}
            </span>
            <span>
              {boundaries} {boundaries === 1 ? 'boundary' : 'boundaries'} in total
            </span>
          </div>
        </div>
      )}
      {m.mode === 'PRACTICE' ? (
        <>
          <button className="gold-button" onClick={() => m.reset(m.level)}>
            <RotateCcw size={20} />
            Play again
          </button>
          <div className="replay-links">
            <button onClick={change}>
              <SlidersHorizontal size={16} />
              Change difficulty
            </button>
            <button onClick={home}>
              <Home size={17} />
              Return home
            </button>
          </div>
        </>
      ) : (
        <>
          {m.state.notice && !(reason === 'left' && m.state.notice === 'left') && (
            <small>
              {m.state.notice === 'left'
                ? 'Your opponent has left.'
                : m.state.notice === 'timeout'
                  ? 'Rematch request timed out.'
                  : 'Rematch declined.'}
            </small>
          )}
          {m.state.offer === m.state.seat ? (
            <p>Waiting for your opponent… {m.seconds}</p>
          ) : m.state.offer !== null ? (
            <div className="answer">
              <button className="gold-button" onClick={() => m.action('ACCEPT_REMATCH')}>
                Accept rematch ({m.seconds})
              </button>
              <button onClick={() => m.action('DECLINE_REMATCH')}>Decline</button>
            </div>
          ) : rivalLeft ? (
            <button className="gold-button" onClick={change}>
              Find another opponent
            </button>
          ) : (
            <button className="gold-button" onClick={() => m.action('REQUEST_REMATCH')}>
              <RotateCcw size={20} />
              Rematch
            </button>
          )}
          <div className="replay-links">
            {!rivalLeft && <button onClick={change}>Find another opponent</button>}
            <button onClick={home}>Return to lobby</button>
          </div>
        </>
      )}
    </motion.div>
  )
}
