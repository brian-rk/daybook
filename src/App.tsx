import { useEffect, useRef, useState } from 'react'
import { DownloadSimple, Hash, IconContext, Moon, Sun, UploadSimple, X } from '@phosphor-icons/react'
import type { Task, TaskGroup, View } from './types'
import { createTask, useTasks } from './hooks/useTasks'
import { useTheme } from './hooks/useTheme'
import { addDays, describeDue, fromKey, groupLabel, toKey } from './lib/dates'
import { themeTransition, transition } from './lib/transition'
import { focusRow } from './lib/rows'
import { describeRepeat, firstDue, nextDue } from './lib/repeat'
import { getStreak } from './lib/streak'
import { downloadBackup, parseBackup } from './lib/backup'
import type { ParsedTask } from './lib/parse'
import { Composer } from './components/Composer'
import { TaskList } from './components/TaskList'
import { DayProgress } from './components/DayProgress'
import { Toast, type ToastData } from './components/Toast'
import './App.css'

const VIEWS: { id: View; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'anytime', label: 'Anytime' },
  { id: 'done', label: 'Done' },
]

const EMPTY: Record<View, { title: string; body: string }> = {
  today: { title: 'Nothing due today', body: 'Add a task above and it lands here.' },
  upcoming: { title: 'Nothing scheduled', body: 'Type a date with a task, like “Dentist fri”, to plan ahead.' },
  anytime: { title: 'No undated tasks', body: 'Tasks you add without a date show up here.' },
  done: { title: 'No finished tasks yet', body: 'Check off a task and it moves here.' },
}

const VIEW_STORAGE_KEY = 'daybook.view'

function viewOf(task: Task, today: string): View {
  if (task.done) return 'done'
  if (!task.due) return 'anytime'
  return task.due <= today ? 'today' : 'upcoming'
}

function initialView(): View {
  try {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY)
    if (VIEWS.some((v) => v.id === saved)) return saved as View
  } catch {
    // ignore
  }
  return 'today'
}

