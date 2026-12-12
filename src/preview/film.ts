import { Homecoming } from './village'
import { Journey } from './journey'
import { buildingSprite, propSprite } from '../game/art/sprites'
import { canvas, oval, poly, rect, type Brush } from '../game/art/pixels'
import { ease } from '../game/art/appointment'
import { chimneys, facade, glow, ink, ivory, line, random, stack, street, millShift } from './streets'
import { Cast, mill, smoke, train } from './motion'

export const duration = 180
export const chapters: [number, string][] = [
  [0, '晋升通知'], [22, '村民庆典'], [58, '次日送别'], [78, '长途赴任'], [124, '工业城镇'], [159, '镇政府']
]
const locations: [number, string][] = [
  [78, '离开故乡'], [86, '晨雾河谷'], [92, '麦穗村'], [101, '松溪村'], [107, '长峡石桥'],
  [111, '赤岩村'], [117, '河港货站'], [124, '蒸汽工厂'], [138, '商贸街'], [147, '市民广场'], [159, '镇政府']
]
export interface FilmOptions {
  village?: string
  // A host can supply a street panorama in film coordinates without exposing save data.
  createStreet?: () => HTMLCanvasElement
  onComplete?: () => void
}

function distance(t: number) {
  if (t < 1) return 0
  if (t < 5) return 8.5 * (t - 1) ** 2
  if (t < 51) return 68 * (t - 3)
  if (t < 55) return 3400 - 8.5 * (55 - t) ** 2
  return 3400
}

function camera(t: number) {
  const car = 150 + distance(t)
  const rise = ease(t, 60, 69)
  const zoom = 1.08 + .28 * ease(t, 1, 6) - .33 * ease(t, 7, 11) + .3 * ease(t, 30, 35)
    - .10 * ease(t, 16, 22) - .12 * ease(t, 38, 44) + .15 * ease(t, 48, 54) - .09 * ease(t, 49, 54) - .79 * rise
  const center = car + 88 - 44 * ease(t, 50, 55) + 26 * ease(t, 56, 60) - 525 * rise
  const cameraY = 241 + 12 * ease(t, 0, 6) - 24 * ease(t, 16, 22) + 20 * ease(t, 29, 34) + 37 * ease(t, 51, 56) - 64 * rise
  return { car, zoom, center, rise, cameraY }
}

function horizon() {
  const strip = canvas(1900, 185)
  const g = strip.getContext('2d')!
  for (let j = 0; j < 3; j++) for (let i = 0; i < 1900; i++) {
    const y = Math.floor(68 + 24 * j + 17 * Math.sin(i * .022 + j) + 9 * Math.cos(i * .043) + 3 * Math.cos(i * .15) + random(i) * 3)
    rect(g, ['#cd9681', '#997e7c', '#606979'][j], i, y, 1, 185 - y)
    if (j === 0 && y < 62) rect(g, '#ffc98e', i, y, 1, Math.floor((63 - y) * .35))
  }
  for (let i = 0; i < 200; i++) {
    const x = i * 10, h = 8 + random(i) * 20
    poly(g, '#455f60', [[x - 7, 154], [x, 154 - h], [x + 8, 154]])
  }
  return strip
}

function skyline() {
  const layer = canvas(3300, 300)
  const g = layer.getContext('2d')!
  rect(g, '#a69b60', 0, 222, 3300, 78)
  for (let i = 0; i < 3300; i += 40) {
    const country = i < 920
    if (country && i % 120 !== 0) continue
    const h = country ? 21 : Math.floor(34 + random(i) * 54)
    rect(g, country ? '#e4b572' : '#776074', i, 239 - h, 39, h)
    poly(g, '#554d5d', [[i - 3, 240 - h], [i + 13, 227 - h], [i + 27, 227 - h], [i + 41, 240 - h]])
    for (let y = 245 - h; y < 232; y += 11) for (let x = i + 3; x < i + 36; x += 8)
      rect(g, random(x + y) > .6 ? '#ffc379' : '#454354', x, y, 4, 6)
  }
  for (const x of [1030, 1070, 1420, 1550, 1580, 1780, 1820, 1900, 2320]) stack(g, x, 100 + Math.floor(random(x) * 55), 100)
  g.globalCompositeOperation = 'source-atop'
  rect(g, '#ffb58040', 0, 0, 3300, 300)
  g.clearRect(0, 0, 3300, 95)
  return layer
}

