import type { Repeat } from '../types'
import { addDays, fromKey, toKey } from './dates'

const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6

function addMonths(d: Date, n: number, anchor: number): Date {
  // Clamp to the month's last day, but aim for the original day each time so Jan 31 → Feb 28 → Mar 31.
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return new Date(first.getFullYear(), first.getMonth(), Math.min(anchor, last))
}

function step(d: Date, r: Repeat): Date {
  switch (r.unit) {
    case 'day':
      return addDays(d, r.every)
    case 'week':
      return addDays(d, 7 * r.every)
    case 'month':
      return addMonths(d, r.every, r.anchor ?? d.getDate())
    case 'weekday': {
      let next = addDays(d, 1)
      while (isWeekend(next)) next = addDays(next, 1)
      return next
    }
  }
}

/**
 * The next due date after finishing a repeating task. Steps from the old due date,
 * skipping any dates that have already passed, so a daily task finished three days
 * late comes back tomorrow, not three days ago.
 */
export function nextDue(r: Repeat, due: string | undefined, today: string): string {
  let d = step(fromKey(due ?? today), r)
  while (toKey(d) <= today) d = step(d, r)
  return toKey(d)
}

/** A repeating task always needs a date; weekday tasks should not start on a weekend. */
export function firstDue(r: Repeat, due: string | undefined, today: string): string {
  let d = fromKey(due ?? today)
  if (r.unit === 'weekday') while (isWeekend(d)) d = addDays(d, 1)
  return toKey(d)
}

const plural = (n: number, unit: string) => (n === 1 ? unit : `${n} ${unit}s`)

export function describeRepeat(r: Repeat, due?: string): string {
  if (r.unit === 'weekday') return 'Weekdays'
  if (r.every === 1) {
    if (r.unit === 'day') return 'Daily'
    if (r.unit === 'month') return 'Monthly'
    if (due) return `Every ${fromKey(due).toLocaleDateString(undefined, { weekday: 'short' })}`
    return 'Weekly'
  }
  return `Every ${plural(r.every, r.unit)}`
}
