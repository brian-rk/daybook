/** 0 = none, 1 = low, 2 = medium, 3 = high */
export type Priority = 0 | 1 | 2 | 3

export interface Task {
  id: string
  title: string
  done: boolean
  priority: Priority
  /** Local calendar day, `YYYY-MM-DD` */
  due?: string
  tag?: string
  createdAt: number
  completedAt?: number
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
