import { sole, squareHeight, stairs, walkFrame, walkOnstage } from './footwork'
import { gesture, wave, applause, type Pose } from './gesture'
import { AppointmentScene, ease } from '../game/art/appointment'
import { oval, poly, rect, type Brush } from '../game/art/pixels'
import { actorSprite, buildingSprite, propSprite } from '../game/art/sprites'
import { glow, ink, ivory, line, random, teal } from './streets'
import { Cast } from './motion'

const palette = ['#f9bc4c', '#df5640', '#61baa0', '#ffe0a0', '#eb8493']
const villagers = ['nora', 'mira', 'theo', 'oren', 'ada', 'finn', 'bea', 'jun', 'iris', 'sol']
const shirts = ['#cea449', '#c35b44', '#677c89', '#9c7053', '#7c5e84', '#448f7a', '#ce7c52', '#54768f', '#b76259', '#597863']
const directions = ['right', 'left', 'down', 'up'] as const
const hero = villagers.length
const beats: [number, number, string, string][] = [
  [.7, 5.3, '省府专员', '村长，这是省府送来的任命书。请你亲自拆开。'],
  [11.4, 15.8, '村长', '镇长……这份任命，得先告诉乡亲们。'],
  [16.4, 19.5, '米拉', '快来呀！咱们村长要去镇上任职啦！'],
  [19.6, 23.8, '诺拉', '把广场的灯都点起来。今晚，咱们好好送他一程。'],
  [29, 33.8, '诺拉', '还记得那年大雨吗？你带着我们，一块一块地铺完了那条路。'],
  [33.9, 38.4, '诺拉', '如今收成能送出山了，孩子们也能安心上学了。恭喜你，镇长！'],
  [39.5, 44.2, '新任镇长', '我记得。第一车麦子过桥的时候，大家跟着跑了好远。'],
  [44.3, 49, '新任镇长', '往后，我想让这条路通到更多村子。这里永远是我的家。'],
  [50.2, 53.7, '乡亲们', '一路顺风！有空常回来看看！'],
  [61, 64.6, '新任镇长', '地图、账簿……还有大家写给我的信。'],
  [69.4, 72, '诺拉', '到了镇上，记得捎个信回来。'],
  [72.1, 75.2, '新任镇长', '一定！等麦子黄了，我就回来看大家。']
]

function type(g: Brush, words: string, x: number, y: number, size: number, color: string, max = 600) {
  g.fillStyle = color
  g.font = 'bold ' + size + 'px "Microsoft YaHei",sans-serif'
  g.textAlign = 'center'
  g.fillText(words, x, y, max)
}
function speech(g: Brush, t: number) {
  const cue = beats.find(([a, b]) => a <= t && t < b)
  if (!cue) return
  const [a, b, name, words] = cue
  g.save()
  g.globalAlpha = ease(t, a, a + .22) - ease(t, b - .2, b)
  const w = Math.min(610, Math.max(280, words.length * 17 + 40))
  rect(g, '#12252cf0', 320 - w / 2, 275, w, 44)
  rect(g, '#e3ba70', 320 - w / 2, 275, 3, 44)
  rect(g, '#844335', 278, 260, 84, 22)
  type(g, name, 320, 276, 14, ivory)
  type(g, words, 320, 305, 17, '#fff5d7', w - 22)
  g.restore()
}

function bag(g: Brush, x: number, y: number) {
  rect(g, ink, x + 8, y - 5, 12, 6)
  rect(g, ink, x, y, 28, 20)
  rect(g, '#a45530', x + 2, y + 2, 24, 16)
  rect(g, '#d18c4b', x + 2, y + 2, 24, 5)
  for (const j of [5, 20]) rect(g, '#583327', x + j, y, 3, 20)
  rect(g, ivory, x + 12, y + 6, 4, 4)
}

function lantern(g: Brush, x: number, y: number) {
  glow(g, x, y, 31)
  rect(g, ink, x - 4, y - 9, 9, 20)
  oval(g, '#cb4c36', x - 8, y - 7, 17, 16)
  oval(g, '#ff9e3c', x - 6, y - 6, 13, 14)
  oval(g, '#ffe690', x - 3, y - 6, 7, 14)
  rect(g, ivory, x - 1, y + 10, 3, 6)
}

