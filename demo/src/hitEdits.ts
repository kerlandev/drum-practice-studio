import type { Candidate, Exercise, Limb, Surface } from './model.ts'
import { corrected, limbTiming } from './suggestions.ts'

export type Selection = { ids: Set<string>; anchor?: string }
export const emptySelection: Selection = { ids: new Set() }

export function selectHit(
  selection: Selection, id: string, ordered: Candidate[], toggle: boolean, range: boolean,
): Selection {
  const ids = new Set(toggle ? selection.ids : [])
  const from = ordered.findIndex((n) => n.id === selection.anchor)
  const to = ordered.findIndex((n) => n.id === id)
  if (range && from >= 0 && to >= 0) {
    for (const n of ordered.slice(Math.min(from, to), Math.max(from, to) + 1)) ids.add(n.id)
    return { ids, anchor: selection.anchor }
  }
  if (ids.has(id)) {
    ids.delete(id)
    return { ids, anchor: Array.from(ids).at(-1) }
  }
  ids.add(id)
  return { ids, anchor: id }
}

export type Draft = Pick<Candidate, 'time' | 'instrument'> & { limb?: Limb | null }
export function noteLane(instrument: Candidate['instrument']) {
  return instrument === 'rack1' || instrument === 'rack2' || instrument === 'floor' ? 'tom' : instrument
}

export function choices(v: Candidate['instrument']): Limb[] {
  if (v === 'kick') return ['RF']
  if (v === 'hatPedal') return ['LF']
  if (v === 'tom' || v === 'cymbal') return []
  return ['LH', 'RH']
}

// Start on the preferred hand unless the other hand has more time available.
export function suggestLimb(song: Exercise, { time, instrument }: Draft): Limb | null {
  const hands = choices(instrument)
  if (hands.length < 2) return hands[0] ?? null
  if (instrument !== 'snare' && instrument !== 'crashL' && instrument !== 'rack1') hands.reverse()
  function cost(limb: Limb) {
    const issue = limbTiming(song.notes, [{ id: '', time, limb, instrument, origin: 'edited' }])
    return !issue ? 0 : issue.blocked ? 2 : 1
  }
  return cost(hands[1]) < cost(hands[0]) ? hands[1] : hands[0]
}

// Preview and commit the same target. Keep an assigned hand when switching
// hand surfaces. Only suggest a new limb when crossing to a different role.
export function movedHit(song: Exercise, source: Candidate, draft: Draft): Candidate {
  const { instrument, time } = draft
  const limb = instrument === source.instrument || (source.limb && choices(instrument).includes(source.limb))
    ? source.limb : suggestLimb(song, draft)
  return corrected({ ...source, time, limb }, instrument, source.articulation)
}

export type Patch = {
  instrument?: Surface
  limb?: Limb | 'swap'
  articulation?: 'open' | 'closed'
  offsetMs: number
}

export function patchHits(selected: Candidate[], patch: Patch, duration: number) {
  const changes: Candidate[] = []
  for (const n of selected) {
    const instrument = patch.instrument ?? n.instrument
    const limb = patch.limb === 'swap'
      ? n.limb === 'LH' ? 'RH' : n.limb === 'RH' ? 'LH' : n.limb
      : patch.limb ?? n.limb
    const time = n.time + patch.offsetMs / 1000
    if (n.buzz && instrument === 'snare' && time + n.buzz.duration > duration)
      return { changes: [], error: 'The buzz roll would extend past the recording.' }
    if (!(time >= 0 && time < duration))
      return { changes: [], error: 'This shift moves a hit outside the recording.' }
    if (limb && !choices(instrument).includes(limb))
      return { changes: [], error: 'Choose a matching limb for each target. Feet play pedals and hands play drums and cymbals.' }
    const articulation = instrument === 'hat' ? patch.articulation ?? n.articulation : undefined
    if (n.time === time && n.limb === limb && n.instrument === instrument && n.articulation === articulation)
      continue
    changes.push(corrected({ ...n, limb, time }, instrument, articulation))
  }
  return { changes, error: '' }
}
