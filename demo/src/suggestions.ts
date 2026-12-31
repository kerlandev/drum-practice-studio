import { heldHats } from './hatRuns.ts'
import { round, type Candidate, type Exercise, type Hit, type HatWindow } from './model.ts'

// A short practice cue, not a measurement of continuous pedal position.
export function hatHints(notes: Hit[], duration: number, bpm = 100) {
  const hats = notes.filter((n) => n.instrument === 'hat' || n.instrument === 'hatPedal')
  const holds = heldHats(hats, bpm)
  const hints: HatWindow[] = []
  for (const [i, n] of hats.entries()) {
    if (n.instrument !== 'hat' || n.articulation !== 'open') continue
    const prev = hints.at(-1)
    if (prev && n.time < prev.end) continue
    // A manual hold can span ordinary hand hits. A chick or a later
    // explicitly closed hat still brings the pedal down.
    const manual = n.pedalDuration !== undefined
    const stop = manual ? hats.slice(i + 1).find(closesPedal) : hats[i + 1]
    const tail = manual ? round(n.time + n.pedalDuration!) : n.time + (n.openDuration ?? 0.45)
    const hold = holds.get(n.id)
    const end = Math.min(duration, hold ?? Math.min(tail, stop?.time ?? Infinity))
    if (end <= n.time) continue
    if (prev && prev.end === n.time && !manual && !prev.manual && !hold) prev.end = end
    else hints.push({ time: n.time, end, ...(manual && { manual: true }), ...(hold && { sustained: true }) })
  }
  return hints
}

export function closesPedal(n: Hit) {
  return n.instrument === 'hatPedal' ||
    (n.instrument === 'hat' && n.origin === 'edited' && n.articulation === 'closed')
}

export const questions = {
  buzz: 'Buzz roll or two hits?',
  metal: 'Hi-hat or cymbal?',
  sustain: 'Open hi-hat?',
  attack: 'Is this a hit?',
  accent: 'Crash or ride?',
}

export const names = {
  kick: 'Kick',
  snare: 'Snare',
  hat: 'Hi-hat',
  rack1: 'Rack tom 1',
  rack2: 'Rack tom 2',
  floor: 'Floor tom',
  ride: 'Ride',
  crashL: 'Left crash',
  crashR: 'Right crash',
  tom: 'Tom · unknown',
  cymbal: 'Cymbal · unknown',
  hatPedal: 'Hat pedal',
}

export function similar(song: Exercise, current: Candidate | undefined) {
  return !current?.group || current.origin !== 'inferred'
    ? []
    : song.notes.filter(
        (n) => n.origin === 'inferred' && n.group === current.group && n.id !== current.id,
      )
}

export function corrected(
  n: Candidate,
  instrument: Candidate['instrument'],
  articulation?: Candidate['articulation'],
): Candidate {
  return {
    id: n.id,
    limb: n.limb,
    time: n.time,
    instrument,
    origin: 'edited',
    confirmed: true,
    buzz: instrument === 'snare' ? n.buzz : undefined,
    pedalDuration: instrument === 'hat' && articulation === 'open' ? n.pedalDuration : undefined,
    openDuration: instrument === 'hat' && articulation === 'open' ? n.openDuration : undefined,
    articulation: instrument === 'hat' ? articulation : undefined,
  }
}

// Use the same attack window in review, saved edits and replay navigation.
// Longer recovery and travel estimates guide automatic sticking only.
export function sameAttack(a: number, b: number) {
  return Math.abs(a - b) < 0.03 - 1e-9
}

type TimingIssue = {
  proposed: Candidate
  neighbor: Candidate
  ms: number
  blocked: boolean
  pedalConflict?: boolean
  buzzConflict?: boolean
}

function opensHat(n: Candidate) {
  return n.instrument === 'hat' && n.articulation === 'open'
}

// Compare the final targets of a group, never the stroke being replaced.
// Report the closest pair so a hard conflict always outranks a travel hint.
export function limbTiming(notes: Hit[], changes: Candidate[]): TimingIssue | undefined {
  // Include newly assigned filtered hits when checking a multi-note edit.
  const final = new Map<string, Candidate>(notes.map((n) => [n.id, n]))
  for (const change of changes) final.set(change.id, change)
  let closest = Infinity
  let issue: TimingIssue | undefined
  for (const proposed of changes) {
    if (!proposed.limb) continue
    for (const neighbor of final.values()) {
      if (neighbor.id === proposed.id || !neighbor.limb) continue
      const gap = Math.abs(proposed.time - neighbor.time)
      // A linked opening also uses LF, even though its note belongs to a hand.
      if (sameAttack(proposed.time, neighbor.time) &&
          ((proposed.limb === 'LF' && opensHat(neighbor)) ||
           (neighbor.limb === 'LF' && opensHat(proposed))))
        return { proposed, neighbor, ms: Math.round(gap * 1000), blocked: true, pedalConflict: true }
      if (neighbor.limb !== proposed.limb) continue
      const earlier = proposed.time < neighbor.time ? proposed : neighbor
      if (earlier.buzz && gap < earlier.buzz.duration - 1e-9)
        return { proposed, neighbor, ms: Math.round(gap * 1000), blocked: true, buzzConflict: true }
      const suggested = proposed.instrument === neighbor.instrument ? 0.09 : 0.145
      if (gap >= suggested - 1e-9 || gap >= closest) continue
      closest = gap
      issue = {
        proposed, neighbor, ms: Math.round(gap * 1000),
        blocked: sameAttack(proposed.time, neighbor.time),
      }
    }
  }
  return issue
}

// Treat near-simultaneous drum and cymbal detections as one musical attack.
export function precedingStroke(notes: readonly { time: number }[], time: number) {
  for (let i = notes.length - 1; i >= 0; i--)
    if (notes[i].time < time && !sameAttack(time, notes[i].time)) return notes[i].time
  return 0
}