function fireworks(g: Brush, t: number) {
  for (let i = 0; i < 10; i++) {
    const age = t - 48.6 - i * .82
    if (age < 0 || age > 2.6) continue
    const x = Math.round(52 + random(i + 7) * 526)
    const y = Math.round(44 + random(i + 3) * 46)
    const color = palette[i % 5]
    if (age < .65) {
      rect(g, ivory, x, Math.round(180 - (180 - y) * age / .65), 2, 8)
      continue
    }
    const u = (age - .65) / 1.95
    g.save()
    g.globalAlpha = 1 - u * u
    glow(g, x, y, 62 * (1 - u), color)
    for (let k = 0; k < 34; k++) {
      const angle = k * 2.4, r = (1 - (1 - u) ** 4) * (30 + random(k) * 39)
      const px = x + Math.cos(angle) * r, py = y + Math.sin(angle) * r + u * u * 48
      line(g, k % 3 ? color : '#fff6bd', px, py, px - Math.cos(angle) * 4, py - Math.sin(angle) * 4 - u * 6, 2)
    }
    g.restore()
  }
}

export class Homecoming {
  private office = new AppointmentScene()
  private hut = buildingSprite('cottage', 2, 2)
  private market = buildingSprite('market', 2, 2)
  private trees = [propSprite('oak', 3), propSprite('pine', 1)]
  private cast = [...villagers, 'player'].map((id, i) => directions.map(dir => Array.from({ length: 5 }, (_, frame) =>
    actorSprite(dir, frame, shirts[i] ?? '#768c96', i === hero, id))))

  private person(g: Brush, id: number, dir: number, x: number, y: number, height: number, step = 0, pose?: Pose) {
    const width = Math.round(height * 22 / 29)
    gesture(g, this.cast[id][dir][pose ? 0 : step], shirts[id] ?? '#768c96', Math.round(x - width / 2), Math.round(y - height * sole), width, height, pose)
  }

  draw(g: Brush, t: number, traffic: Cast) {
    g.resetTransform()
    g.imageSmoothingEnabled = false
    g.save()
    if (t < 16) this.notification(g, t)
    else if (t < 60) this.square(g, t)
    else if (t < 65) this.packing(g, t)
    else this.farewell(g, t, traffic)
    g.restore()
    speech(g, t)
    for (const cut of [0, 16, 60, 65, 78]) {
      const fade = 1 - ease(Math.abs(t - cut), 0, cut === 60 ? 1 : .55)
      if (fade > 0) rect(g, 'rgba(13,22,37,' + fade + ')', 0, 0, 640, 332)
    }
    if (t >= 56.5 && t < 60) rect(g, 'rgba(12,20,39,' + ease(t, 56.5, 59.5) * .84 + ')', 0, 0, 640, 332)
    if (t >= 57.9 && t < 61) {
      g.save()
      g.globalAlpha = ease(t, 57.9, 58.6) - ease(t, 60.2, 61)
      type(g, '次 日 清 晨', 320, 165, 30, '#fff3cb')
      rect(g, ivory, 279, 182, 82, 2)
      g.restore()
    }
  }

  private notification(g: Brush, t: number) {
    const reading = ease(t, 5.3, 6.4) - ease(t, 10.8, 11.65)
    const ms = t < 5.5 ? t * 1000 : t < 11.6 ? 5500 + (t - 5.5) * 50 : 5805 + (t - 11.6) * 460
    g.save()
    g.translate(-18, 0)
    g.scale(1.52, 1.52)
    this.office.draw(g, ms, this.cast[hero][0], this.cast[hero][1])
    g.restore()
    if (t < 3.8) {
      g.save()
      g.globalAlpha = 1 - ease(t, 3, 3.8)
      rect(g, '#182e35dd', 0, 18, 145, 31)
      type(g, '村政府办公室', 72, 39, 16, ivory)
      g.restore()
    }
    if (reading > 0) {
      rect(g, '#ffe9b9', 269, 170, 32, 30)
      for (let j = 0; j < 4; j++) rect(g, '#9b6a43', 274, 175 + j * 5, 20, 1)
      g.save()
      g.translate(278 + reading * 169, 191 - reading * 33)
      g.scale(reading, reading)
      rect(g, '#241e2580', -140, -104, 292, 229)
      rect(g, '#fbe4aa', -145, -111, 290, 228)
      g.strokeStyle = '#ac6a42'
      g.strokeRect(-136, -102, 272, 210)
      type(g, '省 政 府 任 命 书', 0, -62, 23, '#893b31')
      rect(g, '#b45e3c', -105, -47, 210, 2)
      type(g, '鉴于你带领乡亲修路兴农，', 0, -14, 16, '#51392c')
      type(g, '发展村庄有功，现正式任命你', 0, 13, 16, '#51392c')
      type(g, '为  河 港 镇  镇 长', 0, 49, 22, '#9c392d')
      type(g, '请于明日赴任', -38, 85, 14, '#614334')
      oval(g, '#a43728', 72, 60, 40, 40)
      oval(g, '#f6d79b', 75, 63, 34, 34)
      type(g, '省印', 92, 85, 13, '#ae402a')
      g.restore()
    }
    if (t >= 11.85 && t < 13.25) {
      const y = 99 - 12 * ease(t, 11.85, 12.4)
      type(g, '！', 237, y, 26, '#ffe6a5')
    }
  }

