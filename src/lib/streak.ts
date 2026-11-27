import { addDays, fromKey, toKey } from './dates'

export interface Streak {
  /** Consecutive days with at least one finished task. */
  days: number
  /** False while today has nothing finished yet but yesterday did: the streak is still alive. */
  doneToday: boolean
}

/** Counts back from today, or from yesterday if today has nothing finished yet. */
export function getStreak(doneDays: string[], today: string): Streak {
  const set = new Set(doneDays)
  const doneToday = set.has(today)
  let cursor = doneToday ? fromKey(today) : addDays(fromKey(today), -1)
  let days = 0
  while (set.has(toKey(cursor))) {
    days++
    cursor = addDays(cursor, -1)
  }
  return { days, doneToday }
}
