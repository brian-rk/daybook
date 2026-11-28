import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Broom,
  CalendarCheck,
  ChartLineUp,
  Crosshair,
  DownloadSimple,
  Hash,
  IconContext,
  MagnifyingGlass,
  Moon,
  Plus,
  Sun,
  UploadSimple,
  X,
} from '@phosphor-icons/react'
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
import { CommandPalette, type Command } from './components/CommandPalette'
import type { OpenFocus } from './components/TaskItem'
import { WeeklyReview } from './components/WeeklyReview'
import { FocusMode } from './components/FocusMode'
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

const MOD = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'

/**
 * A label used mid-sentence: "Tomorrow" → "tomorrow", "Daily" → "daily",
 * but names keep their capitals ("Every Fri", "Dec 4", "Monday").
 */
const inSentence = (label: string) =>
  /^(today|tomorrow|yesterday|daily|weekdays|weekly|monthly|every)\b/i.test(label)
    ? label[0].toLowerCase() + label.slice(1)
    : label

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export default function App() {
  const { tasks, doneDays, replaceAll, add, update, updateMany, toggle, snapshot, remove, restore, move } = useTasks()
  const [theme, setTheme] = useTheme()
  const [view, setViewState] = useState<View>(initialView)
  const [tag, setTag] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastData | null>(null)
  const [open, setOpen] = useState<{ id: string; focus: OpenFocus } | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [page, setPage] = useState<'tasks' | 'review'>('tasks')
  const [reviewOffset, setReviewOffset] = useState(0)
  const [focusId, setFocusId] = useState<string | null>(null)
  const themeBtnRef = useRef<HTMLButtonElement>(null)
  // Where focus was before the palette opened, so closing it can put focus back.
  const beforePalette = useRef<HTMLElement | null>(null)
  const composerRef = useRef<HTMLInputElement>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const toastSeq = useRef(0)
  const now = useClock()
  const today = toKey(now)

  const setView = (next: View) => {
    if (page === 'review') transition(() => setPage('tasks'))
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
      const when = task.due ? ` for ${inSentence(describeDue(task.due, today).label)}` : ''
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
    const where = due === today ? 'today' : inSentence(describeDue(due, today).label)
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
      showToast(`Repeats ${inSentence(describeRepeat(task.repeat, task.due))}. Next one: ${inSentence(next)}`)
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
  /** Typing in notes or a checklist: no View Transition per keystroke. */
  const handleEdit = (id: string, patch: Partial<Task>) => update(id, patch)
  const handleOpen = (id: string, focus: OpenFocus) => transition(() => setOpen({ id, focus }))
  const handleClose = () => transition(() => setOpen(null))

  const toggleTheme = () => {
    const r = themeBtnRef.current?.getBoundingClientRect()
    themeTransition(
      () => setTheme(theme === 'dark' ? 'light' : 'dark'),
      r ? r.left + r.width / 2 : innerWidth / 2,
      r ? r.top + r.height / 2 : 0,
    )
  }

  // ---- command palette -----------------------------------------------------
  const openPalette = () => {
    beforePalette.current = document.activeElement as HTMLElement | null
    setPaletteOpen(true)
  }

  const closePalette = () => {
    setPaletteOpen(false)
    // Put focus back, unless the command that ran already moved it somewhere.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) beforePalette.current?.focus()
    })
  }

  /** Jumps to a task from search: its view, no tag filter hiding it, opened. */
  const handlePickTask = (task: Task) => {
    if (page !== 'tasks') setPage('tasks')
    if (tag && task.tag !== tag) setTag(null)
    const dest = viewOf(task, today)
    if (dest !== view) setView(dest)
    setOpen({ id: task.id, focus: 'row' })
  }

  // ---- weekly review & focus mode ------------------------------------------
  const openReview = () => {
    setReviewOffset(0)
    transition(() => setPage('review'))
  }
  const closeReview = () => transition(() => setPage('tasks'))

  /** Open tasks in the order the current list shows them (Today's list from the Done tab). */
  const focusQueue = (view === 'done' || page === 'review'
    ? byView('today')
    : groups.flatMap((g) => g.tasks)
  ).filter((t) => !t.done)

  /** Focus on the selected or open task, else the first one in the list. */
  const startFocus = (id?: string) => {
    const selected = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.row')?.dataset.id
    const start = id ?? selected ?? open?.id ?? focusQueue[0]?.id
    const task = tasks.find((t) => t.id === start && !t.done) ?? focusQueue[0]
    if (!task) {
      showToast('Nothing open to focus on')
      return
    }
    setOpen(null)
    setFocusId(task.id)
  }

  const exitFocus = () => {
    const last = focusId
    setFocusId(null)
    // Put the keyboard back on the task you were looking at, if it's still listed.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`.row[data-id="${last}"]`)?.focus())
  }

  const overdueCount = tasks.filter((t) => !t.done && t.due && t.due < today).length
  const commands: Command[] = [
    { id: 'new', label: 'New task', icon: <Plus />, keys: 'N', run: () => composerRef.current?.focus() },
    { id: 'focus', label: 'Focus on one task', icon: <Crosshair />, keys: 'F', run: () => startFocus() },
    { id: 'review', label: 'Weekly review', icon: <ChartLineUp />, keys: 'R', run: openReview },
    ...VIEWS.map((v, i) => ({
      id: `view-${v.id}`,
      label: `Go to ${v.label}`,
      icon: <ArrowRight />,
      keys: String(i + 1),
      run: () => setView(v.id),
    })),
    ...(overdueCount
      ? [
          {
            id: 'overdue',
            label: `Move ${plural(overdueCount, 'overdue task')} to today`,
            icon: <CalendarCheck />,
            run: () => handleGroupAction('overdue'),
          },
        ]
      : []),
    ...(counts.done
      ? [{ id: 'clear', label: `Clear ${plural(counts.done, 'finished task')}`, icon: <Broom />, run: handleClearDone }]
      : []),
    ...(tag ? [{ id: 'untag', label: `Stop filtering by #${tag}`, icon: <X />, run: () => handleTag(null) }] : []),
    {
      id: 'theme',
      label: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
      icon: theme === 'dark' ? <Sun /> : <Moon />,
      run: toggleTheme,
    },
    { id: 'export', label: 'Download a backup', icon: <DownloadSimple />, run: handleExport },
    { id: 'import', label: 'Restore from a backup', icon: <UploadSimple />, run: () => importRef.current?.click() },
  ]
  const handleMove = (dragId: string, targetId: string, pos: 'before' | 'after') =>
    transition(() => move(dragId, targetId, pos))
  const handleTag = (next: string | null) => transition(() => setTag((cur) => (cur === next ? null : next)))

  // ---- keyboard shortcuts --------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Focus mode handles its own keys.
      if (focusId) return
      // Ctrl/Cmd+K works from anywhere, even while typing.
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (paletteOpen) closePalette()
        else openPalette()
        return
      }
      if (paletteOpen) return
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return
      if (page === 'review' && (e.key === 'Escape' || e.key === 'r')) {
        e.preventDefault()
        closeReview()
      } else if (page === 'review' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault()
        setReviewOffset((o) => Math.min(0, o + (e.key === 'ArrowLeft' ? -1 : 1)))
      } else if (e.key === 'r') {
        e.preventDefault()
        openReview()
      } else if (e.key === 'f') {
        e.preventDefault()
        startFocus()
      } else if (page === 'review' && !['1', '2', '3', '4'].includes(e.key)) {
        return
      } else if (e.key === 'n' || e.key === '/') {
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
    open,
    onOpen: handleOpen,
    onClose: handleClose,
    onEdit: handleEdit,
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
                onClick={openPalette}
                aria-label="Search and commands"
                aria-keyshortcuts="Control+K Meta+K"
                title={`Search and commands (${MOD} K)`}
              >
                <MagnifyingGlass />
              </button>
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
                ref={themeBtnRef}
                className="icon-btn theme-btn"
                onClick={toggleTheme}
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

          <button
            type="button"
            className={`review-link${page === 'review' ? ' is-active' : ''}`}
            onClick={page === 'review' ? closeReview : openReview}
            aria-keyshortcuts="R"
          >
            <ChartLineUp /> {page === 'review' ? 'Back to tasks' : 'Weekly review'}
          </button>

          <p className="keys">
            <kbd>{MOD}</kbd> <kbd>K</kbd> search <span className="keys-gap" /> <kbd>N</kbd> new task{' '}
            <span className="keys-gap" /> <kbd>1</kbd> to <kbd>4</kbd> views
            <br />
            <kbd>J</kbd> <kbd>K</kbd> move <span className="keys-gap" /> <kbd>Enter</kbd> open{' '}
            <span className="keys-gap" /> <kbd>X</kbd> done <span className="keys-gap" /> <kbd>E</kbd> rename{' '}
            <span className="keys-gap" /> <kbd>S</kbd> snooze
            <br />
            <kbd>F</kbd> focus <span className="keys-gap" /> <kbd>R</kbd> weekly review
          </p>
        </aside>

        <main className="work">
          {page === 'review' ? (
            <WeeklyReview
              tasks={tasks}
              doneDays={doneDays}
              today={today}
              offset={reviewOffset}
              onOffset={(o) => setReviewOffset(Math.min(0, o))}
              onPickTask={handlePickTask}
              onBack={closeReview}
            />
          ) : (
            <>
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
            </>
          )}
        </main>

        <Toast toast={toast} onClose={closeToast} />

        {focusId && (
          <FocusMode
            queue={tasks.some((t) => t.id === focusId && !t.done) && !focusQueue.some((t) => t.id === focusId)
              ? [tasks.find((t) => t.id === focusId)!, ...focusQueue]
              : focusQueue}
            startId={focusId}
            today={today}
            onDone={(id) => handleToggle(id)}
            onEdit={handleEdit}
            onExit={exitFocus}
          />
        )}

        {paletteOpen && (
          <CommandPalette
            commands={commands}
            tasks={tasks}
            today={today}
            onPickTask={handlePickTask}
            onClose={closePalette}
          />
        )}
      </div>
    </IconContext.Provider>
  )
}
