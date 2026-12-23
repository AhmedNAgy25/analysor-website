export interface SceneRange {
  /** Scroll position where the scene settles. */
  start: number
  /** Scroll position where it begins to turn into the next one. */
  end: number
}

/** Turns a scroll position into story progress: whole numbers are settled scenes. */
export function progressAt(scroll: number, scenes: readonly SceneRange[]): number {
  for (const [index, scene] of scenes.entries()) {
    if (scroll < scene.start) {
      const previous = scenes[index - 1]
      return previous ? index - 1 + (scroll - previous.end) / (scene.start - previous.end) : 0
    }
    if (scroll <= scene.end) return index
  }
  return Math.max(scenes.length - 1, 0)
}
