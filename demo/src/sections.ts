import type { SongSection } from './model.ts'

// Paint just the chosen bars. Preserve both sides when splitting an estimate.
export function replaceRange(sections: SongSection[], first: number, last: number, label: string) {
  const result: SongSection[] = []
  for (const s of sections) {
    if (s.last < first || s.first > last) result.push(s)
    else {
      if (s.first < first) result.push({ ...s, last: first - 1 })
      if (s.last > last) result.push({ ...s, first: last + 1 })
    }
  }
  if (label.trim()) result.push({ first, last, label: label.trim(), origin: 'edited' })
  return result.sort((a, b) => a.first - b.first)
}

// Include gaps so unlabeled bars are still reachable when a song has no estimates.
export function sectionMap(sections: SongSection[], length: number) {
  const spans: SongSection[] = []
  let next = 1
  function gap(last: number) {
    if (last >= next) spans.push({ first: next, last, label: '', origin: 'edited' })
  }
  for (const s of sections) {
    if (s.first > length) break
    gap(s.first - 1)
    spans.push({ ...s, last: Math.min(s.last, length) })
    next = s.last + 1
  }
  gap(length)
  return spans
}

export const colors = new Map([
  ['Intro', '#a5cbeb'], ['Verse', '#85decf'], ['Chorus', '#d1b4ff'],
  ['Bridge', '#f7c278'], ['Breakdown', '#f6a7c4'], ['Hook', '#b0c0fc'],
  ['Pre-chorus', '#e7b1ee'], ['Solo', '#bbe793'], ['Outro', '#b3c4d4'],
  ['Section', '#c2c8d7'], ['Groove', '#85decf'], ['Ride & fill', '#d1b4ff'],
  ['Double kick', '#f7c278'], ['Turnaround', '#a5cbeb'],
])

export function colorFor(label: string) {
  if (!label) return '#424957'
  const base = label.trim().replace(/\s+\d+$/, '').toLowerCase()
  for (const [name, value] of colors) if (base === name.toLowerCase()) return value
  let hash = 0
  for (const ch of base) hash = (hash * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${hash} 64% 79%)`
}
