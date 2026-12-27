import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef } from 'react'
import type { Group } from 'three'
import { CricketBall } from './CricketBall'
import { designs } from './design'
import type { BallMotion } from './motion'

export type StageBall = { left: number; top: number; radius: number; motion: BallMotion }
type Props = {
  balls: StageBall[]
  draw: { current: () => void }
  onReady: () => void
  onLost: () => void
}
const designDepth = [0, -1700, -850]

function Scene({ balls, draw, onReady, onLost }: Props) {
  const objects = useRef<Group[]>([])
  const { invalidate, gl } = useThree()
  useEffect(() => {
    const canvas = gl.domElement
    canvas.addEventListener('webglcontextlost', onLost)
    draw.current = invalidate
    invalidate()
    const frame = requestAnimationFrame(onReady)
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      draw.current = () => {}
      cancelAnimationFrame(frame)
    }
  }, [draw, invalidate, gl, onReady, onLost])
  useFrame(({ size }) => {
    objects.current.forEach((group, i) => {
      const { left, top, radius, motion: m } = balls[i]
      group.position.set(
        left - size.width / 2 + m.roll * radius * 0.26,
        size.height / 2 - top + m.lift * radius * 2,
        // The middle ball sits behind the other two, matching the CSS fallback.
        designDepth[i],
      )
      group.rotation.set(m.x, m.y, m.roll)
      group.scale.setScalar(radius * m.scale)
    })
  })
  return designs.map((design, i) => (
    <group
      key={design.value}
      ref={(el) => {
        if (el) objects.current[i] = el
      }}
    >
      <CricketBall design={design} />
    </group>
  ))
}

export default function FieldCanvas(props: Props) {
  return (
    <Canvas
      orthographic
      frameloop="demand"
      dpr={[1, 1.75]}
      camera={{ position: [0, 0, 1000], near: 1, far: 4600 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
    >
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </Canvas>
  )
}
