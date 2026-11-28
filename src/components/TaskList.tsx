import { useState, type DragEvent } from 'react'
import type { Task, TaskGroup } from '../types'
import { TaskItem, type DragHandlers, type OpenFocus } from './TaskItem'

interface Props {
  groups: TaskGroup[]
  today: string
  onToggle: (id: string) => void
  onDelete: (id: string) => void
  onSnooze: (id: string) => void
  onStopRepeat: (id: string) => void
  onUpdate: (id: string, patch: Partial<Task>) => void
  onMove: (dragId: string, targetId: string, position: 'before' | 'after') => void
  onTagClick: (tag: string) => void
  onGroupAction?: (key: string) => void
  open: { id: string; focus: OpenFocus } | null
  onOpen: (id: string, focus: OpenFocus) => void
  onClose: () => void
  onEdit: (id: string, patch: Partial<Task>) => void
}

interface DropTarget {
  id: string
  position: 'before' | 'after'
}

export function TaskList({
  groups,
  today,
  onToggle,
  onDelete,
  onSnooze,
  onStopRepeat,
  onUpdate,
  onMove,
  onTagClick,
  onGroupAction,
  open,
  onOpen,
  onClose,
  onEdit,
}: Props) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [target, setTarget] = useState<DropTarget | null>(null)

  const drag: DragHandlers = {
    onDragStart: (id) => setDragId(id),
    onDragEnd: () => {
      setDragId(null)
      setTarget(null)
    },
    onDragOver: (e: DragEvent<HTMLLIElement>, id: string) => {
      if (!dragId) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (id === dragId) {
        if (target) setTarget(null)
        return
      }
      const rect = e.currentTarget.getBoundingClientRect()
      const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
      if (target?.id !== id || target.position !== position) setTarget({ id, position })
    },
    onDrop: (e) => {
      e.preventDefault()
      if (dragId && target) onMove(dragId, target.id, target.position)
      setDragId(null)
      setTarget(null)
    },
  }

  return (
    <div className="groups">
      {groups.map((group) => (
        <section key={group.key} className="group" aria-label={group.label}>
          {group.label && (
            <h2 className={`group-head${group.tone ? ` tone-${group.tone}` : ''}`}>
              {group.label}
              <span className="group-count">{group.tasks.length}</span>
              {group.action && (
                <button type="button" className="group-action" onClick={() => onGroupAction?.(group.key)}>
                  {group.action}
                </button>
              )}
            </h2>
          )}
          <ul className="rows">
            {group.tasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                today={today}
                drag={drag}
                isDragging={dragId === task.id}
                dropPosition={target?.id === task.id ? target.position : undefined}
                onToggle={onToggle}
                onDelete={onDelete}
                onSnooze={onSnooze}
                onStopRepeat={onStopRepeat}
                onUpdate={onUpdate}
                onTagClick={onTagClick}
                open={open?.id === task.id ? open.focus : undefined}
                onOpen={onOpen}
                onClose={onClose}
                onEdit={onEdit}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
