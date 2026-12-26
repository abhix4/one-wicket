import type { Difficulty } from './bot'

const key = 'one-wicket-practice'
type Stats = {
  enabled: boolean
  totals: Partial<Record<Difficulty, { wins: number; losses: number }>>
}

export function loadStats(): Stats {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      stored &&
      typeof stored.enabled === 'boolean' &&
      stored.totals &&
      typeof stored.totals === 'object'
    )
      return stored
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
  return { enabled: false, totals: {} }
}
export function saveStats(stats: Stats) {
  try {
    localStorage.setItem(key, JSON.stringify(stats))
    return true
  } catch {
    return false
  }
}
export function recordMatch(level: Difficulty, won: boolean) {
  const stats = loadStats()
  if (!stats.enabled) return
  const current = stats.totals[level]
  stats.totals[level] = {
    wins: (Number(current?.wins) || 0) + Number(won),
    losses: (Number(current?.losses) || 0) + Number(!won),
  }
  saveStats(stats)
}
