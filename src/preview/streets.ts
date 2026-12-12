import { canvas, rect, poly, oval, type Brush } from '../game/art/pixels'
import { buildingSprite, propSprite } from '../game/art/sprites'

export const ink = '#302d3b', ivory = '#ffdf99', teal = '#28505a'
export function random(i: number) {
  const n = Math.sin(i * 78.233 + 1) * 43758
  return n - Math.floor(n)
}

export function line(g: Brush, color: string, x: number, y: number, u: number, v: number, size = 1) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))))
  for (let i = 0; i <= steps; i++) rect(g, color, Math.round(x + (u - x) * i / steps), Math.round(y + (v - y) * i / steps), size, size)
}

export function glow(g: Brush, x: number, y: number, r: number, tint = '#ffba4f') {
  const light = g.createRadialGradient(x, y, 0, x, y, r)
  light.addColorStop(0, tint + '98')
  light.addColorStop(1, tint + '00')
  g.fillStyle = light
  g.fillRect(x - r, y - r, r * 2, r * 2)
}

function windowPane(g: Brush, x: number, y: number, lit: boolean, width = 12, height = 19) {
  rect(g, '#72473f', x - 2, y - 1, width + 4, height + 3)
  rect(g, ink, x, y, width, height)
  rect(g, lit ? '#eb924e' : '#527080', x + 2, y + 2, width - 4, height - 4)
  rect(g, lit ? '#ffdb80' : '#95a1a1', x + 2, y + 2, width - 4, 4)
  rect(g, ink, x + (width >> 1), y, 1, height)
  rect(g, ink, x, y + 7, width, 1)
  rect(g, '#f3bf86', x - 2, y - 2, width + 4, 2)
  rect(g, '#e6b681', x - 2, y + height, width + 4, 2)
}

export function crate(g: Brush, x: number, y: number) {
  rect(g, ink, x, y, 16, 14)
  rect(g, '#a9663c', x + 1, y + 1, 14, 12)
  for (let j = 2; j < 13; j += 4) rect(g, '#7f4334', x + 1, y + j, 14, 1)
  line(g, '#e3a85d', x + 1, y + 1, x + 13, y + 11, 2)
  line(g, '#efbd70', x + 13, y + 1, x + 1, y + 11, 2)
}

function roof(g: Brush, x: number, y: number, w: number, blue: boolean) {
  for (let j = 0; j < 20; j++) {
    const inset = Math.floor((20 - j) * .65)
    const color = (blue ? ['#35404f', '#425565', '#506475'] : ['#703637', '#a54939', '#c35b39'])[j % 4 === 0 ? 0 : j % 4 === 1 ? 2 : 1]
    rect(g, color, x + inset - 3, y + j, w + 6 - inset * 2, 1)
  }
  rect(g, ink, x - 3, y + 20, w + 6, 4)
  rect(g, '#ecae6e', x - 2, y + 20, w + 4, 1)
  rect(g, '#f5b964', x + 9, y - 1, w - 18, 2)
}

