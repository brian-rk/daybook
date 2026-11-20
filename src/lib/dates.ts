const DAY_MS = 86_400_000

export function toKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const todayKey = () => toKey(new Date())

export function addDays(d: Date, n: number): Date {
  const next = new Date(d)
  next.setDate(next.getDate() + n)
  return next
}

/** Whole days from `from` to `to` (both `YYYY-MM-DD`). */
export function daysBetween(from: string, to: string): number {
  return Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / DAY_MS)
}

export type DueTone = 'overdue' | 'today' | 'soon' | 'later'

function shortDate(d: Date, today: string) {
  const sameYear = d.getFullYear() === fromKey(today).getFullYear()
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  })
}

export function describeDue(key: string, today = todayKey()): { label: string; tone: DueTone } {
  const diff = daysBetween(today, key)
  const d = fromKey(key)
  if (diff < 0) return { label: diff === -1 ? 'Yesterday' : shortDate(d, today), tone: 'overdue' }
  if (diff === 0) return { label: 'Today', tone: 'today' }
  if (diff === 1) return { label: 'Tomorrow', tone: 'soon' }
  if (diff < 7) return { label: d.toLocaleDateString(undefined, { weekday: 'long' }), tone: 'soon' }
  return { label: shortDate(d, today), tone: 'later' }
}

/** Heading for a day group in the Upcoming view. */
export function groupLabel(key: string, today = todayKey()): string {
  const diff = daysBetween(today, key)
  const d = fromKey(key)
  const date = shortDate(d, today)
  if (diff === 1) return `Tomorrow · ${date}`
  if (diff < 7) return `${d.toLocaleDateString(undefined, { weekday: 'long' })} · ${date}`
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric' })
}

export function greeting(now = new Date()): string {
  const h = now.getHours()
  if (h < 5) return 'Burning the midnight oil'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  if (h < 22) return 'Good evening'
  return 'Winding down'
}
