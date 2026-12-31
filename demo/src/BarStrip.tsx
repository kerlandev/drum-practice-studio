import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Repeat2, Square } from 'lucide-react'
import { Sections, type SectionState } from './Sections.tsx'
import { clamp, type Prefs } from './model.ts'

type Range = { first: number; last: number }
type Drag = Range & { pointer: number; anchor: number; page: number }

const pageSize = 16
const range = (a: number, b: number) => ({ first: Math.min(a, b), last: Math.max(a, b) })

// This overview stays still while the detailed roll scrolls underneath it.
// Bar numbers are one-based and inclusive, matching the Loop dialog.
export function BarStrip({
  sections,
  navigation,
  pause,
  bars,
  duration,
  current,
  p,
  playBars,
  stopReviewLoop,
}: {
  sections: SectionState
  navigation: number
  pause: () => void
  bars: number[]
  duration: number
  current: number
  p: Prefs
  playBars: (a: number, b: number) => void
  stopReviewLoop?: () => void
}) {
  const [drag, setDrag] = useState<Drag>()
  const endPage = Math.max(1, bars.length - pageSize + 1)
  const [page, setPage] = useState(() => (current > pageSize ? clamp(current, 1, endPage) : 1))
  const [warning, setWarning] = useState(false)
  const anchor = useRef<number | undefined>(undefined)
  const [lastNavigation, navigated] = useState(navigation)
  const [lastCurrent, setCurrent] = useState(current)
  const [browsing, browse] = useState(false)
  function turnPage(next: number) {
    setPage(clamp(next, 1, endPage))
    browse(true)
  }
  function follow() {
    setPage(clamp(current - 2, 1, endPage))
    browse(false)
  }
  const start = clamp(drag?.page ?? page, 1, endPage)
  const count = Math.min(pageSize, bars.length)
  // Let the user look around while the transport keeps playing.
  if (navigation !== lastNavigation) {
    navigated(navigation)
    follow()
  }
  if (!drag && lastCurrent !== current) {
    setCurrent(current)
    if (!browsing && (current < start || current >= start + count)) follow()
  }

  const choose = (from: number, to: number) => {
    const { first, last } = range(from, to)
    const a = bars[first - 1]
    const b = bars[last] ?? duration
    if (b - a < 0.29999) {
      setWarning(true)
      return
    }
    setWarning(false)
    browse(false)
    anchor.current = from
    if (first < start || last >= start + count) {
      const spare = Math.max(0, count - (last - first + 1))
      setPage(clamp(first - Math.floor(spare / 2), 1, endPage))
    }
    playBars(a, b)
  }
  const at = (el: HTMLElement, x: number) => {
    const rect = el.getBoundingClientRect()
    return start + clamp(Math.floor(((x - rect.left) * count) / rect.width), 0, count - 1)
  }
  const origin = (bar: number, shift: boolean) =>
    shift ? clamp(anchor.current ?? current, 1, bars.length) : bar
  const stop = stopReviewLoop && p.loop
  return (
    <>
      <Sections
        state={sections}
        length={bars.length}
        current={current}
        start={start}
        count={count}
        pause={pause}
        loop={choose}
      />
      <div className="bar-strip" role="group" aria-label="Loop bars">
        {stop ? (
          <button
            className="stop-bars"
            onClick={() => { follow(); stopReviewLoop() }}
            title="Stop looping and return to the review hit"
          >
            <Square fill="currentColor" /> Stop loop
          </button>
        ) : browsing ? (
          <button className="bar-label follow" title="Follow playback" onClick={follow}>
            Now · {current}
          </button>
        ) : (
          <div className="bar-label" title="Click one bar or drag across several to start looping">
            <Repeat2 /> Loop bars
          </div>
        )}
        <div className="bar-nav">
          {bars.length > pageSize && (
            <button
              title="Earlier bars"
              disabled={start === 1}
              onClick={() => turnPage(start - 12)}
            >
              <ChevronLeft />
            </button>
          )}
          <div
            className="bar-range"
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return
              e.preventDefault()
              const bar = at(e.currentTarget, e.clientX)
              const from = origin(bar, e.shiftKey)
              e.currentTarget.setPointerCapture(e.pointerId)
              setDrag({ pointer: e.pointerId, anchor: from, page: start, ...range(from, bar) })
            }}
            onPointerMove={(e) => {
              if (drag?.pointer !== e.pointerId) return
              const next = range(drag.anchor, at(e.currentTarget, e.clientX))
              if (next.first !== drag.first || next.last !== drag.last) setDrag({ ...drag, ...next })
            }}
            onPointerUp={(e) => {
              if (drag?.pointer !== e.pointerId) return
              setDrag(undefined)
              choose(drag.anchor, at(e.currentTarget, e.clientX))
            }}
            onLostPointerCapture={() => setDrag(undefined)}
          >
            {Array.from({ length: count }, (_, i) => {
              const n = start + i
              const picked = drag
                ? drag.first <= n && n <= drag.last
                : p.loop && p.a < (bars[n] ?? duration) && p.b > bars[n - 1]
              return (
                <button
                  key={n}
                  title={`Loop bar ${n} · Drag or Shift-click to select a range`}
                  aria-label={`Loop bar ${n}`}
                  aria-current={current === n ? 'time' : undefined}
                  aria-pressed={picked}
                  onClick={(e) => {
                    if (!e.detail) choose(origin(n, e.shiftKey), n)
                  }}
                >
                  {n}
                </button>
              )
            })}
          </div>
          {bars.length > pageSize && (
            <button
              title="Later bars"
              disabled={start === endPage}
              onClick={() => turnPage(start + 12)}
            >
              <ChevronRight />
            </button>
          )}
          {warning && <span role="status">Select at least 0.3 s</span>}
        </div>
      </div>
    </>
  )
}
