export type BallValue = 1 | 2 | 3 | 4 | 5 | 6
export interface BallDesign {
  value: BallValue
  seamAngle: number
  offset: [number, number]
  tilt: number
}

// Coordinates in a 100-unit print. Use the same lettering on SVG and WebGL,
// independent of font loading and text metrics on different browsers.
export const lettering = {
  1: 'M35 29L49 21H60Q62 21 62 23V77Q62 79 60 79H48Q46 79 46 77V38L39 42Q37 43 36 41L32 33Q31 31 35 29Z',
  2: 'M30 35Q36 20 51 20C64 20 72 27 72 38Q72 48 62 56L51 65H71Q73 65 73 67V77Q73 79 71 79H31Q29 79 29 77V68Q29 66 31 64L51 46Q57 41 57 38C57 31 46 30 42 41Q41 43 39 42L31 38Q29 37 30 35Z',
  3: 'M32 23Q32 21 34 21H68Q70 21 70 23V32L58 44Q72 47 72 60C72 73 62 80 49 80Q35 80 28 70Q27 68 29 67L37 60Q38 59 40 61C48 70 57 67 57 60Q57 54 48 54H42Q40 54 40 52V45L51 34H34Q32 34 32 32Z',
  4: 'M48 21H61Q63 21 62 23L43 54H54V44Q54 42 56 42H67Q69 42 69 44V54H74Q76 54 76 56V65Q76 67 74 67H69V77Q69 79 67 79H56Q54 79 54 77V67H27Q25 67 25 65V56L46 22Q47 21 48 21Z',
  5: 'M34 23Q34 21 36 21H68Q70 21 70 23V33Q70 35 68 35H47L46 43C60 38 72 46 72 60C72 72 63 80 49 80Q35 80 28 70Q27 68 29 67L37 60Q39 59 40 61C47 70 57 67 57 60Q57 53 48 54Q44 54 41 57L31 53Z',
  6: 'M48 22Q49 21 51 21H65Q67 21 66 23L52 42C64 41 73 49 73 60C73 72 63 80 50 80C38 80 28 71 28 59Q28 51 35 41ZM50 52C40 52 40 67 50 67C61 67 61 52 50 52Z',
}
export const ballPalette = { face: '#e93442', edge: '#aa1834', paper: '#fff9e5', line: '#0b2d31' }
export const seamTilt = 0.73
export const stitchCount = 21

export function playingDesign(value: BallValue): BallDesign {
  return { value, seamAngle: -0.12, offset: [0.107, -0.01], tilt: 0 }
}
export function designFor(value: BallValue): BallDesign {
  if (value === 3) return { value, seamAngle: 2.72, offset: [-0.064, 0.025], tilt: -0.21 }
  if (value === 1) return { value, seamAngle: 0.92, offset: [0.14, 0.15], tilt: 0.14 }
  return { value, seamAngle: -0.5, offset: [0.115, -0.06], tilt: 0.16 }
}
export const designs = [designFor(6), designFor(3), designFor(1)]
