export const limbs = ['LH', 'RH', 'LF', 'RF'] as const
export type Limb = (typeof limbs)[number]
export type Surface =
  | 'hat'
  | 'crashL'
  | 'crashR'
  | 'snare'
  | 'rack1'
  | 'rack2'
  | 'floor'
  | 'ride'
  | 'kick'
  | 'hatPedal'
export type Detail = {
  buzz?: { duration: number; second?: Candidate }
  openDuration?: number
  pedalDuration?: number
  articulation?: 'open' | 'closed'
  family?: 'tom' | 'cymbal'
  group?: string
  check?: 'buzz' | 'metal' | 'sustain' | 'attack' | 'accent'
  reason?: 'weak' | 'competing' | 'travel'
  confirmed?: boolean
}
export type Hit = Detail & {
  id: string
  time: number
  instrument: Surface
  limb: Limb
  velocity: number | null
  origin: 'authored' | 'edited' | 'inferred'
}
export type Candidate = Detail & {
  id: string
  time: number
  instrument: Surface | 'tom' | 'cymbal'
  limb: Limb | null
  confidence?: number
  origin: Hit['origin']
}
export type Beat = { time: number; bar: number; beat: number }
export type SongSection = {
  first: number
  last: number
  label: string
  origin: Hit['origin']
}
export type HatWindow = { time: number; end: number; manual?: boolean; sustained?: boolean }
export type Exercise = {
  sections?: SongSection[]
  version: 1
  rhythmVersion?: number
  id: string
  title: string
  duration: number
  doubleKick: boolean
  referenceBpm: number
  hatOpenings: HatWindow[]
  beats: Beat[]
  notes: Hit[]
  recording?: boolean
  review?: Candidate[]
}
export type Prefs = {
  bpm: number
  a: number
  b: number
  loop: boolean
  unit: 'bars' | 'seconds'
  volume: number
  drums?: number
  backing?: number
  click: boolean
  countIn: boolean
}
export const bounds = (p: Prefs, duration: number) => (p.loop ? [p.a, p.b] : [0, duration])
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export const round = (x: number) => Math.round(x * 1e6) / 1e6

// The authored exercise has complete pedal coverage. These are state intervals,
// independent of both hand onsets and audible foot closures.
export const openingAt = (song: Exercise, time: number) =>
  song.hatOpenings.find((window) => window.time <= time + 1e-9 && time < window.end - 1e-9)
