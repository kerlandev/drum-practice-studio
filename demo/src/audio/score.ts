import { openingAt } from '../model.ts'
import type { Exercise, Surface } from '../model.ts'
import type { Anchor } from './clock.ts'

export type Voice = Surface | 'openHat' | 'choke' | 'tick' | 'accent'
export type Trigger = { frame: number; voice: Voice; velocity: number }
type Event = { time: number; voice: Voice; velocity: number }

// Only rebuild this cursor at a user command. Each event is projected
// independently onto the integer frame grid, even after thousands of laps.
export function* score(song: Exercise, a: Anchor, hz: number): Generator<Trigger> {
  if (!a.running) return
  const { p, start, lead } = a
  const scale = (hz * song.referenceBpm) / p.bpm
  const at = (offset: number) => a.frame + Math.ceil(offset * scale - 1e-6)
  const beat = 60 / song.referenceBpm
  for (let n = 4; n >= 1; n--)
    if (lead >= n * beat - 1e-10)
      yield { frame: at(lead - n * beat), voice: n === 4 ? 'accent' : 'tick', velocity: 0.95 }
  const events: Event[] = song.recording
    ? []
    : song.notes.map((h) => ({
        time: h.time,
        voice: h.instrument === 'hat' && openingAt(song, h.time) ? 'openHat' : h.instrument,
        velocity: h.velocity ?? 0,
      }))
  if (p.click)
    for (const b of song.beats)
      events.push({ time: b.time, voice: b.beat === 1 ? 'accent' : 'tick', velocity: 0.75 })
  const lo = p.loop ? p.a : 0,
    hi = p.loop ? p.b : song.duration
  // A silent close must also damp the ringing voice. On wrap, restore
  // the pedal state at A even if B cut off the intended closing event.
  const close = (time: number) => {
    if (!events.some((e) => e.time === time && (e.voice === 'hatPedal' || e.voice === 'hat')))
      events.push({ time, voice: 'choke', velocity: 0 })
  }
  if (!song.recording) for (const w of song.hatOpenings) close(w.end)
  if (!song.recording && p.loop && openingAt(song, hi - 1e-7) && !openingAt(song, lo)) close(lo)
  const region = events.filter((h) => h.time >= lo && h.time < hi).sort((x, y) => x.time - y.time)
  if (!region.length) return
  for (let lap = 0; lap === 0 || p.loop; lap++) {
    for (const e of region)
      if (lap || e.time >= start - 1e-10)
        yield {
          frame: at(lead + e.time - start + lap * (hi - lo)),
          voice: e.voice,
          velocity: e.velocity,
        }
  }
}
