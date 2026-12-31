import type { Exercise } from './model.ts'

export const measureStarts = (song: Exercise) =>
  song.beats.filter((b, i) => !i || b.beat === 1).map((b, i) => (i ? b.time : 0))

export const barNumber = (bars: number[], time: number) => bars.filter((t) => t <= time + 1e-9).length

// Keep the same fractional position even when neighboring measures differ in length.
// The end of the song acts as the downbeat after the last measure.
export function jumpBars(bars: number[], duration: number, time: number, delta: number) {
  const index = time >= duration ? bars.length : barNumber(bars, time) - 1
  const destination = index + delta
  if (destination < 0) return 0
  if (destination >= bars.length) return duration
  const span = (i: number) => (bars[i + 1] ?? duration) - bars[i]
  const phase = index === bars.length ? 0 : Math.max(0, time - bars[index]) / span(index)
  return bars[destination] + phase * span(destination)
}