/** Current time, refreshed every minute so "today" rolls over at midnight. */
function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export default function App() {
  const { tasks, doneDays, replaceAll, add, update, updateMany, toggle, snapshot, remove, restore, move } = useTasks()
  const [theme, setTheme] = useTheme()
  const [view, setViewState] = useState<View>(initialView)
  const [tag, setTag] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastData | null>(null)
  const composerRef = useRef<HTMLInputElement>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const toastSeq = useRef(0)
  const now = useClock()
  const today = toKey(now)

  const setView = (next: View) => {
    if (next === view) return
    transition(() => setViewState(next))
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next)
    } catch {
      // ignore
    }
  }

  const showToast = (message: string, action?: ToastData['action']) =>
    setToast({ id: ++toastSeq.current, message, action })
  const closeToast = () => setToast(null)

  // ---- derived lists -------------------------------------------------------
  const matchesTag = (t: Task) => !tag || t.tag === tag
  const visible = tasks.filter(matchesTag)
  const byView = (v: View) => visible.filter((t) => viewOf(t, today) === v)

  const counts: Record<View, number> = {
    today: byView('today').length,
    upcoming: byView('upcoming').length,
    anytime: byView('anytime').length,
    done: byView('done').length,
  }

  const completedToday = tasks.filter(
    (t) => t.done && t.completedAt && toKey(new Date(t.completedAt)) === today,
  )
  const openToday = tasks.filter((t) => viewOf(t, today) === 'today').length

  const tags = [...new Set(tasks.map((t) => t.tag).filter((t): t is string => Boolean(t)))].sort()

  let groups: TaskGroup[] = []
  if (view === 'upcoming') {
    const upcoming = byView('upcoming').sort((a, b) => a.due!.localeCompare(b.due!))
    const byDay = new Map<string, Task[]>()
    for (const t of upcoming) byDay.set(t.due!, [...(byDay.get(t.due!) ?? []), t])
    groups = [...byDay].map(([key, list]) => ({ key, label: groupLabel(key, today), tasks: list }))
  } else if (view === 'today') {
    const list = byView('today')
    const overdue = list.filter((t) => t.due! < today)
    const dueToday = list.filter((t) => t.due === today)
    if (overdue.length)
      groups.push({
        key: 'overdue',
        label: 'Overdue',
        tone: 'overdue',
        action: 'Move to today',
        tasks: overdue,
      })
    if (dueToday.length)
      groups.push({ key: 'today', label: overdue.length ? 'Due today' : undefined, tasks: dueToday })
  } else if (view === 'done') {
    const done = byView('done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
    if (done.length) groups = [{ key: 'done', tasks: done }]
  } else {
    const list = byView(view)
    if (list.length) groups = [{ key: view, tasks: list }]
  }

  const doneSection = view === 'today' ? completedToday.filter(matchesTag) : []

  // ---- actions -------------------------------------------------------------
  const handleAdd = (parsed: ParsedTask) => {
    let { due, repeat } = parsed
    if (repeat) {
      // Repeating tasks always carry a date; monthly ones remember which day of the month.
      due = firstDue(repeat, due, today)
      if (repeat.unit === 'month' && !repeat.anchor) repeat = { ...repeat, anchor: Number(due.slice(8)) }
    }
    const task = createTask({ title: parsed.title, priority: parsed.priority, due, tag: parsed.tag, repeat })
    transition(() => add(task))
    const dest = viewOf(task, today)
    if (dest !== view) {
      const label = VIEWS.find((v) => v.id === dest)!.label
      const when = task.due ? ` for ${describeDue(task.due, today).label.toLowerCase()}` : ''
      showToast(`Added to ${label}${when}`, { label: 'Show', run: () => setView(dest) })
    }
  }

  const handleDelete = (id: string) => {
    const removed = snapshot([id])
    transition(() => remove([id]))
    showToast('Task deleted', { label: 'Undo', run: () => transition(() => restore(removed)) })
  }

  const handleClearDone = () => {
    const ids = byView('done').map((t) => t.id)
    if (!ids.length) return
    const removed = snapshot(ids)
    transition(() => remove(ids))
    showToast(`${plural(ids.length, 'task')} cleared`, {
      label: 'Undo',
      run: () => transition(() => restore(removed)),
    })
  }

  /** Gives `list` a new due date, with an Undo that puts every old date back. */
  const handleReschedule = (list: Task[], due: string) => {
    const before = list.map((t) => ({ id: t.id, patch: { due: t.due } }))
    transition(() => updateMany(list.map((t) => ({ id: t.id, patch: { due } }))))
    const where = due === today ? 'today' : describeDue(due, today).label.toLowerCase()
    showToast(`${list.length === 1 ? 'Moved' : `${plural(list.length, 'task')} moved`} to ${where}`, {
      label: 'Undo',
      run: () => transition(() => updateMany(before)),
    })
  }

  const handleGroupAction = (key: string) => {
    if (key === 'overdue') handleReschedule(byView('today').filter((t) => t.due! < today), today)
  }

  const handleSnooze = (id: string) => {
    const task = tasks.find((t) => t.id === id)
    if (task) handleReschedule([task], toKey(addDays(fromKey(today), 1)))
  }

  // ---- backup --------------------------------------------------------------
  const handleExport = () => {
    downloadBackup({ tasks, doneDays })
    showToast(`Saved a backup of ${plural(tasks.length, 'task')}`)
  }

  /** Replaces everything with the file's contents; Undo brings the old list back. */
  const handleImport = async (file: File) => {
    try {
      const backup = parseBackup(await file.text())
      const before = { tasks, doneDays }
      transition(() => replaceAll(backup.tasks, backup.doneDays))
      showToast(`Restored ${plural(backup.tasks.length, 'task')}`, {
        label: 'Undo',
        run: () => transition(() => replaceAll(before.tasks, before.doneDays)),
      })
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't read that file")
    }
  }

  const handleToggle = (id: string) => {
    const task = tasks.find((t) => t.id === id)
    transition(() => toggle(id))
    // The next copy usually lands in another view, so say where it went.
    if (task?.repeat && !task.done) {
      const next = describeDue(nextDue(task.repeat, task.due, today), today).label
      showToast(`Repeats ${describeRepeat(task.repeat, task.due).toLowerCase()}. Next one: ${next.toLowerCase()}`)
    }
  }

  const handleStopRepeat = (id: string) => {
    const task = tasks.find((t) => t.id === id)
    if (!task?.repeat) return
    const repeat = task.repeat
    transition(() => update(id, { repeat: undefined }))
    showToast('Stopped repeating', { label: 'Undo', run: () => transition(() => update(id, { repeat })) })
  }
  const handleUpdate = (id: string, patch: Partial<Task>) => transition(() => update(id, patch))
  const handleMove = (dragId: string, targetId: string, pos: 'before' | 'after') =>
    transition(() => move(dragId, targetId, pos))
  const handleTag = (next: string | null) => transition(() => setTag((cur) => (cur === next ? null : next)))

  // ---- keyboard shortcuts --------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'n' || e.key === '/') {
        e.preventDefault()
        composerRef.current?.focus()
      } else if (e.key === 'j') {
        e.preventDefault()
        focusRow(1)
      } else if (e.key === 'k') {
        e.preventDefault()
        focusRow(-1)
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        setView(VIEWS[Number(e.key) - 1].id)
      } else if (e.key === 'Escape' && tag) {
        handleTag(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const defaultDue =
    view === 'today' ? today : view === 'upcoming' ? toKey(addDays(fromKey(today), 1)) : undefined

  const isEmpty = groups.length === 0 && doneSection.length === 0

  const weekday = now.toLocaleDateString(undefined, { weekday: 'long' })
  const dayNumber = now.getDate()
  const month = now.toLocaleDateString(undefined, { month: 'long' })

  const listProps = {
    today,
    onToggle: handleToggle,
    onDelete: handleDelete,
    onStopRepeat: handleStopRepeat,
    onSnooze: handleSnooze,
    onGroupAction: handleGroupAction,
    onUpdate: handleUpdate,
    onMove: handleMove,
    onTagClick: handleTag,
  }

  return (
    <IconContext.Provider value={{ size: '1em', weight: 'regular' }}>
      <div className="app">
        <aside className="day">
          <div className="day-top">
            <p className="wordmark">Daybook</p>
            <div className="day-tools">
              <button
                type="button"
                className="icon-btn"
                onClick={handleExport}
                aria-label="Download a backup"
                title="Download a backup"
              >
                <DownloadSimple />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => importRef.current?.click()}
                aria-label="Restore from a backup"
                title="Restore from a backup"
              >
                <UploadSimple />
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  // Clear it so picking the same file again still fires.
                  e.target.value = ''
                  if (file) void handleImport(file)
                }}
              />
              <button
                type="button"
                className="icon-btn theme-btn"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect()
                  themeTransition(
                    () => setTheme(theme === 'dark' ? 'light' : 'dark'),
                    r.left + r.width / 2,
                    r.top + r.height / 2,
                  )
                }}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              >
                {/* Keyed so the incoming icon mounts fresh and plays its entrance. */}
                <span className="theme-icon" key={theme}>
                  {theme === 'dark' ? <Sun /> : <Moon />}
                </span>
              </button>
            </div>
          </div>

          <h1 className="date">
            <span className="date-weekday">{weekday}</span>
            <span className="date-number">{dayNumber}</span>
            <span className="date-month">{month}</span>
          </h1>

          <DayProgress
            done={completedToday.length}
            total={completedToday.length + openToday}
            streak={getStreak(doneDays, today)}
          />

          <p className="keys">
            <kbd>N</kbd> new task <span className="keys-gap" /> <kbd>1</kbd> to <kbd>4</kbd> switch view
            <br />
            <kbd>J</kbd> <kbd>K</kbd> move <span className="keys-gap" /> <kbd>X</kbd> done{' '}
            <span className="keys-gap" /> <kbd>E</kbd> rename <span className="keys-gap" /> <kbd>S</kbd> snooze
          </p>
        </aside>

        <main className="work">
          <Composer
            inputRef={composerRef}
            defaultDue={defaultDue}
            defaultTag={tag ?? undefined}
            onAdd={handleAdd}
          />

          <nav className="tabs" aria-label="Views">
            {VIEWS.map((v, i) => (
              <button
                key={v.id}
                type="button"
                className={`tab${view === v.id ? ' is-active' : ''}`}
                aria-current={view === v.id ? 'page' : undefined}
                aria-keyshortcuts={String(i + 1)}
                onClick={() => setView(v.id)}
              >
                {view === v.id && <span className="tab-pill" aria-hidden="true" />}
                <span className="tab-label">{v.label}</span>
                {counts[v.id] > 0 && <span className="tab-count">{counts[v.id]}</span>}
              </button>
            ))}
          </nav>

          {tags.length > 0 && (
            <div className="tag-bar" role="group" aria-label="Filter by tag">
              {tags.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`tag-filter${tag === t ? ' is-active' : ''}`}
                  aria-pressed={tag === t}
                  onClick={() => handleTag(t)}
                >
                  <Hash />
                  {t}
                  {tag === t && <X className="tag-x" weight="bold" />}
                </button>
              ))}
            </div>
          )}

          {isEmpty ? (
            <div className="empty" key={view + (tag ?? '')}>
              <p className="empty-title">{tag ? `No #${tag} tasks here` : EMPTY[view].title}</p>
              <p className="empty-body">{EMPTY[view].body}</p>
            </div>
          ) : (
            <TaskList groups={groups} {...listProps} />
          )}

          {doneSection.length > 0 && (
            <div className="completed">
              <TaskList
                groups={[{ key: 'completed', label: 'Done today', tone: 'done', tasks: doneSection }]}
                {...listProps}
              />
            </div>
          )}

          {view === 'done' && counts.done > 0 && (
            <button type="button" className="clear-btn" onClick={handleClearDone}>
              Clear {plural(counts.done, 'finished task')}
            </button>
          )}
        </main>

        <Toast toast={toast} onClose={closeToast} />
      </div>
    </IconContext.Provider>
  )
}
