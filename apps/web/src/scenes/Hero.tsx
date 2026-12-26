import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import { designs } from './design'
import { CricketBat } from '../components/CricketBat'
import { rest, step } from './motion'
import type { StageBall } from './FieldCanvas'

const FieldCanvas = lazy(() => import('./FieldCanvas'))
export class SceneBoundary extends Component<
  { children: ReactNode; lost: () => void },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.lost()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function supported() {
  if (!window.WebGL2RenderingContext || navigator.hardwareConcurrency < 3) return false
  if ('deviceMemory' in navigator && Number(navigator.deviceMemory) <= 2) return false
  if ('connection' in navigator && (navigator.connection as { saveData?: boolean }).saveData)
    return false
  return true
}
function createBall(): StageBall {
  return { left: 0, top: 0, radius: 0, motion: rest() }
}

export default function Hero({
  preview,
  bounce,
  paused,
}: {
  preview: number
  bounce: () => void
  paused: boolean
}) {
  const [webgl, setWebgl] = useState(false)
  const [ready, setReady] = useState(false)
  const onLost = useCallback(() => {
    setReady(false)
    setWebgl(false)
  }, [])
  const onReady = useCallback(() => setReady(true), [])
  const reduced = useReducedMotion()
  const field = useRef<HTMLDivElement>(null)
  const draw = useRef(() => {})
  const hover = useRef(-1)
  const press = useRef({ index: -1, x: 0, y: 0 })
  const pulse = useRef([-Infinity, -Infinity, -Infinity])
  const pointerPosition = useRef({ x: -1, y: -1 })
  const suspended = useRef(paused)
  useEffect(() => {
    suspended.current = paused
  }, [paused])
  const linked = useRef(-1)
  const balls = useRef(designs.map(createBall))
  useEffect(() => {
    linked.current = preview
  }, [preview])
  useEffect(() => {
    if (supported() && !reduced) {
      let cancelled = false
      document.fonts
        .load('830 100px "Outfit Variable"')
        .then(() => {
          if (!cancelled) setWebgl(true)
        })
        .catch(() => {})
      return () => {
        cancelled = true
      }
    }
    onLost()
  }, [reduced, onLost])
  useEffect(() => {
    const stage = field.current!
    const anchors = Array.from(stage.querySelectorAll<HTMLElement>('.anchor'))
    const images = anchors.map((el) => el.querySelector('img')!)
    const shadows = anchors.map((el) => el.querySelector<HTMLElement>('.shadow-bed')!)
    const models = designs.map(rest)
    let box = stage.getBoundingClientRect(),
      last = 0,
      frame = 0,
      active = 0
    let slowFrames = 0
    function measure() {
      box = stage.getBoundingClientRect()
      anchors.forEach((el, i) => {
        const bounds = el.getBoundingClientRect()
        const radius = bounds.width / 2
        Object.assign(balls.current[i], {
          radius,
          left: bounds.left - box.left + radius,
          top: bounds.top - box.top + radius,
        })
      })
      draw.current()
    }
    function track(e: PointerEvent) {
      pointerPosition.current.x = e.clientX
      pointerPosition.current.y = e.clientY
      active = performance.now()
    }
    function release() {
      press.current.index = -1
    }
    function animate(now: number) {
      frame = requestAnimationFrame(animate)
      if (suspended.current) return
      const busy =
        press.current.index !== -1 ||
        now - active < 600 ||
        pulse.current.some((start) => now - start < 1350) ||
        hover.current !== -1 ||
        linked.current !== -1
      if (now - last < (busy ? 12 : 65)) return
      // Ignore idle frames and one-off shader compilation. Keep interaction
      // responsive on software renderers that cannot sustain even 12 fps.
      if (ready && busy) {
        slowFrames = now - last > 85 ? slowFrames + 1 : Math.max(0, slowFrames - 1)
        if (slowFrames > 14) {
          onLost()
          return
        }
      }
      const dt = Math.min(0.06, (now - last) * 0.001)
      last = now
      const { x: mouseX, y: mouseY } = pointerPosition.current
      balls.current.forEach((ball, i) => {
        const dx = (mouseX - box.left - ball.left) / ball.radius,
          dy = (mouseY - box.top - ball.top) / ball.radius
        const distance = Math.hypot(dx, dy)
        const strength = Math.max(0, 1 - distance * 0.36)
        const isOver = hover.current === i || linked.current === i
        const down = press.current.index === i
        const pointer = down
          ? {
              x: 3 * Math.tanh((mouseX - press.current.x) / ball.radius),
              y: 3 * Math.tanh((mouseY - press.current.y) / ball.radius),
            }
          : { x: dx * strength, y: dy * strength }
        const m = step(
          models[i],
          now,
          dt,
          i,
          isOver,
          pointer,
          Math.max(0, now - pulse.current[i]) * 0.001,
          down,
        )
        // Leave room above cropped balls. On tight screens some lift becomes scale.
        const lift = m.lift
        const headroom = Math.max(0, (ball.top - ball.radius - 2) / (ball.radius * 2))
        if (lift > headroom) {
          m.scale += (m.lift - headroom) * 0.35
          m.lift = Math.max(0, headroom - (m.scale - 1) * 0.5)
        }
        ball.motion = m
        if (!ready)
          images[i].style.transform =
            'translate(' +
            m.roll * 12 +
            '%,' +
            -m.lift * 96 +
            '%) rotate(' +
            (-m.roll - m.y * 0.22) +
            'rad) scale(' +
            m.scale +
            ')'
        if (busy || lift > 0.0001) {
          shadows[i].style.transform = 'scale(' + (1 + lift * 0.7) + ')'
          shadows[i].style.opacity = String(1 - lift * 2.4)
        }
      })
      draw.current()
    }
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    anchors.forEach((el) => observer.observe(el))
    measure()
    if (!reduced) frame = requestAnimationFrame(animate)
    window.addEventListener('pointermove', track)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', track)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [reduced, ready, onLost])

  return (
    <div className="field-art" ref={field} data-renderer={ready ? 'webgl' : 'stills'}>
      <CricketBat />
      {designs.map(({ value }, i) => (
        <div key={value} className={'anchor ball-' + value}>
          <div className="shadow-bed" />
          <button
            className="hit"
            aria-label={'Bounce ball ' + value}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'touch') hover.current = i
            }}
            onPointerLeave={() => (hover.current = -1)}
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) hover.current = i
            }}
            onBlur={() => (hover.current = -1)}
            onPointerDown={(e) => {
              if (!e.isPrimary) return
              pointerPosition.current = { x: e.clientX, y: e.clientY }
              press.current = { index: i, x: e.clientX, y: e.clientY }
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onClick={() => {
              pulse.current[i] = performance.now()
              bounce()
            }}
          >
            <img
              src={'/ball-' + value + '.webp'}
              alt=""
              fetchPriority={i === 0 ? 'high' : 'auto'}
              draggable={false}
            />
          </button>
        </div>
      ))}
      {webgl && (
        <div className="render-layer">
          <SceneBoundary lost={onLost}>
            <Suspense fallback={null}>
              <FieldCanvas balls={balls.current} draw={draw} onReady={onReady} onLost={onLost} />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
    </div>
  )
}
