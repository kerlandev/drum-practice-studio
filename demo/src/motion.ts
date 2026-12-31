import { clamp, bounds, openingAt } from './model.ts'
import type { Limb, Hit, Exercise, Prefs } from './model.ts'
export type Target = Hit['instrument'] | 'leftKick'
export type Positions = Record<Target, [number, number]>
export const positions: Positions = {
  hat: [112, 255],
  crashL: [225, 109],
  crashR: [923, 118],
  ride: [777, 191],
  snare: [341, 366],
  rack1: [402, 181],
  rack2: [590, 181],
  floor: [808, 393],
  leftKick: [187, 434],
  kick: [577, 408],
  hatPedal: [103, 434],
}
// The narrower overhead view staggers the cymbals around the toms. Render
// the hardware and solve stick and foot positions in the same coordinates.
export const portraitPositions: Positions = {
  hat: [120, 368],
  crashL: [130, 129],
  crashR: [606, 135],
  ride: [568, 373],
  snare: [250, 506],
  rack1: [251, 259],
  rack2: [428, 235],
  floor: [596, 610],
  leftKick: [204, 674],
  kick: [448, 600],
  hatPedal: [120, 674],
}
const target = (n: Hit): Target =>
  n.limb === 'LF' && n.instrument === 'kick' ? 'leftKick' : n.instrument
const home: Record<Limb, Target> = { LH: 'snare', RH: 'hat', LF: 'hatPedal', RF: 'kick' }
// A hand's contact point is the bead. The grip sits behind it along the shaft.
// Angles are measured clockwise from the forward direction in the kit view.
const point = (key: Target, limb: Limb, layout: Positions) => {
  const [x, y] = layout[key]
  if (limb.endsWith('F')) return { x, y, angle: 0 }
  const side = limb === 'LH' ? -1 : 1
  // Fan the portrait grips apart. The RH stays on the hat side of the
  // snare rim even at rebound, leaving the LH bead and grip in view.
  if (layout === portraitPositions) {
    if (key === 'hat') return limb === 'RH'
      ? { x: x + 7, y: y + 48, angle: -14 }
      : { x: x - 35, y: y + 46, angle: 30 }
    if (key === 'snare') return limb === 'LH'
      ? { x: x + 9, y: y - 12, angle: 7 }
      : { x: x + 16, y: y + 6, angle: -39 }
  }
  // Opposite edges and diverging shafts keep alternating hat strokes legible.
  if (key === 'hat')
    return limb === 'LH'
      ? { x: x - 23, y: y + 46, angle: 34 }
      : { x: x + 26, y: y + 45, angle: -57 }
  if (key === 'crashL')
    return limb === 'LH' ? { x: x - 20, y: y + 55, angle: 22 } : { x: x + 21, y: y + 55, angle: -48 }
  if (key === 'ride' || key === 'crashR') {
    const near = y + (key === 'ride' ? 69 : 62)
    return limb === 'LH'
      ? { x: x - 22, y: near, angle: 56 }
      : { x: x + 22, y: near, angle: key === 'ride' ? -16 : -20 }
  }
  const turn = key === 'rack1' ? -9 : key === 'rack2' ? 9 : key === 'floor' ? 19 : 0
  return { x: x + side * 14, y: y - 17, angle: turn - side * 26 }
}