function rail(g: Brush, start: number, end: number, y: number) {
  rect(g, '#6d5148', start, y, end - start, 12)
  for (let x = start; x < end; x += 8) rect(g, '#352d39', x, y, 4, 11)
  rect(g, '#e5b680', start, y, end - start, 2)
  rect(g, ink, start, y + 7, end - start, 3)
}

function blocks(back = false) {
  const layer = canvas(2800, 350)
  const g = layer.getContext('2d')!
  rect(g, '#8c8656', 0, 140, 2800, 210)
  const tree = propSprite('oak', 0)
  const pine = propSprite('pine', 2)
  for (let j = 0; j < 28; j++) {
    const x = j * 100
    if (j % 6 === 1 || (back && j % 5 === 1)) {
      for (let k = 0; k < 6; k++) g.drawImage(k % 2 ? tree : pine, x + k * 14 - 7, 113 + k % 3 * 20, 65, 78)
      continue
    }
    if (!back && j < 13) {
      facade(g, x, 220, 80, 2, 'mill', j)
      for (let k = 0; k < 3; k++) rect(g, '#694430', x + 3 + k * 27, 196, 23, 24)
    } else facade(g, x, 220, 96, 2 + (j * (back ? 7 : 3) + Math.floor(j / 2)) % 3, j % 4 === 0 ? 'shop' : 'house', j)
    if (j % 2 === 1) g.drawImage(tree, x - 15, 156, 66, 75)
    if (j % 3 === 1) {
      oval(g, '#366055', x + 74, 175, 42, 51)
      oval(g, '#74813c', x + 75, 174, 31, 34)
    }
  }
  rect(g, '#a17b64', 0, 221, 2800, 30)
  rect(g, '#624a47', 0, 250, 2800, 12)
  rect(g, '#417781', 0, 262, 2800, 88)
  for (let j = 0; j < 760; j++) rect(g, j % 3 ? '#68918a' : '#e9b966', j * 197 % 2790, 267 + j * 49 % 82, 4 + j % 14, 2)
  return layer
}

function sky(g: Brush, t: number, c: number, lift: number, industrial: number) {
  const sun = 105 - 42 * ease(t, 0, 14) + 16 * ease(t, 14, 36) - 43 * lift
  const gradient = g.createLinearGradient(0, 0, 0, 165)
  gradient.addColorStop(0, '#577e95')
  gradient.addColorStop(.38, '#e2a180')
  gradient.addColorStop(.76, '#ffcf83')
  gradient.addColorStop(1, '#ffeaaa')
  g.fillStyle = gradient
  g.fillRect(0, 0, 640, 332)
  const sunX = t < 14 ? 92 + 4 * t : 498
  glow(g, sunX, sun, 110, '#ffdb80')
  oval(g, '#fff1b3', sunX - 26, sun - 26, 52, 52)
  for (let j = 0; j < 19; j++) {
    const x = Math.floor((j * 147 + 900 - c * .055 - t * 2) % 900) - 140
    const y = j * 37 % 104
    for (let k = 0; k < 6; k++) {
      const w = 14 + Math.floor(random(k + j) * 47)
      const h = 3 + Math.floor(random(j * k) * 11)
      oval(g, '#ffd19996', x + k * 10, y - h, w, h + 2)
    }
    rect(g, '#ffddb16b', x - 9, y + 4, 95, 2)
  }
  for (let j = 0; j < 6; j++) {
    const x = Math.round((t * 17 + 100 - j * 13) % 750)
    const y = Math.round(48 + Math.sin(t + j) * 5 + j * 2)
    const wing = Math.round(3 * Math.sin(t * 6 + j))
    line(g, ink, x, y, x - 4, y - wing)
    line(g, ink, x, y, x + 4, y - wing)
  }
  g.fillStyle = 'rgba(102,77,82,' + industrial * .25 + ')'
  g.fillRect(0, 0, 640, 180)
}

function fountain(g: Brush, t: number) {
  oval(g, '#885743', 3375, 189, 76, 23)
  oval(g, '#ffe6ab', 3375, 186, 76, 20)
  oval(g, '#598a90', 3381, 188, 64, 14)
  rect(g, '#d69e66', 3409, 166, 9, 30)
  oval(g, ivory, 3396, 163, 34, 8)
  for (let i = 0; i < 26; i++) {
    const u = (t * 1.2 + i / 13) % 1
    rect(g, '#ceecda', Math.round(3413 + (i % 2 ? 1 : -1) * u * 25), Math.round(164 - 58 * u + 86 * u * u), 2, 3)
  }
}

