import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties } from 'react'
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Keyboard,
  RotateCcw,
  Repeat2,
  ChevronUp,
  Plus,
  Minus,
  X,
  Check,
  AudioLines,
  Search,
  Library,
  SlidersHorizontal,
} from 'lucide-react'
import './style.css'
import { song as original } from './exercise.ts'
import { clamp, round } from './model.ts'
import type { Prefs, Exercise, Candidate, SongSection } from './model.ts'
import { Transport } from './audio/transport.ts'
import type { Action } from './audio/clock.ts'
import { FindSong } from './FindSong.tsx'
import { HatState, Kit } from './Kit.tsx'
import { SongOverview, useSections } from './Sections.tsx'
import { BarStrip } from './BarStrip.tsx'
import { Roll } from './Roll.tsx'
import { load, save } from './preferences.ts'

import { Modal, Songs, Mixer } from './Library.tsx'
import { SelectionBar, BulkEditor } from './HitSelection.tsx'
import { emptySelection, movedHit, noteLane, selectHit, type Draft } from './hitEdits.ts'
import { buzzPair, joinBuzz, splitBuzz } from './buzz.ts'
import { PedalEditor } from './PedalEditor.tsx'
import { pedalChanges, pedalError, type PedalPair, type PedalDraft } from './pedals.ts'
import { Review } from './Review.tsx'
import { corrected, limbTiming, names, precedingStroke, questions } from './suggestions.ts'
import { materialize, type Edits, openProject, type Session } from './projects.ts'

import './portrait.css'
import { barNumber, measureStarts, jumpBars } from './bars.ts'

const timeText = (time: number) => {
  const n = Math.round(time * 10)
  return Math.floor(n / 600) + ':' + ((n % 600) / 10).toFixed(1).padStart(4, '0')
}
const fill = (n: number) => ({ '--fill': n * 100 + '%' }) as CSSProperties
const shortcuts = [
  ['Space', 'Play / pause'],
  ['Enter', 'Restart'],
  ['←  →', 'Play · 1 bar / paused · 1 beat'],
  ['Shift  ← / →', 'Jump 4 bars'],
  ['Shift scroll', 'Scroll timeline'],
  ['−  +', 'Tempo ±1 BPM'],
  ['Shift  − / +', 'Tempo ±5 BPM'],
  ['L', 'Toggle loop'],
  ['M', 'Metronome'],
  ['C', 'Count-in'],
  ['F', 'Full screen'],
  ['⌘Z', 'Undo edit'],
]
const editingShortcuts = [
  ['A', 'Add at playhead'],
  ['Right-click', 'Edit or add a hit'],
  ['Drag ↕', 'Change instrument'],
  ['Drag ↔', 'Move to a sixteenth'],
  ['⌘ drag', 'Move freely'],
  ['⌘ click', 'Toggle selection'],
  ['Shift click', 'Select range'],
  ['Double-click', 'Edit hit'],
  ['E', 'Edit selection'],
  ['⌫', 'Delete selected'],
  ['Esc', 'Clear selection'],
]
function Metronome() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 21 9 3h5l5 18ZM7 16h10M11 16l9-12m-4 2 4 3" />
    </svg>
  )
}