// Determine foot position from the source track, including when a loop starts
// between two actions. Repeated hand strikes do not move the left foot.
function leftFoot(song: Exercise, time: number, layout: Positions) {
  const window = openingAt(song, time)
  const [hx, hy] = layout.hatPedal
  const [kx, ky] = layout.leftKick
  let x = hx,
    y = hy,
    lift = 0
  let from: Target = 'hatPedal'
  const upcoming = window ?? song.hatOpenings.find((w) => w.time >= time)
  const kicks =
    upcoming &&
    song.notes.filter(
      (n) =>
        n.limb === 'LF' &&
        n.instrument === 'kick' &&
        n.time >= upcoming.time &&
        n.time < upcoming.end,
    )
  if (window && kicks?.length) {
    const first = kicks[0].time,
      last = kicks[kicks.length - 1].time
    const u = clamp(
      Math.min(
        (time - window.time) / (first - window.time),
        (window.end - time) / (window.end - last),
      ),
      0,
      1,
    )
    const t = u * u * (3 - 2 * u)
    from = t > 0.5 ? 'leftKick' : 'hatPedal'
    x = hx + (kx - hx) * t
    lift = 4 * t * (1 - t)
    y = hy + (ky - hy) * t + 12 * lift
    if (time > first && time < last) {
      const i = kicks.findIndex((n) => n.time > time)
      const progress = (time - kicks[i - 1].time) / (kicks[i].time - kicks[i - 1].time)
      lift = 4 * progress * (1 - progress)
      y -= 14 * lift
    }
  } else {
    // A kick transfer has its own departure arc, not a pedal bounce.
    const index = upcoming ? song.hatOpenings.indexOf(upcoming) : -1
    const closedAt = song.hatOpenings[index - 1]?.end ?? 0
    const approach = Math.max(0.001, Math.min(0.09, (upcoming?.time ?? Infinity) - closedAt))
    const amount = window
      ? (window.end - time) / Math.min(0.09, window.end - window.time)
      : upcoming && !kicks?.length
        ? 1 - (upcoming.time - time) / approach
        : 0
    const u = clamp(amount, 0, 1)
    lift = u * u * (3 - 2 * u)
    y -= 24 * lift
    x -= 8 * lift
  }
  return { x, y, tipX: x, tipY: y, stickX: 0, stickY: 0, rotation: 0, reach: 0, from, lift }
}
// The fulcrum is inside the hand, slightly behind the center of the badge.
// Rotate the long end around it, with a shorter return arc at the butt.
const gripOffset = 14
export const stickReach = 94
const rad = Math.PI / 180
function handPose(key: Target, limb: Limb, layout: Positions) {
  const hit = point(key, limb, layout)
  return {
    ...hit,
    px: hit.x - stickReach * Math.sin(hit.angle * rad),
    py: hit.y + stickReach * Math.cos(hit.angle * rad),
  }
}

function stroke(age: number, until: number) {
  if (!Number.isFinite(age) && !Number.isFinite(until)) return 0
  // Rapid rebound, a soft peak, then accelerate into the next contact.
  // Keep the stick ready between widely spaced notes.
  const gap = age + until
  const rise = clamp(age / Math.min(0.2, gap * 0.6), 0, 1)
  // On a long rest, wind up before accelerating into the downstroke.
  // Scale the preparation back to fit rapid subdivisions.
  const fall = clamp(until / Math.min(.24, gap * .45), 0, 1)
  const ready = clamp((until - .24) / .24, 0, 1)
  const windup = 1 - .36 * ready * ready * (3 - 2 * ready)
  const rest = clamp((age - .24) / .24, 0, 1)
  const settle = 1 - .36 * rest * rest * (3 - 2 * rest)
  const down = 1 - (1 - fall) ** (2 + 2 * clamp((gap - .3) / .24, 0, 1))
  return Math.min(1 - (1 - rise) ** 2, down, Math.max(settle, windup))
}