type Kind = 'shop' | 'house' | 'hall' | 'school' | 'hospital' | 'mill'
export function facade(g: Brush, x: number, base: number, w: number, floors: number, kind: Kind, seed: number) {
  const hall = kind === 'hall', shop = kind === 'shop', mill = kind === 'mill'
  const civic = hall || kind === 'school' || kind === 'hospital'
  const y = base - floors * 32 - 10
  const wall = civic ? '#dfae77' : mill ? '#ac5842' : ['#c87a50', '#ae5541', '#d8975a', '#c56448', '#ca8d69'][seed % 5]
  rect(g, ink, x - 1, y - 1, w + 2, base - y + 1)
  rect(g, wall, x, y, w, base - y)
  for (let row = y; row < base; row += 4) {
    for (let a = x + 2; a < x + w - 9; a += 10) {
      if (random(a + row * 23) > .68) rect(g, random(a * row) > .45 ? '#ffcc812e' : '#63283e42', a, row, 7, 2)
    }
  }
  rect(g, '#36263955', x + w - 13, y, 13, base - y)
  rect(g, '#543642', x, base - 5, w, 5)
  for (let a = x; a < x + w; a += w - 6) {
    for (let b = y; b < base - 6; b += 6) rect(g, civic ? '#ffe1a0' : '#efaa70', a, b, 5, 5)
  }
  if (mill) {
    for (let a = x; a < x + w; a += 40) {
      poly(g, ink, [[a, y], [a + 39, y - 24], [a + 39, y]])
      poly(g, '#758284', [[a + 6, y], [a + 36, y - 18], [a + 36, y]])
      line(g, ivory, a, y - 2, a + 39, y - 26, 2)
      for (let j = 1; j <= 3; j++) rect(g, ink, a + 10 * j, y - j * 5, 2, j * 5)
    }
  } else {
    rect(g, '#7c4138', x + w - 29, y - 30, 10, 26)
    rect(g, ink, x + w - 31, y - 30, 14, 4)
    roof(g, x, y - 22, w, civic || seed % 3 === 0)
    for (let a = x + 19; a < x + w - 20; a += 32) {
      rect(g, '#cb9161', a, y - 12, 11, 10)
      rect(g, ink, a + 2, y - 11, 7, 8)
      poly(g, ink, [[a - 3, y - 12], [a + 5, y - 19], [a + 14, y - 12]])
    }
  }
  for (let row = 0; row < floors; row++) {
    const b = y + 6 + row * 32
    const cols = Math.floor((w - 10) / 21)
    for (let col = 0; col < cols; col++) {
      const a = Math.round(x + 5 + (col + .5) * (w - 10) / cols - 6)
      windowPane(g, a, b, random(a * 33 + row) > .38)
      if (!mill && row < floors - 1 && (seed + row) % 3 === 0) {
        rect(g, ink, a - 4, b + 21, 21, 3)
        rect(g, ink, a - 4, b + 14, 21, 1)
        for (let i = -3; i < 17; i += 4) rect(g, ink, a + i, b + 14, 1, 8)
      }
    }
    rect(g, '#75404588', x, b - 4, w, 3)
    rect(g, '#eda967', x, b - 5, w, 1)
  }
  const mid = x + (w >> 1)
  rect(g, ink, mid - 10, base - 29, 20, 29)
  rect(g, teal, mid - 8, base - 26, 16, 25)
  rect(g, ivory, mid - 1, base - 17, 2, 2)
  if (shop) {
    const accent = ['#af4334', '#29746c', '#b07735', '#4c566d'][seed % 4]
    rect(g, ink, x + 1, base - 45, w - 2, 45)
    rect(g, accent, x + 3, base - 43, w - 6, 11)
    for (const side of [x + 6, mid + 11]) {
      windowPane(g, side, base - 25, true, (w >> 1) - 18, 19)
      for (let i = 0; i < 4; i++) rect(g, ['#b84534', '#675241', '#44745e', '#edb271'][i], side + 3 + i * 5, base - 12 - i, 4, 4 + i)
    }
    for (let i = 0; i < w; i += 7) {
      rect(g, (i / 7) % 2 ? accent : '#ffe2a7', x + i, base - 32, 7, 9)
      rect(g, (i / 7) % 2 ? '#49243688' : '#8e453777', x + i, base - 26, 7, 5)
    }
    rect(g, ivory, mid - 17, base - 40, 34, 1)
    rect(g, ivory, mid - 11, base - 37, 22, 1)
    rect(g, ink, x + 4, base - 55, 2, 28)
    rect(g, ink, x - 14, base - 53, 20, 2)
    oval(g, ink, x - 15, base - 50, 17, 17)
    oval(g, '#d49349', x - 13, base - 48, 13, 13)
    if (seed % 2) {
      rect(g, ivory, x - 11, base - 44, 8, 5)
      rect(g, ink, x - 8, base - 47, 1, 2)
    } else oval(g, '#ffda87', x - 11, base - 44, 9, 5)
  }
  if (civic) {
    rect(g, '#915743', mid - 34, base - 57, 68, 55)
    rect(g, ink, mid - 19, base - 44, 38, 44)
    rect(g, '#905236', mid - 15, base - 42, 30, 41)
    for (const a of [-13, 2]) windowPane(g, mid + a, base - 39, true, 11, 24)
    for (const a of [-33, -22, 18, 29]) {
      rect(g, '#ffdfa2', mid + a, base - 54, 6, 51)
      rect(g, '#c28459', mid + a + 4, base - 54, 2, 51)
      rect(g, ivory, mid + a - 2, base - 53, 10, 4)
    }
    for (let j = 0; j < 3; j++) rect(g, j % 2 ? '#9c7560' : '#efd199', mid - 38 - j * 3, base - 5 + j * 3, 76 + j * 6, 3)
    poly(g, ink, [[mid - 44, base - 54], [mid, base - 79], [mid + 44, base - 54]])
    poly(g, ivory, [[mid - 38, base - 55], [mid, base - 75], [mid + 38, base - 55]])
    poly(g, '#ae6240', [[mid - 31, base - 57], [mid, base - 72], [mid + 31, base - 57]])
    if (kind === 'hospital') {
      rect(g, '#fff0c6', mid - 11, y - 4, 22, 22)
      rect(g, '#c23a32', mid - 3, y - 1, 6, 16)
      rect(g, '#c23a32', mid - 8, y + 4, 16, 6)
    } else {
      rect(g, '#b36245', mid - 19, y - 43, 38, 51)
      rect(g, ink, mid - 23, y - 45, 46, 5)
      poly(g, teal, [[mid - 22, y - 45], [mid - 12, y - 61], [mid, y - 70], [mid + 12, y - 61], [mid + 22, y - 45]])
      rect(g, ink, mid, y - 80, 2, 14)
      rect(g, '#bf4336', mid + 2, y - 79, 15, 8)
      oval(g, ink, mid - 13, y - 33, 26, 26)
      oval(g, '#ffe3a4', mid - 11, y - 31, 22, 22)
      line(g, ink, mid, y - 20, mid - 4, y - 26, 2)
      line(g, ink, mid, y - 20, mid + 6, y - 23, 2)
    }
  }
}

