import { ArrowLeft, CaretLeft, CaretRight, Check, Hash } from '@phosphor-icons/react'
import type { Task } from '../types'
import { addDays, describeDue, fromKey, toKey } from '../lib/dates'
import { getStreak } from '../lib/streak'

interface Props {
  tasks: Task[]
  doneDays: string[]
  today: string
  /** 0 = this week, -1 = last week, and so on. */
  offset: number
  onOffset: (offset: number) => void
  onPickTask: (task: Task) => void
  onBack: () => void
}

/** Monday of the week containing `key`. */
function weekStart(key: string): Date {
  const d = fromKey(key)
  return addDays(d, -((d.getDay() + 6) % 7))
}

const dayOf = (ms: number) => toKey(new Date(ms))
const short = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString(undefined, opts)

function weekTitle(offset: number, start: Date) {
  if (offset === 0) return 'This week'
  if (offset === -1) return 'Last week'
  return `Week of ${short(start, { month: 'long', day: 'numeric' })}`
}

/** A quiet look back over one week: what got finished each day, and what's still open. */
export function WeeklyReview({ tasks, doneDays, today, offset, onOffset, onPickTask, onBack }: Props) {
  const start = addDays(weekStart(today), offset * 7)
  const days = Array.from({ length: 7 }, (_, i) => toKey(addDays(start, i)))
  const first = days[0]
  const last = days[6]
  const inWeek = (key?: string) => key !== undefined && key >= first && key <= last

  const finished = tasks
    .filter((t) => t.done && t.completedAt && inWeek(dayOf(t.completedAt)))
    .sort((a, b) => a.completedAt! - b.completedAt!)
  // Due this week, already past, and still not done.
  const slipped = tasks.filter((t) => !t.done && inWeek(t.due) && t.due! < today)
  const activeDays = days.filter((d) => doneDays.includes(d)).length
  const elapsed = days.filter((d) => d <= today).length

  const tagCounts = new Map<string, number>()
  for (const t of finished) if (t.tag) tagCounts.set(t.tag, (tagCounts.get(t.tag) ?? 0) + 1)
  const topTags = [...tagCounts].sort((a, b) => b[1] - a[1]).slice(0, 4)
  const streak = getStreak(doneDays, today)

  const range = `${short(start, { month: 'short', day: 'numeric' })} – ${short(fromKey(last), {
    month: fromKey(last).getMonth() === start.getMonth() ? undefined : 'short',
    day: 'numeric',
  })}`

  return (
    <section className="review" aria-labelledby="review-title">
      <div className="review-bar">
        <button type="button" className="review-back" onClick={onBack}>
          <ArrowLeft /> Tasks
        </button>
        <div className="review-nav">
          <button type="button" className="icon-btn" onClick={() => onOffset(offset - 1)} aria-label="Previous week">
            <CaretLeft />
          </button>
          <span className="review-range">{range}</span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onOffset(offset + 1)}
            disabled={offset >= 0}
            aria-label="Next week"
          >
            <CaretRight />
          </button>
        </div>
      </div>

      <h2 id="review-title" className="review-title" key={offset}>
        {weekTitle(offset, start)}
      </h2>

      <dl className="review-stats">
        <div>
          <dt>Finished</dt>
          <dd>{finished.length}</dd>
        </div>
        <div>
          <dt>Days with progress</dt>
          <dd>
            {activeDays}
            <span className="review-of">/{elapsed}</span>
          </dd>
        </div>
        <div>
          <dt>Still open</dt>
          <dd className={slipped.length ? 'is-open' : undefined}>{slipped.length}</dd>
        </div>
        {offset === 0 && (
          <div>
            <dt>Streak</dt>
            <dd>
              {streak.days}
              <span className="review-of"> {streak.days === 1 ? 'day' : 'days'}</span>
            </dd>
          </div>
        )}
      </dl>

      {topTags.length > 0 && (
        <p className="review-tags">
          Most finished in{' '}
          {topTags.map(([tag, n], i) => (
            <span key={tag}>
              <span className="review-tag">
                <Hash />
                {tag}
              </span>{' '}
              {n}
              {i < topTags.length - 1 ? ', ' : ''}
            </span>
          ))}
        </p>
      )}

      <ol className="review-days">
        {days.map((key) => {
          const d = fromKey(key)
          const done = finished.filter((t) => dayOf(t.completedAt!) === key)
          const planned = key > today ? tasks.filter((t) => !t.done && t.due === key) : []
          return (
            <li key={key} className={`review-day${key === today ? ' is-today' : ''}${key > today ? ' is-future' : ''}`}>
              <p className="review-date">
                <span>{short(d, { weekday: 'short' })}</span>
                <span className="review-num">{d.getDate()}</span>
              </p>
              <div className="review-items">
                {done.map((t) => (
                  <button type="button" key={t.id} className="review-item" onClick={() => onPickTask(t)}>
                    <Check weight="bold" className="review-check" />
                    <span>{t.title}</span>
                  </button>
                ))}
                {planned.map((t) => (
                  <button type="button" key={t.id} className="review-item is-planned" onClick={() => onPickTask(t)}>
                    <span className="review-dot" aria-hidden="true" />
                    <span>{t.title}</span>
                  </button>
                ))}
                {!done.length && !planned.length && (
                  <p className="review-none">{key > today ? 'Nothing planned' : 'Nothing finished'}</p>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {slipped.length > 0 && (
        <div className="review-open">
          <h3 className="review-subhead">Still open from this week</h3>
          {slipped.map((t) => (
            <button type="button" key={t.id} className="review-item" onClick={() => onPickTask(t)}>
              <span className="review-dot is-overdue" aria-hidden="true" />
              <span>{t.title}</span>
              <span className="review-due">{describeDue(t.due!, today).label}</span>
            </button>
          ))}
        </div>
      )}

      <p className="review-note">Counts tasks you still have. Finished tasks you've cleared aren't included.</p>
    </section>
  )
}
