import { round, type Hit } from './model.ts'

// An inferred tail is often cut a few ms before the next detected attack.
// Sustained passages have repeated long tails, not just a few open accents.
// Keep the worker score intact and recompute on edits, including pedal chicks.
export function heldHats(hats: Hit[], bpm: number) {
  const ends = new Map<string, number>()
  let run: Hit[] = []
  function finish() {
    const releases = run.filter(n => n.articulation === 'open')
    const long = releases.filter(n => (n.openDuration ?? 0) >= .2)
    // Require at least three bars of evidence before simplifying a section.
    if (long.length >= 4 && releases.length * 2 >= run.length &&
        releases.at(-1)!.time - releases[0].time >= 12 * 60 / bpm) {
      const last = releases.at(-1)!
      const next = hats[hats.indexOf(last) + 1]
      ends.set(releases[0].id, Math.min(round(last.time + (last.openDuration ?? .45)), next?.time ?? Infinity))
    }
    run = []
  }
  for (const hit of hats) {
    // Allow short fills across a continuous wash. Never bridge a known close,
    // a hand-timed opening, a separate LF action or a long break in the pattern.
    const boundary = hit.instrument !== 'hat' || hit.articulation === 'closed' ||
      hit.pedalDuration !== undefined || (hit.origin === 'edited' && !hit.openDuration)
    if (boundary || (run.length && hit.time - run.at(-1)!.time > Math.min(4, 360 / bpm))) finish()
    if (!boundary) run.push(hit)
  }
  finish()
  return ends
}
