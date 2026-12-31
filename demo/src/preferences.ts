import { song as original } from './exercise.ts'
import type { Exercise, Prefs } from './model.ts'
export const defaults: Prefs = {
  bpm: original.referenceBpm,
  a: 0,
  b: original.duration,
  loop: true,
  click: false,
  countIn: false,
  unit: 'bars',
  volume: 0.72,
}
export function load(song: Exercise = original, saved?: Prefs): Prefs {
  try {
    const p = song.recording ? saved : JSON.parse(localStorage.getItem('pocket.v1.' + song.id) || 'null')
    if (
      p &&
      Object.keys(defaults).every((k) => typeof p[k] === typeof defaults[k as keyof Prefs]) &&
      p.a >= 0 &&
      p.b <= song.duration &&
      p.b - p.a >= 0.29999 &&
      p.bpm >= 40 &&
      p.bpm <= Math.max(180, song.referenceBpm) &&
      [p.volume, p.drums ?? 1, p.backing ?? 1].every(
        (v) => typeof v === 'number' && v >= 0 && v <= 1,
      ) &&
      ['bars', 'seconds'].includes(p.unit)
    )
      return p
  } catch {
    /* Persistence may be disabled. */
  }
  return { ...defaults, bpm: song.referenceBpm, b: song.duration, loop: !song.recording }
}
export function save(p: Prefs, song: Exercise = original) {
  try {
    localStorage.setItem('pocket.v1.' + song.id, JSON.stringify(p))
  } catch {
    /* Still playable. */
  }
}
