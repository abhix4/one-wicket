import { useEffect, useState } from 'react'
import { balls, resolve, type Ball } from '@one-wicket/game-engine'

export function Rules({ close }: { close: () => void }) {
  const [shot, choose] = useState<Ball>(6)
  useEffect(() => {
    function pick(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
      const shot = balls.find((n) => String(n) === e.key)
      if (shot) choose(shot)
    }
    window.addEventListener('keydown', pick)
    return () => window.removeEventListener('keydown', pick)
  }, [])
  const bowl = 3
  const { runs, wicket } = resolve(0, [shot, bowl])
  return (
    <>
      <h2 id="panel-title">How to play</h2>
      <p>
        <b>Call odd or even.</b> Both players pick a number from 1 to 6. If the sum matches your
        call, you choose whether to bat or bowl first.
      </p>
      <p>
        <b>Pick in secret.</b> The batter scores their number unless the bowler picks the same one.
        Then the batter is out.
      </p>
      <div className="lesson">
        <div className="lesson-pitch">
          <span>
            You
            <img key={shot} src={'/pick-' + shot + '.webp'} alt={String(shot)} />
          </span>
          <output data-out={wicket}>
            {wicket ? 'Out!' : runs === 1 ? '1 run' : runs + ' runs'}
          </output>
          <span>
            Bowler
            <img src={'/pick-' + bowl + '.webp'} alt={String(bowl)} />
          </span>
        </div>
        <strong>Try a shot against {bowl}</strong>
        <div className="lesson-choices" role="group" aria-label="Batting example">
          {balls.map((n) => (
            <button
              key={n}
              aria-keyshortcuts={String(n)}
              aria-pressed={shot === n}
              onClick={() => choose(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <p>
        <b>Chase the score.</b> Each player bats for six balls or until out. Highest score wins.
        Tied? Play one ball each until someone leads.
      </p>
      <button className="action" onClick={close}>
        Got it
      </button>
    </>
  )
}
