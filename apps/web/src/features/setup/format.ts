import type { Format } from '@one-wicket/game-engine'
export const isQuick = (f: Format) => f.matches === 1 && f.overs[0] === 1
export const mixed = (f: Format) => f.overs.some((n) => n !== f.overs[0])
export const majority = (f: Format) => Math.floor(f.matches / 2) + 1
export const title = (f: Format) =>
  f.matches === 1
    ? isQuick(f)
      ? 'Quick play'
      : 'Single match'
    : f.finish === 'bestOf'
      ? 'Best of ' + f.matches
      : 'Play all ' + f.matches
export const overLabel = (n: number) => n + (n === 1 ? ' over' : ' overs')
export const summary = (f: Format) =>
  title(f) + ' · ' + (mixed(f) ? 'Custom overs' : overLabel(f.overs[0]) + ' each')
export const agreement = (f: Format) =>
  f.matches === 1
    ? 'One wicket each'
    : f.finish === 'bestOf'
      ? 'First to ' + majority(f) + ' wins'
      : 'Play every match, even after a win is certain'
export const conditional = (f: Format, index: number) =>
  f.finish === 'bestOf' && index >= majority(f)
