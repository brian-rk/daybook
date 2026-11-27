import { Flame } from '@phosphor-icons/react'
import type { Streak } from '../lib/streak'

interface Props {
  done: number
  total: number
  streak: Streak
}

/** One segment per task due today, filled left to right as they get done. */
export function DayProgress({ done, total, streak }: Props) {
  const label =
    total === 0 ? 'Nothing due today' : done === total ? `All ${total} done today` : `${done} of ${total} done today`

  return (
    <div className="progress">
      {total > 0 && (
        <div className="segments" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Today's progress">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={i < done ? 'is-filled' : undefined} />
          ))}
        </div>
      )}
      <p className="progress-label">{label}</p>
      {streak.days > 0 && (
        <p className={`streak${streak.doneToday ? '' : ' is-pending'}`}>
          <Flame weight="fill" />
          <span>
            {streak.days}-day streak
            {!streak.doneToday && <span className="streak-hint"> · finish a task to keep it</span>}
          </span>
        </p>
      )}
    </div>
  )
}
