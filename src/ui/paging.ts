import { ease, gentle, glide } from './glide'
import { roomy } from './screen'
import { stepPosition } from './steps'

/** A turn of the wheel this large, in pixels, asks for the next section. */
const INTENT = 24
/** After this much silence, the next wheel event is a new gesture. */
const REST_MS = 140

const SECTIONS = '[data-scene], [data-steps], [data-stop]'

const topOf = (element: Element): number => Math.round(element.getBoundingClientRect().top + scrollY)

/** The middle of a scene's hold, or every screenful of an ordinary section. */
function stopsFor(section: HTMLElement): number[] {
  const steps = Number(section.dataset.steps ?? 0)
  if (steps > 0) return Array.from({ length: steps }, (_, index) => stepPosition(section, index))
  const top = topOf(section)
  const spare = section.offsetHeight - innerHeight
  if (section.dataset.scene !== undefined) return [top + Math.max(Math.round(spare / 2), 0)]
  const stops = [top]
  for (let last = top; last < top + spare - 8; stops.push(last)) last = Math.min(last + innerHeight * 0.85, top + spare)
  return stops
}

/** Every resting place on the page, from top to bottom. */
export function findStops(): number[] {
  const end = document.documentElement.scrollHeight - innerHeight
  const stops = [...document.querySelectorAll<HTMLElement>(SECTIONS)].flatMap(stopsFor)
  return [...new Set([...stops.map((stop) => Math.min(stop, end)), end])].sort((a, b) => a - b)
}

/** The hero is one continuous move, so its blocks get time to travel. */
const HERO_MS = 2100

const inHero = (position: number): boolean => position < topOf(document.querySelector('#app') ?? document.body) - innerHeight

/** Longer trips take longer, but never in proportion, so none of them drags. */
const durationOf = (from: number, to: number): number =>
  inHero(from) && inHero(to) ? HERO_MS : 460 + 520 * Math.min(Math.abs(to - from) / innerHeight, 1.6)

/** Trips longer than this, in screens, would race past everything on the way. They change like a page instead. */
const FAR = 2.6

/** Slides the old view away and the new one in, with the header standing still. */
function change(to: number, fallback: () => void): void {
  if (typeof document.startViewTransition !== 'function') return fallback()
  const root = document.documentElement
  root.dataset.travel = to > scrollY ? 'down' : 'up'
  const transition = document.startViewTransition(() => {
    scrollTo({ top: to, behavior: 'instant' })
    // Pinned sections have to be in place before the new view is taken.
    dispatchEvent(new Event('scroll'))
  })
  // A second click during the change skips the animation, which is fine: the page is already there.
  transition.ready.catch(() => undefined)
  void transition.finished.finally(() => delete root.dataset.travel)
}

/** Tells a new push of the wheel from the fading tail of the last one, which trackpads keep sending. */
class WheelReader {
  private last = 0
  private size = 0
  private sum = 0

  /** Returns -1, 0 or 1. */
  read(delta: number, now: number, busy: boolean): number {
    const fresh = now - this.last > REST_MS
    const size = Math.abs(delta)
    // A mouse wheel sends equal clicks. A tail only ever shrinks.
    const pushed = fresh || size > this.size * 1.3 || (size >= 90 && size >= this.size)
    this.last = now
    this.size = size
    if (busy) return (this.sum = 0)
    this.sum = fresh ? delta : this.sum + (pushed || this.sum !== 0 ? delta : 0)
    if (Math.abs(this.sum) < INTENT) return 0
    const direction = Math.sign(this.sum)
    this.sum = 0
    return direction
  }
}

const KEYS: Readonly<Record<string, number>> = { PageDown: 1, PageUp: -1, ArrowDown: 1, ArrowUp: -1, ' ': 1 }

/** Where to rest for a link such as `#compare`. */
function stopForHash(hash: string): number | undefined {
  const target = hash.length > 1 ? document.getElementById(hash.slice(1)) : null
  const section = target?.matches(SECTIONS) ? target : target?.querySelector<HTMLElement>(SECTIONS)
  const first = section ? stopsFor(section)[0] : undefined
  return first === undefined ? undefined : Math.min(first, document.documentElement.scrollHeight - innerHeight)
}

/** The browser jumps to a link's section before the pinned sections have their full height, so this corrects it. */
function arriveFromElsewhere(): void {
  const [entry] = performance.getEntriesByType('navigation')
  const arrived = entry instanceof PerformanceNavigationTiming && entry.type === 'navigate'
  const stop = arrived ? stopForHash(location.hash) : undefined
  if (stop !== undefined) scrollTo({ top: stop, behavior: 'instant' })
}

/** Moves smoothly from section to section. Phones and people who prefer less motion scroll as usual. */
export function setUpPaging(): void {
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const wheel = new WheelReader()
  /** Set while the page is on its way to a stop. */
  let cancel: (() => void) | null = null

  const stop = (): void => {
    cancel?.()
    cancel = null
  }
  const travel = (to: number): void => {
    stop()
    const from = scrollY
    const duration = durationOf(from, to)
    // The blocks already start and stop gently, and easing them twice would rush the middle.
    const pace = duration === HERO_MS ? gentle : ease
    cancel = glide(
      duration,
      (amount) => scrollTo({ top: from + (to - from) * pace(amount), behavior: 'instant' }),
      () => (cancel = null),
    )
  }
  const go = (direction: number): void => {
    const stops = findStops()
    const next = direction > 0 ? stops.find((stop) => stop > scrollY + 4) : stops.findLast((stop) => stop < scrollY - 4)
    if (next !== undefined) travel(next)
  }
  const active = (): boolean => roomy.matches && !still.matches

  addEventListener(
    'wheel',
    (event) => {
      if (!active() || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      event.preventDefault()
      const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 34 : 1
      const direction = wheel.read(event.deltaY * lines, performance.now(), cancel !== null)
      if (direction !== 0) go(direction)
    },
    { passive: false },
  )
  addEventListener('keydown', (event) => {
    const direction = (KEYS[event.key] ?? 0) * (event.key === ' ' && event.shiftKey ? -1 : 1)
    const busyElsewhere = event.target instanceof Element && event.target.closest('button, a, summary, pre') !== null
    if (!active() || direction === 0 || event.defaultPrevented || busyElsewhere || event.ctrlKey || event.altKey || event.metaKey) return
    event.preventDefault()
    if (cancel === null) go(direction)
  })
  addEventListener('pointerdown', stop)
  // In-page links jump to a section's top, which may sit before its resting place.
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null
    const to = link && active() && !event.defaultPrevented ? stopForHash(link.hash) : undefined
    if (!link || to === undefined) return
    event.preventDefault()
    history.pushState(null, '', link.hash)
    stop()
    if (Math.abs(to - scrollY) > innerHeight * FAR) change(to, () => travel(to))
    else travel(to)
  })
  requestAnimationFrame(() => requestAnimationFrame(arriveFromElsewhere))
}
