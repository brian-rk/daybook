import type { ChecklistItem, Priority, Repeat, Task } from '../types'
import { toKey } from './dates'

export interface Backup {
  tasks: Task[]
  doneDays: string[]
}

const FORMAT = 'daybook-backup'
const VERSION = 1
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** Saves every task and the streak history as a JSON file. */
export function downloadBackup({ tasks, doneDays }: Backup) {
  const data = { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), tasks, doneDays }
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `daybook-backup-${toKey(new Date())}.json`
  a.click()
  // Give the browser a moment to start the download before the URL goes away.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const day = (v: unknown) => (typeof v === 'string' && DAY_RE.test(v) ? v : undefined)

function readRepeat(v: unknown): Repeat | undefined {
  if (!isObj(v)) return undefined
  const unit = v.unit
  if (unit !== 'day' && unit !== 'week' && unit !== 'month' && unit !== 'weekday') return undefined
  const every = num(v.every)
  const anchor = num(v.anchor)
  return {
    unit,
    every: every && every >= 1 ? Math.min(Math.round(every), 99) : 1,
    ...(anchor && anchor >= 1 && anchor <= 31 ? { anchor: Math.round(anchor) } : {}),
  }
}

function readChecklist(v: unknown): ChecklistItem[] | undefined {
  if (!Array.isArray(v)) return undefined
  const items = v.flatMap((c, i): ChecklistItem[] => {
    if (!isObj(c) || typeof c.text !== 'string') return []
    return [{ id: str(c.id) ?? `c${i}`, text: c.text, done: c.done === true }]
  })
  return items.length ? items : undefined
}

/** Keeps only fields the app understands, so a hand-edited or foreign file can't break it. */
function readTask(v: unknown, seen: Set<string>): Task | null {
  if (!isObj(v)) return null
  const title = str(v.title)?.trim()
  if (!title) return null
  let id = str(v.id) ?? 't' + Math.random().toString(36).slice(2, 10)
  while (seen.has(id)) id += 'x'
  seen.add(id)
  const done = v.done === true
  const p = num(v.priority)
  return {
    id,
    title,
    done,
    priority: (p !== undefined && [0, 1, 2, 3].includes(p) ? p : 0) as Priority,
    due: day(v.due),
    tag: str(v.tag)?.toLowerCase(),
    repeat: readRepeat(v.repeat),
    notes: str(v.notes),
    checklist: readChecklist(v.checklist),
    createdAt: num(v.createdAt) ?? Date.now(),
    completedAt: done ? (num(v.completedAt) ?? Date.now()) : undefined,
    nextId: done ? str(v.nextId) : undefined,
  }
}

/** Reads a backup file's text. Accepts a Daybook backup or a bare array of tasks. Throws a readable message. */
export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("That file isn't valid JSON")
  }
  const rawTasks = Array.isArray(data) ? data : isObj(data) ? data.tasks : undefined
  if (!Array.isArray(rawTasks)) throw new Error("That file isn't a Daybook backup")
  if (isObj(data) && num(data.version) !== undefined && num(data.version)! > VERSION)
    throw new Error('That backup is from a newer version of Daybook')

  const seen = new Set<string>()
  const tasks = rawTasks.map((t) => readTask(t, seen)).filter((t): t is Task => t !== null)
  if (rawTasks.length > 0 && tasks.length === 0) throw new Error('No tasks in that file could be read')

  const rawDays = isObj(data) && Array.isArray(data.doneDays) ? data.doneDays : []
  const fromFile = rawDays.map(day).filter((d): d is string => Boolean(d))
  // Older or bare-array files have no streak history, so rebuild what we can.
  const fromTasks = tasks.flatMap((t) => (t.completedAt ? [toKey(new Date(t.completedAt))] : []))
  const doneDays = [...new Set([...fromFile, ...fromTasks])].sort()

  return { tasks, doneDays }
}
