import { Soundtrack } from './soundtrack'
import './style.css'
import { chapters, duration, MayorFilm, type FilmOptions } from './film'
import { train } from './motion'
import { ease } from '../game/art/appointment'

const button = (id: string) => document.querySelector<HTMLButtonElement>('#' + id)!
const theater = document.querySelector<HTMLElement>('#theater')!
const canvas = document.querySelector<HTMLCanvasElement>('#film')!
const g = canvas.getContext('2d', { alpha: false })!
const mark = document.querySelector<HTMLCanvasElement>('#mark')!.getContext('2d')!
mark.scale(.32, .32)
train(mark, 13, 60, 0)
const title = document.querySelector<HTMLElement>('#title')!
const slider = document.querySelector('input')!
slider.max = String(duration)
const output = document.querySelector('output')!
const music = new Soundtrack(duration, () => time)
const toggle = button('toggle')
const replay = button('replay')
const sound = button('sound')
const full = button('full')
const options: FilmOptions = { onComplete: () => { replay.style.display = 'grid'; if(window.parent!==window && location.search==='?appointment') window.parent.postMessage('mayor-complete',location.origin) } }
const film = new MayorFilm(options)
const paths = {
  play: 'M6 4v16l14-8z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  mute: 'M4 9h4l5-5v16l-5-5H4zM16 10l5 5m0-5-5 5',
  sound: 'M3 9h4l5-5v16l-5-5H3zM15 8q4 4 0 8M18 5q7 7 0 14',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  exit: 'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3'
}
function icon(el: HTMLButtonElement, name: keyof typeof paths, label: string) {
  el.title = label
  el.setAttribute('aria-label', label)
  const solid = name === 'play' || name === 'pause'
  el.innerHTML = '<svg viewBox="0 0 24 24" fill="' + (solid ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="' + paths[name] + '"/></svg>'
}

let time = 0
let start = performance.now()
let playing = true
let audible = false
let frame = 0
let active = -1
let lastSecond = -1
const links = chapters.map(([t, name]) => {
  const link = document.createElement('button')
  link.textContent = name
  link.style.left = t / duration * 100 + '%'
  link.onclick = () => { seek(t + .4); if (!playing) play(true) }
  document.querySelector('nav')!.append(link)
  return link
})
function clock(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2, '0')).join(':')
}
function render() {
  film.draw(g, time)
  slider.value = String(time)
  slider.style.setProperty('--progress', time / duration * 100 + '%')
  if (time >= duration - 8 || title.style.opacity !== '0') {
    const enter = ease(time, duration - 8, duration - 5.8)
    title.style.opacity = String(enter - ease(time, duration - 2.3, duration - .3))
    title.style.transform = 'translateY(' + 12 * (1 - enter) + 'px) scale(' + (.93 + .07 * enter) + ')'
  }
  if (Math.floor(time) !== lastSecond) {
    lastSecond = Math.floor(time)
    output.value = clock(time) + ' / ' + clock(duration)
    const index = chapters.filter(([t]) => time >= t).length - 1
    if (active !== index) {
      links[active]?.classList.remove('active')
      links[index].classList.add('active')
      active = index
    }
  }
}
function animate(now: number) {
  time = Math.min(duration, Math.max(0, music.time ?? (now - start) / 1000))
  render()
  if (time >= duration) {
    play(false)
    options.onComplete?.()
  } else frame = requestAnimationFrame(animate)
}
function seek(seconds: number) {
  time = Math.max(0, Math.min(seconds, duration))
  start = performance.now() - time * 1000
  replay.style.display = 'none'
  updateSound()
  render()
}
function updateSound() {
  icon(sound, audible ? 'sound' : 'mute', audible ? '静音' : '开启声音')
  start = performance.now() - time * 1000
  sound.setAttribute('aria-pressed', String(audible))
  void music.sync(audible, playing).catch(error => {
    console.error(error)
    audible = false
    sound.setAttribute('aria-pressed', 'false')
    icon(sound, 'mute', '声音播放失败，点击重试')
  })
}
function play(enabled: boolean) {
  playing = enabled
  cancelAnimationFrame(frame)
  if (enabled) {
    seek(time >= duration ? 0 : time)
    frame = requestAnimationFrame(animate)
  }
  icon(toggle, enabled ? 'pause' : 'play', enabled ? '暂停' : '播放')
  if (!enabled) music.stop()
}
slider.oninput = () => {
  seek(slider.valueAsNumber)
  if (time >= duration && !playing) options.onComplete?.()
}
toggle.onclick = canvas.onclick = () => play(!playing)
button('skip').onclick = () => {
  seek(duration)
  play(false)
  options.onComplete?.()
}
replay.onclick = () => play(true)
sound.onclick = () => { audible = !audible; updateSound() }
full.onclick = () => document.fullscreenElement ? document.exitFullscreen() : theater.requestFullscreen()
document.onfullscreenchange = () => document.fullscreenElement ? icon(full, 'exit', '退出全屏') : icon(full, 'full', '全屏')
document.onkeydown = e => {
  if (e.code === 'Space') {
    e.preventDefault()
    if (e.repeat) return
    play(!playing)
  } else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
    e.preventDefault()
    seek(time + (e.code === 'ArrowRight' ? 5 : -5))
  } else if (e.code === 'Escape' && document.fullscreenElement) void document.exitFullscreen()
  else if(e.code==='Escape' && location.search==='?appointment' && !e.repeat) button('skip').click()
}
let hideControls = 0
theater.onpointermove = theater.onpointerdown = () => {
  if (!document.fullscreenElement) return
  theater.classList.add('show-controls')
  clearTimeout(hideControls)
  hideControls = window.setTimeout(() => theater.classList.remove('show-controls'), 1800)
}
let autoResume = false
document.onvisibilitychange = () => {
  if (document.hidden) {
    autoResume = playing && location.search==='?appointment'
    if (playing) play(false)
  } else if (autoResume) {
    autoResume = false
    play(true)
  }
}
icon(full, 'full', '全屏')
play(true)
