import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { nudge, sixteenths } from './noteGrid.ts'
import type { Candidate, Exercise, Limb } from './model.ts'
import type { Edits } from './projects.ts'
import { splitBuzz } from './buzz.ts'
import { Modal } from './Library.tsx'

import { names, similar, questions, limbTiming, corrected } from './suggestions.ts'
import { choices, suggestLimb, type Draft } from './hitEdits.ts'
type Instrument = Candidate['instrument']
export function Review({
  song,
  selected,
  draft,
  time,
  close,
  show,
  reveal,
  commit,
  readEdits,
  seek,
}: {
  song: Exercise
  selected?: Candidate
  draft?: Draft
  time: number
  close: () => void
  show: boolean
  reveal: (v: boolean) => void
  commit: (s: Edits) => void
  readEdits: () => Edits
  seek: (v: number) => void
}) {
  const [tab, choose] = useState<'hits' | 'beats'>('hits')
  const [pending, filter] = useState(false)
  const notes: Candidate[] = [...(pending ? [] : song.notes), ...(song.review ?? [])].sort(
    (a, b) => a.time - b.time,
  )
  const nearest = (list: { time: number }[]) =>
    list.reduce(
      (best, v, i) => (Math.abs(v.time - time) < Math.abs(list[best].time - time) ? i : best),
      0,
    )
  const [current, set] = useState<Candidate | undefined>(selected ?? (draft ? undefined : notes[nearest(notes)]))
  const adding = !!draft && !selected
  const [newId] = useState(() => crypto.randomUUID())
  const [instrument, assign] = useState<Instrument>(draft?.instrument ?? current?.instrument ?? 'snare')
  const [limb, hand] = useState<Limb | null>(() =>
    adding ? suggestLimb(song, draft) : draft?.limb ?? current?.limb ?? null)
  const [onset, at] = useState(String(draft?.time ?? current?.time ?? time.toFixed(3)))
  const ticks = useMemo(() => sixteenths(song), [song])
  const [art, articulate] = useState(instrument === current?.instrument ? current.articulation : undefined)
  const [buzz, setBuzz] = useState(!!current?.buzz)
  const [ms, setMs] = useState(String(Math.round((current?.buzz?.duration ?? .16) * 1000)))
  const isBuzz = instrument === 'snare' && buzz
  const [batch, all] = useState(false)
  const peers = similar(song, current)
  const canGroup =
    !isBuzz && peers.length > 0 &&
    limb === current?.limb &&
    Number(onset) === current?.time &&
    choices(instrument).length === 2
  const id = current?.id ?? newId
  const validTime = onset !== '' && +onset >= 0 && +onset < song.duration
  const revised = corrected(
    { id, time: +onset, limb, origin: 'edited', instrument,
      buzz: isBuzz ? { duration: +ms / 1000, second: current?.buzz?.second } : undefined,
      openDuration: current?.openDuration, pedalDuration: current?.pedalDuration },
    instrument,
    art,
  )
  const changes = batch && canGroup
    ? [revised, ...peers.map((n) => corrected(n, instrument, art))]
    : [revised]
  const timing = tab === 'hits' && validTime ? limbTiming(song.notes, changes) : undefined
  const buzzError = tab === 'hits' && isBuzz && (!limb || +ms < 30 || +ms > 1000 ||
    +onset + +ms / 1000 > song.duration)
  const blocked = buzzError || timing?.blocked || (tab === 'hits' && !current && !limb)
  const saveLabel = tab === 'beats' ? 'Save grid'
    : changes.length > 1 ? `Save ${changes.length} hits` : 'Save hit'
  const [beat, index] = useState(nearest(song.beats))
  const [beatTime, move] = useState(String(song.beats[beat].time))
  const [down, first] = useState(false)
  const [error, warn] = useState('')
  const i = notes.findIndex((n) => n.id === current?.id)
  function shift(direction: -1 | 1, fine: boolean) {
    at(String(nudge(ticks, +onset, direction, fine, song.duration)))
    warn('')
  }
  function focus(n?: Candidate) {
    all(false)
    setBuzz(!!n?.buzz)
    setMs(String(Math.round((n?.buzz?.duration ?? .16) * 1000)))
    articulate(n?.articulation)
    set(n)
    assign(n?.instrument ?? 'snare')
    hand(n ? n.limb : suggestLimb(song, { time, instrument: 'snare' }))
    at(String(n?.time ?? time.toFixed(3)))
    warn('')
  }
  function changeBeat(n: number) {
    index(n)
    move(String(song.beats[n].time))
    first(false)
    warn('')
  }
  async function apply(action: 'save' | 'remove' | 'reset' | 'split') {
    try {
      const data = readEdits()
      if (tab === 'beats') {
        if (action === 'reset') delete data.beats
        else {
          const t = +beatTime
          if (
            !beatTime ||
            !(
              t >= 0 &&
              t < song.duration &&
              t > (song.beats[beat - 1]?.time ?? -1) &&
              t < (song.beats[beat + 1]?.time ?? song.duration)
            )
          )
            return warn('Keep this beat between its neighbors.')
          const phase = down ? (4 - (beat % 4)) % 4 : song.beats[0].beat - 1
          data.beats = song.beats.map((b, j) => ({
            time: j === beat ? t : b.time,
            bar: 1 + Math.floor((phase + j) / 4),
            beat: 1 + ((phase + j) % 4),
          }))
        }
      } else {
        if (action === 'remove') data.notes[id] = null
        else if (action === 'split' && current) splitBuzz(data, current)
        else if (action === 'reset') {
          if (current?.buzz?.second) splitBuzz(data, current)
          delete data.notes[id]
        }
        else {
          if (!validTime) return warn('Choose a time inside the recording.')
          if (blocked) return
          for (const change of changes) data.notes[change.id] = change
        }
      }
      commit(data)
    } catch {
      warn('Could not save this edit locally.')
    }
  }
  return (
    <Modal title={tab === 'hits' && !current ? 'Add hit' : 'Review transcription'} close={close}>
      {!adding && (
        <>
          <p>
            {song.notes.length} playable · {song.notes.filter((n) => n.check).length} amber checks ·{' '}
            {song.review?.length} filtered. ~ marks suggested kit targets and hat cues. Unedited pedal timing is estimated.
          </p>
          <div className="tabs">
            <button aria-pressed={tab === 'hits'} onClick={() => { warn(''); choose('hits') }}>
              Hits
            </button>
            <button aria-pressed={tab === 'beats'} onClick={() => { warn(''); choose('beats') }}>
              Beat grid · estimated 4/4
            </button>
          </div>
        </>
      )}
      {tab === 'hits' ? (
        <>
          {!adding && <div className="review-options">
            <label>
              <input type="checkbox" checked={show} onChange={(e) => reveal(e.target.checked)} />{' '}
              Show filtered hits
            </label>
            <label>
              <input
                type="checkbox"
                checked={pending}
                onChange={(e) => {
                  const v = e.target.checked
                  filter(v)
                  const list = v ? (song.review ?? []) : [...song.notes, ...(song.review ?? [])]
                  focus(list[nearest(list)])
                }}
              />{' '}
              Filtered only
            </label>
            {current && <button onClick={() => focus()}>+ Add hit</button>}
          </div>}
          {current && <div className="navigate">
            <button disabled={i <= 0} onClick={() => focus(notes[i - 1])}>
              ← Previous
            </button>
            <button title="Seek to this hit" onClick={() => {
              seek(current.time)
              close()
            }}>
              {current.time.toFixed(3)} s ↗
            </button>
            <button disabled={i >= notes.length - 1} onClick={() => focus(notes[i + 1])}>
              Next →
            </button>
          </div>}
          {current?.check && (
            <p className="question">
              {questions[current.check]} · Confirm or change the suggestion below.
            </p>
          )}
          <div className="hit-fields" onChange={() => warn('')}>
            <label>
              Time (s)
              <input
                aria-label="Hit time"
                type="number"
                value={onset}
                step=".001"
                onChange={(e) => at(e.target.value)}
              />
            </label>
            <label>
              Instrument
              <select
                aria-label="Instrument"
                value={instrument}
                onChange={(e) => {
                  const v = e.target.value as Instrument
                  assign(v)
                  articulate(v === current?.instrument ? current.articulation : undefined)
                  all(false)
                  if (!current) hand(suggestLimb(song, { time: +onset, instrument: v }))
                  else if (!limb || !choices(v).includes(limb))
                    hand(choices(v).length === 1 ? choices(v)[0] : null)
                }}
              >
                {Object.entries(names).map(([key, v]) => (
                  <option key={key} value={key}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Limb
              <select
                aria-label="Limb"
                value={limb ?? ''}
                onChange={(e) => hand((e.target.value as Limb) || null)}
              >
                <option value="">Unassigned</option>
                {choices(instrument).map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="nudge">
            <button disabled={!validTime} onClick={(ev) => shift(-1, ev.metaKey)}>
              <ArrowLeft /> Earlier
            </button>
            <span>1/16 note · ⌘ for 1 ms</span>
            <button disabled={!validTime} onClick={(ev) => shift(1, ev.metaKey)}>
              Later <ArrowRight />
            </button>
          </div>
          {instrument === 'snare' && (
            <div className="buzz-options">
              <div className="tabs" aria-label="Snare stroke">
                <button aria-pressed={!buzz} onClick={() => setBuzz(false)}>Single hit</button>
                <button aria-pressed={buzz} onClick={() => setBuzz(true)}>Buzz roll</button>
              </div>
              {buzz && <label>Length (ms)
                <input type="number" min={30} max={1000} value={ms} onChange={e => setMs(e.target.value)} />
              </label>}
              {current?.buzz?.second && <button onClick={() => void apply('split')}>Split hits</button>}
            </div>
          )}
          {buzzError && <p role="alert">Choose a hand and 30–1000 ms ending before its next strike or the song end.</p>}
          {instrument === 'hat' && (
            <div className="tabs articulation" aria-label="Hat sound">
              {([undefined, 'open', 'closed'] as const).map((a, i) => (
                <button key={i} aria-pressed={art === a} onClick={() => articulate(a)}>
                  {['Uncertain', 'Open hat', 'Closed hat'][i]}
                </button>
              ))}
            </div>
          )}
          {canGroup ? (
            <label className="group-check">
              <input type="checkbox" checked={batch} onChange={(ev) => all(ev.target.checked)} />{' '}
              Apply this target and articulation to {peers.length} similar hits too
              <small>
                Same suggested sound and timbre group. Keeps each time and limb. Skips earlier
                edits.
              </small>
            </label>
          ) : !current ? (
            <p>{limb ? 'Adds a practice cue at this time. The recorded audio stays unchanged.'
              : 'Choose a specific instrument and limb to add this hit.'}</p>
          ) : !limb ? (
            <p>Unassigned hits stay off the kit. Choose a target and limb to include one.</p>
          ) : null}
          {timing && <TimingNotice timing={timing} />}
        </>
      ) : (
        <>
          <div className="navigate">
            <button disabled={!beat} onClick={() => changeBeat(beat - 1)}>
              ← Previous
            </button>
            Bar {song.beats[beat].bar} · Beat {song.beats[beat].beat}
            <button disabled={beat === song.beats.length - 1} onClick={() => changeBeat(beat + 1)}>
              Next →
            </button>
          </div>
          <div className="hit-fields">
            <label>
              Time (s)
              <input
                aria-label="Beat time"
                type="number"
                step=".001"
                value={beatTime}
                onChange={(e) => move(e.target.value)}
              />
            </label>
            <label style={{ gridColumn: 'span 2', display: 'block' }}>
              <input type="checkbox" checked={down} onChange={(e) => first(e.target.checked)} />{' '}
              Make this beat a downbeat
            </label>
          </div>
          <p>
            Grid edits change the click and bar labels. Hit times and saved loop times stay fixed.
          </p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="pop-actions">
        {!current && <button onClick={close}>Cancel</button>}
        {tab === 'hits' && current && <button onClick={() => void apply('remove')}>Remove</button>}
        {(tab === 'beats' || current?.origin === 'edited') && (
          <button onClick={() => void apply('reset')}>
            {tab === 'beats' ? 'Reset grid' : 'Undo edit'}
          </button>
        )}
        <button className="primary" disabled={blocked} onClick={() => void apply('save')}>
          {timing && !blocked ? (changes.length > 1 ? saveLabel + ' anyway' : 'Save anyway') : saveLabel}
        </button>
      </div>
    </Modal>
  )
}

export function TimingNotice({ timing }: { timing: NonNullable<ReturnType<typeof limbTiming>> }) {
  const { proposed, neighbor, ms, blocked } = timing
  if (timing.buzzConflict) {
    return (
      <div className="limb-timing" role="alert">
        {proposed.limb} is still playing a buzz roll at {Math.max(proposed.time, neighbor.time).toFixed(3)} s.
        Shorten the roll, change hands or move the hit.
      </div>
    )
  }
  if (timing.pedalConflict) {
    const opening = proposed.instrument === 'hat' ? proposed : neighbor
    return (
      <div className="limb-timing" role="alert">
        LF opens the hi-hat at {opening.time.toFixed(3)} s. Leave at least 30 ms before or after it for the other foot motion.
      </div>
    )
  }
  const [first, second] = proposed.time < neighbor.time ? [proposed, neighbor] : [neighbor, proposed]
  const describe = (n: Candidate) => names[n.instrument] + ' at ' + n.time.toFixed(3) + ' s'
  return (
    <div className="limb-timing" role={blocked ? 'alert' : 'status'}>
      <strong>
        {blocked ? 'Overlapping' : 'Fast'} {proposed.limb} hits · {ms ? ms + ' ms apart' : 'same time'}
      </strong>
      <div>{describe(first)} → {describe(second)}</div>
      {blocked
        ? 'One limb needs at least 30 ms between hits in Pocket. Change the limb or time.'
        : 'You can keep both hits if this feels playable.'}
    </div>
  )
}
