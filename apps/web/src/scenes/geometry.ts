import { BufferGeometry, Float32BufferAttribute, SphereGeometry } from 'three'
import { stitchCount } from './design'
export { stitchCount } from './design'

export function ballGeometry() {
  return new SphereGeometry(1, 72, 48)
}

// Two rows of chunky round-ended dashes. One indexed mesh for both rows.
export function threadGeometry() {
  const positions: number[] = []
  const indices: number[] = []
  const sides = 6
  const radius = 0.028
  const halfLength = 0.065
  for (const half of [-1, 1]) {
    for (let i = 0; i < stitchCount; i++) {
      const start = positions.length / 3
      const longitude = (i * Math.PI * 2) / stitchCount
      for (let j = 0; j < 8; j++) {
        const cap = j < 4 ? -1 : 1
        const angle = (Math.PI / 6) * (j < 4 ? j - 3 : j - 4)
        const a = longitude + cap * halfLength + Math.sin(angle) * radius
        for (let k = 0; k < sides; k++) {
          const t = (k * 2 * Math.PI) / sides
          const v = half * 0.092 + Math.cos(t) * radius * Math.cos(angle)
          const r = 1.004 + Math.sin(t) * radius * Math.cos(angle)
          positions.push(
            Math.sin(a) * Math.cos(v) * r,
            Math.sin(v) * r,
            Math.cos(a) * Math.cos(v) * r,
          )
          if (j < 7) {
            const m = start + j * sides + k
            const n = start + j * sides + ((k + 1) % sides)
            indices.push(m, n, m + sides, n, n + sides, m + sides)
          }
        }
      }
    }
  }
  const mesh = new BufferGeometry()
  mesh.setAttribute('position', new Float32BufferAttribute(positions, 3))
  mesh.setIndex(indices)
  return mesh
}
