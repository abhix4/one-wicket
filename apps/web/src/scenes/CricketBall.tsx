import { useLayoutEffect } from 'react'
import { CanvasTexture, Color, Euler, Matrix3, Matrix4, Quaternion, ShaderMaterial } from 'three'
import { ballGeometry, threadGeometry } from './geometry'
import vertexShader from './ball.vert?raw'
import fragmentShader from './ball.frag?raw'
import { ballPalette, lettering, seamTilt, type BallDesign, type BallValue } from './design'

const shell = ballGeometry()
const thread = threadGeometry()
const displayRGB = (hex: string) => new Color(hex).convertLinearToSRGB()
const inks = new Map<BallValue, CanvasTexture>()
function printedNumber(value: BallValue) {
  if (inks.has(value)) return inks.get(value)!
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.scale(2.56, 2.56)
  ctx.fillStyle = 'white'
  ctx.fill(new Path2D(lettering[value]), 'evenodd')
  const ink = new CanvasTexture(canvas)
  inks.set(value, ink)
  return ink
}

// Only nine designs. Keep both geometry and GPU materials across transitions,
// including a double pick where both seats display the same numeral.
const cache = new Map<string, ReturnType<typeof paint>>()
function paint(design: BallDesign) {
  const pose = new Quaternion().setFromEuler(
    new Euler(seamTilt, 0, design.seamAngle - Math.PI / 2, 'ZXY'),
  )
  const rotation = new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(pose))
  const uniforms = {
    face: { value: displayRGB(ballPalette.face) },
    edge: { value: displayRGB(ballPalette.edge) },
    ink: { value: printedNumber(design.value) },
    rest: { value: rotation },
    center: { value: design.offset },
    angle: { value: design.tilt },
    highlight: { value: design.tilt === 0 ? 0.04 : design.value === 6 ? 0.2 : -0.28 },
  }
  const shader = { vertexShader, fragmentShader, uniforms }
  return {
    pose,
    body: new ShaderMaterial(shader),
    stitches: new ShaderMaterial({ ...shader, defines: { THREAD: 1 } }),
  }
}

// Each renderer subscribes to dispose on the shared resources. Release its
// listeners and GPU allocations when the last ball leaves the canvas. Three
// can upload the same geometry and ink again on the next mount.
let mounted = 0
function retainPrints() {
  mounted++
  return () => {
    if (--mounted) return
    for (const { body, stitches } of cache.values()) {
      body.dispose()
      stitches.dispose()
    }
    for (const ink of inks.values()) ink.dispose()
    shell.dispose()
    thread.dispose()
  }
}

export function CricketBall({ design }: { design: BallDesign }) {
  useLayoutEffect(retainPrints, [])
  const key = design.value + '/' + design.seamAngle
  if (!cache.has(key)) cache.set(key, paint(design))
  const material = cache.get(key)!
  return (
    <group quaternion={material.pose} dispose={null}>
      <mesh geometry={shell} material={material.body} />
      <mesh geometry={thread} material={material.stitches} />
    </group>
  )
}
