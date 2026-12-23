/** A slow frame moves things at most this far, so a stall makes the trip longer but never a jump. */
const LONGEST_FRAME_MS = 100

export const ease = (amount: number): number => (amount < 0.5 ? 4 * amount ** 3 : 1 - (-2 * amount + 2) ** 3 / 2)
export const gentle = (amount: number): number => (1 - Math.cos(amount * Math.PI)) / 2

/** Calls `onProgress` with 0 to 1 over `duration` milliseconds. Returns a function that stops it. */
export function glide(duration: number, onProgress: (amount: number) => void, then?: () => void): () => void {
  let passed = 0
  let last = performance.now()
  let frame = requestAnimationFrame(function move(now) {
    passed += Math.min(Math.max(now - last, 0), LONGEST_FRAME_MS)
    last = now
    const amount = Math.min(passed / duration, 1)
    onProgress(amount)
    if (amount < 1) frame = requestAnimationFrame(move)
    else then?.()
  })
  return () => cancelAnimationFrame(frame)
}
