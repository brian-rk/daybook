/** 0 = none, 1 = low, 2 = medium, 3 = high */
export type Priority = 0 | 1 | 2 | 3

export interface Repeat {
  unit: 'day' | 'week' | 'month' | 'weekday'
  /** Interval, e.g. 2 for "every 2 weeks". Always 1 for weekdays. */
  every: number
  /** Day of the month a monthly task aims for, so short months don't make it drift. */
  anchor?: number
}

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface Task {
  id: string
  title: string
  done: boolean
  priority: Priority
  /** Local calendar day, `YYYY-MM-DD` */
  due?: string
  tag?: string
  repeat?: Repeat
  notes?: string
  checklist?: ChecklistItem[]
  createdAt: number
  completedAt?: number
  /** For a finished repeating task: the id of the copy it spawned, so unchecking can take it back. */
  nextId?: string
}

export type View = 'today' | 'upcoming' | 'anytime' | 'done'

export interface TaskGroup {
  key: string
  label?: string
  tone?: string
  /** Label for an optional button at the right of the group heading. */
  action?: string
  tasks: Task[]
}
