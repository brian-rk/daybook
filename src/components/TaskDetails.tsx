import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, Plus, X } from '@phosphor-icons/react'
import type { ChecklistItem, Task } from '../types'
import { newId } from '../hooks/useTasks'

interface Props {
  task: Task
  /** Focus the notes field when the panel opens. */
  focusNotes: boolean
  /** Saves without a View Transition, since it runs on every keystroke. */
  onEdit: (patch: Partial<Task>) => void
  onClose: () => void
}

/** Grows a textarea to fit its text, so notes read like a page rather than a box. */
function autosize(el: HTMLTextAreaElement | null) {
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

/** Notes and a checklist, shown under an open task. */
export function TaskDetails({ task, focusNotes, onEdit, onClose }: Props) {
  const notesRef = useRef<HTMLTextAreaElement>(null)
  const itemRefs = useRef(new Map<string, HTMLInputElement>())
  const addRef = useRef<HTMLInputElement>(null)
  // A checklist field to focus once it exists (a new item isn't in the DOM until the next render).
  const pendingFocus = useRef<string | null>(null)
  const [newItem, setNewItem] = useState('')
  const items = task.checklist ?? []

  useLayoutEffect(() => autosize(notesRef.current), [task.notes])

  useEffect(() => {
    if (focusNotes) notesRef.current?.focus()
  }, [focusNotes])

  useEffect(() => {
    if (!pendingFocus.current) return
    itemRefs.current.get(pendingFocus.current)?.focus()
    pendingFocus.current = null
  })

  /** Focuses a checklist item, or the "add" field, now if it's on screen or right after the next render. */
  const setFocusId = (id: string) => {
    const el = id === 'add' ? addRef.current : itemRefs.current.get(id)
    if (el) el.focus()
    else pendingFocus.current = id
  }

  const setItems = (next: ChecklistItem[]) => onEdit({ checklist: next.length ? next : undefined })

  const insertAfter = (index: number, text = '') => {
    const item = { id: newId(), text, done: false }
    setItems([...items.slice(0, index + 1), item, ...items.slice(index + 1)])
    return item.id
  }

  const escape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <div className="details">
      <textarea
        ref={notesRef}
        className="details-notes"
        rows={1}
        placeholder="Notes"
        aria-label="Notes"
        value={task.notes ?? ''}
        onChange={(e) => {
          onEdit({ notes: e.target.value || undefined })
          autosize(e.target)
        }}
        onKeyDown={escape}
      />

      <ul className="checklist" aria-label="Checklist">
        {items.map((item, i) => (
          <li key={item.id} className={`check-item${item.done ? ' is-done' : ''}`}>
            <button
              type="button"
              className="check-box"
              role="checkbox"
              aria-checked={item.done}
              aria-label={item.text || 'Checklist item'}
              onClick={() => setItems(items.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c)))}
            >
              <Check weight="bold" />
            </button>
            <input
              ref={(el) => {
                if (el) itemRefs.current.set(item.id, el)
                else itemRefs.current.delete(item.id)
              }}
              className="check-text"
              value={item.text}
              aria-label="Checklist item"
              onChange={(e) => setItems(items.map((c) => (c.id === item.id ? { ...c, text: e.target.value } : c)))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  setFocusId(insertAfter(i))
                } else if (e.key === 'Backspace' && item.text === '') {
                  e.preventDefault()
                  setItems(items.filter((c) => c.id !== item.id))
                  setFocusId(items[i - 1]?.id ?? 'add')
                } else if (e.key === 'ArrowUp' && i > 0) {
                  e.preventDefault()
                  setFocusId(items[i - 1].id)
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setFocusId(items[i + 1]?.id ?? 'add')
                } else escape(e)
              }}
              onBlur={() => {
                // Empty items left behind are just noise.
                if (!item.text.trim()) setItems(items.filter((c) => c.id !== item.id))
              }}
            />
            <button
              type="button"
              className="check-remove"
              aria-label="Remove item"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setItems(items.filter((c) => c.id !== item.id))}
            >
              <X />
            </button>
          </li>
        ))}
        <li className="check-item is-add">
          <span className="check-box is-ghost" aria-hidden="true">
            <Plus weight="bold" />
          </span>
          <input
            ref={addRef}
            className="check-text"
            value={newItem}
            placeholder={items.length ? 'Add an item' : 'Add a checklist'}
            aria-label="New checklist item"
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newItem.trim()) {
                e.preventDefault()
                insertAfter(items.length - 1, newItem.trim())
                setNewItem('')
              } else if (e.key === 'ArrowUp' && items.length) {
                e.preventDefault()
                setFocusId(items[items.length - 1].id)
              } else if (e.key === 'Backspace' && newItem === '' && items.length) {
                e.preventDefault()
                setFocusId(items[items.length - 1].id)
              } else escape(e)
            }}
          />
        </li>
      </ul>
    </div>
  )
}
