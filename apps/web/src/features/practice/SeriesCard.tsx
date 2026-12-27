import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { overNotation, type Scorecard, type Seat } from '@one-wicket/game-engine'
import type { Match } from './controller'
import { standings } from './SeriesProgress'
import { Overs } from './SeriesHistory'

const oversLabel = (n: number) => n + (n === 1 ? ' over' : ' overs')

function MatchRows({
  card,
  number,
  overs,
  me,
}: {
  card: Scorecard
  number: number
  overs: number
  me: Seat
}) {
  // Keep every sudden-death pair with the match it decided.
  return (
    <tbody>
      {Array.from({ length: card.innings.length / 2 }, (_, round) => {
        const first = card.innings[round * 2]
        const second = card.innings[round * 2 + 1]
        const last = round * 2 + 2 === card.innings.length
        const pair = first.batter === me ? [first, second] : [second, first]
        return (
          <tr key={round}>
            <th scope="row">
              {round ? (
                <small>Sudden death {round}</small>
              ) : (
                <>
                  <span className="match-prefix">Match </span>
                  {number} <small>{oversLabel(overs)}</small>
                </>
              )}
            </th>
            {pair.map((i) => {
              const won = last && i.batter === card.winner
              return (
                <td key={i.batter} data-winner={won}>
                  <span>
                    {won && <Check size={15} strokeWidth={3} role="img" aria-label="Winner" />}
                    <b>{i.score}</b>
                    {!round && <small>{overNotation(i.balls)} ov</small>}
                  </span>
                </td>
              )
            })}
          </tr>
        )
      })}
    </tbody>
  )
}

export function SeriesCard({ match: m }: { match: Match }) {
  const { cards, format, winner, conceded } = m.series
  const { me, label, tally } = standings(m)
  const list = useRef<HTMLDivElement>(null)
  const [scrollable, setScrollable] = useState(false)
  useLayoutEffect(() => {
    const el = list.current!
    const showFinish = () => {
      setScrollable(el.scrollHeight > el.clientHeight + 1)
      el.scrollTop = el.scrollHeight
    }
    showFinish()
    const resize = new ResizeObserver(showFinish)
    resize.observe(el)
    return () => resize.disconnect()
  }, [cards.length])
  const formatLabel = format.finish === 'all' ? 'Play all ' : 'Best of '
  const history = (m.game.overs ?? 1) > 1 && m.game.innings.length > 0
  return (
    <section className="series-card">
      <div className="series-total">
        {history ? (
          <Overs match={m} />
        ) : (
          <span>
            {formatLabel}
            {format.matches}
          </span>
        )}
        <strong data-testid="series-tally" id="series-tally">
          {conceded !== null ? 'Wins' : winner === null ? label : 'Final score'} {tally}
        </strong>
      </div>
      <div
        className="series-table"
        role="region"
        aria-label="Series scorecard"
        tabIndex={scrollable ? 0 : undefined}
        ref={list}
      >
        {cards.length === 0 ? (
          <p>No completed matches</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">
                  Match{scrollable && <span aria-label="Scroll for all matches"> ↕</span>}
                </th>
                <th scope="col">You</th>
                <th scope="col" title={m.rival.name}>
                  {m.rival.name}
                </th>
              </tr>
            </thead>
            {cards.map((card, index) => (
              <MatchRows
                key={card.matchId}
                card={card}
                number={index + 1}
                overs={format.overs[index]}
                me={me}
              />
            ))}
          </table>
        )}
      </div>
    </section>
  )
}

export function NextMatch({ match: m }: { match: Match }) {
  const { index, format } = m.series
  const ready = m.mode !== 'PRACTICE' && m.state.ready[m.state.seat]
  const opponentReady = m.mode !== 'PRACTICE' && m.state.ready[1 - m.state.seat]
  return (
    <div className="next-match">
      <p role="status">
        {ready
          ? 'Waiting for your opponent…'
          : opponentReady
            ? 'Opponent ready'
            : 'Match ' + (index + 2)}
        {' · '}
        {oversLabel(format.overs[index + 1])} each
      </p>
      <button className="gold-button" disabled={ready} onClick={m.advanceMatch}>
        {ready ? (
          <>
            You’re ready <Check size={20} />
          </>
        ) : (
          <>
            Next match <ArrowRight size={20} />
          </>
        )}
      </button>
    </div>
  )
}
