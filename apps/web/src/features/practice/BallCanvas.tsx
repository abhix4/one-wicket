import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import type { Group } from 'three'
import type { Ball } from '@one-wicket/game-engine'
import { CricketBall } from '../../scenes/CricketBall'
import { playingDesign } from '../../scenes/design'
import type { Pose } from './flightPath'

export interface Renderer {
  poses: Pose[]
  draw: () => void
}
interface Props {
  driver: Renderer
  player: Ball
  opponent: Ball
  ready: () => void
  lost: () => void
}
function Models({ driver, player, opponent, ready, lost }: Props) {
  const groups = useRef<Group[]>([])
  const { gl, invalidate, size, setDpr } = useThree()
  useEffect(() => {
    // The moving layer covers a screen but paints only two balls. Bound
    // bandwidth on large and high-density displays, including rotation.
    const cap = Math.sqrt(1_300_000 / Math.max(1, size.width * size.height))
    setDpr(Math.min(devicePixelRatio, 1.65, Math.max(0.85, cap)))
    invalidate()
  }, [size.width, size.height, setDpr, invalidate])
  const designs = useMemo(
    () => [playingDesign(player), playingDesign(opponent)],
    [player, opponent],
  )
  useEffect(() => {
    driver.draw = invalidate
    gl.domElement.addEventListener('webglcontextlost', lost)
    const id = requestAnimationFrame(ready)
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', lost)
      driver.draw = () => {}
      cancelAnimationFrame(id)
    }
  }, [driver, invalidate, gl, ready, lost])
  useFrame(({ size }) => {
    groups.current.forEach((group, j) => {
      const p = driver.poses[j]
      group.visible = !!p?.visible
      if (!group.visible) return
      group.position.set(p.x - size.width / 2, size.height / 2 - p.y + p.lift, j * 250)
      const radius = p.size / 2
      group.scale.set(radius * (1 + p.squash), radius * (1 - p.squash), radius)
      group.rotation.set(0, p.flip, -p.spin, 'ZXY')
    })
  })
  return designs.map((design, i) => (
    <group
      key={i}
      ref={(g) => {
        if (g) groups.current[i] = g
      }}
    >
      <CricketBall design={design} />
    </group>
  ))
}
export default function BallCanvas(props: Props) {
  return (
    <Canvas
      orthographic
      frameloop="demand"
      camera={{ position: [0, 0, 850], near: 1, far: 1700 }}
      dpr={[1, 1.55]}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
    >
      <Suspense fallback={null}>
        <Models {...props} />
      </Suspense>
    </Canvas>
  )
}
