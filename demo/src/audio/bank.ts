// Small deterministic one-shot synthesizer. Pitch and decay are tied
// to the device sample rate only, never to the exercise BPM.
export function bank(hz: number) {
  let seed = 3102
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1
  const sin = (phase: number) => Math.sin(phase * 2 * Math.PI)
  function render(duration: number, sample: (t: number) => number) {
    const out = new Float32Array(Math.ceil(duration * hz))
    for (let i = 0; i < out.length; i++) {
      const t = i / hz
      out[i] = sample(t) * Math.min(1, t * 6000, (duration - t) * 150)
    }
    return out
  }
  function shell(f: number, decay: number) {
    return render(0.85, (t) => {
      const phase = f * (t + 0.006 * (1 - Math.exp(-t * 55)))
      return (
        0.42 *
          (sin(phase) + 0.4 * sin(1.55 * phase) * Math.exp(-12 * t) + 0.15 * sin(2.1 * phase)) *
          Math.exp(-decay * t) +
        noise() * 0.26 * Math.exp(-105 * t)
      )
    })
  }
  function metal(duration: number, f: number, ring: number) {
    let last = 0,
      high = 0
    return render(duration, (t) => {
      const n = noise()
      high = 0.48 * high + n - last
      last = n
      const modes =
        sin(f * t) + sin(1.471 * f * t) + sin(2.117 * f * t) + sin(3.232 * f * t) + sin(4.357 * f * t)
      const shimmer = high * (0.14 + 0.17 * Math.exp(-65 * t)) + 0.033 * modes * ring
      return (
        shimmer * Math.exp((-5.4 * t) / duration) + 0.065 * sin(f * t * 0.681) * ring * Math.exp(-16 * t)
      )
    })
  }
  const click = (f: number) => render(0.07, (t) => 0.39 * sin(t * f) * Math.exp(-94 * t))
  let prev = 0
  return {
    kick: render(
      0.58,
      (t) =>
        0.86 * sin(49 * t + 2.35 * (1 - Math.exp(-63 * t))) * Math.exp(-10 * t) +
        0.38 * noise() * Math.exp(-203 * t),
    ),
    snare: render(0.46, (t) => {
      const n = noise(),
        wire = n - 0.47 * prev
      prev = n
      return (
        0.4 * wire * Math.exp(-16 * t) +
        0.43 * sin(179 * t + 0.38 * (1 - Math.exp(-77 * t))) * Math.exp(-26 * t) +
        0.17 * sin(329 * t) * Math.exp(-18 * t)
      )
    }),
    rack1: shell(155, 8),
    rack2: shell(122, 7.2),
    floor: shell(88, 6.8),
    hat: metal(0.16, 3481, 0.58),
    hatPedal: metal(0.088, 2712, 0.38),
    ride: metal(1.12, 2310, 1.25),
    crashL: metal(1.67, 1266, 0.6),
    crashR: metal(2.05, 985, 0.75),
    openHat: metal(1.25, 3481, 0.6),
    tick: click(1120),
    accent: click(1630),
  }
}
