export function need<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector)
  if (!(element instanceof type)) throw new Error(`Missing ${selector}`)
  return element
}

/** Where the words beside a scene end, measured from the scene's left edge. */
export const wordsEnd = (stage: HTMLElement): number =>
  (stage.parentElement?.querySelector('.beside-scene')?.getBoundingClientRect().right ?? 0) - stage.getBoundingClientRect().left

const places = new WeakMap<HTMLElement, string>()

export function place(element: HTMLElement, point: { x: number; y: number }): void {
  // A tenth of a pixel is finer than anyone can see, and keeps still labels from being written again.
  const to = `${point.x.toFixed(1)}px ${point.y.toFixed(1)}px`
  if (places.get(element) === to) return
  // Until now the stylesheet placed it. Both change together, so a label never flashes in the corner.
  if (!places.has(element)) Object.assign(element.style, { top: '0', left: '0' })
  places.set(element, to)
  element.style.translate = to
}
