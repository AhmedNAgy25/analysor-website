import { roomy } from './screen'

/** How far apart the steps are, as a share of the window's height. */
export const STEP = 0.5

export interface Steps {
  /** Scrolls straight to a step. Returns false on small screens, where nothing is pinned. */
  open: (index: number) => boolean
}

/** Pins the first child of `track` while scrolling moves through `count` steps. */
export function createSteps(track: HTMLElement, count: number, show: (index: number) => void): Steps {
  const pin = track.firstElementChild
  if (!(pin instanceof HTMLElement)) throw new Error('A track needs something to pin')
  track.dataset.steps = String(count)

  // Measured when the layout changes and not while scrolling, which would make the browser lay out the page again.
  let top = 0
  const update = (): void => {
    if (!roomy.matches) return
    const step = Math.floor((scrollY - top) / (innerHeight * STEP))
    show(Math.min(Math.max(step, 0), count - 1))
  }
  const layOut = (): void => {
    track.style.height = roomy.matches ? `${pin.offsetHeight + count * innerHeight * STEP}px` : ''
    top = track.getBoundingClientRect().top + scrollY
    update()
  }
  const observer = new ResizeObserver(layOut)
  observer.observe(pin)
  // Anything above that grows moves the track without resizing it.
  observer.observe(document.body)
  addEventListener('scroll', update, { passive: true })
  roomy.addEventListener('change', layOut)
  layOut()
  return {
    open(index) {
      if (!roomy.matches) return false
      scrollTo({ top: stepPosition(track, index), behavior: 'instant' })
      update()
      return true
    },
  }
}

/** The scroll position in the middle of a step, where a small nudge changes nothing. */
export const stepPosition = (track: HTMLElement, index: number): number =>
  Math.round(track.getBoundingClientRect().top + scrollY + (index + 0.5) * innerHeight * STEP)
