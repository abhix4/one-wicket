import { useState } from 'react'
import { History as HistoryIcon } from 'lucide-react'
import { overNotation, type Innings } from '@one-wicket/game-engine'
import type { Match } from './controller'
import { Popover } from './Picker'

// On the sixth result keep the completed over visible. Turn the page at the
// next pick, never as the red balls are turning over.
function currentOver(i: Innings, live: boolean) {
  return Math.max(0, Math.floor((i.history.length - (live ? 0 : 1)) / 6))
}

export function History({
  innings: i,
  live = false,
  over = currentOver(i, live),
}: {
  innings: Innings
  live?: boolean
  over?: number
}) {
  return (
    <ol className="over" aria-label={i.limit > 6 ? 'Over ' + (over + 1) : 'Delivery history'}>
      {Array.from({ length: Math.min(6, i.limit) }, (_, offset) => {
        const j = over * 6 + offset
        const d = i.history[j]
        const current = live && j === i.history.length
        const label = d
          ? d.wicket
            ? 'Wicket'
            : d.runs === 1
              ? '1 run'
              : d.runs + ' runs'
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

function PastOvers({ match: m }: { match: Match }) {
  const { innings, phase } = m.game
  return (
    <div className="past-overs" role="region" tabIndex={0} aria-label="Overs, newest first">
      {Array.from(innings)
        .reverse()
        .map((i, index) => {
          const live = !index && ['PICK', 'LOCKED', 'REVEAL'].includes(phase)
          const latest = currentOver(i, live)
          const n = innings.length - index
          const title =
            n <= 2
              ? n === 1
                ? '1st innings'
                : '2nd innings'
              : 'Sudden death ' + Math.floor((n - 1) / 2)
          return (
            <section key={n}>
              <h3>
                {title} · {i.batter === 0 ? 'You' : m.rival.name}
                <b>{i.score}</b>
              </h3>
              {Array.from({ length: latest + 1 }, (_, j) => {
                const over = latest - j
                const done = i.history.slice(over * 6, over * 6 + 6)
                const runs = done.reduce((total, d) => total + d.runs, 0)
                return (
                  <div className="past-over" key={over}>
                    <span>{i.limit === 1 ? 'Ball 1' : 'Over ' + (over + 1)}</span>
                    <History innings={i} live={live} over={over} />
                    <b>{done.length ? '+' + runs : '–'}</b>
                  </div>
                )
              })}
            </section>
          )
        })}
    </div>
  )
}

export function Overs({ match: m, live = false }: { match: Match; live?: boolean }) {
  const [open, setOpen] = useState(false)
  const i = m.game.innings.at(-1)!
  const text =
    live && i.limit > 1
      ? overNotation(i.history.length) + ' / ' + i.limit / 6 + ' ov'
      : !live && m.series.format.matches > 1
        ? 'Match ' + (m.series.index + 1) + ' overs'
        : 'Over history'
  if (!m.game.overs || m.game.overs === 1) {
    return live && i.limit > 1 ? <span className="overs">{text}</span> : null
  }
  return (
    <>
      <button
        className="overs"
        aria-label="Over history"
        aria-description={text}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <HistoryIcon size={16} />
        {text}
      </button>
      {open && (m.mode === 'PRACTICE' || !m.frozen) && (
        <div className="history-modal" onKeyDown={(e) => e.stopPropagation()}>
          <Popover title="Over history" close={() => setOpen(false)}>
            <h2>Over history</h2>
            {m.mode !== 'PRACTICE' && m.game.phase === 'PICK' && (
              <p role="timer">{m.seconds}s left to pick</p>
            )}
            <PastOvers match={m} />
          </Popover>
        </div>
      )}
    </>
  )
}
