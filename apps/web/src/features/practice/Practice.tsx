import { Mascot, type Mood } from '../../assets/mascots'
import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Check, LogOut, Volume2, VolumeX } from 'lucide-react'
import type { Difficulty } from './bot'
import type { Match } from './controller'
import { Picker, Popover } from './Picker'
import { Pitch } from './Pitch'
import { Flight } from './Flight'
import { Toss } from './Toss'
import { Interval, Result } from './Score'
import { useMatch } from './useMatch'
import type { Sound } from '../../lib/sound'
import './pitch.css'

function TurnClock({ match }: { match: Exclude<Match, { mode: 'PRACTICE' }> }) {
  const { state, game, seconds, frozen, now } = match
  if (!['CALL', 'PICK', 'ROLE'].includes(state.game.phase)) return null
  const yourTurn =
    game.phase === 'PICK' ||
    (game.phase === 'CALL' && state.seat === 0) ||
    (game.phase === 'ROLE' && game.toss?.winner === 0)
  const end = state.deadline ?? now
  const remaining = state.remaining ?? end - now
  const total = Math.max(1, end - state.startedAt)
  const fraction = Math.min(1, Math.max(0, remaining / total))
  const label = frozen ? 'Paused' : yourTurn ? 'Your turn' : 'Opponent’s turn'
  return (
    <span
      className="clock"
      role="timer"
      title={label}
      data-active={yourTurn}
      data-urgent={!frozen && yourTurn && seconds <= 3}
      aria-label={label + ', ' + seconds + ' seconds left'}
    >
      <svg viewBox="0 0 44 44" aria-hidden>
        <circle cx="22" cy="22" r="20" />
        <circle
          key={state.startedAt}
          cx="22"
          cy="22"
          r="20"
          pathLength="1"
          strokeDasharray="1"
          strokeDashoffset={1 - fraction}
        />
      </svg>
      {seconds}s
    </span>
  )
}

export default function Practice({
  level,
  sound,
  home,
}: {
  level: Difficulty
  sound: Sound
  home: () => void
}) {
  const [dialog, show] = useState<'exit' | 'change' | null>(null)
  const reduced = !!useReducedMotion()
  const [hidden, setHidden] = useState(document.hidden)
  useEffect(() => {
    const visibility = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [])
  const match = useMatch(level, reduced, !!dialog || hidden, sound.fx)
  return (
    <MatchSurface
      match={match}
      hidden={hidden}
      dialog={dialog}
      show={show}
      sound={sound}
      home={home}
      change={() => show('change')}
    />
  )
}
function rivalMood({ game, ready }: Match): Mood {
  if (game.phase === 'COMPLETE' && game.winner === 1) return 'cheer'
  if (game.phase === 'PICK' || game.phase === 'LOCKED') return ready ? 'ready' : 'thinking'
  if (game.phase === 'RESULT') {
    const innings = game.innings.at(-1)
    const ball = innings?.history.at(-1)
    if (ball?.wicket) return innings?.batter === 0 ? 'cheer' : 'surprise'
    if (ball?.runs === 4 || ball?.runs === 6) return innings?.batter === 1 ? 'cheer' : 'surprise'
  }
  return 'idle'
}

export function MatchSurface({
  match,
  hidden = false,
  dialog,
  show,
  sound,
  home,
  change,
}: {
  match: Match
  hidden?: boolean
  dialog: 'exit' | 'change' | null
  show: (value: 'exit' | 'change' | null) => void
  sound: Sound
  home: () => void
  change: () => void
}) {
  const reduced = !!useReducedMotion()
  const bot = match.rival
  const network = match.mode !== 'PRACTICE'
  const pause = network ? match.frozen : !!dialog || hidden
  const { phase, innings } = match.game
  const current = innings.at(-1)
  const live = ['LOCKED', 'PICK', 'REVEAL', 'RESULT'].includes(phase)
  const complete = phase === 'COMPLETE'
  function exit() {
    if (complete) home()
    else show('exit')
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!dialog && e.key === 'Escape' && !e.repeat) {
        e.preventDefault()
        if (complete) home()
        else show('exit')
      }
    }
    function confirm(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('keydown', key)
    if (!network && !complete) window.addEventListener('beforeunload', confirm)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('beforeunload', confirm)
    }
  }, [dialog, complete, home, network])
  return (
    <div
      className="lobby game"
      data-phase={phase}
      data-mode={match.mode}
      data-paused={pause}
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest('button:not(.shot,[data-audio-toggle])')) sound.tap()
      }}
    >
      <header className="topbar">
        <div className="top-inner match-bar">
          <div className="brand inline-flex items-center">
            <img src="/ball.svg" alt="" />
            <span>One Wicket</span>
          </div>
          <div className="bot-info">
            <Mascot character={bot.character} mood={rivalMood(match)} />
            <div>
              <strong data-long={bot.name.length > 10}>{bot.name}</strong>
              <span>
                {network
                  ? match.mode === 'CASUAL'
                    ? 'Casual match'
                    : 'Friend match'
                  : match.level + ' bot'}
              </span>
            </div>
            {live && (
              <div className="bot-status">
                <strong>{!current ? 'Toss' : current.batter === 1 ? 'Batting' : 'Bowling'}</strong>
                <span>
                  {match.ready ? (
                    <>
                      <Check size={14} />
                      Locked in
                    </>
                  ) : (
                    <>
                      Thinking
                      <i />
                    </>
                  )}
                </span>
              </div>
            )}
          </div>
          <div className="match-actions">
            {network && <TurnClock match={match} />}
            <button
              className="speaker"
              data-audio-toggle
              aria-label="Sound"
              aria-pressed={sound.enabled}
              onClick={sound.toggle}
            >
              {sound.enabled ? <Volume2 size={21} /> : <VolumeX size={21} />}
            </button>
            <button
              aria-label={complete ? 'Exit results' : 'Exit match'}
              className="exit"
              onClick={exit}
            >
              <LogOut size={18} />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </header>
      <motion.main
        className="practice-field"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
      >
        {live ? (
          <Pitch match={match} sound={sound} />
        ) : phase === 'CALL' || phase === 'ROLE' ? (
          <Toss match={match} />
        ) : complete ? (
          <Result match={match} change={change} home={home} />
        ) : (
          <Interval match={match} />
        )}
        {/* Keep the same demand canvas through toss, both innings and rematches. */}
        <Flight match={match} reduced={reduced} paused={pause} />
      </motion.main>
      {dialog === 'change' && match.mode === 'PRACTICE' ? (
        <Picker
          play={(difficulty) => {
            match.reset(difficulty)
            show(null)
          }}
          close={() => show(null)}
        />
      ) : dialog === 'exit' ? (
        <Popover title="Leave this match?" close={() => show(null)}>
          <h2>Leave this match?</h2>
          <p>
            {network
              ? 'Leaving now forfeits this match. The timer keeps running.'
              : 'Your current practice match will end.'}
          </p>
          <button className="action" onClick={() => show(null)}>
            Keep playing
          </button>
          <button className="leave" onClick={home}>
            Leave match
          </button>
        </Popover>
      ) : null}
    </div>
  )
}
