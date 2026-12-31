import type { Exercise, Hit, Limb, Surface } from './model.ts'

// Literal source seconds. Each row is one limb's part in one bar.
// Values after the time are relative strike strengths, not playback rates.
const notes: Hit[] = []
function part(limb: Limb, instrument: Surface, ...strikes: [number, number][]) {
  for (const [time, velocity] of strikes)
    notes.push({ id: 'hit-' + notes.length, time, velocity, limb, instrument, origin: 'authored' })
}
// 1 · straight eighths with a pickup kick
part(
  'RH',
  'hat',
  [0, 0.82],
  [0.3, 0.49],
  [0.6, 0.72],
  [0.9, 0.48],
  [1.2, 0.82],
  [1.5, 0.49],
  [1.8, 0.72],
  [2.1, 0.52],
)
part('LH', 'snare', [0.6, 0.97], [1.8, 0.94])
part('RF', 'kick', [0, 1], [0.9, 0.78], [1.2, 0.96], [2.1, 0.74])
// 2 · ghost notes
part(
  'RH',
  'hat',
  [2.4, 0.88],
  [2.7, 0.48],
  [3, 0.74],
  [3.3, 0.48],
  [3.6, 0.81],
  [3.9, 0.48],
  [4.2, 0.72],
  [4.5, 0.48],
)
part('LH', 'snare', [2.85, 0.24], [3, 0.96], [3.75, 0.32], [4.2, 1], [4.65, 0.34])
part('RF', 'kick', [2.4, 0.97], [3.3, 0.84], [3.6, 0.94], [3.9, 0.77])
// 3 · open out to the ride, pump the left pedal
part('RH', 'crashL', [4.8, 0.88])
part('RH', 'ride', [5.4, 0.81], [5.7, 0.58], [6, 0.82], [6.3, 0.51], [6.6, 0.78], [6.9, 0.56])
part('LH', 'snare', [5.4, 0.96], [6.6, 0.93])
part('LF', 'hatPedal', [4.8, 0.78], [5.4, 0.84], [6, 0.74], [6.6, 0.83])
part('RF', 'kick', [4.8, 1], [5.7, 0.75], [6, 0.96], [6.6, 0.8])
// 4 · descending fill
part('RH', 'ride', [7.2, 0.85], [7.5, 0.58], [7.8, 0.78], [8.1, 0.55])
part('LH', 'snare', [7.8, 0.93], [8.55, 0.76])
part('RH', 'snare', [8.4, 0.94])
part('RH', 'rack1', [8.7, 0.91])
part('LH', 'rack1', [8.85, 0.78])
part('RH', 'rack2', [9, 0.93])
part('LH', 'rack2', [9.15, 0.79])
part('RH', 'floor', [9.3, 1])
part('LH', 'floor', [9.45, 0.85])
part('LF', 'hatPedal', [7.2, 0.72], [7.8, 0.81])
part('RF', 'kick', [7.2, 0.96], [8.1, 0.8], [8.4, 0.91], [9, 0.91])
// 5 · crash and ride
part('RH', 'crashR', [9.6, 0.93])
part(
  'RH',
  'ride',
  [9.9, 0.53],
  [10.2, 0.79],
  [10.5, 0.55],
  [10.8, 0.81],
  [11.1, 0.55],
  [11.4, 0.76],
  [11.7, 0.55],
)
part('LH', 'snare', [10.2, 0.96], [11.4, 0.98])
part('RF', 'kick', [9.6, 1], [10.5, 0.78], [10.8, 0.92], [11.4, 0.85])
part('LF', 'hatPedal', [9.6, 0.72], [10.2, 0.81], [10.8, 0.76], [11.4, 0.83])
// 6 · a two-beat double kick run
part(
  'RH',
  'ride',
  [12, 0.85],
  [12.3, 0.58],
  [12.6, 0.78],
  [12.9, 0.55],
  [13.2, 0.86],
  [13.5, 0.54],
  [13.8, 0.76],
  [14.1, 0.54],
)
part('LH', 'snare', [12.6, 0.97], [13.8, 0.96])
part('LF', 'hatPedal', [12, 0.74], [12.6, 0.82])
part('RF', 'kick', [12, 0.97], [12.9, 0.75], [13.2, 0.95], [13.5, 0.86], [13.8, 0.93], [14.1, 0.86])
part('LF', 'kick', [13.35, 0.77], [13.65, 0.75], [13.95, 0.79], [14.25, 0.77])
// 7 · return to the hats
part('LH', 'crashL', [14.4, 0.84])
part(
  'RH',
  'hat',
  [14.7, 0.49],
  [15, 0.74],
  [15.3, 0.49],
  [15.6, 0.82],
  [15.9, 0.48],
  [16.2, 0.73],
  [16.5, 0.53],
)
part('LH', 'snare', [15, 0.96], [15.75, 0.28], [16.2, 0.98])
part('RF', 'kick', [14.4, 0.99], [15.3, 0.81], [15.6, 0.95], [16.5, 0.77])
// 8 · syncopated turnaround with time to return to the hats
part('RH', 'hat', [16.8, 0.84], [17.1, 0.5], [17.4, 0.76])
part('LH', 'snare', [17.4, 0.97], [17.85, 0.72], [18.45, 0.71], [18.9, 0.82])
part('RH', 'rack1', [17.7, 0.95])
part('RH', 'rack2', [18, 0.94])
part('LH', 'rack1', [18.15, 0.79])
part('RH', 'floor', [18.3, 0.96], [18.6, 0.99])
part('RF', 'kick', [16.8, 0.99], [17.7, 0.82], [18, 0.95], [18.6, 0.93])
part('LF', 'hatPedal', [18, 0.76], [18.6, 0.83])

export const song: Exercise = {
  version: 1,
  id: 'after-hours-v1',
  title: 'After Hours',
  duration: 19.2,
  referenceBpm: 100,
  doubleKick: true,
  sections: [
    { first: 1, last: 2, label: 'Groove', origin: 'authored' },
    { first: 3, last: 4, label: 'Ride & fill', origin: 'authored' },
    { first: 5, last: 6, label: 'Double kick', origin: 'authored' },
    { first: 7, last: 8, label: 'Turnaround', origin: 'authored' },
  ],
  hatOpenings: [
    // Hand accents. The first closes quietly, the second with a pedal chick.
    { time: 2.1, end: 2.4 },
    { time: 4.5, end: 4.8 },
    // Release before the ride-section pedal chicks.
    { time: 5.1, end: 5.4 },
    { time: 5.7, end: 6 },
    { time: 6.3, end: 6.6 },
    { time: 6.9, end: 7.2 },
    { time: 7.5, end: 7.8 },
    { time: 9.3, end: 9.6 },
    { time: 9.9, end: 10.2 },
    { time: 10.5, end: 10.8 },
    { time: 11.1, end: 11.4 },
    { time: 11.7, end: 12 },
    { time: 12.3, end: 12.6 },
    // LF moves to the other kick and returns before the next closed hat.
    { time: 12.96, end: 14.64 },
    { time: 17.7, end: 18 },
    { time: 18.3, end: 18.6 },
  ],
  beats: Array.from({ length: 32 }, (_, i) => ({
    time: (i * 6) / 10,
    bar: 1 + Math.floor(i / 4),
    beat: 1 + (i % 4),
  })),
  notes: notes.sort((a, b) => a.time - b.time),
}
