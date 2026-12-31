import { bounds, clamp } from '../model.ts'
import type { Prefs } from '../model.ts'

export type Anchor = {
  previewEnd?: number
  previewReturn?: number
  history?: number
  frame: number
  start: number
  lead: number
  running: boolean
  p: Prefs
}
export type Action = 'play' | 'pause' | 'seek' | 'configure' | 'preview' | 'scroll'
export type Command = { action: Action; p: Prefs; time?: number; returnTo?: number }
export type Timing = { referenceBpm: number; duration: number }
export const initial = (p: Prefs): Anchor => ({
  frame: 0,
  start: p.loop ? p.a : 0,
  lead: 0,
  running: false,
  p,
})
export const mod = (x: number, n: number) => x - Math.floor(x / n) * n

// lead is measured in source seconds. Neither repeated wraps nor display
// refreshes ever mutate this anchor.
function elapsedAt(a: Anchor, frame: number, hz: number, song: Timing) {
  return a.running
    ? (Math.max(0, frame - a.frame) * a.p.bpm) / (hz * song.referenceBpm)
    : 0
}

// Source seconds actually played since the last seek. A new loop must not
// show a strike decaying from its end until playback has crossed the seam.
export function historyAt(a: Anchor, frame: number, hz: number, song: Timing) {
  return (a.history ?? 0) + Math.max(0, elapsedAt(a, frame, hz, song) - a.lead)
}

export function read(a: Anchor, frame: number, hz: number, song: Timing) {
  const [lo, hi] = bounds(a.p, song.duration)
  const elapsed = elapsedAt(a, frame, hz, song)
  const lead = Math.max(0, a.lead - elapsed)
  const raw = a.start + Math.max(0, elapsed - a.lead)
  const limit = a.previewEnd ?? hi
  const ended = !a.p.loop && raw >= limit
  if (ended && a.previewReturn !== undefined)
    return { time: a.previewReturn, lead: 0, running: false }
  const time = a.p.loop ? lo + mod(raw - lo, hi - lo) : Math.min(limit, raw)
  return { time, lead, running: a.running && !ended }
}

export function change(a: Anchor, c: Command, frame: number, hz: number, song: Timing): Anchor {
  const s = read(a, frame, hz, song)
  const { action, p } = c
  const [lo, hi] = bounds(p, song.duration)
  // Wheel deltas are relative source seconds. Apply each to the latest
  // anchor, even when several arrive before the UI receives an update.
  if (action === 'scroll') {
    const target = s.time + (c.time ?? 0)
    const start = p.loop ? lo + mod(target - lo, hi - lo) : clamp(target, lo, hi)
    return { frame, start, lead: 0, running: s.running && a.previewEnd === undefined, p }
  }
  let start = c.time === undefined ? s.time : clamp(c.time, lo, hi)
  let running = s.running,
    lead = s.lead
  if (action === 'preview')
    return {
      frame,
      start: Math.max(0, start - 0.6),
      previewEnd: Math.min(hi, start + 0.65),
      previewReturn: clamp(c.returnTo ?? start, lo, start),
      running: true,
      lead: 0,
      p,
    }
  if (action === 'pause') running = false
  if (action === 'seek' || !p.countIn) lead = 0
  if (action === 'play') {
    running = true
    if (!s.running && !lead && p.countIn) lead = (4 * 60) / song.referenceBpm
  }
  if (start < lo || (start >= hi && (p.loop || action === 'play'))) start = lo
  const history =
    action === 'configure' && running && p.loop === a.p.loop && p.a === a.p.a && p.b === a.p.b
      ? historyAt(a, frame, hz, song)
      : 0
  return { frame, start, lead, running, p, history }
}
