import { flushSync } from 'react-dom'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Runs a state update inside a View Transition so list rows glide to their
 * new positions. Falls back to a plain update where unsupported.
 */
export function transition(update: () => void): ViewTransition | undefined {
  if (typeof document.startViewTransition !== 'function' || reducedMotion()) {
    update()
    return undefined
  }
  const vt = document.startViewTransition(() => flushSync(update))
  // A newer transition skips this one; the state update still happens, so the rejection is noise.
  vt.ready.catch(() => {})
  return vt
}

/**
 * Theme switch: the new palette grows as a circle out of the point (x, y),
 * normally the centre of the toggle button. With reduced motion it becomes
 * a short crossfade instead, so the change is still eased but nothing moves.
 */
export function themeTransition(update: () => void, x: number, y: number) {
  if (typeof document.startViewTransition !== 'function') {
    update()
    return
  }

  const root = document.documentElement
  const reduce = reducedMotion()
  const mode = reduce ? 'theme-fade' : 'theme-reveal'
  root.classList.add(mode)

  const vt = document.startViewTransition(() => flushSync(update))

  if (!reduce) {
    // Radius that reaches the farthest corner of the viewport from (x, y).
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    vt.ready
      .then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          {
            duration: 520,
            easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        )
      })
      .catch(() => {})
  }

  vt.finished.finally(() => root.classList.remove(mode))
}
