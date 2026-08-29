import type { ReviewItem, SkillState } from '../types'
import { DAY } from '../lib/util'
import { masteredLevel } from './adaptive'

/**
 * Stage 0 comes back in the same session, three questions later. Everything
 * from stage 1 is a real calendar interval. Stage 5 is retired.
 */
export const SRS_INTERVALS_DAYS = [0, 1, 3, 7, 16]
export const RETIRED_STAGE = 5
export const SAME_SESSION_GAP = 3

export function scheduleReview(
  queue: ReviewItem[],
  qType: string,
  missedAtLevel: number,
  questionIndex: number,
  now: number,
): ReviewItem[] {
  const existing = queue.find((r) => r.qType === qType)
  // A miss always drops the item back to stage 0.
  const item: ReviewItem = {
    qType,
    missedAtLevel: existing ? Math.min(existing.missedAtLevel, missedAtLevel) : missedAtLevel,
    stage: 0,
    dueAt: now,
    dueAfterQuestions: questionIndex + SAME_SESSION_GAP,
  }
  return [...queue.filter((r) => r.qType !== qType), item]
}

export function advanceReview(queue: ReviewItem[], qType: string, now: number): ReviewItem[] {
  const existing = queue.find((r) => r.qType === qType)
  if (!existing) return queue
  const stage = existing.stage + 1
  if (stage >= RETIRED_STAGE) return queue.filter((r) => r.qType !== qType)
  return [
    ...queue.filter((r) => r.qType !== qType),
    {
      ...existing,
      stage,
      dueAt: now + SRS_INTERVALS_DAYS[stage] * DAY,
      dueAfterQuestions: undefined,
    },
  ]
}

export function dueReviews(state: SkillState, now: number, questionIndex: number): ReviewItem[] {
  return state.reviewQueue.filter((r) => {
    if (r.dueAfterQuestions !== undefined) return questionIndex >= r.dueAfterQuestions
    return r.dueAt <= now
  })
}

/**
 * A resurfaced item is served one level *below* where they missed it, then steps
 * back up. Review is for rebuilding confidence, not confirming the failure.
 */
export function reviewLevel(state: SkillState, item: ReviewItem): number {
  return Math.max(1, Math.min(item.missedAtLevel - 1, masteredLevel(state) + 1))
}
