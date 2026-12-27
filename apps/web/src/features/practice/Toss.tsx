import { ballIcon } from '../../assets/ballIcon'
import { m as motion } from 'motion/react'
import type { Match } from './controller'
import { SeriesProgress } from './SeriesProgress'
import bat from '../../assets/bat.svg'

function Coin({ odd }: { odd: boolean }) {
  return (
    <span className={'coin ' + (odd ? 'gold' : 'silver')}>
      <svg viewBox="0 0 200 200" aria-hidden>
        <circle cx="100" cy="100" r="91" strokeWidth="2.3" stroke="currentColor" fill="none" />
        <circle
          cx="100"
          cy="100"
          r="84"
          strokeWidth="4"
          stroke="currentColor"
          fill="none"
          strokeDasharray="2 5"
        />
        <g fill="currentColor">
          {[0, 1, 2].map((n) => (
            <path
              key={n}
              transform={'translate(' + (71 + 29 * n) + ' ' + (n === 1 ? 40 : 47) + ')'}
              d="M0-9 3-3 10-2 5 3 6 10 0 6-6 10-5 3-10-2-3-3Z"
            />
          ))}
          <text
            x="100"
            y="108"
            textAnchor="middle"
            fontSize="47"
            fontWeight="830"
            letterSpacing="-2"
          >
            {odd ? 'Odd' : 'Even'}
          </text>
          <text x="100" y="144" textAnchor="middle" fontSize="22" fontWeight="690">
            {odd ? '1 · 3 · 5' : '2 · 4 · 6'}
          </text>
        </g>
      </svg>
    </span>
  )
}
export function Toss({ match: m }: { match: Match }) {
  const toss = m.game.toss,
    bot = m.rival
  return (
    <motion.div
      key={m.game.phase}
      className="center-scene toss"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <SeriesProgress match={m} />
      {!toss ? (
        <>
          <p className="kicker">The toss</p>
          {m.mode !== 'PRACTICE' && m.state.seat === 1 ? (
            <>
              <h1>{bot.name} calls</h1>
              <p>Wait for their call, then pick a number.</p>
              <div className="coins">
                <Coin odd />
                <Coin odd={false} />
              </div>
            </>
          ) : (
            <>
              <h1>Odd or Even?</h1>
              <p>Will the two numbers add up to odd or even?</p>
              <div className="coins">
                {(['Odd', 'Even'] as const).map((call) => (
                  <button
                    aria-label={call}
                    key={call}
                    onClick={() => m.send({ type: 'call', call })}
                  >
                    <Coin odd={call === 'Odd'} />
                  </button>
                ))}
              </div>
              <p className="toss-hint">Win the toss to choose who bats first.</p>
            </>
          )}
        </>
      ) : (
        <>
          <div className="equation">
            <img src={ballIcon(toss.moves[0])} alt={String(toss.moves[0])} /> +{' '}
            <img src={ballIcon(toss.moves[1])} alt={String(toss.moves[1])} /> = {toss.sum}
          </div>
          <p className="kicker">{toss.parity} wins!</p>
          <h1>{toss.winner === 0 ? 'You won the toss!' : bot.name + ' won the toss!'}</h1>
          {toss.winner === 0 ? (
            <div className="roles">
              {(['Bat', 'Bowl'] as const).map((role) => (
                <button
                  className="role-button"
                  key={role}
                  onClick={() => m.send({ type: 'role', seat: 0, role })}
                >
                  <img src={role === 'Bat' ? bat : '/ball-6.svg'} alt="" />
                  {role} first
                </button>
              ))}
            </div>
          ) : m.mode !== 'PRACTICE' ? (
            <p>Waiting for {bot.name} to choose batting or bowling…</p>
          ) : (
            <p>
              {bot.name} chose to {m.botRole.toLowerCase()} first. You’re{' '}
              {m.botRole === 'Bat' ? 'bowling' : 'batting'}.
            </p>
          )}
        </>
      )}
    </motion.div>
  )
}
