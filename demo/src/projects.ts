import { request } from './local.ts'
import { loadPractice, type PracticeFile } from './practice.ts'
export { request } from './local.ts'
import { hatHints, sameAttack } from './suggestions.ts'
import { song as exercise } from './exercise.ts'
import type { Beat, Candidate, Exercise, Hit } from './model.ts'

export type Session = { song: Exercise; pcm?: Float32Array[]; source?: Manifest; file?: PracticeFile }
export type Item = { id: string; title: string; duration: number; changes?: number; savedAt?: string }
export type Library = {
  items: Item[]
  job: { id?: string; stage?: string; percent?: number; error?: string }
}

export type Manifest = Omit<Exercise, 'notes' | 'hatOpenings'> & { notes: Candidate[] }
export type Edits = { notes: Record<string, Candidate | null>; beats?: Beat[] }
export function materialize(source: Manifest, changes: Edits): Exercise {
  const merged = new Map(source.notes.map((n) => [n.id, n]))
  for (const [id, e] of Object.entries(changes.notes)) {
    if (e) merged.set(id, e)
    else merged.delete(id)
  }
  const notes: Hit[] = [],
    review: Candidate[] = []
  for (const e of Array.from(merged.values()).sort((a, b) => a.time - b.time)) {
    if (e.limb && e.instrument !== 'tom' && e.instrument !== 'cymbal')
      notes.push({ ...e, limb: e.limb, instrument: e.instrument, velocity: null })
    else review.push(e)
  }
  // Only a simultaneous assignment can displace an inferred hit on reload.
  // A fast transition accepted in review must preserve both strokes.
  const locked = notes.filter((n) => n.origin === 'edited')
  const playable = notes.filter((n) => {
    if (n.origin === 'edited' ||
        !locked.some((l) => l.limb === n.limb && sameAttack(l.time, n.time))) return true
    review.push({ ...n, limb: null, reason: 'travel' })
    return false
  })
  const hatOpenings = hatHints(playable, source.duration, source.referenceBpm)
  // One sustain check per run. Keep unrelated questions and raw detections.
  for (const span of hatOpenings) {
    if (!span.sustained) continue
    for (const hit of playable) {
      if (hit.instrument !== 'hat' || hit.time <= span.time || hit.time >= span.end) continue
      if (hit.origin === 'inferred') {
        hit.articulation = 'open'
        if (hit.check === 'sustain') delete hit.check
      }
    }
  }
  return {
    ...source,
    beats: changes.beats || source.beats,
    notes: playable,
    review: review.sort((a, b) => a.time - b.time),
    recording: true,
    hatOpenings,
  }
}
function validate(raw: Manifest) {
  if (
    !/^[a-f0-9]{64}$/.test(raw.id) ||
    !raw.beats.length ||
    raw.duration <= 0 ||
    [raw.beats, raw.notes].some((list) =>
      list.some(
        (e, i) => !(e.time >= 0 && e.time < raw.duration) || (i > 0 && e.time < list[i - 1].time),
      ),
    )
  )
    throw Error('Invalid local project.')
  return raw
}
export async function openProject(id: string): Promise<Session> {
  if (id === exercise.id) return { song: exercise }
  const { file, source, title } = await loadPractice(id)
  const raw = validate({ ...source, id: file.id, title })
  const ctx = new OfflineAudioContext(2, 1, 44100)
  const pcm: Float32Array[] = []
  for (const name of ['drums', 'backing']) {
    const r = await request(name + '/' + source.id)
    const data = await ctx.decodeAudioData(await r.arrayBuffer())
    if (data.numberOfChannels !== 2 || data.length !== Math.round(raw.duration * 44100))
      throw Error('Stem length mismatch. Rebuild this recording.')
    pcm.push(data.getChannelData(0), data.getChannelData(1))
  }
  return { song: materialize(raw, file.state.edits), pcm, source: raw, file }
}
