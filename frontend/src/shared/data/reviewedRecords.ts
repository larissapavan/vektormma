import { normalizeFighterName } from '../hooks/useFighterImages'
import type { RecordSummary } from '../types/api'

// Editorial snapshots keyed by the UFC identity used in the unified directory.
// Keep the source records intact and retire the snapshot after a new result.
export const reviewedOn = '2026-12-15'
const records = new Map<string, RecordSummary>()
function add(name: string, wins: number, losses: number, draws = 0, nc = 0) {
  records.set(normalizeFighterName(name), { wins, losses, draws, nc, total: wins + losses + draws + nc })
}

add('Aaron Pico', 15, 5)
add('Cristiane Justino', 30, 2, 0, 1)
add('Kai Kamaka III', 18, 9, 1)
add('Lucas Brennan', 11, 3)
add('Ludovit Klein', 24, 6, 1)
add('Milos Janicic', 19, 4)
add('Oumar Sy', 12, 3)
add('Patricio Pitbull', 38, 9)
add('Tyrell Fortune', 18, 4, 0, 2)

export function reviewedRecord(name?: string) {
  return name ? records.get(normalizeFighterName(name)) : undefined
}
