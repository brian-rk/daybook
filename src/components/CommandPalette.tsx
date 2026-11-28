import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { CalendarBlank, Check, Hash, MagnifyingGlass } from '@phosphor-icons/react'
import type { Task } from '../types'
import { describeDue } from '../lib/dates'

export interface Command {
  id: string
  label: string
  icon: ReactNode
  /** Shortcut shown on the right, e.g. "N". */
  keys?: string
  run: () => void
}

interface Props {
  commands: Command[]
  tasks: Task[]
  today: string
  onPickTask: (task: Task) => void
  onClose: () => void
}

type Item = { kind: 'command'; command: Command } | { kind: 'task'; task: Task }

const MAX_TASKS = 8

/** Every word typed must appear somewhere in the text. */
const matches = (text: string, words: string[]) => {
  const hay = text.toLowerCase()
  return words.every((w) => hay.includes(w))
}

const taskText = (t: Task) =>
  [t.title, t.tag && `#${t.tag}`, t.notes, ...(t.checklist ?? []).map((c) => c.text)].filter(Boolean).join(' ')

/** Search tasks and run commands from one box. Ctrl/Cmd+K opens it. */
export function CommandPalette({ commands, tasks, today, onPickTask, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)
  const listId = useId()

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const foundCommands = commands.filter((c) => matches(c.label, words))
  // With no query, show what's still open; with one, search everything, open tasks first.
  const foundTasks = words.length
    ? tasks
        .filter((t) => matches(taskText(t), words))
        .sort((a, b) => Number(a.done) - Number(b.done))
        .slice(0, MAX_TASKS)
    : []
  const items: Item[] = [
    // Commands first: there are only a few, and when one matches it's usually what you meant.
    ...foundCommands.map((command): Item => ({ kind: 'command', command })),
    ...foundTasks.map((task): Item => ({ kind: 'task', task })),
  ]
  const current = Math.min(active, Math.max(0, items.length - 1))

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [current])

  const run = (item: Item | undefined) => {
    if (!item) return
    onClose()
    if (item.kind === 'task') onPickTask(item.task)
    else item.command.run()
  }

  const optionId = (i: number) => `${listId}-${i}`

  const renderItem = (item: Item, i: number) => {
    const selected = i === current
    const common = {
      id: optionId(i),
      role: 'option' as const,
      'aria-selected': selected,
      className: `palette-item${selected ? ' is-active' : ''}`,
      onMouseMove: () => setActive(i),
      onClick: () => run(item),
    }
    if (item.kind === 'command') {
      const c = item.command
      return (
        <li key={c.id} {...common}>
          <span className="palette-icon">{c.icon}</span>
          <span className="palette-label">{c.label}</span>
          {c.keys && <kbd>{c.keys}</kbd>}
        </li>
      )
    }
    const t = item.task
    const due = t.due ? describeDue(t.due, today) : null
    return (
      <li key={t.id} {...common}>
        <span className={`palette-icon palette-check${t.done ? ' is-done' : ''}`}>
          {t.done && <Check weight="bold" />}
        </span>
        <span className={`palette-label${t.done ? ' is-done' : ''}`}>{t.title}</span>
        <span className="palette-meta">
          {t.tag && (
            <span>
              <Hash />
              {t.tag}
            </span>
          )}
          {due && !t.done && (
            <span className={`tone-${due.tone}`}>
              <CalendarBlank /> {due.label}
            </span>
          )}
        </span>
      </li>
    )
  }

  return (
    <div className="palette-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search and commands">
        <div className="palette-field">
          <MagnifyingGlass />
          <input
            autoFocus
            value={query}
            placeholder="Search tasks or type a command"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={items.length ? optionId(current) : undefined}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActive((current + 1) % Math.max(1, items.length))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActive((current - 1 + items.length) % Math.max(1, items.length))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                run(items[current])
              } else if (e.key === 'Escape') {
                e.preventDefault()
                onClose()
              }
            }}
          />
        </div>

        <ul ref={listRef} id={listId} role="listbox" className="palette-list" aria-label="Results">
          {foundTasks.length > 0 && foundCommands.length > 0 && (
            <li role="presentation" className="palette-heading">
              Commands
            </li>
          )}
          {items.map((item, i) =>
            item.kind === 'task' && i === foundCommands.length && foundTasks.length > 0 ? (
              [
                <li key="tasks-heading" role="presentation" className="palette-heading">
                  Tasks
                </li>,
                renderItem(item, i),
              ]
            ) : (
              renderItem(item, i)
            ),
          )}
          {items.length === 0 && <li className="palette-empty">Nothing matches “{query.trim()}”</li>}
        </ul>

        <p className="palette-foot">
          <kbd>↑</kbd> <kbd>↓</kbd> to move <span className="keys-gap" /> <kbd>Enter</kbd> to open{' '}
          <span className="keys-gap" /> <kbd>Esc</kbd> to close
        </p>
      </div>
    </div>
  )
}
