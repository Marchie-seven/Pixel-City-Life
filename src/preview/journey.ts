import { walkFrame } from './footwork'
import { canvas, rect, oval, poly, type Brush } from '../game/art/pixels'
import { actorSprite, propSprite, buildingSprite } from '../game/art/sprites'
import { ease } from '../game/art/appointment'
import { ink, ivory, teal, line, glow, random, crate, stack } from './streets'
import { Cast, smoke, train, wheel } from './motion'

function valley() {
  const layer = canvas(3700, 376)
  const g = layer.getContext('2d')!
  g.imageSmoothingEnabled = false
  g.translate(400, 0)
  const rocks = Array.from({ length: 5 }, (_, i) => propSprite('rock', i))
  const pine = propSprite('pine', 0), oak = propSprite('oak', 1)
  const hut = buildingSprite('cottage', 2, 2), barn = buildingSprite('farm', 3, 2)
  rect(g, '#85954b', -400, 149, 3700, 230)
  for (let j = -400; j < 3300; j += 34) {
    const h = Math.floor(44 + random(j) * 53)
    g.drawImage(j % 3 ? pine : oak, j, 170 - h, 58, h)
  }
  for (let x = -400; x < 850; x += 87) for (let j = 0; j < 10; j++) {
    const y = 150 + j * 7
    rect(g, '#b47c3d', x, y, 85, 6)
    rect(g, x % 2 ? '#f7cb59' : '#dba348', x, y, 85, 3)
    for (let a = 0; a < 85; a += 5) rect(g, ivory, x + a, y - 2, 2, 4)
  }
  for (const x of [95, 225, 395, 1060, 1310, 1430, 2020, 2350, 2450]) {
    g.drawImage(x === 95 || x === 1310 ? barn : hut, x, 110, 96, 98)
    if (x > 990) g.drawImage(pine, x - 37, 123, 64, 85)
  }
  // Flour mill, pasture and split-rail fences.
  poly(g, '#dcab72', [[303, 204], [320, 118], [349, 118], [364, 204]])
  poly(g, '#9f4833', [[303, 123], [334, 93], [366, 123]])
  rect(g, ink, 325, 181, 14, 23)
  rect(g, '#99a65a', 505, 152, 367, 72)
  for (let x = 505; x < 867; x += 23) {
    rect(g, '#8e5338', x, 198, 4, 22)
    rect(g, '#edc289', x, 204, 23, 4)
  }
  for (let i = 0; i < 25; i++) {
    const x = 860 + i * 14
    const h = 94 + Math.floor(random(i) * 87)
    if (x < 1040 || x > 1150) g.drawImage(pine, x, 207 - h, 86, h)
  }
  for (let i = 0; i < 4; i++) {
    const x = 1170 + i * 33
    for (let j = 0; j <= i; j++) {
      rect(g, '#704330', x, 196 - 11 * j, 39, 12)
      rect(g, '#ac6536', x, 197 - 11 * j, 35, 3)
      oval(g, ivory, x + 30, 196 - 11 * j, 12, 12)
      oval(g, '#b97948', x + 33, 199 - 11 * j, 6, 6)
    }
  }
  for (let j = 0; j < 8; j++) {
    const x = 1870 + j * 95
    const top = Math.floor(18 + random(j) * 84)
    poly(g, '#676073', [[x - 125, 163], [x, top], [x + 110, 163]])
    poly(g, '#968790', [[x - 125, 163], [x, top], [x - 25, top + 70]])
  }
  for (let j = 0; j < 45; j++) {
    const x = 1850 + j * 16
    if (x < 2010 || x > 2120 && x < 2330) g.drawImage(rocks[j % 5], x, 154 + random(j) * 40, 34, 35)
  }
  for (const x of [2020, 2350, 2450]) g.drawImage(hut, x, 110, 94, 97)
  oval(g, '#493846', 2134, 126, 95, 103)
  oval(g, '#221e2b', 2149, 143, 65, 88)
  for (const x of [2149, 2205]) rect(g, '#976040', x, 147, 9, 66)
  rect(g, '#bf8651', 2140, 145, 84, 12)
  for (const x of [2260, 2307]) {
    line(g, ink, x, 201, 2284, 81, 6)
    line(g, '#ce8946', x, 201, 2284, 81, 2)
  }
  for (let j = 0; j < 4; j++) rect(g, ink, 2261 + j * 4, 190 - j * 22, 50 - j * 8, 4)
  line(g, ink, 2284, 69, 2370, 162, 2)
  rect(g, '#706360', 2110, 211, 156, 19)
  for (let x = 2110; x < 2266; x += 9) rect(g, '#4b3736', x, 211, 4, 11)
  rect(g, ink, 2110, 211, 156, 2)
  rect(g, ink, 2110, 218, 156, 2)
  for (const x of [2580, 2650, 2980]) stack(g, x, 54 + x % 39, 93 - x % 39)
  rect(g, '#856958', 2530, 147, 765, 49)
  for (let x = 2530; x < 3300; x += 13) rect(g, '#504349', x, 146, 7, 9)
  rect(g, ink, 2530, 146, 770, 3)
  for (let j = 0; j < 30; j++) {
    rect(g, '#664b45', 2530 + j * 26, 155, 25, 30)
    rect(g, '#9c7358', 2532 + j * 26, 160, 20, 25)
  }
  for (let i = 0; i < 14; i++) crate(g, 2705 + i % 7 * 16, 191 - 14 * Math.floor(i / 7))
  rect(g, '#af8053', -400, 230, 3700, 66)
  rect(g, '#d2a265', -400, 236, 3700, 52)
  for (let i = 0; i < 1500; i++) {
    const x = i * 127 % 3700 - 400
    rect(g, i % 2 ? '#e9bb76' : '#b68458', x, 238 + i * 47 % 49, 2 + i % 11, 1)
    rect(g, i % 2 ? '#a4b45b' : '#657b3b', x, 301 + i * 31 % 64, 6, 3)
  }
  rect(g, '#488799', 1550, 142, 304, 234)
  for (let j = 0; j < 130; j++) rect(g, '#77b1af', 1550 + j * 71 % 284, 147 + j * 59 % 212, 18, 2)
  for (let x = 1540; x < 1850; x += 78) {
    rect(g, '#675454', x, 213, 78, 122)
    oval(g, '#355a68', x + 8, 294, 63, 94)
    for (let j = 0; j < 10; j++) rect(g, '#a58b71', x, 216 + j * 6, 77, 5)
    rect(g, '#463b40', x, 211, 78, 6)
    rect(g, '#f7d29e', x, 210, 78, 2)
  }
  rect(g, '#8c705c', 1538, 225, 316, 70)
  for (let j = 0; j < 11; j++) for (let x = 1540; x < 1848; x += 16) rect(g, '#c4a788', x + j % 2 * 6, 227 + j * 6, 15, 5)
  return layer
}

