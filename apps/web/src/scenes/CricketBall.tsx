import { useMemo } from 'react'
import { CanvasTexture, Color, Matrix3, Matrix4, Quaternion, Vector3 } from 'three'
import { ballGeometry, threadGeometry } from './geometry'
import vertexShader from './ball.vert?raw'
import fragmentShader from './ball.frag?raw'
import { ballPalette, type BallDesign } from './design'

const shell = ballGeometry()
const displayRGB = (hex: string) => new Color(hex).convertLinearToSRGB()
const thread = threadGeometry()
const inks = new Map<number, CanvasTexture>()
function printedNumber(value: number) {
  if (inks.has(value)) return inks.get(value)!
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'black'
  ctx.fillRect(0, 0, 512, 512)
  ctx.font = '830 546px "Outfit Variable"'
  ctx.fillStyle = 'white'
  ctx.textAlign = 'center'
  const metrics = ctx.measureText(String(value))
  ctx.fillText(
    String(value),
    256,
    256 + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2,
  )
  const ink = new CanvasTexture(canvas)
  inks.set(value, ink)
  return ink
}

export function CricketBall({ design }: { design: BallDesign }) {
  const material = useMemo(() => {
    const palette = ballPalette[design.value]
    const pose = new Quaternion().setFromUnitVectors(
      new Vector3(0, 1, 0),
      new Vector3(...design.seam).normalize(),
    )
    const rotation = new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(pose))
    return {
      pose,
      uniforms: {
        face: { value: displayRGB(palette.face) },
        edge: { value: displayRGB(palette.edge) },
        numeral: { value: displayRGB(design.value === 6 ? '#fff9e5' : '#0b2d31') },
        ink: { value: printedNumber(design.value) },
        rest: { value: rotation },
        center: { value: design.offset },
        angle: { value: design.tilt },
      },
    }
  }, [design])
  return (
    <group quaternion={material.pose}>
      <mesh geometry={shell}>
        <shaderMaterial
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          uniforms={material.uniforms}
        />
      </mesh>
      <mesh geometry={thread}>
        <shaderMaterial
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          defines={{ THREAD: 1 }}
          uniforms={material.uniforms}
        />
      </mesh>
    </group>
  )
}
