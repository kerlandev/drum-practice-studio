import { round, type Candidate, type Exercise } from './model.ts'
import { corrected } from './suggestions.ts'
import type { Edits } from './projects.ts'

// Collapse only neighboring strokes by one hand. Keep the other hand's
// accent and every unrelated hit at its original source time.
export function buzzPair(song: Exercise, selected: Candidate[]) {
  if (selected.length !== 2) return
  const [first, second] = selected
  const gap = second.time - first.time
  if (first.instrument !== 'snare' || second.instrument !== 'snare' || !first.limb ||
      first.limb !== second.limb || first.buzz || second.buzz || gap < .03 || gap > .25) return
  const next = song.notes.find(n => n.time > first.time && n.limb === first.limb)
  if (next?.id !== second.id) return
  const accent = song.notes.find(n => n.time > second.time && n.limb.endsWith('H'))
  const end = Math.min(song.duration, accent?.time ?? Infinity, second.time + .12)
  return { first, second, duration: round(end - first.time) }
}

export function joinBuzz(edits: Edits, pair: NonNullable<ReturnType<typeof buzzPair>>, suggested = false) {
  const { first, second, duration } = pair
  const note = corrected(first, 'snare')
  note.buzz = { duration, second }
  if (suggested) {
    note.origin = 'inferred'
    note.check = 'buzz'
    delete note.confirmed
  }
  edits.notes[first.id] = note
  edits.notes[second.id] = null
}

export function splitBuzz(edits: Edits, note: Candidate) {
  const second = note.buzz?.second
  if (!second) return
  edits.notes[note.id] = corrected({ ...note, buzz: undefined }, 'snare')
  edits.notes[second.id] = second
}