  private landscape(g: Brush, t: number, morning = false) {
    const night = morning ? 0 : ease(t, 18, 35)
    const sky = g.createLinearGradient(0, 0, 0, 185)
    sky.addColorStop(0, morning ? '#7199aa' : '#76638a')
    sky.addColorStop(1, '#ffcf86')
    g.fillStyle = sky
    g.fillRect(0, 0, 640, 332)
    rect(g, 'rgba(20,30,62,' + night * .96 + ')', 0, 0, 640, 210)
    for (let j = 0; j < 66; j++) {
      g.globalAlpha = night * (.7 + .3 * Math.sin(t * 2 + j))
      rect(g, '#fff0b5', Math.floor(random(j) * 640), Math.floor(random(j + 55) * 135), j % 2 + 1, 2)
    }
    g.globalAlpha = 1
    glow(g, 510, 67, 67)
    oval(g, '#fff1bb', 493, 50, 34, 34)
    if (!morning) fireworks(g, t)
    for (let i = 0; i < 7; i++) {
      const x = i * 119 - 60
      poly(g, '#485673', [[x - 105, 182], [x, 95 + Math.round(random(i) * 40)], [x + 145, 182]])
    }
    rect(g, '#76804c', 0, 170, 640, 162)
    // The low departure camera reveals the ground below the usual frame.
    rect(g, '#be9060', 0, 201, 640, 154)
    for (let j = 0; j < 235; j++) rect(g, '#a67753', j * 87 % 640, 204 + j * 41 % 127, 4 + j % 12, 2)
    for (let j = 0; j < 16; j++) g.drawImage(this.trees[j % 2], j * 43 - 18, 104 + j % 3 * 9, 68, 95)
    for (const x of [15, 124, 404, 525]) g.drawImage(x === 404 ? this.market : this.hut, x, 87, 105, 119)
    rect(g, 'rgba(23,28,61,' + night * .62 + ')', 0, 99, 640, 233)
    for (const x of [45, 151, 478, 550]) {
      rect(g, ivory, x, 168, 11, 11)
      rect(g, ink, x + 5, 168, 1, 11)
      glow(g, x + 5, 174, 25)
    }
  }

