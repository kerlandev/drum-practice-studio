import type { PracticeFile } from './practice.ts'
import { useState } from 'react'
import { Pencil, Repeat2 } from 'lucide-react'
import { Modal } from './Library.tsx'
import type { SongSection } from './model.ts'
import { colors, colorFor, replaceRange, sectionMap } from './sections.ts'
import './sections.css'

const rangeText = (s: SongSection) =>
  s.first === s.last ? 'Bar ' + s.first : 'Bars ' + s.first + '–' + s.last

export function useSections(
  id: string, initial: SongSection[], length: number,
  remember: (before: SongSection[], undo: boolean) => void,
  previous?: SongSection[],
  file?: PracticeFile,
) {
  const key = 'pocket.sections.' + id
  const [sections, set] = useState<SongSection[]>(() => {
    if (file) return file.state.sections ?? initial
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (Array.isArray(saved) && saved.every((s, i) =>
        typeof s?.label === 'string' && Number.isInteger(s.first) && Number.isInteger(s.last)
        && s.first > (saved[i - 1]?.last ?? 0) && s.last >= s.first)) return saved
    } catch { /* Use the project map when storage is unavailable. */ }
    return initial
  })
  function write(next: SongSection[], undo = false) {
    if (file) file.change({ sections: next })
    else localStorage.setItem(key, JSON.stringify(next))
    remember(sections, undo)
    set(next)
  }
  return { sections, write, previous, spans: sectionMap(sections, length) }
}

export type SectionState = ReturnType<typeof useSections>

export function SongOverview({ state, bars, duration, time, jump }: {
  state: SectionState
  bars: number[]
  duration: number
  time: number
  jump: (time: number) => void
}) {
  const counts = new Map<string, number>()
  const repeatedNames = new Set<string>()
  for (const { label } of state.spans) {
    if (counts.has(label)) repeatedNames.add(label)
    counts.set(label, 0)
  }
  return (
    <div className="song-overview" role="group" aria-label="Song overview">
      {state.spans.map((s) => {
        const a = bars[s.first - 1]
        const b = bars[s.last] ?? duration
        const n = (counts.get(s.label) ?? 0) + 1
        counts.set(s.label, n)
        const repeated = s.label && repeatedNames.has(s.label)
        const text = (s.label || 'Unlabeled') + (repeated ? ' ' + n : '')
        const estimate = s.origin === 'inferred'
        const compact = s.label === 'Breakdown' ? 'Brk' : text[0]
        const title = `Jump to ${text} · ${rangeText(s)}${estimate ? ' · Estimated' : ''}`
        return (
          <button key={s.first} type="button" aria-label={title} title={title}
            aria-current={time >= a && (time < b || b === duration) ? 'time' : undefined}
            style={{ width: ((b - a) / duration) * 100 + '%', background: colorFor(s.label),
              color: s.label ? '#1a2031' : '#eee' }}
            onClick={() => jump(a)}>
            <span className={text.length < 6 ? 'short' : text.length > 10 ? 'long' : ''}>
              {estimate && '~'}{text}
            </span>
            <b>{estimate && '~'}{compact}{repeated && n}</b>
          </button>
        )
      })}
      <i style={{ left: (time / duration) * 100 + '%' }} />
    </div>
  )
}

export function Sections({
  state, length, current, start, count, pause, loop,
}: {
  state: SectionState
  length: number
  current: number
  start: number
  count: number
  pause: () => void
  loop: (first: number, last: number) => void
}) {
  const { sections, write, previous, spans: map } = state
  const [editing, edit] = useState<SongSection>()
  const [error, fail] = useState(false)
  const open = (s: SongSection) => {
    pause()
    fail(false)
    edit(s)
  }
  function save(next: SongSection[], undo = false) {
    try {
      write(next, undo)
      edit(undefined)
    } catch {
      fail(true)
    }
  }
  return (
    <div className="sections" role="group" aria-label="Song sections">
      <button className="sections-title" title="Edit current section"
        onClick={() => open(map.find((s) => current >= s.first && current <= s.last)!)}>
        <Pencil /> Sections
      </button>
      <div className="bands" style={{
        gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
        paddingInline: length > count ? 'var(--page-width)' : 0,
      }}>
        {map.map((s) => {
          const left = Math.max(start, s.first)
          const right = Math.min(start + count - 1, s.last)
          if (left > right) return null
          const estimate = s.origin === 'inferred'
          const text = s.label || 'Add section'
          const title = `${text} · ${rangeText(s)}${estimate ? ' · Estimated' : ''} · Click to edit`
          return (
            <button key={s.first} title={title} aria-label={title}
              onClick={() => open(s)}
              style={{
                gridColumn: `${left - start + 1} / span ${right - left + 1}`,
                background: colorFor(s.label),
                color: s.label ? '#1a2031' : '#eee',
              }}>
              <span>{estimate && '~ '}{text}</span>
              <b>{estimate && '~'}{s.label ? text[0] : '+'}</b>
              <small>{s.first}{s.first !== s.last && '–' + s.last}</small>
            </button>
          )
        })}
      </div>
      {editing && (
        <SectionEditor section={editing} length={length} close={() => edit(undefined)}
          error={error} undo={previous ? () => save(previous, true) : undefined}
          loop={(first, last) => { edit(undefined); loop(first, last) }}
          apply={(first, last, label) => save(replaceRange(sections, first, last, label))} />
      )}
    </div>
  )
}

function SectionEditor({ section, length, close, apply, error, loop, undo }: {
  section: SongSection
  length: number
  close: () => void
  apply: (a: number, b: number, label: string) => void
  loop: (a: number, b: number) => void
  error: boolean
  undo?: () => void
}) {
  const [name, rename] = useState(section.label)
  const [a, first] = useState(String(section.first))
  const [b, last] = useState(String(section.last))
  const valid = Number.isInteger(+a) && Number.isInteger(+b) && +a > 0 && +a <= +b && +b <= length
  return (
    <Modal title="Song section" close={close}>
      <form className="section-editor" onSubmit={(e) => {
        e.preventDefault()
        if (valid && name.trim()) apply(+a, +b, name)
      }}>
        <p>{rangeText(section)}{section.origin === 'inferred' && ' · ~ Estimated from local audio'}</p>
        <div className="section-fields">
          <label>Section name
            <input required maxLength={32} value={name} placeholder="Custom name"
              onChange={(e) => rename(e.target.value)} />
          </label>
          <label>First bar<input type="number" min={1} max={length} value={a}
            onChange={(e) => first(e.target.value)} /></label>
          <label>Last bar<input type="number" min={1} max={length} value={b}
            onChange={(e) => last(e.target.value)} /></label>
        </div>
        <div className="section-presets">
          {[...colors.keys()].slice(0, 9).map((s) =>
            <button key={s} type="button" aria-pressed={s === name}
              style={{ background: colorFor(s) }} onClick={() => rename(s)}>{s}</button>)}
        </div>
        <p>{valid ? 'Only the selected bars change. Other bars keep their labels.' :
          'Choose a range from bar 1 to ' + length + '.'}</p>
        {error && <p role="alert">Could not save this section locally.</p>}
        <div className="pop-actions">
          <button type="button" disabled={!valid} onClick={() => loop(+a, +b)}>
            <Repeat2 /> Loop
          </button>
          {section.label && <button type="button" disabled={!valid}
            onClick={() => apply(+a, +b, '')}>Clear</button>}
          {undo && <button type="button" onClick={undo}>Undo</button>}
          <button className="primary" disabled={!valid || !name.trim()}>Save section</button>
        </div>
      </form>
    </Modal>
  )
}
