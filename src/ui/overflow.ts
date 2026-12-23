/** Everything that may be wider than its place. */
const WIDE = 'pre, code, .wide'

/** Text that runs past its edge fades out on the side where there is more, instead of showing a scrollbar. */
export function fadeOverflow(): void {
  const mark = (element: HTMLElement): void => {
    const hidden = element.scrollWidth - element.clientWidth
    element.classList.toggle('more-before', hidden > 1 && element.scrollLeft > 1)
    element.classList.toggle('more-after', hidden > 1 && element.scrollLeft < hidden - 1)
  }
  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) if (target instanceof HTMLElement) mark(target)
  })
  for (const element of document.querySelectorAll<HTMLElement>(WIDE)) {
    observer.observe(element)
    element.addEventListener('scroll', () => mark(element), { passive: true })
  }
}
