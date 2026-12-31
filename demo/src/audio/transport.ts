import { change, historyAt, initial, read } from './clock.ts'
import type { Anchor, Command } from './clock.ts'
import type { Exercise, Prefs } from '../model.ts'

export class Transport {
  ctx?: AudioContext
  private node?: AudioWorkletNode
  private loading?: Promise<void>
  private anchors: Anchor[]
  song: Exercise
  private pcm?: Float32Array[]
  constructor(song: Exercise, p: Prefs, pcm?: Float32Array[]) {
    this.pcm = pcm
    this.song = song
    this.anchors = [initial(p)]
  }
  private async open() {
    const ctx = (this.ctx = new AudioContext({
      latencyHint: 'interactive',
      sampleRate: this.pcm ? 44100 : undefined,
    }))
    await Promise.all([ctx.resume(), ctx.audioWorklet.addModule('./processor.js')])
    const node = (this.node = new AudioWorkletNode(ctx, 'pocket', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [this.pcm ? 2 : 1],
      processorOptions: { song: this.song, p: this.anchors[0].p },
    }))
    if (this.pcm) {
      if (ctx.sampleRate !== 44100) throw Error('Recording sample rate unavailable')
      node.port.postMessage(
        { channels: this.pcm },
        this.pcm.map((c) => c.buffer),
      )
      this.pcm = undefined
    }
    node.port.onmessage = ({ data }) => this.anchors.push(data)
    node.connect(ctx.destination)
  }
  setBeats(beats: Exercise['beats']) {
    this.song = { ...this.song, beats }
    this.node?.port.postMessage({ beats })
  }
  dispose() {
    this.node?.disconnect()
    void this.ctx?.close()
  }
  async send(cmd: Command) {
    if (!this.loading && cmd.action !== 'play' && cmd.action !== 'preview') {
      this.anchors = [change(this.anchors[0], cmd, 0, 1, this.song)]
      return
    }
    const before = this.anchors[0].start
    const first = !this.loading
    this.loading ??= this.open()
    await this.loading
    if (this.ctx!.state !== 'running') await this.ctx!.resume()
    if (first) this.node!.port.postMessage({ action: 'seek', time: before, p: cmd.p })
    this.node!.port.postMessage(cmd)
  }
  sample() {
    const ctx = this.ctx
    const hz = ctx?.sampleRate ?? 1
    let frame = 0
    if (ctx) {
      const stamp = ctx.getOutputTimestamp?.()
      // Map device output time onto the context timeline. Never integrate
      // display deltas. Cap extrapolation at the audio rendering frontier.
      const t =
        stamp?.performanceTime && ctx.state === 'running'
          ? stamp.contextTime! + (performance.now() - stamp.performanceTime) / 1000
          : ctx.currentTime - (ctx.outputLatency || 0)
      frame = Math.max(0, Math.min(ctx.currentTime, t) * hz)
    }
    while (this.anchors.length > 1 && this.anchors[1].frame <= frame) this.anchors.shift()
    const anchor = this.anchors[0]
    return {
      ...read(anchor, frame, hz, this.song),
      history: historyAt(anchor, frame, hz, this.song),
      p: anchor.p,
    }
  }
}
