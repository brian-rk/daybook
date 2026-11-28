import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CalendarBlank, Check, Hash, Pause, Play, X } from '@phosphor-icons/react'
import type { Task } from '../types'
import { describeDue } from '../lib/dates'

interface Props {
  /** Open tasks to work through, in list order. Finished ones drop out on their own. */
  queue: Task[]
  startId: string
  today: string
  onDone: (id: string) => void
  onEdit: (id: string, patch: Partial<Task>) => void
  onExit: () => void
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

/**
 * Counts up from when the task came on screen; P or a click pauses it.
 * Rendered with the task as its key, so each task starts from zero.
 */
function FocusTimer() {
  // Time banked from earlier running stretches, plus when the current stretch began (null = paused).
  const [banked, setBanked] = useState(0)
  const [since, setSince] = useState<number | null>(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const running = since !== null

  useEffect(() => {
    if (since === null) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [since])

  const toggle = () => {
    const t = Date.now()
    if (since !== null) {
      setBanked(banked + t - since)
      setSince(null)
    } else {
      setSince(t)
      setNow(t)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'p' || e.key === 'P') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const elapsed = banked + (since !== null ? Math.max(0, now - since) : 0)
  return (
    <button
      type="button"
      className={`focus-timer${running ? '' : ' is-paused'}`}
      onClick={toggle}
      aria-label={running ? 'Pause timer' : 'Resume timer'}
      title={running ? 'Pause (P)' : 'Resume (P)'}
    >
      {running ? <Pause weight="fill" /> : <Play weight="fill" />}
      <span>{clock(elapsed)}</span>
    </button>
  )
}

/** One task, large, with nothing else on screen. */
export function FocusMode({ queue, startId, today, onDone, onEdit, onExit }: Props) {
  const [currentId, setCurrentId] = useState<string | null>(startId)
  const index = queue.findIndex((t) => t.id === currentId)
  const task = index >= 0 ? queue[index] : undefined
  const doneRef = useRef<HTMLButtonElement>(null)
  const [leaving, setLeaving] = useState(false)

  const next = () => {
    if (queue.length > 1) setCurrentId(queue[(index + 1) % queue.length].id)
  }

  const finish = () => {
    if (!task || leaving) return
    // Pick what comes next before this one drops out of the queue.
    const after = queue[index + 1] ?? queue[index - 1]
    setLeaving(true)
    window.setTimeout(() => {
      onDone(task.id)
      setCurrentId(after?.id ?? null)
      setLeaving(false)
    }, 420)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea')
      if (e.key === 'Escape') {
        e.preventDefault()
        onExit()
      } else if (typing || e.ctrlKey || e.metaKey || e.altKey) {
        return
      } else if (e.key === 'x' || e.key === 'X') {
        e.preventDefault()
        finish()
      } else if (e.key === 'n' || e.key === 'ArrowRight') {
        e.preventDefault()
        next()
      }
    }
    // Capture, so the app's own shortcuts underneath don't also fire.
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  useEffect(() => {
    doneRef.current?.focus()
  }, [task?.id])

  const due = task?.due ? describeDue(task.due, today) : null
  const items = task?.checklist ?? []

  return (
    <div className="focus" role="dialog" aria-modal="true" aria-label="Focus mode">
      <header className="focus-bar">
        <span className="focus-label">Focus</span>
        {task && queue.length > 1 && (
          <span className="focus-count">
            {index + 1} of {queue.length}
          </span>
        )}
        <button type="button" className="focus-exit" onClick={onExit}>
          <kbd>Esc</kbd> <X />
          <span className="sr-only">Leave focus mode</span>
        </button>
      </header>

      {task ? (
        <div className={`focus-body${leaving ? ' is-leaving' : ''}`} key={task.id}>
          {(due || task.tag) && (
            <p className="focus-meta">
              {due && (
                <span className={`tone-${due.tone}`}>
                  <CalendarBlank /> {due.label}
                </span>
              )}
              {task.tag && (
                <span>
                  <Hash />
                  {task.tag}
                </span>
              )}
            </p>
          )}

          <h2 className="focus-title">{task.title}</h2>

          {task.notes && <p className="focus-notes">{task.notes}</p>}

          {items.length > 0 && (
            <ul className="focus-checklist">
              {items.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={c.done}
                    className={`focus-check${c.done ? ' is-done' : ''}`}
                    onClick={() =>
                      onEdit(task.id, {
                        checklist: items.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)),
                      })
                    }
                  >
                    <span className="check-box">
                      <Check weight="bold" />
                    </span>
                    {c.text}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="focus-actions">
            <button ref={doneRef} type="button" className="focus-done" onClick={finish}>
              <Check weight="bold" /> Done <kbd>X</kbd>
            </button>
            {queue.length > 1 && (
              <button type="button" className="focus-next" onClick={next}>
                Next <ArrowRight /> <kbd>N</kbd>
              </button>
            )}
            <FocusTimer key={task.id} />
          </div>
        </div>
      ) : (
        <div className="focus-body focus-clear">
          <h2 className="focus-title">All clear</h2>
          <p className="focus-notes">Nothing left in this list.</p>
          <div className="focus-actions">
            <button type="button" className="focus-done" onClick={onExit} autoFocus>
              Back to tasks
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
