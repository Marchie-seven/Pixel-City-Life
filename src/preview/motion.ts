import { sole, walkFrame } from './footwork'
import { gesture } from './gesture'
import { oval, poly, rect, type Brush } from '../game/art/pixels'
import { actorSprite } from '../game/art/sprites'
import { crate, glow, ink, ivory, line, random, teal, millShift, shopShift } from './streets'

export function wheel(g: Brush, x: number, y: number, r: number, angle: number, wood = false) {
  oval(g, ink, x - r, y - r, r * 2 + 1, r * 2 + 1)
  oval(g, wood ? '#a05f3f' : '#856554', x - r + 2, y - r + 2, r * 2 - 3, r * 2 - 3)
  for (let i = 0; i < 6; i++) {
    const a = angle + i * Math.PI / 3
    line(g, ink, x, y, x + Math.cos(a) * (r - 1), y + Math.sin(a) * (r - 1), r > 10 ? 2 : 1)
  }
  rect(g, ivory, x - 1, y - 1, 3, 3)
}

export function smoke(g: Brush, x: number, y: number, t: number, steam = false) {
  for (let j = 0; j < 12; j++) {
    const u = (t * .38 + j / 12) % 1
    const size = Math.round(6 + 24 * u)
    g.globalAlpha = (1 - u) * .76
    oval(g, steam ? '#fff2cf' : '#5a4c51', Math.round(x - size / 2 - u * u * 71 + Math.sin(u * 10 + x) * 4), Math.round(y - u * 64 - size / 2), size, size)
  }
  g.globalAlpha = 1
}

export function mill(g: Brush, x: number, t: number) {
  rect(g, ink, x - 29, 160, 68, 47)
  for (let i = 0; i < 3; i++) {
    rect(g, '#ab7452', x + 8 * i, 138, 6, 55)
    rect(g, '#efad67', x + 8 * i, 138, 2, 55)
    rect(g, ink, x + 8 * i - 1, 138, 8, 3)
  }
  const angle = t * 3
  wheel(g, x - 12, 183, 21, angle, true)
  const crankX = x - 12 + Math.cos(angle) * 12, crankY = 183 + Math.sin(angle) * 12
  line(g, '#d6a16c', crankX, crankY, x + 23 + Math.cos(angle) * 9, 183, 4)
  rect(g, '#7d9691', Math.round(x + 19 + Math.cos(angle) * 9), 179, 12, 11)
  if (t % 3 < 1) smoke(g, x + 5, 135, t, true)
}

export function train(g: Brush, x: number, y: number, t: number) {
  g.save()
  g.translate(Math.round(x), y)
  for (let i = 0; i < 5; i++) {
    const a = -77 - i * 70
    rect(g, ink, a, 0, 70, 5)
    rect(g, i % 2 ? '#854638' : teal, a, -20, 65, 21)
    for (let b = 2; b < 63; b += 10) rect(g, '#cf9859', a + b, -18, 2, 16)
    if (i % 2) {
      for (let j = 0; j < 3; j++) crate(g, a + 5 + j * 17, -31)
    } else rect(g, ink, a - 1, -23, 67, 4)
    wheel(g, a + 10, 5, 6, t * 7)
    wheel(g, a + 54, 5, 6, t * 7)
  }
  rect(g, ink, -12, -6, 94, 10)
  rect(g, '#ad4534', -11, 0, 94, 4)
  rect(g, ink, -10, -43, 32, 38)
  rect(g, teal, -7, -40, 26, 32)
  rect(g, ivory, -4, -37, 14, 14)
  rect(g, ink, -14, -46, 40, 5)
  rect(g, ink, 20, -30, 53, 22)
  rect(g, '#486467', 21, -27, 50, 4)
  for (const a of [24, 44, 65]) rect(g, '#d89d53', a, -29, 3, 20)
  rect(g, ink, 57, -49, 9, 23)
  rect(g, ink, 54, -52, 15, 6)
  rect(g, ivory, 73, -24, 5, 6)
  for (const a of [1, 22, 43, 65]) wheel(g, a, 2, 9, t * 7)
  line(g, '#dcb989', 1 + 4 * Math.cos(t * 7), 2 + 4 * Math.sin(t * 7), 46 + 4 * Math.cos(t * 7), 2 + 4 * Math.sin(t * 7), 3)
  smoke(g, 59, -54, t, true)
  g.restore()
}

const people = ['mira', 'theo', 'oren', 'ada', 'finn', 'bea', 'jun', 'iris', 'sol', 'nora']
const colors = ['#b75947', '#5a7282', '#916244', '#775a75', '#2b7973', '#ab7142', '#497184', '#c5864f', '#535769', '#967253']
// Keep the painted blocks and their moving props aligned when the route changes.
function districtX(x: number) {
  if (x >= 1980 && x < 2810) return x + millShift
  if (x >= 1360 && x < 1980) return x + shopShift
  return x
}

