interface Props {
  done: number
  total: number
}

/** One segment per task due today, filled left to right as they get done. */
export function DayProgress({ done, total }: Props) {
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
    </div>
  )
}
