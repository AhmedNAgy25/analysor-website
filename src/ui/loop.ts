import { roomy } from './screen'

export interface Loop {
  /** Ask for another frame. Safe to call as often as you like. */
  request: () => void
}

/** How long a scene stays ready after it left the screen. */
const REST_MS = 4000

/** Draws until the picture settles, and only while `element` is on screen. `rest` runs once it has been away for a while. */
export function createLoop(element: HTMLElement, step: () => boolean, rest: () => void): Loop {
  let queued = 0
  let visible = false
  let leaving = 0
  const draw = (): void => {
    queued = 0
    if (!visible || document.hidden) return
    if (step()) request()
    else element.dataset.settled = 'true'
  }
  const request = (): void => {
    if (queued !== 0) return
    delete element.dataset.settled
    queued = requestAnimationFrame(draw)
  }
  new IntersectionObserver((entries) => {
    visible = entries.at(-1)?.isIntersecting ?? false
    clearTimeout(leaving)
    if (visible) request()
    else leaving = window.setTimeout(rest, REST_MS)
  }).observe(element)
  document.addEventListener('visibilitychange', request)
  return { request }
}

/** Runs `action` once, when at least `share` of the element (or its surroundings, by `margin`) is in view. */
export function whenSeen(element: Element, action: () => void, options: { share?: number; margin?: string } = {}): void {
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      action()
    },
    { threshold: options.share ?? 0, rootMargin: options.margin ?? '0px' },
  )
  observer.observe(element)
}

export const prefersStill = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches

const LOOK_AGAIN_MS = 500

/** Runs `action` once the first scene has finished drawing and the page has nothing to do. */
function whenCalm(action: () => void): void {
  setTimeout(() => {
    if (document.querySelector('.stage[data-settled]') === null) return whenCalm(action)
    if ('requestIdleCallback' in window) requestIdleCallback(action)
    else action()
  }, LOOK_AGAIN_MS)
}

/** Runs `action` once: when `element` comes near, or before that when the page has nothing better to do. */
export function whenNear(element: Element, action: () => void): void {
  let done = false
  const once = (): void => {
    if (done) return
    done = true
    action()
  }
  whenSeen(element, once, { margin: '700px' })
  // Phones have less memory to spare, so they wait until the scene is needed.
  if (roomy.matches) whenCalm(once)
}