export class MayorFilm {
  private village = new Homecoming()
  private journey = new Journey()
  private front: HTMLCanvasElement
  private hills = horizon()
  private distant = skyline()
  private homes = blocks()
  private back = blocks(true)
  private tree = propSprite('oak', 2)
  private cottage = buildingSprite('cottage', 2, 2)
  private cast = new Cast()
  constructor(private options: FilmOptions = {}) {
    this.front = options.createStreet?.() ?? street()
  }

  draw(g: Brush, t: number) {
    if (t < 78) {
      this.village.draw(g, t, this.cast)
      return
    }
    g.resetTransform()
    g.imageSmoothingEnabled = false
    if (t < 92) this.town(g, t - 78)
    else if (t < 120) this.journey.draw(g, t - 92, this.cast)
    else this.town(g, t - 106)
    this.titles(g, t)
  }

  private town(g: Brush, t: number) {
    // The street stays in world coordinates throughout the ascent. Only the
    // distant hills and the layers revealed by the crane use separate depth.
    const { car, center, zoom, rise, cameraY } = camera(t)
    const left = center - 320 / zoom, right = center + 320 / zoom
    const industrial = ease(t, 16, 22) - ease(t, 29, 34)
    g.resetTransform()
    g.imageSmoothingEnabled = false
    sky(g, t, center, rise, industrial)
    g.save()
    g.translate(0, Math.round(-30 * rise))
    g.drawImage(this.hills, -Math.round(center * .21), 0)
    rect(g, '#af9d5d', 0, 151, 640, 230)
    for (let j = 0; j < 12; j++) rect(g, j % 2 ? '#d6a853' : '#908e51', 0, 147 + j * 4, 640, 3)
    const horizonX = Math.round(center * .52)
    const distantZoom = 1 - .55 * rise
    g.save()
    g.translate(320, 173 - 13 * rise)
    g.scale(distantZoom, distantZoom)
    g.translate(-horizonX, -242)
    g.drawImage(this.distant, 0, 0)
    for (const x of [1030, 1070, 1420, 1550, 1580, 1780, 1820, 1900, 2320]) {
      if (Math.abs(x - horizonX) < 350 / distantZoom) smoke(g, x, 100 + Math.floor(random(x) * 55), t + x)
    }
    g.restore()
    g.restore()
    g.save()
    g.translate(320, Math.round(cameraY))
    g.scale(zoom, zoom)
    g.translate(-center, -252)
    if (rise > 0) {
      g.save()
      g.globalAlpha = ease(rise, .12, .78)
      if (rise > .35) {
        g.save()
        g.globalAlpha = ease(rise, .35, .9)
        rect(g, '#899359', 1890, -185, 2440, 135)
        for (let i = 0; i < 21; i++) {
          const x = 1880 + i * 124
          for (let j = 0; j < 9; j++) {
            rect(g, i % 2 ? '#d0af61' : '#bbb665', x, -180 + j * 8, 117, 6)
          }
          const terrace = Math.floor(random(i * 9) * 70)
          if (random(i + 28) > .52) g.drawImage(this.cottage, x, -224 + terrace, 48, 52)
          for (let j = 0; j < Math.floor(random(i + 14) * 7); j++) {
            const size = Math.floor(32 + random(j + i) * 30)
            g.drawImage(this.tree, x + 27 + j * 16, -198 + terrace + j * 8, size, size)
          }
        }
        g.restore()
      }
      g.translate(0, Math.round(121 * (1 - rise)))
      g.drawImage(this.back, 1800, -178)
      for (let a = 2020; a < 4300; a += 560) {
        rect(g, '#5c4844', a, 58, 44, 101)
        for (let j = 0; j < 12; j++) rect(g, '#ad8060', a + 3, 60 + j * 8, 38, 7)
      }
      rail(g, 1900, 4400, 46)
      train(g, 2210 + (t - 60) * 110, 36, t)
      g.restore()
    }
    g.save()
    g.translate(millShift, 0)
    if (right > 2100 + millShift && left < 2510 + millShift) {
      rect(g, '#54444a', 2140, 151, 365, 35)
      rail(g, 2140, 2500, 146)
      g.save()
      g.beginPath()
      g.rect(2100, -120, 400, 290)
      g.clip()
      if (t > 20 && t < 30) train(g, 2110 + (t - 23) * 112, 136, t)
      g.restore()
    }
    g.restore()
    g.drawImage(this.front, -400, 0)
    g.save()
    g.translate(millShift, 0)
    for (const [x, y] of chimneys) if (x + millShift > left && x + millShift < right + 95) smoke(g, x, y, t + x)
    for (const x of [2060, 2535, 2720]) if (x + millShift > left - 50 && x + millShift < right + 50) mill(g, x, t)
    g.restore()
    if (right > 3360) fountain(g, t)
    if (right > 568 && left < 806) for (let j = 0; j < 28; j++) {
      const x = 575 + Math.round((t * 23 + j * 67) % 202)
      rect(g, '#ffd58c', x, j % 2 ? 165 + j : 302 + j, 11, 1)
    }
    this.cast.streetLife(g, t, left, right)
    if (car < 1300 && t > 1 && (car < 566 || car > 820)) for (let j = 0; j < 10; j++) {
      const u = (t + j / 10) % 1
      oval(g, '#fcd69885', Math.round(car - 33 - 72 * u), Math.round(253 - 12 * u), 4 + j, 4)
    }
    this.cast.car(g, car, 258, t, true)
    this.cast.arrival(g, t)
    for (const [initial, speed] of [[1300, 32], [2200, 26], [3600, 37], [4740, 29], [5640, 34]]) {
      const x = initial - t * speed
      if (x > left - 60 && x < right + 60) this.cast.wagon(g, x, 280 + Math.round(21 * ease(x, 1250, 1530)), t)
    }
    for (const start of [3700, 4980, 6700]) {
      const x = start - t * 68
      if (x < left - 90 || x > right + 90) continue
      g.save()
      g.translate(Math.round(x), 286)
      g.scale(-.84, .84)
      this.cast.car(g, 0, 0, t)
      g.restore()
    }
    if (right > 550 && left < 820) {
      rect(g, ink, 554, 283, 254, 6)
      for (let x = 554; x < 810; x += 36) rect(g, '#624337', x, 280, 5, 12)
    }
    for (let i = Math.floor(left / 118); i <= (right + 26) / 118; i++) {
      const x = i * 118
      if (x > 550 && x < 808) continue
      if (x < 1240) {
        rect(g, '#533b37', x, 301, 6, 40)
        rect(g, '#87543c', x, 305, Math.min(118, (x < 550 ? 554 : 1240) - x), 7)
        rect(g, ivory, x, 305, Math.min(118, (x < 550 ? 554 : 1240) - x), 1)
      } else {
        if (x > 3470 && x < 3710 || i % 2 === 0) continue
        rect(g, ink, x, 266, 4, 62)
        rect(g, ink, x - 4, 262, 12, 12)
        rect(g, ivory, x - 2, 263, 8, 9)
        glow(g, x + 2, 267, 23)
        rect(g, ink, x - 2, 321, 8, 8)
      }
    }
    if (rise > 0) {
      rect(g, '#7e8147', 1800, 351, 2700, 122)
      for (let a = 1900; a < 4400; a += 54) g.drawImage(this.tree, a, 316 + a % 27, 78, 90)
      g.drawImage(this.homes, 1700, 285)
      rail(g, 1800, 4350, 529)
      train(g, 2130 + (t - 60) * 83, 519, t)
    }
    g.restore()
    if (t < 14) rect(g, 'rgba(144,200,220,.13)', 0, 0, 640, 332)
  }

  private titles(g: Brush, t: number) {
    const chapter = locations.find(([start]) => t >= start && t < start + 4)
    g.save()
    if (chapter) {
      const dt = t - chapter[0]
      g.globalAlpha = ease(dt, 0, .6) - ease(dt, 3, 4)
      g.fillStyle = '#142734bb'
      g.fillRect(0, 16, 112, 33)

      const name = chapter[0] === 78 && this.options.village ? this.options.village : chapter[1]
      g.font = 'bold 17px "Microsoft YaHei", sans-serif'
      g.fillStyle = '#fff1c6'
      g.fillText(name, 26, 40, 80)
      rect(g, '#ffd27a', 14, 25, 3, 15)
    }
    g.globalAlpha = 1
    const fade = Math.min(1, 1 - ease(t, 78, 78.65) + ease(t, duration - 2, duration) + 1 - ease(Math.min(Math.abs(t - 92), Math.abs(t - 120)), 0, .65))
    rect(g, 'rgba(15,23,34,' + fade + ')', 0, 0, 640, 332)
    g.restore()
  }
}
