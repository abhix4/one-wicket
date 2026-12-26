export type BallValue = 1 | 2 | 3 | 4 | 5 | 6
export interface BallDesign {
  value: BallValue
  seam: [number, number, number]
  offset: [number, number]
  tilt: number
}

// Each number keeps its colour from the lobby through the reveal.
export const ballPalette = {
  1: { face: '#b7a1ff', edge: '#9275ed' },
  2: { face: '#7ed6ff', edge: '#42adde' },
  3: { face: '#ffce55', edge: '#f3a43f' },
  4: { face: '#71e2b3', edge: '#35bc96' },
  5: { face: '#ff9dba', edge: '#ee6892' },
  6: { face: '#f84c47', edge: '#d63544' },
} as const

export function designFor(value: BallValue): BallDesign {
  if (value === 3) return { value, seam: [-0.72, 0.41, 0.565], offset: [-0.13, 0.072], tilt: -0.21 }
  if (value === 1) return { value, seam: [0.57, 0.7, 0.44], offset: [0.19, 0.18], tilt: 0.14 }
  return { value, seam: [0.69, -0.46, 0.56], offset: [0.116, -0.068], tilt: 0.16 }
}
export const designs = [designFor(6), designFor(3), designFor(1)]

export function playingDesign(value: BallValue): BallDesign {
  return { ...designFor(6), value, tilt: 0.04, offset: [0.09, -0.035] }
}
