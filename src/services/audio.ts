import type { Settings } from '../types/game'

const base = import.meta.env.BASE_URL + 'assets/'
export class ValleyAudio {
  private music = new Audio(base + 'valley-theme.wav')
  private ambient = new Audio(base + 'riverbank.wav')
  private effect = new Audio(base + 'step-note.wav')
  private synth?: AudioContext
  private started = false

  constructor() {
    this.music.loop = true
    this.ambient.loop = true
    this.music.preload = 'none'
    this.ambient.preload = 'none'
    this.effect.preload = 'auto'
  }
  start() {
    if (this.started) return
    this.started = true
    void this.music.play().catch(() => { this.started = false })
    void this.ambient.play().catch(() => {})
  }
  set(settings: Settings) {
    this.music.volume = settings.music
    this.ambient.volume = settings.ambient
    this.effect.volume = settings.effects
  }
  cinematic(active: boolean, settings: Settings) {
    this.set(settings)
    if (active) { this.ambient.volume = 0; this.music.volume = 0 }
  }
  ping(yes: boolean) {
    if (!this.started || this.effect.volume === 0) return
    this.effect.playbackRate = yes ? 1 : .58
    this.effect.currentTime = 0
    void this.effect.play().catch(() => {})
  }
  reward() {
    const volume = this.effect.volume
    if (!this.started || volume === 0) return
    if (typeof AudioContext === 'undefined') { this.ping(true); return }
    const context = this.synth ??= new AudioContext()
    void context.resume().catch(() => {})
    for (const [i, pitch] of [523.25, 659.25, 783.99, 1046.5].entries()) {
      const time = context.currentTime + i * .07
      const note = context.createOscillator()
      const envelope = context.createGain()
      note.type = 'sine'
      note.frequency.value = pitch
      envelope.gain.setValueAtTime(.001, time)
      envelope.gain.linearRampToValueAtTime(volume * .15, time + .035)
      envelope.gain.exponentialRampToValueAtTime(.001, time + .25)
      note.connect(envelope).connect(context.destination)
      note.start(time)
      note.stop(time + .26)
    }
  }
  stop() {
    this.started = false
    this.music.pause(); this.ambient.pause(); this.effect.pause()
    if (this.synth) { void this.synth.close().catch(() => {}); this.synth = undefined }
  }
}
