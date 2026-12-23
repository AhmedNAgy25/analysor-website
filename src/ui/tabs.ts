import { need } from './dom'
import { prefersStill } from './loop'
import { createSteps } from './steps'

function createTab(panel: HTMLElement, open: () => void): HTMLButtonElement {
  const tab = document.createElement('button')
  tab.type = 'button'
  tab.id = `${panel.id}-tab`
  tab.textContent = panel.querySelector('h3')?.textContent ?? ''
  tab.setAttribute('role', 'tab')
  tab.setAttribute('aria-controls', panel.id)
  panel.setAttribute('role', 'tabpanel')
  panel.setAttribute('aria-labelledby', tab.id)
  tab.addEventListener('click', open)
  return tab
}

/** Only the new one moves. The old one is already gone, so two are never on screen together. */
function arrive(panel: HTMLElement, from: number): void {
  if (prefersStill()) return
  panel.animate([{ opacity: 0, transform: `translateY(${from}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
}

/** Scrolling turns the use cases like pages. Without this script, and on small screens, they are simply listed. */
export function setUpUseCases(): void {
  const track = need('.cases', HTMLElement)
  const panels = [...track.querySelectorAll<HTMLElement>('.case')]
  let current = -1

  const show = (index: number): void => {
    if (index === current) return
    const from = index > current ? 22 : -22
    const first = current < 0
    current = index
    panels.forEach((panel, i) => panel.classList.toggle('on', i === index))
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index))
      tab.tabIndex = i === index ? 0 : -1
    })
    const panel = panels[index]
    if (panel && !first) arrive(panel, from)
  }
  const tabs = panels.map((panel, index) => createTab(panel, () => steps.open(index)))
  const list = need('.cases .tabs', HTMLElement)
  list.append(...tabs)
  list.addEventListener('keydown', (event) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = (current + step + tabs.length) % tabs.length
    steps.open(next)
    tabs[next]?.focus({ preventScroll: true })
  })
  track.classList.add('tabbed')
  show(0)
  const steps = createSteps(track, panels.length, show)
}
