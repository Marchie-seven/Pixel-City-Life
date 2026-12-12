// Mix the cues once on the film clock. A seek then replaces just one source.
function mix(context: AudioContext, theme: AudioBuffer, duration: number) {
  const rate = 22050
  const buffer = context.createBuffer(1, rate * duration, rate)
  const samples = buffer.getChannelData(0)
  const melody = theme.getChannelData(0)
  for (let i = 0; i < samples.length; i++) {
    samples[i] = melody[Math.floor(i * theme.sampleRate / rate) % melody.length] * 2.3
  }

  function cue(at: number, length: number, hz: number, volume: number, sweep = 0) {
    const start = Math.round(at * rate)
    for (let j = 0; j < length * rate; j++) {
      const t = j / rate
      const wave = hz ? Math.sin(2 * Math.PI * t * (hz + sweep * t / 2)) : Math.random() * 2 - 1
      samples[start + j] += wave * volume * Math.min(1, t * 250) * (1 - t / length) ** 2
    }
  }
  for (const at of [4.2, 5.3, 11.4, 61.2]) cue(at, .42, 0, .085)
  for (let i = 0; i < 65; i++) cue(28 + i / 3, .18, 152, .16, -440)
  for (const at of [37, 48, 51, 54]) {
    for (let i = 0; i < 60; i++) cue(at + Math.random() * 2, .068, 0, .11)
  }
  for (let i = 0; i < 10; i++) {
    const burst = 49.25 + .82 * i
    cue(burst, .66, 113, .19, -135)
    cue(burst, .54, 0, .15)
  }
  for (const at of [60.7, 61, 63, 65.2, 71, 82, 88, 98, 102]) cue(at, .24, 1530, .064, 2900)
  for (const at of [74.96, 163.3]) cue(at, .21, 130, .27, -490)
  for (const [start, end] of [[65, 70], [75, 161]]) {
    for (let i = start * rate; i < end * rate; i++) {
      const t = i / rate
      samples[i] += .048 * Math.sin(2 * Math.PI * 92 * t + Math.sin(31 * t)) * Math.min(1, t - start, end - t)
    }
  }
  for (const at of [115.5, 129, 172]) {
    for (const hz of [392, 494]) cue(at, 1.6, hz, .105, -16)
    for (let j = 0; j < 14; j++) cue(at + j * .22, .15, 0, .092)
  }
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.tanh(samples[i]) * Math.min(1, (samples.length - i) / (rate * 3))
  }
  return buffer
}

export class Soundtrack {
  private context?: AudioContext
  private source?: AudioBufferSourceNode
  private loading?: Promise<AudioBuffer>
  private revision = 0
  private anchor = 0

  constructor(private duration: number, private position: () => number) { }

  stop() {
    this.revision++
    this.source?.stop()
    this.source?.disconnect()
    this.source = undefined
  }

  async sync(enabled: boolean, playing: boolean) {
    this.stop()
    if (!enabled) return
    const revision = this.revision
    const ctx = this.context ??= new AudioContext()
    // Resume directly inside the user gesture, before any resource loading.
    try {
      await ctx.resume()
      if (!playing || revision !== this.revision) return
      this.loading ??= fetch('./assets/valley-theme.wav')
        .then(response => {
          if (!response.ok) throw new Error('Audio HTTP ' + response.status)
          return response.arrayBuffer()
        })
        .then(data => ctx.decodeAudioData(data))
        .then(theme => mix(ctx, theme, this.duration))
      const buffer = await this.loading
      if (revision !== this.revision || this.position() >= this.duration) return
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(ctx.destination)
      const offset = this.position()
      this.anchor = ctx.currentTime - offset
      source.start(0, offset)
      this.source = source
    } catch (error) {
      if (revision !== this.revision) return
      this.loading = undefined
      throw error
    }
  }

  get time() {
    if (this.source && this.context?.state === 'running') return this.context.currentTime - this.anchor
  }
}

