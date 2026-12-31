import { memo, useMemo } from 'react'
import { limbs, openingAt } from './model.ts'
import type { Prefs } from './model.ts'
import { kickSwing, kitPoses, positions, portraitPositions, reactions, stickReach, type Reactions } from './motion.ts'
import type { Positions, Target } from './motion.ts'
import type { Exercise } from './model.ts'

const ring = (r: number, step: number) =>
  Array.from({ length: Math.floor(r / step) }, (_, i) => (i + 1) * step)
function Finishes() {
  return (
    <defs>
      <linearGradient id="maple">
        <stop stopColor="#a45c23" />
        <stop offset=".28" stopColor="#ffdf99" />
        <stop offset=".52" stopColor="#fff1cb" />
        <stop offset="1" stopColor="#cb853e" />
      </linearGradient>
      <linearGradient id="steel" x2=".75" y2="1">
        {['#242a34', '#d0d5d8', '#656b73', '#fafbfc', '#414754', '#a2a9b1', '#363e4b'].map(
          (c, i) => (
            <stop key={i} offset={i / 6} stopColor={c} />
          ),
        )}
      </linearGradient>
      <linearGradient id="shell">
        {['#16191f', '#525762', '#30353e', '#191d25', '#353a44', '#16191e'].map((c, i) => (
          <stop key={i} offset={i / 5} stopColor={c} />
        ))}
      </linearGradient>
      <radialGradient id="skin" cx=".44" cy=".4" r=".61">
        <stop stopColor="#fffefa" />
        <stop offset=".72" stopColor="#f0efeb" />
        <stop offset=".9" stopColor="#dcdcd8" />
        <stop offset="1" stopColor="#aaaeb2" />
      </radialGradient>
      <radialGradient id="gold">
        {[
          '#a36c2b',
          '#d4983b',
          '#edc46b',
          '#d19940',
          '#deb25d',
          '#e0af54',
          '#eec76e',
          '#d19b44',
        ].map((c, i) => (
          <stop key={i} offset={i / 7} stopColor={c} />
        ))}
      </radialGradient>
      <radialGradient id="bell" cx=".32" cy=".23" r=".75">
        <stop stopColor="#fff4b8" />
        <stop offset=".55" stopColor="#dca54e" />
        <stop offset="1" stopColor="#955d1f" />
      </radialGradient>
      <linearGradient id="board" x2=".25" y2="1">
        <stop stopColor="#737a86" />
        <stop offset=".62" stopColor="#3c424c" />
        <stop offset="1" stopColor="#282d35" />
      </linearGradient>
      <filter id="shade" x="-40%" y="-40%" width="180%" height="190%">
        <feDropShadow dy="8" stdDeviation="7" floodOpacity=".19" />
      </filter>
      <filter id="badge" x="-60%" y="-60%" width="220%" height="230%">
        <feDropShadow dy="3" stdDeviation="3" floodOpacity=".32" />
      </filter>
    </defs>
  )
}
function Bolt({ r = 5 }: { r?: number }) {
  return (
    <>
      <circle r={r} fill="url(#steel)" stroke="#242831" strokeWidth="1.4" />
      <circle r={r * 0.46} fill="#282c33" />
    </>
  )
}
function Drum({ name, r }: { name: string; r: number }) {
  return (
    <g>
      <circle cy="4" r={r} fill="#1a1c22" filter="url(#shade)" />
      <circle r={r} fill="url(#steel)" stroke="#161920" strokeWidth="2" />
      <circle r={r - 5} fill="#252832" stroke="#181b21" strokeWidth="2" />
      <circle r={r - 12} fill="url(#skin)" stroke="url(#steel)" strokeWidth="3" />
      <circle r={r - 17} fill="none" stroke="#646a72" opacity=".4" />
      {ring(360, r > 100 ? 36 : 45).map((deg) => (
        <g key={deg} transform={`rotate(${deg}) translate(0 ${5 - r})`}>
          <rect x="-8" y="-9" width="16" height="14" rx="4" fill="#262b31" />
          <Bolt />
        </g>
      ))}
      <text y={-r * 0.48} className="kit-name">
        {name}
      </text>
    </g>
  )
}
function Cymbal({ id, name, r, angle }: { id: Target; name: string; r: number; angle: number }) {
  return (
    <g>
      <circle cy={id === 'hat' ? 6 : 3} r={r} fill="#785524" filter="url(#shade)" />
      <circle r={r} fill="url(#gold)" stroke="#845b26" strokeWidth="2" />
      <g transform={`rotate(${angle})`}>
        {ring(360, 3).map((d) => {
          const s = Math.cos((d * Math.PI) / 60)
          return (
            <path
              key={d}
              transform={`rotate(${d})`}
              d={`M0 0 L${r - 1} 0 l-.16 ${(r - 1) * 0.054} Z`}
              fill={s < 0 ? '#582800' : '#fffbc6'}
              opacity={s < 0 ? 0.23 * s * s : 0.46 * s * s}
            />
          )
        })}
      </g>
      {ring(r - 2, 2.6).map((radius, i) => (
        <circle
          key={i}
          r={radius}
          fill="none"
          stroke={i % 3 ? '#6e491d' : '#fff8c7'}
          opacity=".28"
          strokeWidth=".75"
        />
      ))}
      <circle r={r - 3} stroke="#fff3a7" opacity=".7" strokeWidth="2" fill="none" />
      <circle r={r * 0.236} fill="url(#bell)" stroke="#a57435" strokeWidth="1.6" />
      <circle r="12" fill="#303036" stroke="#1e2025" strokeWidth="2" />
      <Bolt r={7} />
      <text y={-0.47 * r} className="kit-name cymbal">
        {name}
      </text>
    </g>
  )
}
function Pedal({ id, label, layout }: { id: Target; label: string; layout: Positions }) {
  const [x, y] = layout[id]
  return (
    <g data-pedal={id} transform={`translate(${x} ${y})`}>
      <rect x="-31" y="-76" width="62" height="146" rx="16" fill="#191d24" filter="url(#shade)" />
      <rect
        x="-36"
        y="-77"
        width="72"
        height="19"
        rx="4"
        fill="url(#steel)"
        stroke="#222730"
        strokeWidth="3"
      />
      <rect
        x="-25"
        y="-60"
        width="50"
        height="125"
        rx="16"
        fill="url(#board)"
        stroke="#a7aeb6"
        strokeWidth="2"
      />
      {ring(64, 8).map((v) => (
        <path key={v} d={`M-17 ${v - 40}h34`} stroke="#252a32" strokeWidth="4" />
      ))}
      <text y="48" fill="#f4f5fa" fontSize="14" fontWeight="800">
        {label}
      </text>
    </g>
  )
}
const Stand = memo(function Stand({ layout }: { layout: Positions }) {
  // The left pedal drives the remote beater via a shaft behind the snare.
  const [hx, hy] = layout.hatPedal
  const [lx, ly] = layout.leftKick
  const [rx, ry] = layout.kick
  const linkage = `M${layout.hat.join(' ')}L${hx} ${hy - 66}M${lx} ${ly - 66}L${rx - 85} ${ry - 66}H${rx}`
  return (
    <g textAnchor="middle">
      <Finishes />
      <g stroke="#363b43" strokeWidth="11" fill="none">
        <path d={linkage} />
      </g>
      <g stroke="#bbc0c6" strokeWidth="5" fill="none">
        <path d={linkage} />
      </g>
    </g>
  )
})
function Bass({ layout }: { layout: Positions }) {
  // Keep the bottom hoop just above the two beaters in either layout.
  const [x, y] = layout.kick
  const top = layout === portraitPositions ? 58 : 27
  const length = y - 121 - top
  return (
    <g filter="url(#shade)" transform={`translate(${x - 73} ${top})`}>
      <rect x="-122" width="244" height={length} rx="20" fill="url(#shell)"
        stroke="#191d24" strokeWidth="5" />
      {[3, length - 9].map((offset) => (
        <rect key={offset} x="-127" y={offset} width="254" height="13" rx="5"
          fill="url(#steel)" stroke="#161a20" strokeWidth="3" />
      ))}
      {[-106, -63, 63, 106].map((offset) => (
        <rect key={offset} x={offset} y="16" width="7" height="43" fill="url(#steel)" />
      ))}
      <text y="45" fontSize="15" fontWeight="800" fill="#eeeff1" letterSpacing="2">
        BASS
      </text>
    </g>
  )
}
function Beaters({ swing, layout }: { swing: ReturnType<typeof kickSwing>; layout: Positions }) {
  const [x, pivot] = layout.kick
  return (['LF', 'RF'] as const).map((foot, i) => {
    const y = -18 - 24 * swing[foot]
    return (
      <g key={foot} className={foot} transform={`translate(${i ? x : x - 85} ${pivot - 66})`}>
        <path d={`M0 0V${y}`} stroke="#242831" strokeWidth="10" />
        <path d={`M0 0V${y}`} stroke="#dfe2e8" strokeWidth="5" />
        <Bolt r={8} />
        <g data-beater={foot} transform={`translate(0 ${y})`}>
          <rect x="-14" y="-11" width="28" height="22" rx="6" fill="#fffdf2"
            stroke="#242830" strokeWidth="3" />
          <path d="M-12 4H12" stroke="currentColor" strokeWidth="5" />
        </g>
      </g>
    )
  })
}
const surfaces = {
  floor: <Drum name="FLOOR" r={116} />,
  rack1: <Drum name="TOM 1" r={84} />,
  rack2: <Drum name="TOM 2" r={90} />,
  snare: <Drum name="SNARE" r={107} />,
  ride: <Cymbal id="ride" name="RIDE" r={128} angle={18} />,
  crashR: <Cymbal id="crashR" name="CRASH R" r={110} angle={-5} />,
  crashL: <Cymbal id="crashL" name="CRASH L" r={99} angle={6} />,
  hat: <Cymbal id="hat" name="HI-HAT" r={92} angle={-12} />,
}

