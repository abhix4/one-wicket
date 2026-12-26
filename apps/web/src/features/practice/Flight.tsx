import {
  lazy,
  Suspense,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { SceneBoundary, supported } from '../../scenes/Hero'
import { poseAt, type Layout } from './flightPath'
import type { Renderer } from './BallCanvas'
import type { Match } from './controller'

const BallCanvas = lazy(() => import('./BallCanvas'))
const seats = [0, 1] as const
function measure(field: HTMLElement, n: number): Layout {
  const box = field.getBoundingClientRect()
  function mark(selector: string) {
    const bounds = field.querySelector(selector)!.getBoundingClientRect()
    return {
      x: bounds.left - box.left + bounds.width / 2,
      y: bounds.top - box.top + bounds.height / 2,
      size: bounds.width,
    }
  }
  return {
    origin: mark('[data-number="' + n + '"]'),
    pads: [mark('.seat-0'), mark('.seat-1')],
    wickets: [mark('.side-0'), mark('.side-1')],
    width: box.width,
    height: box.height,
  }
}

export function Flight({
  match: m,
  field,
  reduced,
  paused,
}: {
  match: Match
  field: RefObject<HTMLDivElement | null>
  reduced: boolean
  paused: boolean
}) {
  const [canRender, allow] = useState(supported)
  const [isReady, setReady] = useState(false)
  const ready = useCallback(() => setReady(true), [])
  const lost = useCallback(() => {
    allow(false)
    setReady(false)
  }, [])
  const driver = useRef<Renderer>({ poses: [], draw: () => {} })
  const game = m.game,
    phase = game.phase
  const player = game.picks[0] ?? 6
  // A generic blank back faces the camera until the reveal starts.
  const opponent = phase === 'REVEAL' || phase === 'RESULT' ? game.picks[1]! : 6
  const progress = useRef({ game, time: 0 })
  const container = useRef<HTMLDivElement>(null)
  const use3d = canRender && !reduced
  const network = m.mode !== 'PRACTICE'
  const waiting = network && !m.ready
  const phaseStart = network ? m.state.startedAt : 0
  const serverNow = network ? m.now : 0
  useLayoutEffect(() => {
    if (phase === 'PICK' || paused) return
    const stadium = field.current ?? container.current!.parentElement!
    const layer = container.current!
    const sprites = Array.from(layer.querySelectorAll<HTMLElement>('.moving-ball'))
    const shadows = Array.from(layer.querySelectorAll<HTMLElement>('.moving-shadow'))
    const driverState = driver.current
    const trail = Array.from(layer.querySelectorAll<SVGPathElement>('.streak path'))
    if (progress.current.game !== game) progress.current = { game, time: 0 }
    const late = network && !waiting ? Math.max(0, serverNow - phaseStart) : 0
    const start = performance.now() - Math.max(late, progress.current.time)
    let marks = measure(stadium, player),
      frame = 0,
      slow = 0,
      last = 0
    const end = phase === 'LOCKED' ? Math.min(m.lag, 1200) + 510 : phase === 'REVEAL' ? 325 : 900
    function draw() {
      const now = performance.now()
      const time = now - start
      progress.current.time = time
      if (isReady && last && now - last > 90 && ++slow > 5) {
        lost()
        return
      }
      last = now
      for (const seat of seats) {
        const settled = network && phase === 'LOCKED' && !seat && m.alreadyLocked
        const p = poseAt(game, seat, marks, settled ? time + 470 : time, m.lag, reduced)
        if (waiting && seat) p.visible = false
        driverState.poses[seat] = p
        const sprite = sprites[seat],
          shadow = shadows[seat]
        sprite.hidden = shadow.hidden = !p.visible
        const scale = p.size / 100
        const pos = 'translate3d(' + (p.x - 50) + 'px,' + (p.y - 50 - p.lift) + 'px,0)'
        sprite.style.transform = pos + ' scale(' + scale + ') rotate(' + p.spin + 'rad)'
        sprite.dataset.hidden = String(p.hidden)
        sprite.dataset.trail = String(p.trail)
        if (seat === game.innings.at(-1)?.batter) {
          for (const [j, path] of trail.entries()) {
            if (!p.trail) {
              path.removeAttribute('d')
              continue
            }
            const line = Array.from({ length: 9 }, (_, k) => {
              const sample = poseAt(
                game,
                seat,
                marks,
                Math.max(0, time - (8 - k) * (18 + j * 4)),
                m.lag,
                false,
              )
              return sample.x + ',' + (sample.y - sample.lift + (j - 1) * p.size * 0.13)
            })
            path.setAttribute('d', 'M' + line.join(' L'))
            path.setAttribute('stroke-width', String(p.size * (j === 1 ? 0.062 : 0.026)))
          }
        }
        shadow.style.transform =
          'translate3d(' +
          (p.x - 50 + p.size * 0.055) +
          'px,' +
          (p.y - 50 + p.size * 0.14) +
          'px,0) scale(' +
          scale +
          ',' +
          scale * 0.87 +
          ')'
        shadow.style.opacity = String(0.84 / (1 + p.lift / 65))
      }
      driverState.draw()
      if (!reduced && time < end) frame = requestAnimationFrame(draw)
    }
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      marks = measure(stadium, player)
      draw()
    })
    observer.observe(stadium)
    draw()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [game, phase, m.lag, player, paused, field, isReady, lost, reduced])
  return (
    <div
      className="flight"
      data-renderer={isReady && use3d ? 'webgl' : 'stills'}
      ref={container}
      aria-hidden
    >
      <svg className="streak">
        <path opacity=".42" />
        <path opacity=".58" />
        <path opacity=".38" />
      </svg>
      {seats.map((j) => (
        <div key={j} className="moving-shadow" />
      ))}
      {seats.map((j) => (
        <div key={j} className="moving-ball">
          <img src="/pick-0.webp" alt="" />
          <img src={'/pick-' + (j ? opponent : player) + '.webp'} alt="" />
        </div>
      ))}
      {use3d && (
        <SceneBoundary lost={lost}>
          <Suspense fallback={null}>
            <BallCanvas
              driver={driver.current}
              player={player}
              opponent={opponent}
              ready={ready}
              lost={lost}
            />
          </Suspense>
        </SceneBoundary>
      )}
    </div>
  )
}
