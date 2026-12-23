/** Remembers the last value, and only acts when it is a different one. Writing to the page costs far more than comparing. */
export function onChange<T>(act: (value: T) => void): (value: T) => void {
  let last: T | undefined
  return (value) => {
    if (value === last) return
    last = value
    act(value)
  }
}
