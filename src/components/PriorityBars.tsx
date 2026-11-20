import type { Priority } from '../types'

/** Signal-strength style: one to three filled bars. Purely visual; callers supply the label. */
export function PriorityBars({ level }: { level: Priority }) {
  return (
    <span className="bars" data-level={level} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  )
}
