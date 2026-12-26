import { Canvas } from '@react-three/fiber'
import { Suspense, useEffect } from 'react'
import { CricketBall } from './CricketBall'
import { designFor, playingDesign, type BallValue } from './design'

function Ready() {
  useEffect(() => {
    document.body.dataset.ready = 'true'
  }, [])
  return null
}
// Development-only, transparent studio for exporting the stills.
export default function Proof() {
  const number = Number(new URLSearchParams(location.search).get('ball')) as BallValue
  const practice = new URLSearchParams(location.search).has('play')
  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <Canvas
        orthographic
        camera={{ position: [0, 0, 10], zoom: innerWidth * 0.48 }}
        dpr={1}
        gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
      >
        <Suspense fallback={null}>
          <group rotation-y={!number ? Math.PI : 0}>
            <CricketBall design={practice ? playingDesign(number || 6) : designFor(number)} />
          </group>
          <Ready />
        </Suspense>
      </Canvas>
    </div>
  )
}