export function motion(song: Exercise, p: Prefs, time: number, limb: Limb, lead = 0, history = Infinity, layout = positions) {
  const [a, b] = bounds(p, song.duration)
  const events = song.notes.filter((n) => n.limb === limb && n.time >= a && n.time < b)
  const index = events.findIndex((n) => n.time > time + 1e-9)
  const next = index < 0 ? (p.loop ? events[0] : undefined) : events[index]
  const last =
    index === 0
      ? p.loop
        ? events.at(-1)
        : undefined
      : index < 0
        ? events.at(-1)
        : events[index - 1]
  const from = last ? target(last) : next ? target(next) : home[limb]
  const to = next ? target(next) : from
  const age = last ? time - last.time + (index === 0 ? b - a : 0) : Infinity
  const until = next ? next.time - time + (index < 0 ? b - a : 0) : Infinity
  const pulse = lead || age > history + 1e-9 ? 0 : clamp(1 - age / 0.2, 0, 1)
  if (limb === 'LF') {
    const [hitX, hitY] = layout[from]
    return { ...leftFoot(song, time, layout), hitX, hitY, pulse }
  }
  // A buzz is one stroke with a short decaying series of rebounds. Hold
  // the bead over the head until release, then prepare the next stroke.
  const hold = Math.min(last?.buzz?.duration ?? 0, Math.max(0, age + until - .05))
  const freeAge = Math.max(0, age - hold)
  const gap = freeAge + until
  const travel = Math.min(limb === 'RF' ? .39 : .78, gap * .8)
  // Let the wrist settle at its destination before the tip snaps down.
  const settle = limb === 'RF' ? 0 : Math.min(0.065, gap * 0.18)
  const u = clamp(1 - (until - settle) / travel, 0, 1)
  const t = u * u * (3 - 2 * u)
  const transit = 4 * t * (1 - t)
  if (limb === 'RF') {
    const [hitX, hitY] = layout.kick
    const y = hitY - 14 * transit
    return {
      hitX,
      hitY,
      x: hitX,
      y,
      tipX: hitX,
      tipY: y,
      stickX: 0,
      stickY: 0,
      rotation: 0,
      reach: 0,
      from,
      pulse,
      lift: transit,
    }
  }
  const start = handPose(from, limb, layout)
  const end = handPose(to, limb, layout)
  const underHat =
    limb === 'LH' && ((from === 'hat' && to === 'snare') || (from === 'snare' && to === 'hat'))
  const arc = from === to ? 0 : underHat ? 0 : Math.min(96, Math.abs(end.px - start.px) * 0.34 + 24)
  const x = start.px + (end.px - start.px) * t
  const y =
    start.py +
    (end.py - start.py) * t -
    transit * arc +
    (underHat ? transit * 31 * Math.tanh((x - 147) / 34) : 0)

  const buzzing = hold > 0 && age < hold
  const lift = buzzing
    ? .17 * (1 - age / hold) * Math.abs(Math.sin(Math.PI * age * (24 + 34 * age)))
    : stroke(freeAge, until)
  const angle = start.angle + (end.angle - start.angle) * t
  const swing = Math.sign(start.angle) * (1 - t) + Math.sign(end.angle) * t
  const rotation = angle - swing * 23 * lift
  const projection = Math.cos(0.48 * lift)
  const dx = Math.sin(rotation * rad) * projection
  const dy = -Math.cos(rotation * rad) * projection
  const stickX = gripOffset * (dx - Math.sin(angle * rad))
  const stickY = gripOffset * (dy + Math.cos(angle * rad))
  return {
    buzzing,
    hitX: start.x,
    hitY: start.y,
    x,
    y,
    stickX,
    stickY,
    tipX: x + stickX + stickReach * dx,
    tipY: y + stickY + stickReach * dy,
    rotation,
    reach: stickReach * projection,
    from,
    pulse,
    lift,
  }
}

