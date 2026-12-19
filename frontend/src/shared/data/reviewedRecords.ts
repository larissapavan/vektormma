import { normalizeFighterName } from '../hooks/useFighterImages'
import type { RecordSummary } from '../types/api'

// Editorial snapshots keyed by the UFC identity used in the unified directory.
// Keep the source records intact and retire the snapshot after a new result.
import review from './reviews.json'
export const reviewedOn = review.day
const records = new Map<string, RecordSummary>()
for (const [name,[wins,losses,draws,nc]] of Object.entries(review.records)) {
  records.set(normalizeFighterName(name), {wins,losses,draws,nc,total:wins+losses+draws+nc})
}

export function reviewedRecord(name?: string) {
  return name ? records.get(normalizeFighterName(name)) : undefined
}
