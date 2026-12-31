import { useState } from 'react'
import { Pencil, Trash2, X } from 'lucide-react'
import { Modal } from './Library.tsx'
import { TimingNotice } from './Review.tsx'
import { patchHits, type Patch } from './hitEdits.ts'
import { limbTiming, names } from './suggestions.ts'
import type { PedalPair } from './pedals.ts'
import type { Candidate, Exercise } from './model.ts'

export function SelectionBar({ hits, pair, edit, remove, clear, undo, merge }: {
  merge?: () => void
  pair?: PedalPair
  hits: Candidate[]
  edit: () => void
  remove: () => void
  clear: () => void
  undo?: () => void
}) {
  const first = hits[0]
  const single = !!pair || hits.length === 1
  return (
    <header className="selection-bar">
      <div aria-live="polite">
        <strong>{pair ? 'Hi-hat pedal' : single ? names[first.instrument] : hits.length + ' hits selected'}</strong>
        <small>{pair ? pair.time.toFixed(3) + ' – ' + pair.end.toFixed(3)
          : first.time.toFixed(3) + (single ? '' : ' – ' + hits.at(-1)!.time.toFixed(3))} s</small>
      </div>
      <span>{pair ? 'Drag LF ↓ to change the close · ⌘ for fine timing' : '⌘-click to toggle · Shift-click for a range'}</span>
      <div className="spacer" />
      {undo && <button title="Undo last change" onClick={undo}>Undo</button>}
      {merge && <button className="merge-buzz" onClick={merge}>Merge as buzz</button>}
      <button className="edit-selected" onClick={edit} title="Edit selection · E">
        <Pencil /> {pair ? 'Edit pedal' : single ? 'Edit hit' : 'Edit ' + hits.length + ' hits'}
      </button>
      <button onClick={remove} title="Delete selection · Backspace">
        <Trash2 /> {pair ? 'Remove pair' : 'Delete'}{!single && ' ' + hits.length}
      </button>
      <button title="Clear selection · Esc" onClick={clear}><X /></button>
    </header>
  )
}

export function BulkEditor({ hits, song, close, apply }: {
  hits: Candidate[]
  song: Exercise
  close: () => void
  apply: (changes: Candidate[]) => void
}) {
  const [instrument, target] = useState<Patch['instrument']>()
  const [limb, assign] = useState<Patch['limb']>()
  const [articulation, articulate] = useState<Patch['articulation']>()
  const [offset, shift] = useState('0')
  const hats = instrument === 'hat' || (!instrument && hits.some((n) => n.instrument === 'hat'))
  const { changes, error } = patchHits(hits, {
    instrument, limb, articulation: hats ? articulation : undefined, offsetMs: Number(offset),
  }, song.duration)
  const timing = changes.length ? limbTiming(song.notes, changes) : undefined
  const disabled = !changes.length || timing?.blocked || offset === ''
  return (
    <Modal title={`Edit ${hits.length} hits`} close={close}>
      <p>{hits[0].time.toFixed(3)} – {hits.at(-1)!.time.toFixed(3)} s · Only selected hits will change.</p>
      <div className="hit-fields bulk-fields">
        <label>Instrument
          <select value={instrument ?? ''} onChange={(e) => target(e.target.value as Patch['instrument'] || undefined)}>
            <option value="">Keep each</option>
            {Object.entries(names).filter(([k]) => k !== 'tom' && k !== 'cymbal')
              .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label>Limb
          <select value={limb ?? ''} onChange={(e) => assign(e.target.value as Patch['limb'] || undefined)}>
            <option value="">Keep each</option>
            <option value="swap">Swap hands</option>
            {['LH', 'RH', 'LF', 'RF'].map((l) => <option key={l}>{l}</option>)}
          </select>
        </label>
        <label>Shift (ms)
          <input type="number" value={offset} onChange={(e) => shift(e.target.value)} />
        </label>
      </div>
      {hats && (
        <div className="tabs articulation" aria-label="Hi-hat hits only">
          {([undefined, 'open', 'closed'] as const).map((a, i) =>
            <button key={i} aria-pressed={articulation === a} onClick={() => articulate(a)}>
              {['Keep hats', 'Open hats', 'Closed hats'][i]}
            </button>)}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {timing && <TimingNotice timing={timing} />}
      <p>{changes.length ? `${changes.length} of ${hits.length} hits will change. ⌘Z undoes the whole edit.`
        : 'Use a negative shift for earlier hits or a positive shift for later ones.'}</p>
      <div className="pop-actions">
        <button onClick={close}>Cancel</button>
        <button className="primary" disabled={disabled} onClick={() => apply(changes)}>
          {timing && !timing.blocked ? 'Save anyway' : 'Apply changes'}
        </button>
      </div>
    </Modal>
  )
}