  private square(g: Brush, t: number) {
    const close = ease(t, 25, 30) - ease(t, 46, 51)
    const focus = ease(t, 36, 41)
    const zoom = 1 + close * 1.14
    g.save()
    g.translate(320, 166)
    g.scale(zoom, zoom)
    g.translate(-320 + close * (19 - 38 * focus), -166)
    this.landscape(g, t)
    if (t < 22) {
      const run = ease(t, 16, 21)
      this.person(g, 1, 0, 18 + run * 480, 251, squareHeight(251), run === 1 ? 0 : walkFrame(480 * run, squareHeight(251)))
      rect(g, '#ffecbb', 29 + run * 480, 221, 16, 11)
      rect(g, '#b9432f', 35 + run * 480, 224, 4, 4)
    }
    const raise = ease(t, 18, 24)
    const height = 165 - raise * 59
    for (const x of [196, 442]) {
      rect(g, '#522f30', x, 82, 6, 137)
      rect(g, '#c29156', x, 82, 2, 137)
      oval(g, '#ffba56', x - 1, 77, 8, 8)
      const wave = Math.sin(t * 4 + x) * 3
      poly(g, '#c03c32', [[x, 84], [x + 37, 84 + wave], [x + 29, 94], [x + 40, 103 + wave], [x, 102]])
    }
    for (let j = 0; j < 640; j += 3) {
      const y = 39 + Math.floor(25 * Math.sin(Math.PI * (j % 320) / 320) + Math.cos(t + j * .02) * 2)
      rect(g, ink, j, y, 3, 2)
      if (j % 30 === 0) poly(g, palette[(j / 30) % 5], [[j, y], [j + 14, y + 2], [j + 8, y + 16]])
      if (j % 60 === 15 && t > 19 + j * .008) lantern(g, j, y + 9)
    }
    rect(g, '#883335', 200, height, 242, 31)
    rect(g, ivory, 200, height, 242, 2)
    rect(g, '#ffb955', 200, height + 29, 242, 2)
    type(g, '恭 贺 村 长 荣 任 镇 长', 321, height + 22, 17, ivory)
    for (const x of [199, 445]) {
      if (t > 21) lantern(g, x, 144)
      const side = x < 320 ? 1 : -1
      const leave = ease(t, 21.6, 23.4)
      this.person(g, x < 320 ? 2 : 5, side > 0 ? 1 : 0, x - side * (26 + 88 * leave), 210, squareHeight(210), leave === 1 ? 0 : walkFrame(88 * leave, 38))
      if (t < 21.6) line(g, ivory, x, 86, x - side * 22, 192 + Math.sin(t * 7) * 4, 2)
    }
    rect(g, '#633933', 222, 201, 198, 21)
    rect(g, '#e1a45d', 218, 199, 206, 6)
    for (let x = 229; x < 422; x += 14) rect(g, '#935136', x, 205, 11, 15)
    stairs(g)
    const enter = ease(t, 23, 28)
    const heightOnStage = squareHeight(219)
    if (enter < 1) {
      walkOnstage(g, this.cast[0][0], false, enter)
      walkOnstage(g, this.cast[hero][1], true, enter)
    } else {
      const speaking = t >= 39 && t < 49
      const salute = ease(t, 37.7, 38.3) - ease(t, 38.5, 39)
      const nod = Math.sin(Math.PI * ease(t, 38.2, 39.4))
      this.person(g, 0, t < 38 ? 0 : 2, 288, 199, heightOnStage, 0,
        t >= 29 && t < 38.8 ? { right: [.98 + salute, 1.94 + .3 * Math.sin(t * 3) + salute] } : undefined)
      this.person(g, hero, t < 39 ? 1 : 2, 351, 199, heightOnStage - Math.round(nod * 2), 0,
        speaking ? { right: [.95 + .25 * Math.sin(t * 2), 2.24 + .35 * Math.sin(t * 3)] } : t >= 49 ? wave(t * 5) : undefined)
    }
    // A fiddler and a drummer keep time on either side of the stage.
    const beat = t * Math.PI * 3
    for (const side of [-1, 1]) {
      const arrive = ease(t, 24, 29)
      const x = 320 + side * (151 + 200 * (1 - arrive))
      const y = 226
      this.person(g, side === 1 ? 6 : 3, arrive < 1 ? side === 1 ? 1 : 0 : 2, x, y, squareHeight(y), arrive === 1 ? 0 : walkFrame(arrive * 200, 40), arrive < 1 ? undefined : side === 1 ? { left: [.2, 1.9 + Math.sin(beat) * .5], right: [.2, 1.9 - Math.sin(beat) * .5] } : { left: [-.3, -2.35], right: [-.3, -2.1 + Math.sin(beat) * .5] })
      if (side === 1) {
        rect(g, ink, x - 14, y - 14, 28, 17)
        rect(g, '#b24332', x - 12, y - 12, 24, 13)
        rect(g, ivory, x - 12, y - 13, 24, 3)
        for (const sign of [-1, 1]) {
          line(g, ivory, x + sign * 11, y - 18, x + sign * 4, y - 18 + sign * Math.sin(beat) * 6, 2)
        }
      } else {
        oval(g, '#a34324', x - 8, y - 21, 15, 10)
        line(g, '#dca759', x, y - 16, x + 15, y - 20, 3)
        const offset = Math.sin(beat) * 4
        line(g, ivory, x - 4 + offset, y - 24 + offset, x + 6 + offset, y - 9 + offset, 1)
      }
    }
    for (let i = 0; i < 36; i++) {
      const row = Math.floor(i / 12)
      const x = 83 + i % 12 * 43 + row % 2 * 22
      const progress = ease(t, 15 + random(i) * 8, 20 + random(i) * 8)
      const arrival = x + (x < 320 ? -1 : 1) * (1 - progress) * (row === 0 ? 270 : 110)
      const jump = t >= 48 || t > 37 && t < 39.5
      const pulse = t * (5 + random(i) * 2) + i
      const y = 245 + row * 36 + Math.floor(random(i) * 6) + (1 - progress) * 95 - (jump ? Math.max(0, Math.sin(pulse)) * 8 : 0)
      const dir = progress < 1 ? (x < 320 ? 0 : 1) : jump && i % 4 === 0 ? 2 : i % 5 === 0 ? 0 : i % 5 === 1 ? 1 : 3
      let pose: Pose | undefined
      if (progress === 1 && jump) {
        const phase = pulse + .35 * Math.sin(t + i)
        if (i % 3 === 0) pose = applause(phase * 1.7)
        else if (i % 3 === 1) pose = wave(phase)
        else pose = { left: [1.8, 2.6 + .35 * Math.cos(phase)], right: [1.9, 2.7 + .32 * Math.sin(phase)] }
      } else if (progress === 1 && dir < 2) {
        const talk: [number, number] = [.47 + .25 * Math.sin(pulse), 1.4 + .56 * Math.sin(pulse * .6)]
        pose = dir === 0 ? { right: talk } : { left: talk }
      }
      this.person(g, (i + 2) % 10, dir, arrival, y, squareHeight(245 + row * 36), progress === 1 ? 0 : walkFrame(progress * Math.hypot(row === 0 ? 270 : 110, 95), squareHeight(245 + row * 36)), pose)
    }
    if (t > 48) for (let j = 0; j < 90; j++) {
      const fall = ((t - 48) * .22 + random(j)) % 1
      rect(g, palette[j % 5], Math.floor(random(3 * j) * 610 + Math.sin(t * 3 + j) * 15), Math.floor(fall * 305), 2 + j % 4, 3)
    }
    g.restore()
  }

