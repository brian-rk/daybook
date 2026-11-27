import type { Priority, Repeat } from '../types'
import { addDays, toKey } from './dates'

export interface ParsedTask {
  title: string
  due?: string
  priority: Priority
  tag?: string
  repeat?: Repeat
}

type DateRule = [RegExp, (m: RegExpMatchArray, now: Date) => Date | null]

const WEEKDAYS: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
}

// Every token must stand alone as a word: preceded by start/space, followed by space/end.
const START = String.raw`(?:^|\s)(?:(?:on|by|due)\s+)?`
const END = String.raw`(?=\s|$)`

const DATE_RULES: DateRule[] = [
  [new RegExp(`${START}(today|tonight)${END}`, 'i'), (_, now) => now],
  [new RegExp(`${START}(tomorrow|tmrw|tmr)${END}`, 'i'), (_, now) => addDays(now, 1)],
  [
    new RegExp(String.raw`(?:^|\s)next\s+week${END}`, 'i'),
    (_, now) => addDays(now, ((8 - now.getDay()) % 7) || 7),
  ],
  [
    new RegExp(String.raw`(?:^|\s)in\s+(\d{1,3})\s*(d|days?|w|wks?|weeks?)${END}`, 'i'),
    (m, now) => addDays(now, Number(m[1]) * (m[2].toLowerCase().startsWith('w') ? 7 : 1)),
  ],
  [
    new RegExp(
      `${START}(next\\s+)?(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)${END}`,
      'i',
    ),
    (m, now) => {
      const target = WEEKDAYS[m[2].slice(0, 3).toLowerCase()]
      const ahead = ((target - now.getDay() + 7) % 7) || 7
      // "next fri" means next week's Friday, unless plain "fri" already lands a week out.
      return addDays(now, ahead + (m[1] && ahead < 7 ? 7 : 0))
    },
  ],
  [
    new RegExp(
      `${START}(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?${END}`,
      'i',
    ),
    (m, now) => {
      const month = MONTHS[m[1].slice(0, 3).toLowerCase()]
      const day = Number(m[2])
      if (day < 1 || day > 31) return null
      const d = new Date(now.getFullYear(), month, day)
      // A date that already passed this year means next year.
      if (toKey(d) < toKey(now)) d.setFullYear(d.getFullYear() + 1)
      return d
    },
  ],
  [
    new RegExp(String.raw`(?:^|\s)(\d{4})-(\d{2})-(\d{2})${END}`),
    (m) => new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])),
  ],
]

type RepeatRule = [RegExp, (m: RegExpMatchArray, now: Date) => { repeat: Repeat; due?: Date }]

const UNIT = String.raw`(d|days?|w|wks?|weeks?|m|mos?|months?)`
const unitOf = (u: string): Repeat['unit'] => (u[0].toLowerCase() === 'd' ? 'day' : u[0].toLowerCase() === 'w' ? 'week' : 'month')

// Checked before dates, so "every mon" isn't read as a one-off Monday.
const REPEAT_RULES: RepeatRule[] = [
  [
    new RegExp(String.raw`(?:^|\s)every\s+(\d{1,2})\s*${UNIT}${END}`, 'i'),
    (m) => ({ repeat: { unit: unitOf(m[2]), every: Math.max(1, Number(m[1])) } }),
  ],
  [
    new RegExp(String.raw`(?:^|\s)every\s+other\s+(day|week|month)${END}`, 'i'),
    (m) => ({ repeat: { unit: unitOf(m[1]), every: 2 } }),
  ],
  [new RegExp(String.raw`(?:^|\s)(?:every\s*day|daily)${END}`, 'i'), () => ({ repeat: { unit: 'day', every: 1 } })],
  [
    new RegExp(String.raw`(?:^|\s)(?:every\s+weekday|weekdays)${END}`, 'i'),
    () => ({ repeat: { unit: 'weekday', every: 1 } }),
  ],
  [new RegExp(String.raw`(?:^|\s)(?:every\s+week|weekly)${END}`, 'i'), () => ({ repeat: { unit: 'week', every: 1 } })],
  [new RegExp(String.raw`(?:^|\s)(?:every\s+month|monthly)${END}`, 'i'), () => ({ repeat: { unit: 'month', every: 1 } })],
  [
    new RegExp(
      String.raw`(?:^|\s)every\s+(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)${END}`,
      'i',
    ),
    (m, now) => {
      // First one is the next such day, or today if it already is.
      const target = WEEKDAYS[m[1].slice(0, 3).toLowerCase()]
      return { repeat: { unit: 'week', every: 1 }, due: addDays(now, (target - now.getDay() + 7) % 7) }
    },
  ],
]

const PRIORITY_RE = new RegExp(String.raw`(?:^|\s)(!{1,3}|!high|!hi|!med|!medium|!low|!lo|p[1-3])${END}`, 'i')
const TAG_RE = new RegExp(String.raw`(?:^|\s)#([\p{L}\p{N}_-]{1,24})${END}`, 'u')

function readPriority(token: string): Priority {
  const t = token.toLowerCase()
  if (t === '!!!' || t === '!high' || t === '!hi' || t === 'p1') return 3
  if (t === '!!' || t === '!med' || t === '!medium' || t === 'p2') return 2
  return 1
}

/**
 * Pulls a due date, priority and tag out of free text.
 * "Pay rent fri !!! #home" → { title: "Pay rent", due: <friday>, priority: 3, tag: "home" }
 */
export function parseTask(input: string, now = new Date()): ParsedTask {
  let text = input
  let due: string | undefined
  let priority: Priority = 0
  let tag: string | undefined
  let repeat: Repeat | undefined

  text = text.replace(TAG_RE, (_, t: string) => {
    tag = t.toLowerCase()
    return ' '
  })

  text = text.replace(PRIORITY_RE, (_, p: string) => {
    priority = readPriority(p)
    return ' '
  })

  for (const [re, resolve] of REPEAT_RULES) {
    const m = text.match(re)
    if (!m) continue
    const found = resolve(m, now)
    repeat = found.repeat
    if (found.due) due = toKey(found.due)
    text = text.replace(re, ' ')
    break
  }

  for (const [re, resolve] of DATE_RULES) {
    const m = text.match(re)
    if (!m) continue
    const date = resolve(m, now)
    if (!date || Number.isNaN(date.getTime())) continue
    // A date typed alongside a repeat ("weekly fri") wins over one the repeat implied.
    due = toKey(date)
    text = text.replace(re, ' ')
    break
  }

  const title = text.replace(/\s+/g, ' ').trim()
  // If everything was a token (e.g. just "tomorrow"), keep the raw text as the title.
    // Monthly tasks remember their day of the month.
  if (repeat?.unit === 'month' && due) repeat = { ...repeat, anchor: Number(due.slice(8)) }
  return { title: title || input.trim(), due, priority, tag, repeat }
}