function Hardware({ motion, layout }: { motion: Reactions; layout: Positions }) {
  return (
    <g textAnchor="middle">
      <Stand layout={layout} />
      <g data-surface="kick" transform={motion.kick}><Bass layout={layout} /></g>
      <Pedal layout={layout} id="hatPedal" label="HAT" />
      <Pedal layout={layout} id="leftKick" label="KICK" />
      <Pedal layout={layout} id="kick" label="KICK" />
      {(Object.keys(surfaces) as (keyof typeof surfaces)[]).map((id) => (
        <g key={id} transform={`translate(${layout[id].join(' ')})`}>
          <g data-surface={id} transform={motion[id]}>{surfaces[id]}</g>
        </g>
      ))}
    </g>
  )
}
function Stick({
  rotation,
  reach,
  stickX,
  stickY,
}: {
  rotation: number
  reach: number
  stickX: number
  stickY: number
}) {
  return (
    <g
      data-stick=""
      transform={`translate(${stickX} ${stickY}) rotate(${rotation}) scale(1 ${reach / stickReach})`}
      filter="url(#badge)"
    >
      <g fill="url(#maple)" stroke="#583515" strokeWidth="1.8">
        <path d="M-3 -91 Q-5 -77 -5.6 -58 L-6 30 Q-6 36 0 36 Q6 36 6 30 L5.6 -58 Q5 -77 3 -91 Z" />
        <ellipse cy={-stickReach} rx="5" ry="7" />
      </g>
    </g>
  )
}
export function HatState({ song, time }: { song: Exercise; time: number }) {
  const open = openingAt(song, time)
  const estimate = open && !open.manual && song.recording
  // Flash a confirmed return without asserting continuous pedal pressure.
  const justClosed = song.recording && !open && (
    song.hatOpenings.some(w => w.manual && w.end <= time && time - w.end < .16) ||
    song.notes.some(n => n.instrument === 'hatPedal' && n.time <= time && time - n.time < .16)
  )
  const state = open ? 'open' : song.recording && !justClosed ? 'unknown' : 'closed'
  const description = state === 'unknown'
    ? 'The recording has no confirmed pedal position here.'
    : estimate ? 'Estimated hi-hat release' : 'Hi-hat pedal position'
  return (
    <div className="hat-state" data-hat={state} title={description}>
      <span>Hi-hat</span>
      <b>{open ? (estimate ? '↑ Open ~' : '↑ Open') : state === 'unknown' ? 'Unknown' : '↓ Closed'}</b>
    </div>
  )
}

