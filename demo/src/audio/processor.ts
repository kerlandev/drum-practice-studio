import { Stems } from './stems.ts'
import type { Anchor } from './clock.ts'
import { change, initial } from './clock.ts'
import type { Command } from './clock.ts'
import { score, type Trigger } from './score.ts'
import { bank } from './bank.ts'
import type { Exercise, Prefs } from '../model.ts'

declare const sampleRate: number, currentFrame: number
declare class AudioWorkletProcessor {
  port: MessagePort
}
declare function registerProcessor(name: string, impl: typeof Player): void

type Sound = { dampAt?: number; data: Float32Array; offset: number; gain: number }
class Player extends AudioWorkletProcessor {
  stems?: Stems
  anchor?: Anchor
  song: Exercise
  sounds = bank(sampleRate)
  active: Sound[] = []
  constructor({ processorOptions }: { processorOptions: { song: Exercise; p: Prefs } }) {
    super()
    const { song, p } = processorOptions
    this.song = song
    let anchor = initial(p)
    this.port.onmessage = ({
      data,
    }: MessageEvent<Command | { beats: Exercise['beats'] } | { channels: Float32Array[] }>) => {
      if ('beats' in data) {
        song.beats = data.beats
        return
      }
      if ('channels' in data) {
        this.stems = new Stems(data.channels, sampleRate)
        return
      }
      if (
        data.action !== 'configure' ||
        data.p.bpm !== anchor.p.bpm ||
        data.p.loop !== anchor.p.loop ||
        data.p.a !== anchor.p.a ||
        data.p.b !== anchor.p.b
      )
        this.stems?.reset()
      anchor = change(anchor, data, currentFrame, sampleRate, song)
      if (data.action !== 'configure' || !anchor.running) this.active = []
      this.anchor = anchor
      this.volume = data.p.volume
      this.queue = score(song, anchor, sampleRate)
      this.next = this.queue.next().value
      this.port.postMessage(anchor)
    }
  }
  volume = 0
  queue!: ReturnType<typeof score>
  next?: Trigger
  process(_: unknown, outputs: Float32Array[][]) {
    const out = outputs[0][0]
    while (this.next && this.next.frame < currentFrame + out.length) {
      const { frame, voice, velocity } = this.next
      if (voice === 'hat' || voice === 'hatPedal' || voice === 'choke') {
        for (const s of this.active)
          if (s.data === this.sounds.openHat && s.dampAt === undefined) s.dampAt = frame
      }
      if (voice !== 'choke')
        this.active.push({ data: this.sounds[voice], offset: currentFrame - frame, gain: velocity })
      this.next = this.queue.next().value
    }
    for (let j = this.active.length - 1; j >= 0; j--) {
      const s = this.active[j]
      const fade = Math.ceil(sampleRate * 0.006)
      const damp = (s.dampAt ?? Infinity) - currentFrame
      const end = Math.min(out.length, s.data.length - s.offset, damp + fade)
      for (let i = Math.max(0, -s.offset); i < end; i++)
        out[i] += s.data[s.offset + i] * s.gain * (i <= damp ? 1 : 1 - (i - damp) / fade)
      s.offset += out.length
      if (s.offset >= s.data.length || damp + fade <= out.length) this.active.splice(j, 1)
    }
    for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i]) * this.volume
    if (outputs[0][1]) outputs[0][1].set(out)
    if (this.stems && this.anchor)
      this.stems.render(outputs[0], currentFrame, this.anchor, this.song)
    return true
  }
}
registerProcessor('pocket', Player)
