/** Every task row on screen, in visual order. */
const allRows = () => [...document.querySelectorAll<HTMLElement>('.work .row')]

let lastIndex = 0

/**
 * Moves keyboard focus `delta` rows from the focused one. With no row focused,
 * picks up where the last one was (or the first row).
 */
export function focusRow(delta: number) {
  const rows = allRows()
  if (!rows.length) return
  const current = rows.findIndex((r) => r === document.activeElement?.closest('.row'))
  const index = current < 0 ? Math.min(lastIndex, rows.length - 1) : current + delta
  const next = rows[Math.max(0, Math.min(rows.length - 1, index))]
  lastIndex = rows.indexOf(next)
  next.focus()
  next.scrollIntoView({ block: 'nearest' })
}

/** Before a row leaves the list, hand focus to its neighbour so the keyboard keeps its place. */
export function focusNeighbour(row: HTMLElement) {
  const rows = allRows()
  const i = rows.indexOf(row)
  const next = rows[i + 1] ?? rows[i - 1]
  lastIndex = Math.max(0, i)
  next?.focus()
}
