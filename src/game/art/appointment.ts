import { canvas, oval, poly, rect, type Brush } from './pixels'
import { actorSprite } from './sprites'

export function ease(time: number, from: number, to: number) {
  const t = Math.max(0, Math.min(1, (time - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

// All positions are in film pixels, before the camera transform.
export function appointment(ms: number) {
  const walk = ease(ms, 350, 3010)
  const offer = ease(ms, 3350, 4110)
  const reach = ease(ms, 3940, 4650)
  const flight = ease(ms, 4110, 5000)
  const fold = ease(ms, 5200, 5750)
  const stow = ease(ms, 6020, 6480)
  const exit = ease(ms, 6860, 8320)
  const x = Math.round(67 + 111 * walk - 94 * exit)
  const giveX = Math.round(244 - 12 * offer)
  const giveY = Math.round(126 - 11 * offer)
  const handX = x + Math.round(12 + 10 * reach - 6 * fold - 15 * stow)
  const handY = Math.round(140 - 13 * reach + 2 * fold + 5 * stow)
  const letterX = Math.round(giveX + (handX - giveX) * flight)
  const letterY = Math.round(giveY + (handY - giveY) * flight - 9 * Math.sin(Math.PI * flight))
  return { x, giveX, giveY, handX, handY, letterX, letterY, reach, stow, exit, walk }
}

function interior() {
  const room = canvas(448, 220)
  const g = room.getContext('2d')!
  rect(g, '#537065', 0, 0, 448, 220)
  for (let x = 0; x < 448; x += 14) rect(g, '#47665d', x, 0, 1, 110)
  rect(g, '#563e35', 0, 99, 448, 35)
  rect(g, '#ce9961', 0, 99, 448, 3)
  for (let x = 0; x < 448; x += 28) rect(g, '#815743', x, 104, 25, 24)
  for (let y = 134; y < 220; y += 11) {
    rect(g, '#634839', 0, y, 448, 11)
    for (let x = -(y % 67); x < 448; x += 67) {
      rect(g, '#986947', x, y, 66, 10)
      rect(g, '#b78256', x + 2, y + 1, 49, 1)
    }
  }
  for (const x of [65, 309]) {
    rect(g, '#493934', x, 16, 81, 83)
    rect(g, '#acd3c1', x + 4, 20, 73, 74)
    for (let i = 0; i < 73; i++) {
      const y = Math.round(61 + 7 * Math.sin(i / 11))
      rect(g, '#759889', x + 4 + i, y, 1, 94 - y)
      rect(g, '#57796a', x + 4 + i, 79 - i % 9, 1, 15 + i % 9)
    }
    rect(g, '#775440', x + 38, 20, 5, 74)
    rect(g, '#775440', x, 53, 80, 4)
    rect(g, '#e4b374', x - 4, 94, 89, 4)
    poly(g, '#ffec9b24', [[x + 5, 20], [x + 37, 20], [x + 116, 166], [x + 66, 166]])
  }
  rect(g, '#493635', 179, 22, 97, 60)
  rect(g, '#bc915d', 182, 25, 91, 54)
  rect(g, '#e0c893', 184, 27, 87, 50)
  for (let i = 0; i < 50; i++) {
    const x = Math.round(228 + 9 * Math.sin(i / 7))
    rect(g, '#729b92', x, 27 + i, 4, 1)
    if (i % 4 === 0) rect(g, '#ad774c', 194 + i, 39 + i / 2, 2, 1)
  }
  for (const x of [195, 204, 212, 245, 254]) {
    const y = x < 220 ? 61 : 38
    poly(g, '#879360', [[x, y], [x + 5, y - 9], [x + 10, y]])
  }
  rect(g, '#ac4834', 241, 62, 4, 4)
  for (const x of [17, 396]) {
    rect(g, '#49362f', x, 42, 39, 96)
    for (let y = 47; y < 130; y += 22) {
      rect(g, '#ad7548', x + 3, y, 33, 18)
      rect(g, '#684433', x + 14, y + 6, 11, 6)
      rect(g, '#e7be78', x + 15, y + 7, 9, 3)
    }
  }
  for (const [i, color] of ['#523837', '#954e42', '#dbab69', '#85483e'].entries())
    rect(g, color, 125 + i * 3, 140 + i * 3, 209 - i * 6, 61 - i * 6)
  for (let x = 137; x < 321; x += 9) rect(g, '#d09b65', x, 186, 4, 2)
  oval(g, '#34282866', 201, 154, 133, 23)
  return room
}

function desk(g: Brush) {
  rect(g, '#432f2c', 211, 121, 111, 47)
  rect(g, '#89533a', 216, 139, 101, 25)
  rect(g, '#6b3d31', 221, 142, 91, 19)
  rect(g, '#996042', 223, 144, 87, 15)
  rect(g, '#d3995d', 211, 122, 111, 12)
  rect(g, '#f0c27a', 211, 134, 111, 2)
  rect(g, '#48665b', 230, 123, 52, 9)
  for (let y = 126; y >= 118; y -= 4) {
    rect(g, '#6f4830', 284, y, 17, 4)
    rect(g, '#f0d3a0', 285, y, 15, 2)
  }
  rect(g, '#6d4931', 305, 103, 3, 26)
  rect(g, '#885732', 299, 126, 14, 4)
  oval(g, '#fbd46e38', 289, 94, 35, 33)
  oval(g, '#346459', 295, 97, 23, 15)
  rect(g, '#ffdb83', 295, 107, 23, 4)
}

export function sleeve(g: Brush, color: string, x: number, y: number, endX: number, endY: number) {
  const steps = Math.max(1, Math.abs(endX - x), Math.abs(endY - y))
  for (let i = 0; i <= steps; i++) {
    const left = Math.round(x + (endX - x) * i / steps)
    const top = Math.round(y + (endY - y) * i / steps)
    rect(g, '#463936', left - 3, top - 3, 7, 8)
    rect(g, color, left - 2, top - 2, 5, 5)
  }
  rect(g, '#efb77f', endX - 2, endY - 3, 5, 6)
}

export class AppointmentScene {
  private room = interior()
  private clerk = actorSprite('left', 0, '#7b6f81', false, 'theo')
  private turn = actorSprite('down', 0, '#768c96', true)
  private blink = actorSprite('right', 4, '#768c96', true)

  draw(g: Brush, ms: number, arriving: HTMLCanvasElement[], leaving: HTMLCanvasElement[]) {
    const pose = appointment(ms)
    const focus = ease(ms, 300, 4690) - ease(ms, 6020, 8200)
    const zoom = 1 + .47 * focus
    g.save()
    g.translate(224, 110)
    g.scale(zoom, zoom)
    g.translate(-224 + 10 * focus, -110 - 8 * focus)
    g.drawImage(this.room, 0, 0)
    const lean = ease(ms, 3350, 4110) - ease(ms, 4230, 4780)
    g.drawImage(this.clerk, 234 - Math.round(4 * lean), 73 + Math.round(3 * lean), 44, 58)
    desk(g)
    const release = ease(ms, 4130, 4710)
    sleeve(g, '#7b6f81', 244, 107, pose.giveX + Math.round(14 * release), pose.giveY + Math.round(7 * release))
    const step = Math.floor((111 * pose.walk + 94 * pose.exit) / 5) % 4
    const body = ms >= 6780 ? leaving[pose.exit ? step : 0] : ms >= 6540 ? this.turn
      : ms > 5800 && ms < 5940 ? this.blink : arriving[pose.walk < 1 ? step : 0]
    g.drawImage(body, pose.x - 22, 102, 44, 58)
    if (pose.reach && pose.stow < 1) sleeve(g, '#768c96', pose.x + 11, 136, pose.handX, pose.handY)
    if (pose.stow < 1) {
      const width = Math.round(18 * (1 - pose.stow))
      if (width > 0) {
        g.save()
        g.translate(pose.letterX, pose.letterY)
        g.scale(width / 18, 1)
        rect(g, '#604132', -9, -6, 18, 12)
        rect(g, '#ffedbc', -8, -5, 16, 10)
        poly(g, '#ce9e63', [[-8,-5],[8,-5],[0,2]])
        rect(g, '#ae4232', -2, -1, 4, 4)
        if (ms >= 5000) rect(g, '#efb77f', -7, 2, 5, 4)
        g.restore()
      }
    }
    g.restore()
  }
}