  private packing(g: Brush, t: number) {
    this.landscape(g, t, true)
    for (const x of [0, 218, 430]) rect(g, '#405d54', x, 0, x === 0 ? 96 : 214, 270)
    rect(g, '#6d4835', 0, 0, 640, 40)
    rect(g, '#693f35', 0, 196, 640, 136)
    for (let j = 0; j < 10; j++) rect(g, '#aa7247', 0, 200 + j * 14, 640, 12)
    for (const x of [89, 151, 215]) rect(g, '#644230', x, 38, 8, 161)
    rect(g, '#744533', 90, 119, 132, 6)
    rect(g, '#352e30', 458, 42, 116, 173)
    rect(g, '#b17445', 465, 51, 101, 160)
    for (let j = 0; j < 3; j++) rect(g, '#884934', 476, 64 + j * 47, 80, 40)
    rect(g, ivory, 478, 129, 7, 6)
    const open = ease(t, 64.1, 64.83)
    rect(g, '#f5d493', 465, 51, Math.round(open * 98), 160)
    glow(g, 480, 135, 93 * open + 1)
    rect(g, '#594237', 268, 61, 119, 74)
    rect(g, '#ecc588', 272, 65, 111, 66)
    for (let j = 0; j < 66; j++) rect(g, '#709498', Math.round(316 + Math.cos(j * .15) * 8), 65 + j, 5, 1)
    for (let j = 0; j < 5; j++)poly(g, '#708852', [[337 + j * 7, 94], [342 + j * 7, 78 + j % 3 * 4], [350 + j * 7, 94]])
    rect(g, '#c15033', 305, 111, 6, 6)
    rect(g, '#814b32', 46, 30, 18, 169)
    for (let j = 0; j < 4; j++) rect(g, '#f6db9d', 19, 129 + j * 14, 21, 2)
    for (let j = 0; j < 3; j++) {
      rect(g, '#603830', 587, 47 + 48 * j, 53, 50)
      for (let k = 0; k < 5; k++) rect(g, [teal, '#9a553a', '#dea55e'][k % 3], 591 + k * 9, 57 + 48 * j, 7, 33)
    }
    rect(g, ink, 230, 180, 122, 55)
    rect(g, '#b87842', 234, 186, 114, 42)
    rect(g, '#f2b967', 225, 175, 132, 11)
    const take = ease(t, 62.2, 62.8), walk = ease(t, 62.8, 64.7)
    const x = 371 + walk * 145
    g.save()
    g.globalAlpha = 1 - ease(t, 64.57, 64.95)
    this.person(g, hero, walk === 0 ? 1 : walk === 1 ? 3 : 0, x, 224, 88, walk === 1 ? 0 : walkFrame(walk * 145, 88), t < 62.3 ? { left: [1.35, 2.1 + .22 * Math.sin(t * 4)] } : undefined)
    if (t < 62.3) {
      const pack = ease(t, 60.3, 61.8)

      const lid = 135 + 20 * ease(t, 61.65, 62.2)
      rect(g, '#803f2a', 311, lid, 29, 19)
      rect(g, '#bd7b54', 313, lid + 2, 25, 15)
      rect(g, '#fff2be', 310 + pack * 12, 154 + pack * 6, 22, 12)
      rect(g, '#ab4227', 318 + pack * 12, 158 + pack * 6, 5, 5)
    }
    bag(g, 311 + take * 42 + walk * 145, 155 + take * 46)
    g.restore()
  }

