import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Modal } from './Library.tsx'
import { TimingNotice } from './Review.tsx'
import { suggestLimb } from './hitEdits.ts'
import { round, type Candidate, type Exercise, type Limb } from './model.ts'
import { nudge, sixteenths } from './noteGrid.ts'
import { defaultClose, pedalChanges, pedalError, type PedalDraft } from './pedals.ts'
import { corrected, limbTiming, sameAttack } from './suggestions.ts'

export function PedalEditor({ song, draft, close, apply }: {
  song: Exercise
  draft: PedalDraft
  close: () => void
  apply: (changes: Candidate[]) => void
}) {
  const { pair, time } = draft
  const [id] = useState(() => crypto.randomUUID())
  const [chick, setChick] = useState(false)
  const ticks = useMemo(() => sixteenths(song), [song])
  const nearby = song.notes.filter(n => n.instrument === 'hat' && Math.abs(n.time - time) <= 1)
  const nearest = nearby.slice().sort((a, b) => Math.abs(a.time - time) - Math.abs(b.time - time))[0]
  const [linked, link] = useState(nearest && Math.abs(nearest.time - time) <= .08 ? nearest.id : '')
  const existing = pair?.anchor ?? nearby.find(n => n.id === linked)
  const [hand, assign] = useState<Limb>(() => suggestLimb(song, { instrument:'hat', time })!)
  const anchor: Candidate = existing ?? { id, instrument: 'hat', limb: hand, time, origin: 'edited' }
  const [end, setEnd] = useState(() => String(round(draft.end ?? pair?.end ?? defaultClose(song, anchor.time, ticks))))
  const [attack, setAttack] = useState(String(time))
  const value = chick ? attack : end
  const change = chick ? setAttack : setEnd
  const shift = (direction: -1 | 1, free: boolean) =>
    change(String(nudge(ticks, +value, direction, free, song.duration)))
  const changes = chick
    ? [corrected({id, instrument:'hatPedal', limb:'LF', time:+attack, origin:'edited'}, 'hatPedal')]
    : pedalChanges(song, anchor, +end, pair)
  const error = chick
    ? (!attack || +attack < 0 || +attack >= song.duration ? 'Choose a time inside the recording.' : '')
    : !existing && nearest && sameAttack(nearest.time, time)
      ? 'A hi-hat strike already exists here. Choose it under Opening strike.'
      : pedalError(song, anchor.time, +end, pair)
  const timing = !error && (chick || !existing) ? limbTiming(song.notes, changes) : undefined
  const save = chick ? 'Add chick' : pair ? 'Save pedal' : existing ? 'Add pair' : 'Add hit and pair'
  return (
    <Modal title={pair ? 'Edit hi-hat pedal' : 'Add hi-hat pedal cue'} close={close}>
      {!pair && (
        <div className="tabs articulation">
          <button aria-pressed={!chick} onClick={() => setChick(false)}>Open + close</button>
          <button aria-pressed={chick} onClick={() => setChick(true)}>Pedal chick</button>
        </div>
      )}
      {!chick && !pair && (
        <div className="hit-fields pedal-source">
          <label>Opening strike
            <select value={linked} onChange={ev => {
              const id = ev.target.value
              link(id)
              setEnd(String(defaultClose(song, nearby.find(n => n.id === id)?.time ?? time, ticks)))
            }}>
              {nearby.map(n => <option key={n.id} value={n.id}>Use {n.limb} hi-hat at {n.time.toFixed(3)} s</option>)}
              <option value="">Add hi-hat at {time.toFixed(3)} s</option>
            </select>
          </label>
          {!existing && <label>Hand
            <select value={hand} onChange={ev => assign(ev.target.value as Limb)}>
              <option>LH</option><option>RH</option>
            </select>
          </label>}
        </div>
      )}
      <div className="hit-fields pedal-fields">
        {!chick && <div><b>LF ↑ Open</b><span>{anchor.time.toFixed(3)} s · {anchor.limb} hi-hat</span></div>}
        <label>{chick ? 'LF ↓ Chick (s)' : 'LF ↓ Close (s)'}
          <input type="number" aria-label={chick ? 'Chick time' : 'Close time'}
            step=".001" value={value} onChange={ev => change(ev.target.value)} />
        </label>
      </div>
      <div className="nudge">
        <button disabled={!value} onClick={ev => shift(-1, ev.metaKey)}><ArrowLeft /> Earlier</button>
        <span>1/16 note · ⌘ for 1 ms</span>
        <button disabled={!value} onClick={ev => shift(1, ev.metaKey)}>Later <ArrowRight /></button>
      </div>
      {error ? <p role="alert">{error}</p> : chick ? (
        <p>Mark a separate left-foot strike. This closes an open hi-hat.</p>
      ) : (
        <p>Open for <b>{Math.round((+end - anchor.time) * 1000)} ms</b>. The opening follows the hand strike. Drag LF ↓ to adjust the close.</p>
      )}
      {timing && <TimingNotice timing={timing} />}
      <div className="pop-actions">
        {pair && <button onClick={() => apply(pedalChanges(song, anchor, undefined, pair))}>Remove pair</button>}
        <button onClick={close}>Cancel</button>
        <button className="primary" disabled={!!error || timing?.blocked} onClick={() => apply(changes)}>
          {timing && !timing.blocked ? 'Save anyway' : save}
        </button>
      </div>
    </Modal>
  )
}
