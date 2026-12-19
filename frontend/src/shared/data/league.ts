import type { RankedResult } from '../services/api'
export function standings(rows: RankedResult[], period: string, now = new Date()) {
  const start = new Date(now)
  if (period === 'week') start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7))
  if (period === 'month') start.setUTCDate(1)
  const min = period === 'all' ? '' : start.toISOString().slice(0, 10)
  const players = new Map<
    string,
    {
      name: string
      right: number
      count: number
      run: number
      best: number
      model: number
      paired: number
      own: boolean
    }
  >()
  for (const r of [...rows].sort((a, b) => a.day.localeCompare(b.day))) {
    if (r.day < min) continue
    const p = players.get(r.player) ?? {
      name: r.player,
      right: 0,
      count: 0,
      run: 0,
      best: 0,
      model: 0,
      paired: 0,
      own: !!r.own,
    }
    p.count++
    p.right += Number(r.correct)
    p.run = r.correct ? p.run + 1 : 0
    p.best = Math.max(p.best, p.run)
    if (r.model != null) {
      p.paired++
      p.model += Number(r.model)
    }
    players.set(r.player, p)
  }
  return [...players.values()].sort(
    (a, b) => b.right - a.right || a.count - b.count || a.name.localeCompare(b.name),
  )
}