export function Kit({
  portrait,
  song,
  time,
  p,
  lead,
  running,
  history,
}: {
  portrait: boolean
  song: Exercise
  time: number
  p: Prefs
  lead: number
  running: boolean
  history: number
}) {
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), [])
  const animate = running && !lead && !reduced.matches
  const layout = portrait ? portraitPositions : positions
  const poses = kitPoses(song, p, time, lead, history, layout)
  return (
    <svg
      className="kit"
      role="img"
      aria-label="Right-handed kit with moving drumsticks, foot markers and pedals"
      viewBox={portrait ? "0 0 740 770" : "0 0 1050 512"}
    >
      <Hardware layout={layout} motion={animate ? reactions(song, p, time, history) : {}} />
      <Beaters layout={layout} swing={animate ? kickSwing(song, p, time, history) : { LF: 0, RF: 0 }} />
      {limbs.map((limb) => {
        const { x, y, from, lift, pulse, hitX, hitY, rotation, reach, stickX, stickY } = poses[limb]
        const hand = limb.endsWith('H')
        const pose = poses[limb]
        const buzzing = 'buzzing' in pose && pose.buzzing
        const contact = running ? pulse : 0
        const radius = (hand ? 16 : 38) + (reduced.matches ? 0 : 74 * (1 - contact))
        return (
          <g
            key={limb}
            data-limb={limb}
            data-target={from}
            className={limb}
            transform={`translate(${x} ${y})`}
          >
            {contact > 0 && (
              <g data-impact={limb} transform={`translate(${hitX - x} ${hitY - y})`}
                opacity={Math.sqrt(contact)} fill="none">
                <circle r={radius} stroke="white" strokeWidth={6 + contact * 10} />
                <circle r={radius} stroke="currentColor" strokeWidth={3 + contact * 9} />
                <circle r={radius * 0.66} stroke="currentColor" strokeWidth={4}
                  fill="currentColor" fillOpacity={contact * 0.35} />
              </g>
            )}
            {buzzing && <g data-buzzing={limb} transform={`translate(${hitX - x} ${hitY - y})`}>
              <circle r={23 + (animate ? 48 * lift : 0)} fill="currentColor" fillOpacity=".2"
                stroke="currentColor" strokeWidth="5" strokeDasharray="5 4" />
            </g>}
            {hand && <Stick rotation={rotation} reach={reach} stickX={stickX} stickY={stickY} />}
            <g
              transform={`scale(${hand ? 1 : 1 + 0.12 * lift + 0.16 * contact})`}
              filter="url(#badge)"
              fill="currentColor"
              stroke="white"
              strokeWidth="4"
            >
              {hand ? <circle r="30" /> : <rect x="-28" y="-27" width="56" height="54" rx="10" />}
              <text
                textAnchor="middle"
                y="8"
                fontWeight="850"
                fontSize="24"
                fill="white"
                stroke="none"
              >
                {limb}
              </text>
            </g>
          </g>
        )
      })}
    </svg>
  )
}
