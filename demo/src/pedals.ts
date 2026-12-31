import { openingAt, round, type Candidate, type Exercise, type HatWindow, type Hit } from './model.ts'
import { closesPedal, corrected, sameAttack } from './suggestions.ts'
import { nudge, type NoteGrid } from './noteGrid.ts'

export type PedalPair = HatWindow & { anchor: Hit }
export type PedalDraft = { time: number; pair?: PedalPair; end?: number }

// Pair metadata belongs to the editor, never to the playable hit list.
export function pedalPairs(song: Exercise): PedalPair[] {
  const anchors = new Map(song.notes.filter(n => n.instrument === 'hat' && n.articulation === 'open')
    .map(n => [n.time, n]))
  return song.hatOpenings.flatMap(w => {
    const anchor = anchors.get(w.time)
    return anchor ? [{ ...w, anchor }] : []
  })
}

export function defaultClose(song: Exercise, time: number, ticks: NoteGrid) {
  const next = nudge(ticks, time, 1, false, song.duration)
  const following = song.notes.find(n => n.time > time &&
    (n.instrument === 'hatPedal' || n.instrument === 'hat'))
  const gridEnd = next - time >= .03 ? next : nudge(ticks, next, 1, false, song.duration)
  return Math.min(song.duration, following?.time ?? Infinity,
    gridEnd > time ? gridEnd : time + .15)
}

export function pedalError(song: Exercise, time: number, end: number, pair?: PedalPair) {
  if (!(time >= 0 && end > time && end <= song.duration))
    return 'Close after the opening and within the recording.'
  if (sameAttack(time, end)) return 'Leave at least 30 ms between opening and closing.'
  if (!pair && openingAt(song, time)) return 'The hi-hat is already open here. Edit the existing LF pair.'
  const overlap = song.hatOpenings.find(w => w.time !== pair?.time && w.time > time && w.time <= end)
  if (overlap) return 'Close before the next opening at ' + overlap.time.toFixed(3) + ' s.'
  const stop = song.notes.find(n => n.time > time && n.time < end - 1e-9 && closesPedal(n))
  if (stop) return 'A pedal chick or edited closed hat at ' + stop.time.toFixed(3) + ' s ends this opening.'
  const foot = song.notes.find(n => n.limb === 'LF' &&
    (sameAttack(n.time, time) || (sameAttack(n.time, end) &&
      !(n.instrument === 'hatPedal' && Math.abs(n.time - end) < 1e-9))))
  if (foot) return 'LF is already in use at ' + foot.time.toFixed(3) + ' s. Leave 30 ms or close on the chick.'
  return ''
}

// Keep the initiating hand strike and its ID. Replacing a merged estimate
// must not leave a second automatic opening behind from the same span.
export function pedalChanges(song: Exercise, anchor: Candidate, end?: number, pair?: PedalPair) {
  const changes = [end === undefined
    ? corrected(anchor, 'hat', 'closed')
    : corrected({ ...anchor, pedalDuration: round(end - anchor.time) }, 'hat', 'open')]
  if (pair) {
    for (const n of song.notes) {
      if (n.instrument !== 'hat' || n.articulation !== 'open' ||
          n.time <= pair.time || n.time >= pair.end) continue
      changes.push(corrected(n, 'hat', end !== undefined && n.time < end ? undefined : 'closed'))
    }
  }
  return changes
}