function Region({
  song,
  p,
  apply,
  close,
}: {
  song: Exercise
  p: Prefs
  apply: (p: Partial<Prefs>) => void
  close: () => void
}) {
  const bars = measureStarts(song)
  const barAt = (t: number) => barNumber(bars, t)
  const [unit, setUnit] = useState(p.unit)
  const [a, setA] = useState(String(unit === 'bars' ? barAt(p.a) : p.a))
  const [b, setB] = useState(String(unit === 'bars' ? barAt(p.b - 0.00001) : p.b))
  const measures = unit === 'bars'
  const lo = measures ? bars[+a - 1] : round(+a),
    hi = measures ? (bars[+b] ?? song.duration) : +b === song.duration ? song.duration : round(+b)
  const valid =
    a !== '' &&
    b !== '' &&
    lo >= 0 &&
    hi <= song.duration &&
    round(hi - lo) >= 0.3 &&
    (!measures || (Number.isInteger(+a) && Number.isInteger(+b) && +b <= bars.length && +b >= +a))
  function toggle() {
    setA(String(measures ? (valid ? lo : p.a) : barAt(valid ? lo : p.a)))
    setB(String(measures ? (valid ? hi : p.b) : barAt((valid ? hi : p.b) - 0.00001)))
    setUnit(measures ? 'seconds' : 'bars')
  }
  return (
    <form
      className="popover region"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) {
          apply({ a: lo, b: hi, unit, loop: true })
          close()
        }
      }}
    >
      <div className="pop-title">
        Loop region
        <button type="button" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <div className="tabs">
        {(['bars', 'seconds'] as const).map((u) => (
          <button
            key={u}
            type="button"
            aria-pressed={u === unit}
            onClick={() => {
              if (unit !== u) toggle()
            }}
          >
            {u === 'bars' ? 'Measures' : 'Seconds'}
          </button>
        ))}
      </div>
      <div className="fields">
        {[a, b].map((v, i) => (
          <label key={i}>
            {i ? 'B · End' : 'A · Start'}
            <input
              type="number"
              value={v}
              min={measures ? 1 : 0}
              max={measures ? bars.length : song.duration}
              step={measures ? 1 : 'any'}
              onChange={(ev) => (i ? setB : setA)(ev.target.value)}
            />
          </label>
        ))}
      </div>
      <div className={'hint ' + (!valid ? 'warn' : '')}>
        {measures
          ? 'Includes both measures. Choose 1 through ' + bars.length + '.'
          : 'Choose at least 0.3 s within 0–' + song.duration.toFixed(3) + ' s.'}
      </div>
      <div className="pop-actions">
        <button
          type="button"
          onClick={() => {
            setA(measures ? '1' : '0')
            setB(String(measures ? bars.length : song.duration))
          }}
        >
          {song.recording ? 'Full recording' : 'Full exercise'}
        </button>
        <button disabled={!valid} className="primary">
          <Check size={18} />
          Apply loop
        </button>
      </div>
    </form>
  )
}

type UndoEntry = { edits: Edits } | { sections: SongSection[] }