// Route travelling badges around one another in screen space. A hand at
// impact is pinned to its target. Only the other moving grip yields.
export function kitPoses(song: Exercise, p: Prefs, time: number, lead = 0, history = Infinity, layout = positions) {
  const pose = (l: Limb) => motion(song, p, time, l, lead, history, layout)
  const state = { LH: pose('LH'), RH: pose('RH'), LF: pose('LF'), RF: pose('RF') }
  type Pose = typeof state.LH
  function move(a: Pose, dx: number, dy: number) {
    a.x += dx
    a.y += dy
    a.tipX += dx
    a.tipY += dy
  }
  function clear(a: Pose, b: Pose, fixed = false) {
    const x = a.x - b.x,
      y = a.y - b.y
    const gap = Math.hypot(x, y)
    const distance = fixed ? 70 : 68
    const movable = fixed ? 0 : b.lift
    if (gap >= distance || a.lift + movable === 0) return
    const share = a.lift / (a.lift + movable)
    const dx = gap ? x * (distance / gap - 1) : -distance
    const dy = gap ? y * (distance / gap - 1) : 0
    move(a, dx * share, dy * share)
    move(b, -dx * (1 - share), -dy * (1 - share))
  }
  // A hand-hand correction can move a travelling grip toward a pedal.
  for (let pass = 0; pass < 3; pass++) {
    clear(state.LH, state.RH)
    for (const hand of [state.LH, state.RH]) {
      clear(hand, state.LF, true)
      clear(hand, state.RF, true)
    }
  }
  return state
}

// Each beater has its own approach and rebound. A pedal chick never drives it.
export function kickSwing(song: Exercise, p: Prefs, time: number, history: number) {
  const [a, b] = bounds(p, song.duration)
  const swing = { LF: 0, RF: 0 }
  for (const { instrument, limb, time: onset } of song.notes) {
    if (instrument !== 'kick' || (limb !== 'RF' && limb !== 'LF') || onset < a || onset >= b) continue
    let age = time - onset
    if (p.loop && age < -0.09) age += b - a
    if (p.loop && age > 0.15) age -= b - a
    if (age < -0.09 || age > 0.15 || age > history + 1e-9) continue
    const travel = age < 0 ? (1 + age / 0.09) ** 2 : (1 - age / 0.15) ** 2
    swing[limb] = Math.max(swing[limb], travel)
  }
  return swing
}

export type Reactions = Partial<Record<Hit['instrument'], string>>

// Use each surface's latest strike, even after the same hand has moved on.
// The history bound excludes notes before play, seeks and the first loop lap.
export function reactions(song: Exercise, p: Prefs, time: number, history: number): Reactions {
  const [a, b] = bounds(p, song.duration)
  const ages: Partial<Record<Hit['instrument'], number>> = {}
  for (const n of song.notes) {
    if (n.time < a || n.time >= b || n.instrument === 'hatPedal') continue
    let age = time - n.time
    if (age < -1e-9 && p.loop) age += b - a
    if (age < -1e-9 || age > history + 1e-9 || age >= 0.62) continue
    ages[n.instrument] = Math.min(ages[n.instrument] ?? Infinity, Math.max(0, age))
  }
  const result: Reactions = {}
  for (const instrument of Object.keys(ages) as Hit['instrument'][]) {
    const age = ages[instrument]!
    const crash = instrument === 'crashL' || instrument === 'crashR'
    const metal = crash || instrument === 'ride' || instrument === 'hat'
    const duration = crash ? 0.62 : instrument === 'ride' ? 0.38 : instrument === 'hat' ? 0.13 : 0.21
    if (age >= duration) continue
    const u = age / duration
    const decay = (1 - u) ** 2
    const attack = (1 - Math.exp(-age / 0.012)) * decay
    if (instrument === 'kick') {
      // Both pedals drive the same shell. The pedal boards stay fixed.
      result.kick = `translate(0 ${-19 * attack})`
    } else if (metal) {
      // Project a rocking disc around its fixed bell, with a lighter ride response.
      const strength = crash ? 1 : instrument === 'ride' ? 0.74 : 0.33
      const wave = strength * decay * Math.sin(2 * Math.PI * age * (crash ? 6 : 8))
      const tilt = (instrument === 'crashL' ? -1 : 1) * wave
      const size = 1 + 0.055 * strength * attack
      result[instrument] = `matrix(${size} ${0.055 * tilt} ${0.018 * tilt} ${size - 0.14 * wave} 0 0)`
    } else {
      result[instrument] = `scale(${1 + 0.115 * attack})`
    }
  }
  return result
}
