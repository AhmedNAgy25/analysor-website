const SLOW_FRAME_MS = 19
const LOWEST = 0.7
const FRAMES_PER_DECISION = 12

/** Lowers the drawing resolution during motion on machines that cannot keep up with it. */
export class MotionQuality {
  scale = 1
  private last = 0
  private total = 0
  private frames = 0

  /** Call for every frame drawn while things move. */
  frame(now: number): void {
    const elapsed = now - this.last
    this.last = now
    // A long gap means the motion had stopped. The next one gets a fresh chance at a sharper picture.
    if (elapsed > 200) {
      this.scale = Math.min(this.scale * 1.25, 1)
      this.total = this.frames = 0
      return
    }
    this.total += elapsed
    this.frames += 1
    if (this.frames < FRAMES_PER_DECISION) return
    if (this.total / this.frames > SLOW_FRAME_MS) this.scale = Math.max(this.scale * 0.8, LOWEST)
    this.total = this.frames = 0
  }
}