function SessionView({ session, select }: { session: Session; select: (s: Session) => void }) {
  const [song, setSong] = useState(session.song)
  const { file } = session
  const fileStatus = useSyncExternalStore(file?.subscribe ?? (() => () => {}), file?.snapshot ?? (() => ''))
  useEffect(() => {
    if (file && file.id !== location.hash.slice(1))
      historyReplace(file.id)
  }, [file, fileStatus])
  const readEdits = () => structuredClone(file!.state.edits)
  function savePrefs(next: Prefs) {
    if (!file) return save(next, song)
    try { file.change({ prefs: next }) } catch { failSave(true) }
  }
  const bars = measureStarts(song)
  const barAt = (t: number) => barNumber(bars, t)
  const percent = (time: number) => (time / song.duration) * 100 + '%'
  const [history, setHistory] = useState<UndoEntry[]>([])
  const previous = history.at(-1)
  function remember(entry: UndoEntry, undo: boolean) {
    setHistory((stack) => undo ? stack.slice(0, -1) : [...stack.slice(-99), entry])
  }
  const sections = useSections(
    song.id, song.sections ?? [], bars.length,
    (sections, undo) => remember({ sections }, undo),
    previous && 'sections' in previous ? previous.sections : undefined,
    file,
  )
  const [navigation, navigate] = useState(0)
  const [p, setPrefs] = useState(() => load(song, file?.state.prefs))
  const [player] = useState(() => new Transport(song, p, session.pcm))
  const [selected, pick] = useState<Candidate>()
  const [draft, setDraft] = useState<Draft>()
  const [showReview, reveal] = useState(false)
  const [selection, highlight] = useState(emptySelection)
  const ordered = useMemo(() => showReview
    ? [...song.notes, ...(song.review ?? [])].sort((a, b) => a.time - b.time)
    : song.notes, [showReview, song])
  const picked = useMemo(() => ordered.filter((n) => selection.ids.has(n.id)), [ordered, selection])
  const pairToMerge = buzzPair(song, picked)
  const [pedalSelection, selectPedal] = useState<PedalPair>()
  const [pedalDraft, setPedalDraft] = useState<PedalDraft>()
  const hasSelection = !!pedalSelection || picked.length > 0
  const clear = () => {
    highlight(emptySelection)
    selectPedal(undefined)
  }
  const close = () => setPanel(null)
  function review(note?: Candidate, draft?: Draft) {
    setDraft(draft)
    if (running) send('pause', focus ? { ...p, loop: false } : p)
    pick(note)
    setPanel('review')
  }
  useEffect(() => () => player.dispose(), [player])
  const [view, setView] = useState(() => player.sample())
  const [panel, setPanel] = useState<'loop' | 'keys' | 'find' | 'songs' | 'mix' | 'review' | 'bulk' | 'tom' | 'pedal' | null>(
    null,
  )
  const [error, setError] = useState(false)
  const [portrait, setPortrait] = useState(false)
  const [fullscreen, setFull] = useState(false)
  const savedVolume = useRef(0.72)
  const { time, running, lead } = view
  function send(action: Action, settings = p, time?: number, returnTo?: number) {
    if (action === 'play' || action === 'seek' || action === 'preview') clear()
    player.send({ action, p: settings, time, returnTo }).catch((err) => {
      console.error(err)
      setError(true)
    })
  }
  const [focus, focusOn] = useState<string>()
  const [saveError, failSave] = useState(false)
  const returned = useRef(0)
  const arrow = useRef<{ target: number; stamp: number } | null>(null)
  const queue = song.notes.filter((n) => n.check)
  const active = queue.find((n) => n.id === focus)
  function jump(n?: Candidate) {
    clear()
    if (!n) {
      focusOn(undefined)
      send('pause', p)
      send('seek', p, returned.current)
      return
    }
    if (!focus) {
      returned.current = time
      close()
    }
    focusOn(n.id)
    const settings = { ...p, loop: false, countIn: false }
    send('pause', settings)
    send('seek', settings, n.time)
  }
  function advance(list = queue) {
    const i = list.findIndex((n) => n.id === focus)
    jump(
      i >= 0
        ? list[(i + 1) % list.length]
        : (list.find((n) => n.time > (active?.time ?? time)) ?? list[0]),
    )
  }
  function commit(data: Edits, undo = false) {
    try {
      const old = readEdits()
      const next = materialize(session.source!, data)
      file!.change({ edits: data })
      remember({ edits: old }, undo)
      clear()
      setSong(next)
      if (data.beats || old.beats) player.setBeats(next.beats)
      close()
      failSave(false)
      if (focus && !next.notes.some((n) => n.id === focus && n.check))
        advance(next.notes.filter((n) => n.check))
    } catch {
      failSave(true)
    }
  }
  function undoLast() {
    if (!previous) return
    if ('edits' in previous) commit(previous.edits, true)
    else {
      try {
        sections.write(previous.sections, true)
        failSave(false)
      } catch { failSave(true) }
    }
  }
  function selectNote(n: Candidate, toggle: boolean, range: boolean) {
    if (running) send('pause', view.p)
    selectPedal(undefined)
    highlight((old) => selectHit(old, n.id, ordered, toggle, range))
  }
  function openPedal(draft: PedalDraft) {
    if (running) send('pause', view.p)
    setPedalDraft(draft)
    setPanel('pedal')
  }
  function movePedal(pair: PedalPair, end: number) {
    if (pedalError(song, pair.time, end, pair)) openPedal({ time: pair.time, pair, end })
    else applySelection(pedalChanges(song, pair.anchor, end, pair))
  }
  function addHit(t = player.sample().time, instrument: Candidate['instrument'] = 'snare') {
    const time = clamp(round(t), 0, song.duration - 0.000001)
    if (instrument === 'hatPedal') openPedal({ time })
    else review(undefined, { time, instrument })
  }
  function moveHit(n: Candidate, destination: Draft) {
    if (destination.instrument === 'tom' && noteLane(n.instrument) !== 'tom') {
      pick(n)
      setDraft(destination)
      setPanel('tom')
      return
    }
    const change = movedHit(song, n, destination)
    // A warning opens the usual editor at the proposed position. Cancel leaves
    // the original note and undo history intact.
    if (limbTiming(song.notes, [change]) || (change.buzz && change.time + change.buzz.duration > song.duration))
      review(n, change)
    else applySelection([change])
  }
  function editSelected() {
    if (pedalSelection) openPedal({ time: pedalSelection.time, pair: pedalSelection })
    else if (picked.length === 1) review(picked[0])
    else if (picked.length > 1) {
      if (running) send('pause', view.p)
      setPanel('bulk')
    }
  }
  function applySelection(changes?: Candidate[]) {
    try {
      const data = readEdits()
      if (!changes && pedalSelection)
        changes = pedalChanges(song, pedalSelection.anchor, undefined, pedalSelection)
      if (changes) {
        for (const n of changes) data.notes[n.id] = n
      } else {
        for (const n of picked) data.notes[n.id] = null
      }
      commit(data)
    } catch { failSave(true) }
  }
  function editBuzz(split?: Candidate) {
    const data = readEdits()
    if (split) splitBuzz(data, split)
    else if (pairToMerge) joinBuzz(data, pairToMerge)
    commit(data)
  }
  function confirmHit(n: Candidate, remove = false) {
    try {
      const data = readEdits()
      data.notes[n.id] = remove ? null : corrected(n, n.instrument, n.articulation)
      commit(data)
    } catch {
      failSave(true)
    }
  }
  function playBars(a: number, b: number) {
    const region = { ...p, a, b, unit: 'bars' as const, loop: true }
    if (active) {
      // Preserve the practice mix, playback position and stored A/B region.
      send('play', { ...region, click: false, countIn: false, backing: 0, drums: 1 }, a)
    } else {
      setPrefs(region)
      savePrefs(region)
      send('play', region, a)
    }
  }
  function replay(half = false) {
    if (active)
      send(
        'preview',
        { ...p, bpm: half ? p.bpm / 2 : p.bpm, loop: false, click: false, countIn: false, backing: 0, drums: 1 },
        active.time,
        precedingStroke(song.notes, active.time),
      )
  }
  function update(delta: Partial<Prefs>) {
    const next = { ...p, ...delta }
    setPrefs(next)
    savePrefs(next)
    send('configure', next)
  }
  const play = () => send(running ? 'pause' : 'play')
  const seek = (t: number) => {
    if (focus) {
      send('pause', { ...p, loop: false })
      send('seek', { ...p, loop: false }, clamp(t, 0, song.duration))
      return
    }
    const next = { ...p, loop: p.loop && t >= p.a && t < p.b }
    if (next.loop !== p.loop) {
      setPrefs(next)
      savePrefs(next)
    }
    send('seek', next, clamp(t, 0, song.duration))
  }
  const restart = () => send('seek', p, p.loop ? p.a : 0)
  const speed = (delta: number) =>
    update({ bpm: clamp(p.bpm + delta, 40, Math.max(180, song.referenceBpm)) })
  const full = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen()
  }
  useEffect(() => {
    let id = 0
    const draw = () => {
      const s = player.sample()
      setView((old) =>
        old.time === s.time && old.running === s.running && old.lead === s.lead && old.p === s.p
          ? old
          : s,
      )
      id = requestAnimationFrame(draw)
    }
    draw()
    const changed = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', changed)
    return () => {
      cancelAnimationFrame(id)
      document.removeEventListener('fullscreenchange', changed)
    }
  }, [])
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (
        !['find', 'songs', 'review', 'bulk', 'tom', 'pedal'].includes(panel || '') &&
        !(e.target as Element).closest('.popover,.opens')
      )
        setPanel(null)
    }
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.defaultPrevented || el.closest('dialog, textarea, select, [contenteditable=true], input:not([type=range])')) return
      if (['find', 'songs', 'review', 'bulk', 'tom', 'pedal'].includes(panel || '')) return
      if (e.metaKey || e.ctrlKey) {
        if (e.code === 'KeyZ' && !e.shiftKey && !e.altKey && previous) {
          e.preventDefault()
          undoLast()
        }
        return
      }
      if (e.altKey) return
      if (!portrait && song.recording && !panel) {
        const deleting = e.key === 'Backspace' || e.key === 'Delete'
        if (deleting && (hasSelection || active)) {
          e.preventDefault()
          if (!e.repeat) {
            if (hasSelection) applySelection()
            else if (active) confirmHit(active, true)
          }
          return
        }
        if (e.code === 'KeyA' || (hasSelection && ['KeyE', 'Enter', 'Escape'].includes(e.code))) {
          e.preventDefault()
          if (!e.repeat) {
            if (e.code === 'KeyA') addHit()
            else if (e.code === 'Escape') clear()
            else editSelected()
          }
          return
        }
      }
      if (e.code === 'Space' && (e.target as Element).closest('.bar-strip button, .sections button')) return
      if (active) {
        if (e.repeat) return
        if (e.code === 'Escape') jump()
        else if (e.code === 'Space') replay(e.shiftKey)
        else if (e.code === 'KeyY') confirmHit(active)
        else if (e.code === 'KeyN') confirmHit(active, true)
        else if (e.code === 'ArrowRight') advance()
        else if (e.code === 'KeyE') review(active)
        else return
        e.preventDefault()
        return
      }
      if (e.key === 'Escape') setPanel(null)
      if ((e.target as HTMLInputElement).type === 'number' || panel === 'loop') return
      switch (e.code) {
        case 'Space':
          if (!e.repeat) play()
          break
        case 'Enter':
          if ((e.target as HTMLElement).tagName === 'BUTTON') return
          restart()
          break
        case 'ArrowLeft':
        case 'ArrowRight': {
          const input = e.target as HTMLInputElement
          if (input.type === 'range' && input.getAttribute('aria-label') !== 'Seek') return
          const sign = e.code === 'ArrowLeft' ? -1 : 1
          const now = player.sample()
          // Successive taps can arrive before the worklet has acknowledged the previous seek.
          const pos = arrow.current && e.timeStamp - arrow.current.stamp < 160
            ? arrow.current.target : now.time
          const t = now.running || e.shiftKey
            ? jumpBars(bars, song.duration, pos, sign * (e.shiftKey ? 4 : 1))
            : sign > 0
              ? (song.beats.find((b) => b.time > pos + 0.015)?.time ?? song.duration)
              : (song.beats.filter((b) => b.time < pos - 0.015).at(-1)?.time ?? 0)
          arrow.current = { target: t, stamp: e.timeStamp }
          seek(t)
          break
        }
        case 'Minus':
          speed(e.shiftKey ? -5 : -1)
          break
        case 'Equal':
          speed(e.shiftKey ? 5 : 1)
          break
        case 'KeyL':
          update({ loop: !p.loop })
          break
        case 'KeyM':
          update({ click: !p.click })
          break
        case 'KeyC':
          update({ countIn: !p.countIn })
          break
        case 'KeyF':
          full()
          break
        default:
          return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    document.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', outside)
    }
  }, [p, running, panel, song, focus, picked, pedalSelection, previous, sections.sections, portrait])
  const beat = song.beats.filter((b) => b.time <= time + 1e-9).at(-1) ?? song.beats[0]
  const region =
    p.unit === 'bars'
      ? 'Bars ' + barAt(p.a) + '–' + barAt(p.b - 0.00001)
      : Number(p.a.toFixed(3)) + '–' + Number(p.b.toFixed(3)) + ' s'
  const portraitToggle = (
    <label className="portrait-toggle" title="Show a clean 9:16 frame for screen recording">
      <input type="checkbox" checked={portrait} onChange={(ev) => {
        close()
        setPortrait(ev.target.checked)
        ev.target.blur()
      }} />
      Portrait
    </label>
  )
  return (
    <main className={portrait ? 'portrait' : undefined}
      onClick={(ev) => {
        if (ev.detail > 0) (ev.target as Element).closest('button')?.blur()
      }}
    >
      {portrait ? (
        <header className="capture-tools">
          <div>{portraitToggle}<b>9:16</b></div>
          <strong>{song.title}</strong>
          <p>Press ⇧⌘5 and select the portrait frame on the right. Space plays or pauses.</p>
          {song.recording && (
            <button className="opens" title="Stem mixer" onClick={() => setPanel(panel === 'mix' ? null : 'mix')}>
              <SlidersHorizontal /> Mix
            </button>
          )}
          {panel === 'mix' && <Mixer p={p} update={update} close={close} />}
        </header>
      ) : hasSelection ? (
        <SelectionBar merge={pairToMerge ? () => editBuzz() : undefined} hits={picked} pair={pedalSelection} edit={editSelected} remove={() => applySelection()}
          clear={clear} undo={previous ? undoLast : undefined} />
      ) : active ? (
        <header className="quick-bar">
          <div>
            <strong>
              {names[active.instrument]} · {active.time.toFixed(2)} s
            </strong>
            <small>
              {questions[active.check!]} · {queue.length} left
            </small>
          </div>
          <div
            className="replay-pair"
            role="group"
            aria-label="Replay drums"
            data-speed={running && !view.p.loop ? (view.p.bpm < p.bpm ? 'half' : 'normal') : undefined}
          >
            <button title="Replay drums · Space" onClick={() => replay()}>
              <Play /> Replay
            </button>
            <button
              title="Replay at half speed · Shift + Space"
              aria-label="Replay at half speed"
              onClick={() => replay(true)}
            >
              ½×
            </button>
          </div>
          <button
            className="yes"
            title="Confirm and advance · Y"
            onClick={() => confirmHit(active)}
          >
            <Check /> {active.check === 'buzz' ? 'Keep buzz' : 'Good hit'}
          </button>
          {active.check === 'buzz' && <button onClick={() => editBuzz(active)}>Split hits</button>}
          <button title="Remove and advance · N" onClick={() => confirmHit(active, true)}>
            Remove
          </button>
          <button title="Edit · E" onClick={() => review(active)}>
            Edit
          </button>
          <button title="Skip · Right arrow" onClick={() => advance()}>
            Skip
          </button>
          {previous && (
            <button title="Undo last change" onClick={undoLast}>
              Undo
            </button>
          )}
          <button title="Finish checks · Esc" onClick={() => jump()}>
            <X />
          </button>
        </header>
      ) : (
        <header>
          <div className="wordmark">
            <div className="logo">
              <i />
              <i />
              <i />
            </div>
            Pocket
          </div>
          <div className="divider" />
          <div className="track">
            <strong title={song.title}>{song.title}</strong>
            {song.recording ? (
              <span role="status" title="Practice project and automatic backups on this Mac">{fileStatus}</span>
            ) : (
              <>
                <span>Rock groove</span>
                <b>·</b>
                <span>8 bars</span>
                <b>·</b>
                <span>4/4</span>
              </>
            )}
          </div>
          <div className="spacer" />
          {queue.length > 0 && (
            <button
              className="check-next"
              title="Check uncertain hits"
              onClick={() => jump(queue.find((n) => n.time >= time) ?? queue[0])}
            >
              Check {queue.length}
            </button>
          )}
          {previous && (
            <button
              className="undo-hit"
              title="Undo last change"
              onClick={undoLast}
            >
              Undo
            </button>
          )}
          {song.recording && (
            <button
              title="Stem mixer"
              className="opens library-open"
              onClick={() => setPanel(panel === 'mix' ? null : 'mix')}
            >
              <SlidersHorizontal />
              <span>Mix</span>
            </button>
          )}
          {panel === 'mix' && <Mixer p={p} update={update} close={close} />}
          <button
            title="Practice library"
            className="opens library-open"
            onClick={() => {
              if (running) send('pause')
              setPanel('songs')
            }}
          >
            <Library />
            <span>Library</span>
          </button>
          <button
            className="opens find-open"
            title="Find a song"
            onClick={() => {
              if (running) send('pause')
              setPanel('find')
            }}
          >
            <Search />
            <span>Find a song</span>
          </button>
          <button
            title={p.volume ? 'Mute' : 'Unmute'}
            onClick={() => {
              if (p.volume) savedVolume.current = p.volume
              update({ volume: p.volume ? 0 : savedVolume.current })
            }}
          >
            {p.volume ? <Volume2 /> : <VolumeX />}
          </button>
          <input
            aria-label="Volume"
            className="volume"
            type="range"
            min="0"
            max="1"
            step=".01"
            value={p.volume}
            style={fill(p.volume)}
            onChange={(e) => update({ volume: +e.target.value })}
          />
          <div className="divider" />
          {portraitToggle}
          <button
            title="Keyboard shortcuts"
            className="opens"
            onClick={() => setPanel(panel === 'keys' ? null : 'keys')}
          >
            <Keyboard />
          </button>
          {document.fullscreenEnabled && (
            <button title={fullscreen ? 'Exit full screen' : 'Full screen'} onClick={full}>
              {fullscreen ? <Minimize /> : <Maximize />}
            </button>
          )}
          {panel === 'keys' && (
            <div className="popover keys">
              <div className="pop-title">
                Keyboard shortcuts
                <button title="Close" onClick={() => setPanel(null)}>
                  <X />
                </button>
              </div>
              {(song.recording ? [...shortcuts, ...editingShortcuts] : shortcuts).map(([k, v]) => (
                <div className="row" key={k}>
                  {v}
                  <kbd>{k}</kbd>
                </div>
              ))}
            </div>
          )}
        </header>
      )}
      {panel === 'find' && <FindSong close={() => setPanel(null)} />}
      {panel === 'songs' && <Songs active={file?.id ?? song.id} select={select} close={close} />}
      {panel === 'bulk' && picked.length > 1 && (
        <BulkEditor song={song} hits={picked} close={close} apply={applySelection} />
      )}
      {panel === 'tom' && selected && draft && (
        <Modal title="Choose a tom" close={close}>
          <p>{names[selected.instrument]} → Toms · {draft.time.toFixed(3)} s</p>
          <div className="tom-choices">
            {(['rack1', 'rack2', 'floor'] as const).map((instrument, i) => (
              <button key={instrument} onClick={() => moveHit(selected, { ...draft, instrument })}>
                {['Rack 1', 'Rack 2', 'Floor'][i]}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {panel === 'pedal' && pedalDraft && (
        <PedalEditor song={song} draft={pedalDraft} close={close} apply={applySelection} />
      )}
      {panel === 'review' && (
        <Review
          song={song}
          time={time}
          selected={selected}
          draft={draft}
          close={close}
          show={showReview}
          reveal={reveal}
          seek={seek}
          commit={commit}
          readEdits={readEdits}
        />
      )}
      <div className="practice-frame" aria-label={portrait ? "Portrait recording frame" : undefined}>
        <Roll
          clean={portrait}
          focus={focus}
          accept={confirmHit}
          song={song}
          edit={review}
          highlighted={selection.ids}
          select={selectNote}
          add={addHit}
          move={moveHit}
          pedal={{
            selected: pedalSelection,
            select: (pair) => {
              if (running) send('pause', view.p)
              highlight(emptySelection)
              selectPedal(pair)
            },
            edit: (pair) => openPedal({ time: pair.time, pair }),
            move: movePedal,
          }}
          pause={() => { if (running) send('pause', view.p) }}
          show={!portrait && showReview}
          time={time}
          p={view.p}
          seek={seek}
          scroll={(delta) => send('scroll', view.p, delta)}
        >
          {!portrait && <BarStrip
            sections={sections}
            navigation={navigation}
            pause={() => { if (running) send('pause', view.p) }}
            bars={bars}
            duration={song.duration}
            current={barAt(time)}
            p={view.p}
            playBars={playBars}
            stopReviewLoop={active ? () => jump(active) : undefined}
          />}
        </Roll>
        <section className="stage">
          <div className="position">
            <div className="measure">
              <div className="eyebrow">BAR</div>
              <strong>{String(beat.bar).padStart(2, '0')}</strong> /{' '}
              {String(bars.length).padStart(2, '0')}
            </div>
            <div className="beats">
              {[1, 2, 3, 4].map((n) => (
                <i className={n === beat.beat ? 'now' : ''} key={n}>{n}</i>
              ))}
            </div>
            {!portrait && song.recording && (
              <div className="hit-tools">
                <button className="review-open opens" onClick={() => pedalSelection ? editSelected() : review(picked[0] ?? active)}>
                  Review hits
                </button>
                <button className="add-hit opens" title="Add a hit at the playhead · A" onClick={() => addHit()}>
                  <Plus /> Add hit
                </button>
              </div>
            )}
            <HatState song={song} time={time} />
          </div>
          <Kit portrait={portrait} song={song} {...view} />
          {!portrait && <div className="legend">
            {(['LH', 'RH', 'LF', 'RF'] as const).map((l, i) => (
              <div key={l}>
                <b className={l}>{l}</b>
                {['Left hand', 'Right hand', 'Left foot', 'Right foot'][i]}
              </div>
            ))}
          </div>}
          {lead > 0 && <div className="count">{Math.ceil((lead * song.referenceBpm) / 60)}</div>}
          {fileStatus === 'Save failed' && (
            <div role="alert">Project save failed. Changes are pending in this browser. <button onClick={file?.flush}>Retry</button></div>
          )}
          {fileStatus === 'Saved as a copy' && (
            <div role="status" className="fork-notice">Another tab saved first. Your changes are in a separate copy in Library.</div>
          )}
          {saveError && <div role="alert">Unable to store the change locally.</div>}
          {error && (
            <div role="alert">Audio could not start. Reopen Pocket in Chrome using the launcher.</div>
          )}
        </section>
      </div>
      <footer inert={!!active}>
        <div className="seek">
          <span>{timeText(time)}</span>
          <div className="seek-stack">
            <SongOverview state={sections} bars={bars} duration={song.duration} time={time}
              jump={(t) => { navigate((n) => n + 1); seek(t) }} />
            <div className="trackbar">
              {p.loop && (
                <div
                  className="regionbar"
                  style={{ left: percent(p.a), width: percent(p.b - p.a) }}
                />
              )}
              {bars.slice(1).map((t) => (
                <i key={t} style={{ left: percent(t) }} />
              ))}
              <input
                aria-label="Seek"
                type="range"
                value={time}
                min={0}
                max={song.duration}
                step="any"
                style={fill(time / song.duration)}
                onChange={(e) => seek(+e.target.value)}
              />
            </div>
          </div>
          <span>{timeText(song.duration)}</span>
        </div>
        <div className="controls">
          <div className="transport">
            <button title="Restart" onClick={restart}>
              <RotateCcw />
            </button>
            <button className="primary play" title={running ? 'Pause' : 'Play'} onClick={play}>
              {running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
          </div>
          <div className="divider" />
          <div className="tempo">
            <button title="Decrease 5 BPM" onClick={() => speed(-5)}>
              −5
            </button>
            <button title="Decrease 1 BPM" onClick={() => speed(-1)}>
              <Minus />
            </button>
            <button
              title="Reset to original tempo"
              className="bpm"
              onClick={() => update({ bpm: song.referenceBpm })}
            >
              <span>
                {p.bpm} <small>BPM</small>
              </span>
              <em>
                {p.bpm === song.referenceBpm
                  ? song.recording
                    ? 'Original · est.'
                    : 'Original'
                  : 'Reset to ' + song.referenceBpm}
              </em>
            </button>
            <button title="Increase 1 BPM" onClick={() => speed(1)}>
              <Plus />
            </button>
            <button title="Increase 5 BPM" onClick={() => speed(5)}>
              +5
            </button>
          </div>
          <div className="divider" />
          <div className="loop">
            <button
              title="Toggle loop"
              aria-pressed={p.loop}
              onClick={() => update({ loop: !p.loop })}
            >
              <Repeat2 />
              Loop
            </button>
            <button
              title="Set loop region"
              className="opens"
              onClick={() => setPanel(panel === 'loop' ? null : 'loop')}
            >
              {region}
              <ChevronUp size={17} />
            </button>
            {panel === 'loop' && (
              <Region song={song} p={p} apply={update} close={() => setPanel(null)} />
            )}
          </div>
          <div className="divider" />
          <div className="extras">
            <button
              title="Metronome"
              aria-pressed={p.click}
              onClick={() => update({ click: !p.click })}
            >
              <Metronome />
              Click
            </button>
            <button
              title="Four beats before playback"
              aria-pressed={p.countIn}
              onClick={() => update({ countIn: !p.countIn })}
            >
              <AudioLines />
              Count-in
            </button>
          </div>
        </div>
      </footer>
    </main>
  )
}
function historyReplace(id: string) {
  history.replaceState(null, '', location.pathname + (id ? '#' + id : ''))
}
function App() {
  const [session, set] = useState<Session>({ song: original })
  const [opened, nextSession] = useState(0)
  const [failure, fail] = useState(false)
  const [loading, wait] = useState(true)
  useEffect(() => {
    const id = location.hash.slice(1)
    if (/^[a-f0-9]{64}$/.test(id))
      openProject(id)
        .then(set)
        .catch((e) => {
          console.error(e)
          fail(true)
        })
        .finally(() => wait(false))
    else wait(false)
  }, [])
  function select(next: Session) {
    historyReplace(next.song.recording ? next.song.id : '')
    nextSession(n => n + 1)
    set(next)
  }
  if (loading) return <div className="loading">Loading practice project…</div>
  return (
    <>
      <SessionView session={session} select={select} key={session.song.id + ':' + opened} />
      {failure && (
        <button
          className="loading"
          onClick={() => {
            fail(false)
            select(session)
          }}
        >
          Recording unavailable · Return to exercise
        </button>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
