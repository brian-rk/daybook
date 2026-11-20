# Daybook

A to-do list that reads dates, priority and tags from what you type. Built with React 19, TypeScript and Vite, with Phosphor icons and self-hosted fonts (Unbounded, Onest).

```bash
npm install
npm run dev
```

## Features

- **Natural-language entry.** Type `Pay rent fri !!! #home` and Daybook picks out the date, priority and tag, showing them as chips while you type.
  - Dates: `today`, `tomorrow`, `mon`–`sun`, `next fri`, `next week`, `in 3 days`, `in 2 weeks`, `dec 3`, `2027-01-15`
  - Priority: `!` low, `!!` medium, `!!!` high (or `p1`–`p3`)
  - Tags: `#anything`
- **Views.** Today (overdue tasks plus today's, with what you completed today underneath), Upcoming (grouped by day), Anytime and Done.
- **Tag filters.** Click a tag anywhere to filter by it. New tasks added while a filter is on get that tag.
- **Design.** The date is the picture: a large display numeral in the left column, with a segmented bar showing one segment per task due today. The colors are cool neutrals plus one deep rose accent, used only for things to act on (checks, the active view, progress, overdue dates and high priority). Light and dark themes are included.
- **Motion.** Rows slide to their new place with View Transitions, the checkbox fills and a line draws through the task before it moves to Done, and the tab highlight slides between views. All of it turns off when the system's reduced-motion setting is on.
- Drag to reorder, double-click to rename, and use the row actions to change priority or date or to delete. Deleting a task or clearing Done can be undone.
- Everything is saved to `localStorage`.

## Keyboard

| Key       | Action             |
| --------- | ------------------ |
| `N` / `/` | Focus the new-task input |
| `1`–`4`   | Switch view        |
| `Esc`     | Clear input / tag filter |

## Structure

```
src/
  App.tsx               app shell, views, actions
  components/           Composer, TaskList, TaskItem, DayProgress, PriorityBars, Toast
  hooks/                useTasks (state + persistence), useTheme
  lib/parse.ts          natural-language parser
  lib/dates.ts          date keys and labels
  lib/transition.ts     View Transition helpers
```
