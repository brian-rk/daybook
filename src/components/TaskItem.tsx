import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent } from 'react'
import {
  ArrowsClockwise,
  CalendarBlank,
  Check,
  DotsSixVertical,
  Hash,
  ListChecks,
  Note,
  SunHorizon,
  Trash,
} from '@phosphor-icons/react'
import type { Priority, Task } from '../types'
import { addDays, describeDue, fromKey, toKey } from '../lib/dates'
import { focusNeighbour } from '../lib/rows'
import { describeRepeat } from '../lib/repeat'
import { PRIORITY_LABELS } from '../lib/priority'
import { PriorityBars } from './PriorityBars'
import { TaskDetails } from './TaskDetails'

export interface DragHandlers {
  onDragStart: (id: string) => void
  onDragEnd: () => void
  onDragOver: (e: DragEvent<HTMLLIElement>, id: string) => void
  onDrop: (e: DragEvent<HTMLLIElement>) => void
}

interface Props {
  task: Task
  today: string
  drag: DragHandlers
  dropPosition?: 'before' | 'after'
  isDragging: boolean
  onToggle: (id: string) => void
  onDelete: (id: string) => void
  onSnooze: (id: string) => void
  onStopRepeat: (id: string) => void
  onUpdate: (id: string, patch: Partial<Task>) => void
  onTagClick: (tag: string) => void
  /** Open means the title is editable and notes and checklist show underneath. */
  open?: OpenFocus
  onOpen: (id: string, focus: OpenFocus) => void
  onClose: () => void
  /** Saves without a View Transition (typing). */
  onEdit: (id: string, patch: Partial<Task>) => void
}

/** What takes focus when a task opens. */
export type OpenFocus = 'title' | 'notes' | 'row'

const COMPLETE_DELAY = 380

