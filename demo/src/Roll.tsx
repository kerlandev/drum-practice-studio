import { useLayoutEffect, useMemo, useRef, type ReactNode, type MouseEvent, type CSSProperties, type PointerEvent } from 'react'
import { names, questions } from './suggestions.ts'
import { Check } from 'lucide-react'
import type { Exercise, Candidate } from './model.ts'
import { placeHit, sixteenths } from './noteGrid.ts'
import { movedHit, noteLane, type Draft } from './hitEdits.ts'
import { pedalPairs, type PedalPair } from './pedals.ts'
import { useNoteDrag } from './useNoteDrag.ts'
import { bounds, openingAt } from './model.ts'
import type { Prefs, Surface } from './model.ts'

type Instrument = Candidate['instrument']
const targets: Instrument[] = ['crashL', 'crashR', 'ride', 'hat', 'snare', 'tom', 'kick', 'hatPedal']
const labels = { ...names, tom: 'Toms', cymbal: 'Cymbal ?' }
const detail: Partial<Record<Surface, string>> = {
  rack1: '1',
  rack2: '2',
  floor: 'F',
}

export function Roll({
  children,
  clean,
  song,
  accept,
  focus,
  edit,
  highlighted,
  select,
  add,
  move,
  pause,
  pedal,
  show,
  time,
  p,
  seek,
  scroll,
}: {
  children: ReactNode
  clean: boolean
  song: Exercise
  accept: (n: Candidate) => void
  focus?: string
  edit: (n: Candidate) => void
  highlighted: Set<string>
  select: (n: Candidate, toggle: boolean, range: boolean) => void
  add: (time: number, instrument: Candidate['instrument']) => void
  move: (n: Candidate, draft: Draft) => void
  pause: () => void
  pedal: {
    selected?: PedalPair
    select: (pair: PedalPair) => void
    edit: (pair: PedalPair) => void
    move: (pair: PedalPair, end: number) => void
  }
  show: boolean
  time: number
  p: Prefs
  seek: (t: number) => void
  scroll: (seconds: number) => void
}) {
  // An unresolved cymbal has no side or ride assignment. Show its own row
  // only in filtered review. The ruler occupies the first row.
  const lanes: Instrument[] = show && song.review?.some((n) => n.instrument === 'cymbal')
    ? ['cymbal', ...targets] : targets
  const rowCount = lanes.length + 1
  const rowTop = (instrument: Instrument) => {
    const lane = noteLane(instrument)
    return (100 * (lanes.indexOf(lane) + 1.5)) / rowCount + '%'
  }
  // Keep space for the fast sixteenth-note labels and inline check buttons.
  const editable = song.recording && !clean
  const span = clean ? 2.4 * 60 / song.referenceBpm
    : song.recording ? Math.min(4.2, Math.max(2.05, (window.innerWidth - 150) / 380)) : 4.2
  const roll = useRef<HTMLElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  // Browsers report Shift-wheel on either axis. A local non-passive
  // listener lets this gesture move the timeline without scrolling the page.
  useLayoutEffect(() => {
    if (clean) return
    const el = roll.current!
    function wheel(ev: WheelEvent) {
      if (!ev.shiftKey || ev.metaKey || ev.ctrlKey || ev.altKey ||
          (ev.target as Element).closest('dialog')) return
      const width = grid.current!.getBoundingClientRect().width
      const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? width : 1
      const delta = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY
      if (!delta || !width) return
      ev.preventDefault()
      if (!grid.current!.hasAttribute('data-dragging')) scroll(delta * unit * span / width)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [clean, scroll, span])
  const offset = span / 7
  const [a, b] = bounds(p, song.duration)
  const ticks = useMemo(() => song.recording
    ? sixteenths(song).filter(({ time }) => time >= a && time < b)
    : [], [song, a, b])
  const place = (raw: number, free: boolean) => placeHit(ticks, raw, a, b, p.loop, free)
  const pairs = useMemo(() => new Map(pedalPairs(song).map(pair => [pair.time, pair])), [song])
  const { start, preview, handlers } = useNoteDrag(pause, place, laneAt, (item, draft) =>
    item.pair ? pedal.move(item.pair, draft.time) : move(item, draft))
  const movingPair = preview?.source.pair
  const target = preview?.draft && movedHit(song, preview.source, preview.draft)
  const destinationLane = target && noteLane(target.instrument)
  const left = time - offset,
    right = left + span
  const releases = song.hatOpenings
    .map((w) => ({ opening: w.time, time: Math.max(a, w.time), end: Math.min(b,
      movingPair?.time === w.time && preview?.draft ? preview.draft.time : w.end) }))
    .filter((w) => w.end > w.time)
  const quietClosures = song.hatOpenings
    .filter((w) => !song.notes.some((n) => n.instrument === 'hatPedal' && n.time === w.end))
    .map((w) => ({ time: w.end, opening: w.time }))
  function visible<T extends { time: number; end?: number }>(items: T[]) {
    const result: { e: T; x: string; key: string; past: boolean; lap: number }[] = []
    const start = p.loop ? Math.floor((left - a) / (b - a)) : 0
    const end = p.loop ? Math.floor((right - a) / (b - a)) : 0
    for (let lap = start; lap <= end; lap++)
      for (const e of items) {
        const t = e.time + lap * (b - a)
        if (
          e.time < a ||
          e.time >= b ||
          t + ((e.end ?? e.time) - e.time) < left - 0.15 ||
          t > right + 0.15
        )
          continue
        result.push({
          e, lap,
          past: t < time - 0.055,
          x: ((t - left) * 100) / span + '%',
          key: lap + '-' + result.length,
        })
      }
    return result
  }
  function laneAt(ev: MouseEvent<HTMLElement>): Instrument | undefined {
    const rect = ev.currentTarget.getBoundingClientRect()
    const i = Math.floor(((ev.clientY - rect.top) * rowCount) / rect.height) - 1
    return lanes[i]
  }
  function position(ev: MouseEvent<HTMLElement>) {
    const rect = ev.currentTarget.getBoundingClientRect()
    const raw = left + ((ev.clientX - rect.left) * span) / rect.width
    return { raw, instrument: laneAt(ev) }
  }
  function pedalProps(opening: number, edge: 'open' | 'close') {
    const pair = pairs.get(opening)
    if (!editable || !pair) return {}
    const closing = edge === 'close'
    const item = {
      id: 'return:' + pair.anchor.id, time: pair.end, instrument: 'hatPedal',
      limb: 'LF', origin: pair.anchor.origin, pair,
    } as const
    const editPair = (ev: MouseEvent) => {
      ev.preventDefault()
      ev.stopPropagation()
      pedal.edit(pair)
    }
    return {
      'data-pedal-edge': edge,
      'data-compact': pair.end - pair.time < .115 || undefined,
      'data-manual': pair.manual || undefined,
      'data-selected': pedal.selected?.time === opening || undefined,
      'data-moving': closing && movingPair?.time === opening || undefined,
      title: (closing ? 'Drag to close earlier or later · ⌘ for fine timing' : 'Opens with the ' + pair.anchor.limb + ' hi-hat')
        + ' · Right-click or double-click to edit the pair',
      onPointerDown: closing ? (ev: PointerEvent<HTMLElement>) => start(ev, item, span) : undefined,
      onClick: (ev: MouseEvent) => {
        ev.stopPropagation()
        pedal.select(pair)
      },
      onContextMenu: editPair,
      onDoubleClick: editPair,
    }
  }
  function hitProps(n: Candidate) {
    if (!editable) return {}
    return {
      'data-note': n.id,
      'data-moving': preview?.source.id === n.id || undefined,
      onPointerDown: (ev: PointerEvent<HTMLElement>) => start(ev, n, span),
      'data-selected': highlighted.has(n.id) || undefined,
      onClick: (ev: MouseEvent) => {
        ev.stopPropagation()
        select(n, ev.metaKey || ev.ctrlKey, ev.shiftKey)
      },
      onContextMenu: (ev: MouseEvent) => {
        ev.preventDefault()
        ev.stopPropagation()
        edit(n)
      },
      onDoubleClick: (ev: MouseEvent) => {
        ev.stopPropagation()
        if (!ev.metaKey && !ev.ctrlKey && !ev.shiftKey) edit(n)
      },
    }
  }
  return (
    <section ref={roll} className="roll" aria-label="Drum timeline"
      style={{ '--rows': rowCount } as CSSProperties}>
      {children}
      <div className="lanes">
        <div className="ruler-title">BAR</div>
        {lanes.map((l) => (
          <div key={l} data-lane={l} data-destination={destinationLane === l || undefined}>
            <i className={'lane-icon lane-' + l} />
            {labels[l]}
          </div>
        ))}
      </div>
      <div
        ref={grid}
        className="grid"
        {...handlers}
        data-dragging={preview ? true : undefined}
        title={clean ? undefined : song.recording ? 'Shift-scroll to move · Right-click empty space to add a hit · Hold ⌘ for free timing' : 'Click to seek · Shift-scroll to move'}
        onContextMenu={(ev) => {
          if (!editable) return
          ev.preventDefault()
          const { raw, instrument } = position(ev)
          add(place(raw, ev.metaKey), instrument ?? 'snare')
        }}
        onClick={(ev) => {
          const { raw, instrument } = position(ev)
          if (clean) return
          if (editable && ev.altKey && instrument) add(place(raw, ev.metaKey), instrument)
          else seek(p.loop ? a + ((((raw - a) % (b - a)) + b - a) % (b - a)) : raw)
        }}
      >
        <div className="strips">
          <div />
          {lanes.map((l) => (
            <div key={l} data-destination={destinationLane === l || undefined} />
          ))}
        </div>
        {preview?.retime && visible(ticks).map(({ x, key }) => (
          <div key={'division' + key} className="division" style={{ left: x }} />
        ))}
        {visible(song.beats).map(({ e, x, key }) => (
          <div key={key} style={{ left: x }} className={'beat ' + (e.beat === 1 ? 'strong' : '')}>
            <span>{e.beat === 1 ? 'Bar ' + e.bar + ' · 1' : e.beat}</span>
          </div>
        ))}
        {visible(releases).map(({ e, x, key }) => (
          <div
            key={'open' + key}
            className="hat-span"
            {...(editable && pairs.has(e.opening) ? {
              title: 'Right-click the line to edit the hi-hat hold',
              onContextMenu: pedalProps(e.opening, 'open').onContextMenu,
            } : {})}
            style={{ left: x, top: rowTop('hatPedal'), width: ((e.end - e.time) * 100) / span + '%' }}
          />
        ))}
        {visible(song.hatOpenings).map(({ e, x, key, past }) => (
          <div
            key={'up' + key}
            {...pedalProps(e.time, 'open')}
            style={{ left: x, top: rowTop('hatPedal') }}
            className={'chip LF pedal-cue' + (past ? ' played' : '')}
          >
            <span>LF</span>↑
          </div>
        ))}
        {visible(quietClosures).map(({ e, x, key, past }) => (
          <div
            key={'down' + key}
            {...pedalProps(e.opening, 'close')}
            style={{ left: x, top: rowTop('hatPedal') }}
            className={'chip LF pedal-cue' + (past ? ' played' : '')}
          >
            <span>LF</span>↓
          </div>
        ))}
        {show &&
          visible(song.review ?? []).map(({ e, x, lap }) => (
            <div
              key={'maybe' + lap + ':' + e.id}
              style={{ left: x, top: rowTop(e.instrument) }}
              title={names[e.instrument] + ' · Drag up or down for instrument, sideways for time · ⌘ for fine timing · Right-click or double-click to edit'}
              data-instrument={e.instrument}
              className="chip unresolved editable"
              {...hitProps(e)}
            >
              ?
            </div>
          ))}
        {visible(song.notes.filter(n => n.buzz).map(n => ({
          time: n.time, end: Math.min(b, n.time + n.buzz!.duration), limb: n.limb,
        }))).map(({ e, x, key }) => (
          <div key={'buzz' + key} className={'buzz-tail ' + e.limb}
            style={{ left: x, top: rowTop('snare'), width: ((e.end - e.time) * 100) / span + '%' }} />
        ))}
        {visible(song.notes).map(({ e, x, lap, past }) => (
          <div
            key={'hit' + lap + ':' + e.id}
            style={{ left: x, top: rowTop(e.instrument) }}
            {...hitProps(e)}
            title={
              editable
                ? (e.buzz ? 'Snare buzz · ' + Math.round(e.buzz.duration * 1000) + ' ms' : names[e.instrument]) + (e.check ? ' · ' + questions[e.check] : '') + ' · Drag up or down for instrument, sideways for time · ⌘ for fine timing · Right-click or double-click to edit'
                : undefined
            }
            data-instrument={e.instrument}
            data-buzz={e.buzz?.duration}
            data-check={e.check}
            data-confirmed={editable && e.confirmed || undefined}
            className={
              'chip ' +
              (e.id === focus ? 'focused ' : '') +
              (editable && e.check ? 'ambiguous ' : '') +
              (editable ? 'editable ' : '') +
              e.limb +
              (past ? ' played' : '')
            }
          >
            {e.limb}
            {e.buzz && <span className="buzz-label">Buzz</span>}
            {e.instrument === 'hat' && openingAt(song, e.time) && (
              <span className="open-hit">{song.recording || clean ? '○' : 'OPEN'}</span>
            )}
            {e.instrument === 'hatPedal' && ' ↓'}
            {detail[e.instrument] && <small>{detail[e.instrument]}</small>}
            {editable &&
              e.origin === 'inferred' &&
              (e.family || e.articulation === 'open') && <small className="estimate">~</small>}
            {editable && e.check && (
              <button
                className="verify"
                aria-label={'Confirm ' + names[e.instrument] + ' at ' + e.time + ' seconds'}
                title={questions[e.check] + ' Click ✓ to confirm ' + names[e.instrument]}
                onDoubleClick={(ev) => ev.stopPropagation()}
                onClick={(ev) => {
                  ev.stopPropagation()
                  accept(e)
                }}
              >
                <Check />
              </button>
            )}
          </div>
        ))}
        <div className="past" />
        <div className="head" />
        {preview && target && visible([target]).map(({ e, x, key }) => (
          <div key={'drag' + key} className="drag-guide">
            <i style={{ left: x }} />
            <div style={{ left: x, top: rowTop(e.instrument) }}
              className={'chip ' + (e.limb ?? 'unresolved')}>{movingPair ? 'LF ↓' : e.limb ?? '?'}</div>
            <strong style={{ left: 'clamp(112px, ' + x + ', 100% - 112px)' }}>
              {preview.retime && (preview.free ? 'Free · ' : '1/16 · ')}
              {movingPair ? 'Close' : e.instrument === 'tom' ? 'Choose tom' : names[e.instrument]} · {e.time.toFixed(3)} s
            </strong>
          </div>
        ))}
      </div>
    </section>
  )
}
