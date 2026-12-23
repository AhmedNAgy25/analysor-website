import { allowSkippedArrival } from './ui/arrival'
import { setUpCopyButtons } from './ui/copy'
import { fadeOverflow } from './ui/overflow'

const all = <T extends HTMLElement>(selector: string): T[] => [...document.querySelectorAll<T>(selector)]

/** Marks the part of the docs being read, and keeps it visible in the index. */
function followReading(): void {
  const list = document.querySelector<HTMLElement>('.contents-list')
  const open = document.querySelector<HTMLButtonElement>('.contents-open')
  if (!list || !open) return
  const links = all<HTMLAnchorElement>('.contents a')
  const headings = links.map((link) => document.getElementById(link.hash.slice(1)))
  let current = -1

  const update = (): void => {
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2
    const passed = atEnd ? links.length - 1 : headings.findLastIndex((heading) => heading !== null && heading.getBoundingClientRect().top < 150)
    const next = Math.max(passed, 0)
    if (next === current) return
    links[current]?.removeAttribute('aria-current')
    current = next
    const link = links[current]
    if (!link) return
    link.setAttribute('aria-current', 'true')
    open.textContent = link.textContent
    // Moves only the index. Asking the browser to bring the link into view could move the page as well.
    list.scrollTo({ top: link.offsetTop - list.clientHeight / 2, behavior: 'smooth' })
  }
  const toggle = (opened: boolean): void => open.setAttribute('aria-expanded', String(opened))
  open.addEventListener('click', () => toggle(open.getAttribute('aria-expanded') !== 'true'))
  list.addEventListener('click', () => toggle(false))
  addEventListener('scroll', update, { passive: true })
  addEventListener('resize', update)
  update()
}

/** Shows one kind of change across all versions. Versions without any step aside. */
function setUpFilters(): void {
  const buttons = all<HTMLButtonElement>('[data-filter]')
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const kind = button.dataset.filter ?? ''
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button))
      for (const changes of all('.changes')) changes.hidden = kind !== '' && changes.dataset.kind !== kind
      for (const release of all('.release')) release.hidden = release.querySelector('.changes:not([hidden])') === null
    })
  }
}

allowSkippedArrival()
setUpCopyButtons()
fadeOverflow()
followReading()
setUpFilters()