  private farewell(g: Brush, t: number, traffic: Cast) {
    const depart = ease(t, 75, 79.5)
    const zoom = 1.16 - .16 * ease(t, 74, 77.9)
    g.save()
    g.translate(320, 159 + 36 * ease(t, 74, 77.9))
    g.scale(zoom, zoom)
    g.translate(-320, -195)
    this.landscape(g, t, true)
    rect(g, ink, 137, 120, 70, 17)
    type(g, '村 政 府', 172, 133, 12, ivory)
    rect(g, '#966044', 0, 205, 640, 86)
    rect(g, '#d7a566', 0, 208, 640, 79)
    for (let j = 0; j < 210; j++) rect(g, j % 2 ? '#c7945d' : '#e2b473', j * 87 % 635, 209 + j * 31 % 75, 3 + j % 7, 1)
    const approach = ease(t, 65, 70)
    const car = -58 + approach * 427 + depart * 412
    const party = (front: boolean) => {
      for (let i = 0; i < 14; i++) {
        const x = 34 + i * 44
        if (x > 240 && x < 438 || !front && x === 166) continue
        const join = ease(t, 65 + random(i) * 3, 69 + random(i) * 3)
        const y = (front ? 303 : 199) + (1 - join) * (front ? 76 : -21)
        const px = x + (1 - join) * (x < 320 ? -275 : 275)
        this.person(g, i % 10, join < 1 ? (x < 320 ? 0 : 1) : front ? 3 : 2, px, y, squareHeight(front ? 303 : 199), join === 1 ? 0 : walkFrame(join * 275, squareHeight(front ? 303 : 199)), join === 1 ? wave(t * (4 + random(i) * 2) + i + (front ? 2 : 0)) : undefined)
      }
    }
    party(false)
    this.person(g, 0, 0, 254, 198, squareHeight(198))
    const boarding = ease(t, 73.45, 74.46)
    const door = ease(t, 73, 73.6) - ease(t, 74.46, 75)
    traffic.car(g, car, 251, t, true, { occupied: t >= 74.46, door, moving: approach < 1 || depart > 0 })
    const walk = ease(t, 69, 71.2)
    const x = 169 + Math.min(1, walk * 1.32) * 131 + 52 * ease(t, 72.6, 73.9)
    const y = 193 + 73 * walk - 28 * boarding
    if (t < 74.46) {
      const height = squareHeight(y) * (1 - boarding) + 27 * boarding
      const distance = Math.hypot(131, 55) * Math.min(1, walk * 1.32) + Math.max(0, 73 * walk - 55) + 52 * ease(t, 72.6, 73.9) + boarding * 28
      const dir = boarding > 0 ? 3 : walk === 0 || walk > .76 && t < 72.6 ? 2 : 0
      this.person(g, hero, dir, x, y, height, walk === 1 && t < 72.6 ? 0 : walkFrame(distance, 40), t > 70.9 && t < 73 ? wave(t * 6) : undefined)
      if (t < 74.05) {
        const load = ease(t, 73, 74.3)
        bag(g, x - 31 + 21 * load, y - 19 - 15 * load)
      }
    }
    party(true)
    g.restore()
  }
}