export class Cast {
  private hero = (['right', 'up', 'down'] as const).map(dir => Array.from({ length: 4 }, (_, i) => actorSprite(dir, i, '#768c96', true)))
  private sprites = people.map((id, k) => (['right', 'left', 'down'] as const).map(dir => Array.from({ length: 5 }, (_, i) => actorSprite(dir, i, colors[k], false, id))))
  private extras = Array.from({ length: 149 }, (_, i) => {
    const x = i < 8 ? 70 + i * 155 : 1260 + (i - 8) * 22
    const type = i % 7
    return { x, type, pace: .45 + random(i) * .7, offset: random(i * 5) * 6, y: 211 + Math.floor(random(i * 3) * 15), id: Math.floor(random(i + 18) * 10) }
  }).sort((a, b) => a.y - b.y)

  streetLife(g: Brush, t: number, left: number, right: number) {
    for (const { x, y, type, id, pace, offset } of this.extras) {
      if (districtX(x) < left - 110 || districtX(x) > right + 110 || (x > 3500 && x < 3670) || (x > 510 && x < 840)) continue
      const industry = x > 1980 && x < 2800
      const carrying = industry ? type % 2 === 0 : type === 3 && x > 1250 && x < 2000
      const phase = t * pace + offset
      const trip = phase % 14
      const back = trip >= 7
      const run = Math.min(1, trip % 7 / 5)
      const dist = carrying ? 88 : 67
      const move = type > 1 || carrying
      const position = districtX(x) + (move ? Math.round(((back ? 1 - run : run) - .5) * dist) : 0)
      const idle = !move || run === 1
      const dir = move ? (idle ? 2 : back ? 1 : 0) : type
      const step = idle ? (phase % 3 < .13 ? 4 : 0) : walkFrame(run * dist, 27)
      const bob = idle && Math.sin(phase * 3) > .7 ? 1 : 0
      const child = x > 3010 && x < 3170 && type % 2 === 1
      const talk = idle && !carrying ? { right: [.7, 1.55 + .55 * Math.sin(phase * 4)] as [number, number] } : undefined
      gesture(g, this.sprites[id][dir][step], colors[id], position - 10, y - (child ? 18 : 24) + bob, child ? 15 : 20, child ? 20 : 27, talk)
      if (carrying && !back && trip < 5.6) {
        const lift = Math.min(1, trip * 3, (5.6 - trip) * 3)
        crate(g, position + 1, y - 12 - Math.round(6 * lift) + bob)
      }
    }
    for (const [base, id] of [[1514, 0], [1810, 1], [3110, 5], [3390, 6], [3700, 9]]) {
      const x = districtX(base)
      if (x < left - 30 || x > right + 30) continue
      const talk = t * 2 + x
      for (let i = 0; i < 2; i++) {
        const nod = Math.sin(talk + 3 * i)
        const index = (id + i) % 10
        const arm: [number, number] = [.6, 1.6 + .7 * nod]
        gesture(g, this.sprites[index][i][nod > .97 ? 4 : 0], colors[index], x - 9 + i * 18, 197 + (nod > .6 ? 1 : 0), 19, 26, i ? { left: arm } : { right: arm })
      }
    }
    for (const a of [1430, 1710, 1880].map(districtX)) {
      if (a < left - 60 || a > right) continue
      g.drawImage(this.sprites[9][2][Math.floor(t * 1.6) % 2], a + 7, 183, 20, 27)
      rect(g, '#824333', a, 205, 47, 11)
      rect(g, '#ffbc5b', a, 205, 47, 2)
      const pick = (Math.sin(t * 2 + a) + 1) * .5
      rect(g, '#db5b30', a + Math.round(20 + pick * 9), Math.round(202 - pick * 5), 5, 4)
      g.drawImage(this.sprites[a % 7][1][pick > .93 ? 4 : 0], a + 24, 192, 22, 29)
    }
  }

