import type { Settings } from '../types/game'

const base = import.meta.env.BASE_URL + 'assets/'
export class ValleyAudio {
  private music = new Audio(base + 'valley-theme.wav')
  private ambient = new Audio(base + 'riverbank.wav')
  private effect = new Audio(base + 'step-note.wav')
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
  ping(yes: boolean) {
    if (!this.started || this.effect.volume === 0) return
    this.effect.playbackRate = yes ? 1 : .58
    this.effect.currentTime = 0
    void this.effect.play().catch(() => {})
  }
  stop() { this.started = false; this.music.pause(); this.ambient.pause(); this.effect.pause() }
}

