/** Reads a colour from the stylesheet, so the 3D scenes and the page never disagree. */
export const token = (name: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim()
