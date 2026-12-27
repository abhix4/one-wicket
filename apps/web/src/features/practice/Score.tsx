import { ballIcon } from '../../assets/ballIcon'
import { useLayoutEffect, useRef } from 'react'
import { m as motion, useReducedMotion } from 'motion/react'
import {
  needed,
  remaining,
  overNotation,
  type Innings,
  type Game,
  margin,
} from '@one-wicket/game-engine'
import { ArrowRight, Home, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Mascot } from '../../assets/mascots'
import bat from '../../assets/bat.svg'
import { wonResult, type Match } from './controller'
import { History, Overs } from './SeriesHistory'
import { SeriesProgress, standings } from './SeriesProgress'
import { NextMatch, SeriesCard } from './SeriesCard'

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
    <div className="scoreboard" data-long={i.limit > 6}>
      <div className="batting-info">
        <span className="kicker">{inningsTitle(g)}</span>
        <strong>
          <img alt="" src={i.batter === 0 ? bat : ballIcon(0)} />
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
        <Overs key={g.phase} match={m} live />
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
  const who = i.batter === 0 ? 'You need ' : 'They need '
  const maximum = left * 6
  if (need > maximum + 1) return who + need + '. Only ' + maximum + ' runs possible.'
  if (need === maximum + 1) return who + maximum + ' from ' + from + ' to tie.'
  return who + need + ' from ' + from + ' to win.'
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
      <SeriesProgress match={m} />
      <p className="kicker">{tied ? 'Scores level at ' + i.score : inningsTitle(m.game)}</p>
      <h1>{tied ? 'Sudden death' : 'End of innings'}</h1>
      <h2>
        {tied
          ? 'One delivery each. Highest score wins.'
          : (i.batter === 0 ? 'You' : name) + ' scored ' + plural(i.score) + '.'}
      </h2>
      <History innings={i} />
      {i.limit > 6 && (
        <span className="innings-overs">
          {overNotation(i.history.length)} / {i.limit / 6} ov
        </span>
      )}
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
  const series = m.series.format.matches > 1
  const final = series && m.series.winner !== null
  const { me } = standings(m)
  const g = m.game,
    won = wonResult(g, m.series, me),
    matchWon = g.winner === 0,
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
  const boundaries = series
    ? 0
    : g.innings.flatMap((i) => i.history).filter((d) => d.runs === 4 || d.runs === 6).length
  return (
    <motion.div
      className="result-sheet center-scene"
      data-series={series}
      data-many={m.series.cards.length >= 5}
      data-final={final}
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
      <h1
        ref={heading}
        tabIndex={-1}
        aria-describedby={series ? 'match-outcome series-tally' : 'match-outcome'}
      >
        {final
          ? won
            ? 'You won the series!'
            : 'You lost the series'
          : won
            ? 'You won!'
            : close
              ? 'So close!'
              : 'You lost'}
      </h1>
      <p id="match-outcome" role="status" aria-atomic="true">
        {reason ? (
          (won ? 'You won' : bot.name + ' won') +
          ' by forfeit. ' +
          (reason === 'left'
            ? won
              ? 'Your opponent has left.'
              : series
                ? 'You left the series.'
                : 'You left the match.'
            : reason === 'disconnect'
              ? 'Connection timed out.'
              : 'Three missed decisions.')
        ) : (
          <>
            {matchWon ? 'You won' : bot.name + ' won'}
            {series && ' match ' + (m.series.index + 1)} by {margin(g)}
            {rounds > 0 ? ' in sudden death' : ''}.
            {finish && <span className="finish-line">{finishLine(finish, matchWon, chasing)}</span>}
          </>
        )}
      </p>
      {series ? (
        <SeriesCard match={m} />
      ) : (
        g.innings.length > 0 && (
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
                  {i.limit > 6 ? (
                    <span className="innings-overs">
                      {overNotation(i.history.length)} ov{i.history.at(-1)?.wicket && ' · Out'}
                    </span>
                  ) : (
                    <History innings={i} />
                  )}
                  <b>{i.score}</b>
                </div>
              ))}
            </div>
            <div className="card-foot">
              {(g.overs ?? 1) > 1 ? (
                <Overs match={m} />
              ) : (
                <span>
                  {online
                    ? m.mode === 'FRIEND'
                      ? 'Friend match'
                      : 'Casual match'
                    : m.level + ' bot'}
                </span>
              )}
              <span>
                {boundaries} {boundaries === 1 ? 'boundary' : 'boundaries'} in total
              </span>
            </div>
          </div>
        )
      )}
      {series && !final ? (
        <NextMatch match={m} />
      ) : m.mode === 'PRACTICE' ? (
        <button className="gold-button" onClick={() => m.reset(m.level)}>
          <RotateCcw size={20} />
          {series ? 'Play series again' : 'Play again'}
        </button>
      ) : (
        <>
          {m.state.notice && !(reason === 'left' && m.state.notice === 'left') && (
            <small role="status">
              {m.state.notice === 'left'
                ? 'Your opponent has left.'
                : m.state.notice === 'timeout'
                  ? series
                    ? 'Replay request timed out.'
                    : 'Rematch request timed out.'
                  : series
                    ? 'Replay declined.'
                    : 'Rematch declined.'}
            </small>
          )}
          {m.state.offer === m.state.seat ? (
            <p role="status">Waiting for your opponent… {m.seconds}</p>
          ) : m.state.offer !== null ? (
            <div className="answer">
              <button className="gold-button" onClick={() => m.action('ACCEPT_REMATCH')}>
                {series ? 'Accept replay' : 'Accept rematch'} ({m.seconds})
              </button>
              <button onClick={() => m.action('DECLINE_REMATCH')}>Decline</button>
            </div>
          ) : rivalLeft ? (
            <button className="gold-button" onClick={series ? m.changeFormat : change}>
              {series ? 'Change format' : 'Find another opponent'}
            </button>
          ) : (
            <button className="gold-button" onClick={() => m.action('REQUEST_REMATCH')}>
              <RotateCcw size={20} />
              {series ? 'Play series again' : 'Rematch'}
            </button>
          )}
        </>
      )}
      <div className="replay-links">
        {series ? (
          final &&
          !rivalLeft && (
            <button onClick={m.changeFormat}>
              <SlidersHorizontal size={16} /> Change format
            </button>
          )
        ) : m.mode === 'PRACTICE' ? (
          <button onClick={change}>
            <SlidersHorizontal size={16} /> Change difficulty
          </button>
        ) : (
          !rivalLeft && <button onClick={change}>Find another opponent</button>
        )}
        <button onClick={home}>
          {(series || !online) && <Home size={17} />}
          {series ? 'Home' : online ? 'Return to lobby' : 'Return home'}
        </button>
      </div>
    </motion.div>
  )
}
