/** Preserve the remainder so a 60 Hz display can deliver a steady 30/60 cadence. */
export function advanceFrame(now: number, previous: number, fps: number) {
  const interval = 1000 / fps
  const elapsed = now - previous
  if (elapsed + 0.01 < interval) return null
  const remainder = elapsed % interval
  const time = now - (remainder > interval - 0.01 ? 0 : remainder)
  return { time, delta: Math.min(elapsed / 1000, 0.05) }
}
