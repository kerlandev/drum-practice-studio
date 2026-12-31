import { clamp, round, type Exercise } from './model.ts'

// Subdivide actual source beats, never the playback BPM. Continue the outer
// intervals into pickups and tails. A lone anchor uses the reference tempo.
export function sixteenths(song: Pick<Exercise, 'beats' | 'referenceBpm' | 'duration'>) {
  const { beats, duration, referenceBpm } = song
  const ticks: { time: number }[] = []
  const fallback = 60 / referenceBpm
  const first = beats[0]?.time ?? 0
  const last = beats.at(-1)?.time ?? 0
  const head = beats.length > 1 ? beats[1].time - first : fallback
  const tail = beats.length > 1 ? last - beats.at(-2)!.time : fallback
  function push(time: number) {
    time = round(time)
    if (time >= 0 && time < duration && time !== ticks.at(-1)?.time) ticks.push({ time })
  }
  // Avoid projecting a duplicate or accidentally near-coincident beat indefinitely.
  const before = (head >= 0.1 ? head : fallback) / 4
  const after = (tail >= 0.1 ? tail : fallback) / 4
  for (let i = Math.floor(first / before); i > 0; i--) push(first - i * before)
  for (let i = 1; i < beats.length; i++) {
    const start = beats[i - 1].time
    for (let j = 0; j < 4; j++) push(start + (beats[i].time - start) * j / 4)
  }
  for (let i = 0; last + i * after < duration; i++) push(last + i * after)
  return ticks
}

export type NoteGrid = ReturnType<typeof sixteenths>

// Ticks are already restricted to the active half-open source interval.
// In a loop, include both neighboring copies in the nearest-point comparison.
export function placeHit(ticks: NoteGrid, raw: number, a: number, b: number, loop: boolean, free: boolean) {
  const span = b - a
  const t = loop ? raw - Math.floor((raw - a) / span) * span : clamp(raw, a, b)
  if (free || !ticks.length) return clamp(round(t), a, b - 0.000001)
  let best = ticks[0].time
  let distance = Infinity
  for (const { time } of ticks) {
    const gap = Math.abs(time - t)
    const delta = loop ? Math.min(gap, span - gap) : gap
    if (delta < distance) {
      best = time
      distance = delta
    }
  }
  return best
}

export function nudge(ticks: NoteGrid, time: number, direction: -1 | 1, fine: boolean, duration: number) {
  if (fine) return clamp(round(time + direction * 0.001), 0, duration - 0.000001)
  for (let i = direction < 0 ? ticks.length - 1 : 0; ticks[i]; i += direction)
    if ((ticks[i].time - time) * direction > 1e-9) return ticks[i].time
  return time
}
