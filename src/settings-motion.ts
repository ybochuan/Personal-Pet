import { animate } from 'motion/mini'

const active = new WeakMap<HTMLElement, () => void>()
const noop = () => {}

/** Fade the newly visible settings panel in; call the returned function on hide/unmount. */
export function animateSettingsPanel(element: HTMLElement | null): () => void {
  if (!element) return noop
  active.get(element)?.()

  const view = element.ownerDocument.defaultView
  if (!view?.matchMedia || view.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof element.animate !== 'function') return noop

  const originalOpacity = element.style.opacity
  const cancel = () => {
    if (active.get(element) !== cancel) return
    active.delete(element)
    animation.cancel()
  }
  const animation = animate(element, { opacity: [0.86, 1] }, {
    duration: 0.14,
    ease: 'easeOut',
    onComplete() {
      if (active.get(element) !== cancel) return
      active.delete(element)
      // WAAPI through Motion commits the final frame; restore the original inline style.
      element.style.opacity = originalOpacity
    },
  })
  active.set(element, cancel)
  return cancel
}