export function stack(g: Brush, x: number, y: number, h: number) {
  rect(g, ink, x - 9, y, 18, h)
  rect(g, '#9d4b3b', x - 8, y, 14, h)
  rect(g, '#dc8653', x - 8, y, 3, h)
  for (let i = 4; i < h; i += 11) rect(g, '#673739', x - 8, y + i, 15, 2)
  for (const i of [9, 24]) rect(g, '#f1b982', x - 8, y + i, 14, 6)
  rect(g, ink, x - 11, y, 22, 5)
}

export const millShift = -620, shopShift = 830
export const chimneys = [[2032, 47], [2102, 20], [2200, 62], [2500, 29], [2543, 50], [2703, 17]]
export function street() {
  const layer = canvas(4900, 400)
  const g = layer.getContext('2d')!
  g.imageSmoothingEnabled = false
  g.translate(400, 0)
  const trees = [propSprite('oak', 3), propSprite('pine', 1), propSprite('oak', 4)]
  const huts = [buildingSprite('cottage', 2, 2), buildingSprite('farm', 3, 2)]
  rect(g, '#839251', -400, 152, 4900, 248)
  for (let i = 0; i < 1200; i++) {
    const x = Math.floor(random(i) * 1640) - 400
    const y = Math.floor(random(i + 876) * 92) + 282
    rect(g, i % 2 ? '#b4ac5b' : '#62753e', x, y, 2 + i % 6, 2)
    if (i % 9 === 0) rect(g, i % 2 ? '#eb9a56' : '#ffe7a3', x, y - 1, 2, 2)
  }
  for (let x = -400; x < 1400; x += 76) {
    for (let y = 163; y < 220; y += 6) {
      rect(g, '#c08845', x, y, 73, 5)
      rect(g, '#ebbf59', x, y, 73, 3)
      for (let j = 0; j < 70; j += 5) rect(g, '#f9df84', x + j, y - 1, 2, 3)
    }
    if (x > 540 && x < 820) continue
    if (x > 90 && x < 280) continue
    for (let j = 0; j < 3; j++) {
      const h = 45 + Math.floor(61 * random(x + j))
      g.drawImage(trees[(x + 400 + j) % 3], x + j * 22, 180 - h, h * .86, h)
    }
  }
  for (const [x, k] of [[-50, 0], [47, 1], [312, 0], [390, 0], [856, 1], [964, 0], [1050, 0], [1154, 1]]) {
    g.drawImage(huts[k], x, 112 + k * 16, 88 + k * 20, 95 - k * 16)
  }
  for (let x = -400; x < 1210; x += 21) {
    rect(g, '#745240', x, 201, 4, 17)
    rect(g, '#d19d62', x, 205, 21, 4)
    rect(g, '#614131', x, 210, 21, 2)
  }
  rect(g, '#bc915c', -400, 231, 4900, 50)
  for (let j = 0; j < 560; j++) rect(g, j % 2 ? '#a67853' : '#daad71', j * 37 % 1710 - 400, 234 + j * 17 % 43, j % 8 + 2, 2)
  rect(g, '#639596', 566, 152, 240, 248)
  for (let j = 0; j < 140; j++) rect(g, j % 2 ? '#b2c9a5' : '#ffdd89', 568 + j * 71 % 215, 156 + j * 17 % 240, 3 + j % 18, 1)
  for (let x = 555; x < 806; x += 9) {
    rect(g, '#734535', x, 222, 9, 68)
    rect(g, '#c58755', x, 222, 8, 65)
    rect(g, '#754636', x, 204, 9, 7)
    if ((x - 555) % 36 === 0) rect(g, ink, x, 193, 6, 32)
  }
  // Paint the widening road in route coordinates. Stagger paving by row,
  // never by district, so the next slab cannot paint over its neighbour.
  const curb = (x: number) => 281 + Math.min(36, Math.floor((x - 1210) / 9))
  for (let x = 1210; x < 4500; x += 4) {
    const edge = curb(x)
    const verge = Math.min(400, edge + 4 + Math.floor((x - 1210) / 2) + Math.floor(random(x) * 6))
    const sidewalk = Math.min(37, x - 1210)
    rect(g, '#d0ab81', x, 231 - sidewalk, 4, sidewalk)
    rect(g, '#bc915c', x, 281, 4, edge - 281)
    rect(g, '#b28a67', x, edge, 4, verge - edge)
  }
  for (let y = 231; y < 317; y += 6) {
    const start = 1226 + (y % 12 === 3 ? 8 : 0) + Math.floor(random(y) * 4) * 16
    for (let x = start; x < 4500; x += 16) {
      const color = random(x + y) > .45 ? '#a58b7b' : '#958178'
      for (let j = 0; j < 16; j += 4) {
        const h = Math.min(6, curb(x + j) - y)
        if (h <= 0) continue
        rect(g, '#6b6160', x + j, y, 4, h)
        rect(g, color, x + j, y, j === 12 ? 3 : 4, Math.min(5, h))
        rect(g, '#c4ab92', x + j, y, j === 12 ? 2 : 4, 1)
      }
    }
  }
  for (let x = 1230; x < 4500; x += 16) {
    rect(g, '#71585a', x, 226, 16, 5)
    rect(g, ivory, x, 226, 15, 1)
    for (let j = 0; j < 16; j += 4) {
      const edge = curb(x + j)
      rect(g, '#6e5251', x + j, edge, 4, 5)
      rect(g, '#d6b98b', x + j, edge, j === 12 ? 3 : 4, 2)
    }
    if (x > 1270) {
      rect(g, '#946e5e', x, curb(x) + 11, 11, 1)
      rect(g, '#976e52', x + 6, curb(x) + 20, 6, 2)
    }
  }
  g.save()
  g.translate(millShift, 0)
  // Freight yard and near-side loading platform seen in the wide tracking shot.
  rect(g, '#72605b', 2120, 152, 402, 42)
  for (let x = 2120; x < 2522; x += 26) {
    rect(g, '#53464a', x, 154, 24, 25)
    rect(g, '#846756', x + 2, 156, 20, 22)
    rect(g, '#c6996d', x, 152, 25, 2)
  }
  // Leave a gap around each foreground lamp post.
  for (let x = 2044; x < 2710; x += 118) {
    const count = 2 + Math.floor(random(x) * 3)
    for (let i = 0; i < count; i++) {
      crate(g, x + 16 * i, 332)
      if (i > 0 && i < count - 1) crate(g, x + 16 * i, 318)
    }
    for (let i = 0; i < 3; i++) {
      oval(g, ink, x + 74 + i * 8, 331 - i % 2 * 8, 14, 14)
      oval(g, '#6c6960', x + 76 + i * 8, 333 - i % 2 * 8, 10, 10)
      oval(g, ink, x + 78 + i * 8, 335 - i % 2 * 8, 6, 6)
    }
  }
  for (const [x, y] of chimneys) stack(g, x, y, 175 - y)
  for (const x of [1990, 2480, 2645]) facade(g, x, 207, 160, 2, 'mill', x)
  for (let i = 0; i < 5; i++) for (let j = 0; j <= i % 3; j++) crate(g, 2150 + i * 17, 195 - j * 14)
  g.restore()
  facade(g, 1250, 207, 100, 2, 'house', 2)
  for (let j = 0; j < 6; j++) facade(g, shopShift + 1370 + j * 101, 207, 98, [2, 3, 3, 4, 2, 3][j], 'shop', j)
  for (let j = 0; j < 2; j++) facade(g, 2820 + j * 92, 207, 89, j + 3, 'house', j + 2)
  facade(g, 3010, 207, 156, 2, 'school', 1)
  facade(g, 3190, 207, 158, 3, 'hospital', 1)
  facade(g, 3490, 207, 260, 3, 'hall', 0)
  for (let j = 0; j < 7; j++) facade(g, 3780 + j * 100, 207, 95, 2 + j % 3, j % 2 ? 'house' : 'shop', j)
  for (const x of [1221, 1354, 2190, 2493, 2810, 3172, 3360, 3460, 3486, 3750, 4090])
    g.drawImage(trees[x % 3], x - 29, 133, 65, 86)
  for (const x of [1430 + shopShift, 1710 + shopShift, 1880 + shopShift, 3860]) {
    rect(g, '#5f3a31', x, 179, 3, 38)
    rect(g, '#5f3a31', x + 44, 179, 3, 38)
    for (let j = 0; j < 8; j++) {
      rect(g, j % 2 ? '#bc4536' : '#ffde99', x - 4 + j * 7, 177, 7, 10)
      rect(g, j % 2 ? '#e9ab40' : '#b44b32', x + j * 6, 201 - j % 3, 6, 7)
    }
    rect(g, '#8e4731', x, 206, 47, 11)
    rect(g, '#dda050', x, 206, 47, 3)
  }
  for (let x = 1300; x < 4400; x += 145) {
    if (Math.abs(x - 3620) < 74) continue
    rect(g, ink, x, 162, 3, 61)
    rect(g, ink, x - 3, 215, 9, 9)
    rect(g, ink, x - 4, 153, 11, 12)
    rect(g, ink, x - 6, 152, 15, 2)
    rect(g, '#fff3b2', x - 2, 155, 7, 8)
    glow(g, x + 1, 159, 23)
  }
  for (let x = 1280; x < 4340; x += 185) {
    if (x > 3400 && x < 3780) continue
    const y = 132
    rect(g, '#483435', x, y - 16, 4, 113)
    rect(g, ink, x - 10, y - 11, 24, 3)
    for (const a of [-8, 7]) {
      rect(g, teal, x + a, y - 15, 4, 5)
      rect(g, '#abd2be', x + a, y - 15, 3, 2)
    }
    if (x > 3250 && x < 3780) continue
    for (let j = 0; j < 185; j++) {
      const sag = Math.floor(15 * Math.sin(j / 185 * Math.PI))
      rect(g, '#3c2c3bc9', x + j, y - 14 + sag, 1, 1)
      if (x < 2190 || x >= 2810) rect(g, '#44323d9a', x + j, y - 11 + sag * 1.4, 1, 1)
      else if (j % 13 === 0) poly(g, ['#ffe0a3', '#b43b30', '#31847c'][(j / 13) % 3], [[x + j, y - 14 + sag], [x + j + 9, y - 14 + sag], [x + j + 4, y - 4 + sag]])
    }
  }
  for (const x of [3576, 3660]) {
    rect(g, ink, x, 143, 2, 51)
    rect(g, '#962f2c', x - 6, 145, 14, 32)
    rect(g, '#d15639', x - 4, 145, 9, 30)
    poly(g, ivory, [[x, 151], [x + 5, 156], [x, 161], [x - 4, 156]])
    rect(g, ivory, x - 6, 172, 14, 2)
  }
  for (let x = 1240; x < 4360; x += 37) {
    if (x >= 3380 && x <= 3760 || x > 1360 && x < 2190) continue
    rect(g, '#59454c40', x, 211, 29, 2)
    if (x % 5 === 0) {
      rect(g, '#8d5139', x, 213, 16, 7)
      oval(g, '#506036', x - 3, 204, 22, 11)
      for (let j = 0; j < 7; j++) rect(g, j % 2 ? '#ffb345' : '#f1634c', x + j * 3, 205 + j % 3 * 2, 2, 3)
    }
  }
  g.save()
  g.translate(millShift, 0)
  for (const x of [2250, 2435]) {
    rect(g, '#665150', x, 154, 9, 48)
    line(g, ink, x, 157, x + 42, 112, 4)
    line(g, ink, x + 5, 166, x + 42, 112, 2)
    line(g, ink, x + 42, 112, x + 42, 162)
    crate(g, x + 35, 162)
    rect(g, '#874331', x - 3, 185, 24, 20)
    rect(g, ivory, x, 188, 11, 5)
  }
  for (let j = 0; j < 3; j++) {
    const a = 2298 + j * 30
    for (let k = 0; k < 3; k++) oval(g, ink, a + k * 7, 194 - k % 2 * 6, 12, 12)
    for (let k = 0; k < 3; k++) oval(g, '#998169', a + 3 + k * 7, 197 - k % 2 * 6, 6, 6)
  }
  g.restore()
  return layer
}
