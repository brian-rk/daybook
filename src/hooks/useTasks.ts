import { useEffect, useState } from 'react'
import type { Task } from '../types'
import { addDays, toKey } from '../lib/dates'

const STORAGE_KEY = 'daybook.tasks.v1'

export const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export const createTask = (fields: Pick<Task, 'title' | 'priority' | 'due' | 'tag'>): Task => ({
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
    t('Double-click a task to rename it', { due: day(0), tag: 'tips' }, 2),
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

export interface Removed {
  task: Task
  index: number
}

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>(load)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
    } catch {
      // Private mode etc.; the app still works for this session.
    }
  }, [tasks])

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

  const toggle = (id: string) =>
    setTasks((ts) =>
      ts.map((t) =>
        t.id === id ? { ...t, done: !t.done, completedAt: t.done ? undefined : Date.now() } : t,
      ),
    )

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

  return { tasks, add, update, updateMany, toggle, snapshot, remove, restore, move }
}
