import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Candidate } from './model.ts'
import { noteLane, type Draft } from './hitEdits.ts'

import type { PedalPair } from './pedals.ts'

type DragItem = Candidate & { pair?: PedalPair }
type Gesture = {
  pointer: number
  note: DragItem
  startX: number
  secondsPerPixel: number
  startY: number
  dx: number
  instrument?: Candidate['instrument']
  moving: boolean
}

export function useNoteDrag(
  pause: () => void,
  place: (time: number, free: boolean) => number,
  laneAt: (ev: PointerEvent<HTMLElement>) => Candidate['instrument'] | undefined,
  move: (note: DragItem, draft: Draft) => void,
) {
  const gesture = useRef<Gesture | null>(null)
  const suppressClick = useRef(false)
  const [preview, show] = useState<{ source: DragItem; draft?: Draft; free: boolean; retime: boolean }>()

  function start(ev: PointerEvent<HTMLElement>, note: DragItem, span: number) {
    if (!ev.isPrimary || ev.button !== 0 || (ev.target as Element).closest('button')) return
    pause()
    ev.currentTarget.setPointerCapture(ev.pointerId)
    gesture.current = {
      pointer: ev.pointerId, note, startX: ev.clientX, startY: ev.clientY, dx: 0, moving: false,
      secondsPerPixel: span / ev.currentTarget.parentElement!.getBoundingClientRect().width,
    }
  }

  function destination(g: Gesture, free: boolean) {
    const { note: source, instrument, dx } = g
    // Tolerate small sideways motion during a lane change. Never resnap
    // a performance onset merely because its instrument changed.
    const retime = Math.abs(dx) >= (instrument !== source.instrument && !free ? 8 : 3)
    const time = retime ? place(source.time + dx * g.secondsPerPixel, free) : source.time
    return { source, draft: instrument ? { instrument, time } : undefined, free, retime }
  }

  function update(ev: PointerEvent<HTMLElement>, finish: boolean) {
    const g = gesture.current
    if (!g || ev.pointerId !== g.pointer) return
    if (finish) gesture.current = null
    g.dx = ev.clientX - g.startX
    const dy = Math.abs(ev.clientY - g.startY)
    if (!g.moving && Math.max(Math.abs(g.dx), dy) < 3) return
    g.moving = true
    suppressClick.current = true
    const lane = g.note.pair || dy < 3 ? noteLane(g.note.instrument) : laneAt(ev)
    // Keep a specific tom on horizontal drags. The filtered Cymbal ? row
    // is a review category and cannot be a new instrument.
    g.instrument = lane === noteLane(g.note.instrument) ? g.note.instrument
      : lane === 'cymbal' ? undefined : lane
    const next = destination(g, ev.metaKey)
    if (!finish) show(next)
    else {
      show(undefined)
      const { draft } = next
      if (draft && (draft.time !== g.note.time || draft.instrument !== g.note.instrument))
        move(g.note, draft)
    }
  }

  function cancel() {
    gesture.current = null
    show(undefined)
  }

  useEffect(() => {
    if (!preview) return
    const key = (ev: KeyboardEvent) => {
      const g = gesture.current
      if (!g) return
      if (ev.key === 'Meta') {
        show(destination(g, ev.metaKey))
      } else if (ev.type === 'keydown') {
        ev.preventDefault()
        if (ev.key === 'Escape') cancel()
      }
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('keyup', key, true)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keyup', key, true)
      window.removeEventListener('blur', cancel)
    }
  }, [preview, place])

  return {
    start, preview,
    handlers: {
      onPointerDownCapture: () => { suppressClick.current = false },
      onPointerMove: (ev: PointerEvent<HTMLElement>) => update(ev, false),
      onPointerUp: (ev: PointerEvent<HTMLElement>) => update(ev, true),
      onLostPointerCapture: cancel,
      onPointerCancel: cancel,
      onClickCapture: (ev: React.MouseEvent) => {
        if (suppressClick.current && ev.detail) ev.stopPropagation()
      },
    },
  }
}