  car(g: Brush, x: number, y: number, t: number, official = false, boarding?: { occupied: boolean; door: number; moving: boolean }) {
    const moving = boarding?.moving ?? (!official || t > 1 && t < 55)
    const color = official ? '#185052' : '#974731'
    g.save()
    g.translate(x, y)
    oval(g, '#37263966', -42, -4, 89, 8)
    const bob = moving ? Math.floor(t * 7) % 2 : 0
    g.save()
    g.translate(0, bob)
    rect(g, ink, -38, -24, 75, 16)
    rect(g, ink, -30, -43, 45, 23)
    rect(g, ink, -32, -45, 49, 4)
    rect(g, '#cc955d', -31, -45, 46, 1)
    rect(g, color, -28, -41, 41, 31)
    rect(g, '#a4b7ac', -26, -39, 18, 15)
    rect(g, '#9fb6b0', -5, -39, 16, 15)
    if (official && (boarding?.occupied ?? t < 55)) g.drawImage(this.hero[0][0], 1, 0, 19, 14, -26, -38, 18, 14)
    g.drawImage(this.sprites[1][0][0], 0, 0, 22, 14, -6, -38, 17, 14)
    rect(g, color, -36, -22, 70, 11)
    rect(g, '#488077', 15, -23, 19, 3)
    rect(g, '#e4ac5c', -32, -23, 67, 1)
    rect(g, ivory, -25, -20, 4, 1)
    rect(g, '#a36839', 34, -23, 3, 14)
    for (let j = 0; j < 4; j++) rect(g, ink, 18 + j * 3, -20, 1, 6)
    rect(g, ink, -41, -10, 82, 4)
    rect(g, ivory, 36, -21, 5, 5)
    glow(g, 39, -19, 13)
    if (official) {
      rect(g, ivory, 30, -38, 1, 15)
      rect(g, '#a4372b', 19, -38 + bob, 11, 7)
      rect(g, ivory, 26, -36 + bob, 2, 3)
    } else {
      crate(g, -47, -30)
      crate(g, -62, -30)
      rect(g, ink, -65, -16, 33, 7)
    }
    g.restore()
    for (const a of [-26, 25]) wheel(g, a, -8, 9, official ? x / 9 : t * 8)
    if (official && (boarding ? boarding.door > 0 : t >= 55 && t < 57.3)) {
      const open = boarding?.door ?? Math.min(1, (t - 55) * 2, (57.3 - t) * 2)
      const w = Math.round(open * 16)
      rect(g, ink, -28, -40, 20, 31)
      if (t >= 55.4 && t < 55.65) g.drawImage(this.hero[2][0], -27, -39, 18, 25)
      rect(g, teal, -27 + w, -40, 19 - w, 30)
      rect(g, '#9fb6b0', -27 + w, -38, 18 - w, 14)
      if (boarding?.occupied || t < 55.4) g.drawImage(this.hero[0][0], 1, 0, 19, 14, -26, -38, 18, 14)
    }
    g.restore()
  }

  arrival(g: Brush, t: number) {
    if (t < 55.65) return
    const out = Math.min(1, (t - 55.6) / .72)
    const stride = Math.min(1, Math.max(0, (t - 56.6) / 3.2))
    const x = Math.round(3533 + Math.min(1, stride / .75) * 86)
    const y = Math.round(247 + out * 27 - 47 * Math.max(0, (stride - .75) * 4))
    const dir = out < 1 ? 2 : stride > .75 ? 1 : 0
    const height = Math.round(27 + Math.max(0, y - 227) * .07)
    const width = Math.round(height * 22 / 29)
    const distance = out * 27 + x - 3533 + 47 * Math.max(0, (stride - .75) * 4)
    const frame = stride === 1 || out === 1 && stride === 0 ? 0 : walkFrame(distance, 29)
    g.drawImage(this.hero[dir][frame], x - Math.round(width / 2), y - Math.round(height * sole), width, height)
  }

  wagon(g: Brush, x: number, y: number, t: number) {
    g.save()
    g.translate(Math.round(x), y)
    oval(g, '#402e4066', -48, -3, 104, 6)
    for (let j = 0; j < 3; j++) crate(g, j * 15, -30)
    rect(g, '#693b31', -8, -23, 57, 13)
    rect(g, '#cc8549', -9, -23, 58, 3)
    g.drawImage(this.sprites[2][1][0], -9, -42, 19, 25)
    wheel(g, 3, -8, 9, -t * 4, true)
    wheel(g, 38, -8, 9, -t * 4, true)
    line(g, ink, -34, -17, 4, -13, 2)
    const bob = Math.round(Math.sin(t * 9))
    oval(g, '#864733', -44, -26 + bob, 32, 15)
    poly(g, '#81432f', [[-45, -16], [-50, -35 + bob], [-43, -36 + bob], [-32, -19]])
    rect(g, '#623532', -55, -35 + bob, 13, 8)
    rect(g, ink, -48, -39 + bob, 3, 6)
    rect(g, ivory, -51, -33 + bob, 2, 2)
    for (let j = 0; j < 4; j++) {
      const a = j % 2 ? -38 : -18
      line(g, j < 2 ? ink : '#794433', a, -15, a + Math.sin(t * 9 + j * 2) * 6, -3 + Math.cos(t * 9 + j * 2) * 2, 3)
    }
    line(g, ink, -54, -28, 0, -27, 1)
    g.restore()
  }
}
