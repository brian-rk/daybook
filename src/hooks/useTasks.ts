import { useEffect, useRef, useState } from 'react'
import type { Task } from '../types'
import { addDays, toKey, todayKey } from '../lib/dates'
import { nextDue } from '../lib/repeat'

const STORAGE_KEY = 'daybook.tasks.v1'
const DAYS_KEY = 'daybook.doneDays.v1'

export const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export const createTask = (fields: Pick<Task, 'title' | 'priority' | 'due' | 'tag' | 'repeat'>): Task => ({
  id: newId(),
  done: false,
  createdAt: Date.now(),
  ...fields,
})

function seed(): Task[] {
  const now = new Date()
  const day = (n: number) => toKey(addDays(now, n))
  const base = Date.now()
  const t = (title: string, extra: Partial<Task> = {}, i = 0): Task => ({
    id: newId() + i,
    title,
    done: false,
    priority: 0,
    createdAt: base - i * 1000,
    ...extra,
  })
  return [
    t('Add a task by typing “Call mom tomorrow !! #family” above', { due: day(0) }, 1),
    t('Click a task to add notes or a checklist', { due: day(0), tag: 'tips' }, 2),
    t('Drag a task to move it up or down', { due: day(0), priority: 1, tag: 'tips' }, 3),
    t('Water the plants', { due: day(1), tag: 'home' }, 4),
    t('Send the portfolio link to Amara', { due: day(3), priority: 3, tag: 'work' }, 5),
    t('Read 20 pages', { tag: 'reading' }, 6),
    t('Open Daybook', { due: day(0), done: true, completedAt: base }, 7),
  ]
}

function load(): Task[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw) as Task[]
  } catch {
    // Storage blocked or corrupt, so start fresh.
  }
  return seed()
}

const dayOf = (ms: number) => toKey(new Date(ms))

/**
 * Days on which at least one task was finished, kept apart from the tasks themselves so
 * clearing or deleting finished tasks doesn't wipe out a streak.
 */
function loadDays(tasks: Task[]): string[] {
  try {
    const raw = localStorage.getItem(DAYS_KEY)
    if (raw) return JSON.parse(raw) as string[]
  } catch {
    // fall through
  }
  // First run with this feature: rebuild what history we can from finished tasks.
  return [...new Set(tasks.flatMap((t) => (t.done && t.completedAt ? [dayOf(t.completedAt)] : [])))].sort()
}

export interface Removed {
  task: Task
  index: number
}

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>(load)
  const [doneDays, setDoneDays] = useState<string[]>(() => loadDays(tasks))
  // Rows call toggle after a short animation, so read the newest list rather than a stale render's.
  const latest = useRef(tasks)

  useEffect(() => {
    latest.current = tasks
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
    } catch {
      // Private mode etc.; the app still works for this session.
    }
  }, [tasks])

  useEffect(() => {
    try {
      localStorage.setItem(DAYS_KEY, JSON.stringify(doneDays))
    } catch {
      // ignore
    }
  }, [doneDays])

  const add = (task: Task) => setTasks((ts) => [task, ...ts])

  const update = (id: string, patch: Partial<Task>) =>
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)))

  /** Applies several patches in one state update. */
  const updateMany = (patches: { id: string; patch: Partial<Task> }[]) =>
    setTasks((ts) =>
      ts.map((t) => {
        const hit = patches.find((p) => p.id === t.id)
        return hit ? { ...t, ...hit.patch } : t
      }),
    )

  /**
   * Checks a task off or back on. Finishing a repeating task also adds its next copy;
   * unchecking it takes that copy back, as long as it hasn't been finished itself.
   */
  const toggle = (id: string) => {
    const tasks = latest.current
    const task = tasks.find((t) => t.id === id)
    if (!task) return
    const today = todayKey()

    if (!task.done) {
      const next = task.repeat
        ? {
            ...task,
            id: newId(),
            due: nextDue(task.repeat, task.due, today),
            createdAt: Date.now(),
            // The next round starts with its checklist unticked.
            checklist: task.checklist?.map((c) => ({ ...c, done: false })),
          }
        : undefined
      setTasks((ts) => {
        const updated = ts.map((t) =>
          t.id === id ? { ...t, done: true, completedAt: Date.now(), nextId: next?.id } : t,
        )
        if (next) updated.splice(updated.findIndex((t) => t.id === id) + 1, 0, next)
        return updated
      })
      setDoneDays((days) => (days.includes(today) ? days : [...days, today]))
      return
    }

    const spawned = task.nextId ? tasks.find((t) => t.id === task.nextId && !t.done) : undefined
    setTasks((ts) =>
      ts
        .filter((t) => t.id !== spawned?.id)
        .map((t) => (t.id === id ? { ...t, done: false, completedAt: undefined, nextId: undefined } : t)),
    )
    // If that was the only thing finished today, today no longer counts.
    const stillDoneToday = tasks.some(
      (t) => t.id !== id && t.done && t.completedAt && dayOf(t.completedAt) === today,
    )
    if (task.completedAt && dayOf(task.completedAt) === today && !stillDoneToday)
      setDoneDays((days) => days.filter((d) => d !== today))
  }

  /** Snapshot of tasks with their positions, so a removal can be undone. */
  const snapshot = (ids: string[]): Removed[] =>
    tasks.flatMap((task, index) => (ids.includes(task.id) ? [{ task, index }] : []))

  const remove = (ids: string[]) => setTasks((ts) => ts.filter((t) => !ids.includes(t.id)))

  const restore = (items: Removed[]) =>
    setTasks((ts) => {
      const next = [...ts]
      for (const { task, index } of [...items].sort((a, b) => a.index - b.index)) {
        next.splice(Math.min(index, next.length), 0, task)
      }
      return next
    })

  /** Swaps in a whole new list, e.g. from a backup file. */
  const replaceAll = (next: Task[], days: string[]) => {
    setTasks(next)
    setDoneDays(days)
  }

  /** Moves `dragId` directly before or after `targetId`. */
  const move = (dragId: string, targetId: string, position: 'before' | 'after') =>
    setTasks((ts) => {
      const dragged = ts.find((t) => t.id === dragId)
      if (!dragged || dragId === targetId) return ts
      const rest = ts.filter((t) => t.id !== dragId)
      const at = rest.findIndex((t) => t.id === targetId)
      if (at < 0) return ts
      rest.splice(position === 'before' ? at : at + 1, 0, dragged)
      return rest
    })

  return { tasks, doneDays, replaceAll, add, update, updateMany, toggle, snapshot, remove, restore, move }
}