export class Journey {
  private land = valley()
  private tree = propSprite('pine', 1)
  private walkers = ['oren', 'ada', 'finn', 'nora', 'theo'].map((id, i) =>
    Array.from({ length: 4 }, (_, j) => actorSprite('right', j, ['#b86437', '#4b6459', '#567881', '#c28645', '#7e503f'][i], false, id)))
  draw(g: Brush, t: number, traffic: Cast) {
    const noon = t / 28
    const sky = g.createLinearGradient(0, 0, 0, 163)
    sky.addColorStop(0, '#529ab2')
    sky.addColorStop(1, '#ffe9b5')
    g.fillStyle = sky
    g.fillRect(0, 0, 640, 332)
    const sunX = 120 + noon * 400, sunY = 65 - Math.sin(noon * Math.PI) * 48
    glow(g, sunX, sunY, 84)
    oval(g, '#fff4bb', Math.round(sunX - 20), Math.round(sunY - 20), 40, 40)
    for (let i = 0; i < 10; i++) {
      const x = i * 134 - Math.floor(t * 12)
      oval(g, '#fff2cfaa', x, 29 + i % 4 * 12, 83, 9)
      oval(g, '#fff2cfaa', x + 30, 20 + i % 4 * 12, 36, 16)
      poly(g, '#839d96', [[x - 134, 171], [x, 72 + i % 2 * 31], [x + 121, 171]])
    }
    const car = t * 100
    const zoom = 1 + .24 * ease(t, 1, 5) - .24 * ease(t, 6, 10) + .16 * ease(t, 11, 13) - .16 * ease(t, 14, 16)
    g.save()
    g.translate(224, 249)
    g.scale(zoom, zoom)
    g.translate(-car, -249)
    g.drawImage(this.land, -400, 0)
    for (let i = 0; i < 4; i++) {
      const a = t * .89 + i * Math.PI / 2
      const dx = Math.cos(a), dy = Math.sin(a)
      line(g, ink, 334, 128, 334 + dx * 59, 128 + dy * 59, 3)
      for (let j = 15; j < 57; j++) {
        line(g, j % 6 ? '#fff0b4' : '#875439', 334 + dx * j, 128 + dy * j, 334 + dx * j - dy * 12, 128 + dy * j + dx * 12)
      }
    }
    oval(g, '#6f4933', 329, 123, 12, 12)
    for (let j = 0; j < 6; j++) {
      const x = Math.round(536 + j * 58 + Math.sin(t * .62 + j) * 12)
      const y = 171 + j % 2 * 17
      for (const k of [-9, 5]) rect(g, ink, x + k, y + 5, 3, 11)
      oval(g, '#f6ebce', x - 13, y - 6, 26, 16)
      oval(g, ink, x - 7, y - 5, 9, 9)
      const head = y + Math.round(4 * Math.sin(t * 1.7 + j))
      rect(g, ink, x + 8, head, 10, 9)
      rect(g, ivory, x + 14, head + 2, 2, 2)
      rect(g, '#d3a281', x + 14, head + 5, 6, 4)
      rect(g, ink, x + 8, head - 3, 3, 4)
      rect(g, ink, x + 15, head - 3, 3, 4)
      line(g, ink, x - 12, y, x - 17, y + Math.sin(t * 4 + j) * 4, 2)
    }
    for (const base of [40, 151, 357, 1010, 1145, 1280, 1380, 2005, 2080, 2315, 2370, 2680, 2790]) {
      const phase = t * 1.9 + base
      const travel = Math.sin(phase * .48) * 32
      const worker = base % 5 === 0 ? Math.floor(base / 5) % 5 : 1
      const working = base === 1145 || base === 2080 || base === 357
      const x = working ? base : base + Math.round(travel)
      g.save()
      if (!working && Math.cos(phase * .48) < 0) {
        g.translate(2 * x + 25, 0)
        g.scale(-1, 1)
      }
      g.drawImage(this.walkers[worker][working ? 0 : walkFrame(travel + 32, 33)], x, 188, 25, 33)
      if (working) {
        const lift = Math.sin(t * 5) * 10
        line(g, '#8b4e2e', x + 15, 208, x + 33, 203 + lift, 3)
        line(g, ink, x + 31, 198 + lift, x + 36, 211 + lift, 3)
      } else crate(g, x + 14, 201)
      g.restore()
    }
    wheel(g, 2286, 81, 17, t * 2, true)
    const cart = 2165 + Math.round(Math.sin(t * 1.6) * 55)
    rect(g, ink, cart, 188, 35, 18)
    for (const dx of [4, 26]) wheel(g, cart + dx, 207, 5, t * 7)
    if (t > 21) {
      g.save()
      g.beginPath()
      // Hide the rail cut behind the existing near chimney.
      g.rect(2580, 0, 720, 155)
      g.clip()
      train(g, 2540 + (t - 23) * 136, 136, t)
      g.restore()
      stack(g, 2580, 54 + 2580 % 39, 93 - 2580 % 39)
      for (const x of [2580, 2650, 2980]) smoke(g, x, 54 + x % 39, t + x)
    }
    for (let j = 0; j < 25; j++) rect(g, ivory, 1556 + (j * 67 + Math.floor(t * 23)) % 274, 155 + j * 31 % 52, 12, 1)
    traffic.car(g, car, 258, t, true)
    for (const x of [566, 1950, 3350]) traffic.wagon(g, x - 39 * t, 289, t)
    g.save()
    g.translate(2840 - 64 * t, 281)
    g.scale(-.88, .88)
    traffic.car(g, 0, 0, t)
    g.restore()
    rect(g, '#6c5350', 1538, 294, 319, 10)
    for (let x = 1538; x < 1850; x += 39) rect(g, '#b08e70', x, 290, 8, 15)
    for (let j = 0; j < 18; j++) g.drawImage(this.tree, 765 + j * 46, 287 + j % 4 * 8, 73, 97)
    g.restore()
    rect(g, 'rgba(255,145,64,' + ease(t, 16, 28) * .17 + ')', 0, 0, 640, 332)
  }
}