export function TaskItem({
  task,
  today,
  drag,
  dropPosition,
  isDragging,
  onToggle,
  onDelete,
  onSnooze,
  onStopRepeat,
  onUpdate,
  onTagClick,
  open,
  onOpen,
  onClose,
  onEdit,
}: Props) {
  const [completing, setCompleting] = useState(false)
  const expanded = open !== undefined
  const dateRef = useRef<HTMLInputElement>(null)
  const rowRef = useRef<HTMLLIElement>(null)
  const tomorrow = toKey(addDays(fromKey(today), 1))

  // "Today" on a row says nothing the view doesn't already, so only other dates show.
  const due = task.due && task.due !== today ? describeDue(task.due, today) : null
  const checked = task.done || completing

  const handleCheck = () => {
    if (completing) return
    if (task.done) {
      onToggle(task.id)
      return
    }
    // Let the box fill and the line draw before the row moves to Done.
    setCompleting(true)
    window.setTimeout(() => onToggle(task.id), COMPLETE_DELAY)
  }

  const close = () => {
    onClose()
    // The fields unmount, so give focus back to the row.
    requestAnimationFrame(() => rowRef.current?.focus())
  }

  // Opened from search: bring the row into view and put the keyboard on it.
  useEffect(() => {
    if (open !== 'row') return
    rowRef.current?.focus({ preventScroll: true })
    rowRef.current?.scrollIntoView({ block: 'center' })
  }, [open])

  // While open, clicking anywhere else closes it (the palette and toasts don't count).
  useEffect(() => {
    if (!expanded) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element
      if (rowRef.current?.contains(target) || target.closest('.palette, .toast')) return
      onClose()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [expanded, onClose])

  /** Keys that act on the focused row: X done, Enter open, E rename, S snooze, Delete remove, Esc close. */
  const handleRowKey = (e: KeyboardEvent<HTMLLIElement>) => {
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return
    const key = e.key.toLowerCase()
    const leaves = () => focusNeighbour(e.currentTarget)
    if (key === 'x' || key === ' ') {
      e.preventDefault()
      leaves()
      handleCheck()
    } else if (key === 'enter') {
      e.preventDefault()
      if (expanded) onClose()
      else onOpen(task.id, 'notes')
    } else if (key === 'e') {
      e.preventDefault()
      onOpen(task.id, 'title')
    } else if (key === 'escape' && expanded) {
      e.preventDefault()
      onClose()
    } else if (key === 's' && !task.done && task.due !== tomorrow) {
      e.preventDefault()
      leaves()
      onSnooze(task.id)
    } else if (key === 'delete' || key === 'backspace') {
      e.preventDefault()
      leaves()
      onDelete(task.id)
    }
  }

  const cyclePriority = () => onUpdate(task.id, { priority: ((task.priority + 1) % 4) as Priority })

  const done = task.checklist?.filter((c) => c.done).length ?? 0
  const total = task.checklist?.length ?? 0
  const showMeta = due || task.tag || task.repeat || task.priority > 0 || (!expanded && (task.notes || total))

  const className = ['row', expanded && 'is-open', checked && 'is-checked', isDragging && 'is-dragging', dropPosition && `drop-${dropPosition}`]
    .filter(Boolean)
    .join(' ')

  return (
    <li
      ref={rowRef}
      data-id={task.id}
      className={className}
      tabIndex={-1}
      onKeyDown={handleRowKey}
      style={{ '--vt': `task-${task.id}` } as CSSProperties}
      draggable={!expanded}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', task.id)
        drag.onDragStart(task.id)
      }}
      onDragEnd={drag.onDragEnd}
      onDragOver={(e) => drag.onDragOver(e, task.id)}
      onDrop={drag.onDrop}
    >
      <span className="grip" aria-hidden="true">
        <DotsSixVertical weight="bold" />
      </span>

      <button
        type="button"
        className="box"
        role="checkbox"
        aria-checked={checked}
        aria-label={task.title}
        onClick={handleCheck}
      >
        <Check weight="bold" />
      </button>

      <div className="row-body">
        {expanded ? (
          <TitleField
            title={task.title}
            autoFocus={open === 'title'}
            onCommit={(title) => onUpdate(task.id, { title })}
            onNext={() => rowRef.current?.querySelector<HTMLElement>('.details-notes')?.focus()}
            onCancel={close}
          />
        ) : (
          <button type="button" className="row-title" aria-expanded={false} onClick={() => onOpen(task.id, 'notes')}>
            <span>{task.title}</span>
          </button>
        )}

        {showMeta && (
          <div className="row-meta">
            {task.priority > 0 && (
              <span className="meta-priority" data-p={task.priority}>
                <PriorityBars level={task.priority} />
                <span className="sr-only">{PRIORITY_LABELS[task.priority]}</span>
              </span>
            )}
            {due && (
              <span className={`meta-due tone-${task.done ? 'later' : due.tone}`}>
                <CalendarBlank /> {due.label}
              </span>
            )}
            {task.repeat &&
              (task.done ? (
                <span className="meta-repeat">
                  <ArrowsClockwise /> {describeRepeat(task.repeat, task.due)}
                </span>
              ) : (
                <button
                  type="button"
                  className="meta-repeat"
                  onClick={() => onStopRepeat(task.id)}
                  title="Stop repeating"
                  aria-label={`Repeats ${describeRepeat(task.repeat, task.due).toLowerCase()}. Stop repeating`}
                >
                  <ArrowsClockwise /> {describeRepeat(task.repeat, task.due)}
                </button>
              ))}
            {!expanded && total > 0 && (
              <span className={`meta-checklist${done === total ? ' is-complete' : ''}`}>
                <ListChecks /> {done}/{total}
              </span>
            )}
            {!expanded && task.notes && (
              <span className="meta-notes" title="Has notes">
                <Note />
                <span className="sr-only">Has notes</span>
              </span>
            )}
            {task.tag && (
              <button type="button" className="meta-tag" onClick={() => onTagClick(task.tag!)}>
                <Hash />
                {task.tag}
              </button>
            )}
          </div>
        )}

        {expanded && (
          <TaskDetails
            task={task}
            focusNotes={open === 'notes'}
            onEdit={(patch) => onEdit(task.id, patch)}
            onClose={close}
          />
        )}
      </div>

      <div className="row-actions">
        {!task.done && (
          <>
            <button
              type="button"
              className="icon-btn"
              data-p={task.priority}
              onClick={cyclePriority}
              aria-label={`${PRIORITY_LABELS[task.priority]}. Change priority`}
              title={PRIORITY_LABELS[task.priority]}
            >
              <PriorityBars level={task.priority} />
            </button>
            {task.due !== tomorrow && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => onSnooze(task.id)}
                aria-label="Snooze to tomorrow"
                title="Snooze to tomorrow (S)"
              >
                <SunHorizon />
              </button>
            )}
            <span className="date-wrap">
              <button
                type="button"
                className="icon-btn"
                aria-label="Change date"
                title="Change date"
                onClick={() => {
                  try {
                    dateRef.current?.showPicker()
                  } catch {
                    dateRef.current?.focus()
                  }
                }}
              >
                <CalendarBlank />
              </button>
              <input
                ref={dateRef}
                type="date"
                tabIndex={-1}
                aria-hidden="true"
                className="date-input"
                value={task.due ?? ''}
                onChange={(e) => onUpdate(task.id, { due: e.target.value || undefined })}
              />
            </span>
          </>
        )}
        <button type="button" className="icon-btn danger" onClick={() => onDelete(task.id)} aria-label="Delete" title="Delete">
          <Trash />
        </button>
      </div>
    </li>
  )
}

interface TitleFieldProps {
  title: string
  autoFocus: boolean
  onCommit: (title: string) => void
  /** Enter: save and move on to the notes. */
  onNext: () => void
  onCancel: () => void
}

/** The open task's title. Mounts fresh each time the task opens, so the draft starts from the saved title. */
function TitleField({ title, autoFocus, onCommit, onNext, onCancel }: TitleFieldProps) {
  const [draft, setDraft] = useState(title)

  const commit = () => {
    const next = draft.trim()
    if (next && next !== title) onCommit(next)
    else setDraft(title)
  }

  return (
    <input
      className="row-edit"
      value={draft}
      autoFocus={autoFocus}
      aria-label="Task name"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          commit()
          onNext()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          setDraft(title)
          onCancel()
        }
      }}
    />
  )
}
