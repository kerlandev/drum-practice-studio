import type { Anchor, Timing } from './clock.ts'

// Four synchronous PCM planes. A single overlap position applies to both stems and
// both channels. Each hop starts from the absolute transport, never the last match.
export class Stems {
  private cursor = -1
  private outgoing = -1
  private last = -1
  private age = 0
  private hop: number
  private hz: number
  private channels: Float32Array[]
  private d = 1
  private b = 1

  constructor(channels: Float32Array[], hz: number) {
    this.channels = channels
    this.hz = hz
    this.hop = Math.round(0.018 * hz)
  }

  reset() {
    this.last = this.cursor = this.outgoing = -1
  }

  // Normalized correlation against the continuing full mix, independent of gain.
  private match(at: number, start: number, end: number) {
    const [l, , r] = this.channels
    const prev = this.cursor
    const limit = Math.round(0.008 * this.hz)
    if (prev + this.hop >= end || at + this.hop >= end) return at
    let best = at,
      high = -Infinity
    const scan = (a: number, b: number, step: number) => {
      for (let k = Math.max(a, start); k <= Math.min(b, end - this.hop); k += step) {
        let dot = 0,
          energy = 1e-12,
          ref = 1e-12
        for (let i = 0; i < this.hop; i += 12) {
          const v = l[prev + i] + r[prev + i],
            w = l[k + i] + r[k + i]
          dot += v * w
          energy += w * w
          ref += v * v
        }
        const score = dot / Math.sqrt(energy * ref) - (0.025 * Math.abs(k - at)) / limit
        if (score > high) {
          best = k
          high = score
        }
      }
    }
    scan(at - limit, at + limit, 6)
    scan(best - 6, best + 6, 1)
    return best
  }

  render(out: Float32Array[], frame: number, anchor: Anchor, song: Timing) {
    const { p, running } = anchor
    if (!running) return
    const [dl, dr, bl, br] = this.channels
    const hz = this.hz,
      rate = p.bpm / song.referenceBpm
    const lo = p.loop ? p.a * hz : 0,
      hi = p.loop ? p.b * hz : anchor.previewEnd !== undefined ? anchor.previewEnd * hz : dl.length
    const start = Math.ceil(lo - 1e-6),
      end = Math.min(dl.length, Math.ceil(hi - 1e-6))
    const gainD = p.drums ?? 1,
      gainB = p.backing ?? 1
    for (let i = 0; i < out[0].length; i++) {
      const elapsed = (frame + i - anchor.frame) * rate - anchor.lead * hz
      if (elapsed < -1e-6) continue
      const raw = anchor.start * hz + elapsed
      if (!p.loop && raw >= hi) break
      const source = p.loop ? raw - Math.floor((raw - lo + 1e-6) / (hi - lo)) * (hi - lo) : raw
      const pos = Math.min(end - 1, Math.max(start, Math.round(source)))
      if (this.last < 0 || source < this.last || rate === 1) {
        this.cursor = pos
        this.outgoing = -1
        this.age = 0
        if (this.last < 0) {
          this.d = gainD
          this.b = gainB
        }
      } else if (this.age >= this.hop || this.cursor >= end) {
        const k = this.match(pos, start, end)
        this.outgoing = this.cursor
        this.cursor = k
        this.age = 0
      }
      this.last = source
      this.d += (gainD - this.d) * 0.01
      this.b += (gainB - this.b) * 0.01
      const k = this.cursor++,
        j = this.outgoing
      let l = this.d * dl[k] + this.b * bl[k],
        r = this.d * dr[k] + this.b * br[k]
      if (j >= 0 && j < end) {
        const blend = 0.5 + 0.5 * Math.cos((Math.PI * this.age) / this.hop)
        l += (this.d * dl[j] + this.b * bl[j] - l) * blend
        r += (this.d * dr[j] + this.b * br[j] - r) * blend
        this.outgoing++
      }
      this.age++
      out[0][i] += l * p.volume
      out[1][i] += r * p.volume
    }
  }
}
