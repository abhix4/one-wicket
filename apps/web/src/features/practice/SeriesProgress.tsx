import { other } from '@one-wicket/game-engine'
import type { Match } from './controller'
import './series.css'

// Results are in room order. The pitch always puts the local player on the left.
export function standings(m: Match) {
  const me = m.mode === 'PRACTICE' ? 0 : m.state.seat
  const [ours, theirs] = [m.series.wins[me], m.series.wins[other(me)]]
  const label = ours === theirs ? 'Series tied' : ours > theirs ? 'You lead' : 'You trail'
  return { me, label, tally: ours + '–' + theirs }
}

export function SeriesProgress({ match: m }: { match: Match }) {
  const { format, index } = m.series
  if (format.matches === 1) return null
  const { label, tally } = standings(m)
  return (
    <div className="series-progress">
      Match {index + 1} of {format.matches}
      <span> · </span>
      <strong>
        {label} {tally}
      </strong>
    </div>
  )
}
