import { useState, type Ref } from 'react'
import { ArrowBendDownLeft, ArrowsClockwise, CalendarBlank, Hash, Plus } from '@phosphor-icons/react'
import { parseTask, type ParsedTask } from '../lib/parse'
import { describeDue, todayKey } from '../lib/dates'
import { describeRepeat, firstDue } from '../lib/repeat'
import { PRIORITY_LABELS } from '../lib/priority'
import { PriorityBars } from './PriorityBars'

interface Props {
  inputRef: Ref<HTMLInputElement>
  /** Due date used when the text doesn't name one (depends on the current view). */
  defaultDue?: string
  defaultTag?: string
  onAdd: (task: ParsedTask) => void
}

export function Composer({ inputRef, defaultDue, defaultTag, onAdd }: Props) {
  const [value, setValue] = useState('')
  const [focused, setFocused] = useState(false)
  const parsed = parseTask(value)
  const due = parsed.repeat ? firstDue(parsed.repeat, parsed.due ?? defaultDue, todayKey()) : (parsed.due ?? defaultDue)
  const tag = parsed.tag ?? defaultTag
  const hasText = value.trim().length > 0

  return (
    <form
      className={`composer${focused ? ' is-focused' : ''}`}
      onSubmit={(e) => {
        e.preventDefault()
        if (!hasText) return
        onAdd({ ...parsed, due, tag })
        setValue('')
      }}
    >
      <div className="composer-field">
        <label htmlFor="new-task" className="composer-icon">
          <Plus weight="bold" />
          <span className="sr-only">New task</span>
        </label>
        <input
          id="new-task"
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setValue('')
              e.currentTarget.blur()
            }
          }}
          placeholder="Add a task"
          aria-describedby="composer-help"
          autoComplete="off"
        />
        <button type="submit" className="composer-add" disabled={!hasText}>
          Add <ArrowBendDownLeft />
        </button>
      </div>

      <div className="composer-meta" id="composer-help" aria-live="polite">
        {hasText ? (
          <>
            {due && (
              <span className={`chip tone-${describeDue(due).tone}${parsed.due ? '' : ' is-default'}`}>
                <CalendarBlank /> {describeDue(due).label}
              </span>
            )}
            {parsed.repeat && (
              <span className="chip">
                <ArrowsClockwise /> {describeRepeat(parsed.repeat, due)}
              </span>
            )}
            {parsed.priority > 0 && (
              <span className="chip" data-p={parsed.priority}>
                <PriorityBars level={parsed.priority} /> {PRIORITY_LABELS[parsed.priority]}
              </span>
            )}
            {tag && (
              <span className={`chip${parsed.tag ? '' : ' is-default'}`}>
                <Hash /> {tag}
              </span>
            )}
          </>
        ) : (
          <span className="composer-hint">
            Try <code>Pay rent fri !!! #home</code>. Dates, <code>!</code> to <code>!!!</code> for priority,{' '}
            <code>#</code> for tags, <code>daily</code> or <code>every mon</code> to repeat.
          </span>
        )}
      </div>
    </form>
  )
}
