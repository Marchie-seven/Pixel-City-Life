import { AppointmentScene, ease, sleeve } from './appointment'
import { actorSprite, buildingSprite, propSprite } from './sprites'
import { rect, poly, type Brush } from './pixels'

export const INTRO_LENGTH = 38000
const shots = [0, 8200, 18200, 28200, INTRO_LENGTH]
export function introFrame(ms: number) {
  const act = Math.min(3, shots.findIndex((end, index) => index > 0 && ms < end) - 1)
  const index = Math.max(0, ms >= shots[4] ? 3 : act)
  return { index, phase: Math.max(0, Math.min(1, (ms - shots[index]) / (shots[index + 1] - shots[index]))) }
}
export class IntroArt {
  private trees = [propSprite('pine', 0), propSprite('oak', 1)]
  private cottage = buildingSprite('cottage', 2, 2)
  private market = buildingSprite('market', 2, 2)
  private farm = buildingSprite('farm', 3, 2)
  private person = Array.from({ length: 4 }, (_, step) => actorSprite('right', step, '#768c96', true))
  private departure = Array.from({ length: 4 }, (_, step) => actorSprite('left', step, '#768c96', true))
  private nora = Array.from({ length: 4 }, (_, step) => actorSprite('left', step, '#d1af55', false, 'nora'))
  private appointment = new AppointmentScene()

  draw(g: Brush, elapsed: number) {
    const { index, phase } = introFrame(elapsed)
    g.resetTransform(); g.imageSmoothingEnabled = false
    if (index === 0) this.appointment.draw(g, elapsed, this.person, this.departure)
    else if (index === 1) this.journey(g, phase, elapsed)
    else this.village(g, phase, elapsed, index === 3)
    const fade = 1 - ease(phase, 0, .08) + ease(phase, .93, 1)
    rect(g, 'rgba(21, 34, 29, ' + fade.toFixed(3) + ')', 0, 0, 448, 220)
  }
  private journey(g: Brush, phase: number, elapsed: number) {
    rect(g, '#b7c0a0', 0, 0, 448, 158)
    rect(g, '#eccd91', 313, 24, 22, 22)
    for (let i = -1; i < 6; i++) {
      const x = Math.floor(i * 144 - phase * 100)
      poly(g, '#728d86', [[x - 70, 137], [x + 34, 38 + i % 2 * 11], [x + 116, 132]])
      poly(g, '#dae0c0', [[x + 1, 70], [x + 34, 38 + i % 2 * 11], [x + 61, 72], [x + 37, 65], [x + 23, 72]])
    }
    rect(g, '#6a8a56', 0, 123, 448, 97)
    for (let i = -1; i < 16; i++) {
      const x = Math.floor(i * 55 - phase * 325)
      if (i % 4 === 0) {
        for (let j = 0; j < 6; j++) rect(g, j % 2 ? '#d1b678' : '#92944b', x, 141 + j * 3, 46, 2)
      } else g.drawImage(this.trees[Math.abs(i) % 2], x, 102 + (i % 4) * 6, 40, 51)
    }
    rect(g, '#ab956c', 0, 166, 448, 29); rect(g, '#e0bd83', 0, 169, 448, 2)
    for (let i = 0; i < 16; i++) rect(g, '#c9af7c', Math.floor(i * 45 - phase * 226), 182, 15, 2)
    const x = Math.round(86 + phase * 177), bounce = Math.floor(elapsed / 110) % 2
    rect(g, '#535848', x - 4, 187, 68, 5)
    poly(g, '#415956', [[x, 185], [x + 4, 169], [x + 18, 167], [x + 25, 150 + bounce], [x + 47, 150 + bounce], [x + 60, 172], [x + 64, 174], [x + 64, 185]])
    rect(g, '#b0bfad', x + 26, 153 + bounce, 17, 10); rect(g, '#6b8d7c', x + 4, 173, 54, 8); rect(g, '#ffe298', x + 58, 175, 6, 3)
    rect(g, '#f1ce85', x + 35, 156 + bounce, 5, 6)
    rect(g, '#704636', x + 33, 155 + bounce, 8, 3)
    for (let i = 0; i < 6; i++) {
      const drift = (phase * 10 + i / 6) % 1
      rect(g, '#e4c68b88', x - Math.round(46 * drift), 186 - Math.round(12 * drift) + i % 3, 8 - Math.floor(7 * drift), 2)
    }
    for (const wheel of [9, 45]) { rect(g, '#353935', x + wheel, 181, 11, 10); rect(g, '#b9aa8d', x + wheel + 4, 184 + bounce, 4, 4) }
    for (let i = 0; i < 10; i++) {
      const post = Math.round(i * 110 - phase * 605)
      rect(g, '#674c3b', post, 196, 6, 24)
      rect(g, '#cc9963', post, 196, 6, 3)
    }
  }
  private village(g: Brush, phase: number, elapsed: number, meeting: boolean) {
    rect(g, '#8fa663', 0, 0, 448, 220)
    const pan = meeting ? -75 : -Math.round(75 * ease(phase, 0, 1))
    const zoom = meeting ? 1 + .48 * ease(phase, 0, .64) : 1
    g.save()
    g.translate(218, 143)
    g.scale(zoom, zoom)
    g.translate(pan - 218, -143)
    rect(g, '#699796', 410, 0, 115, 220); rect(g, '#c4bb85', 404, 0, 6, 220)
    for (let n = 0; n < 170; n++) {
      const x = (n * 59) % 538, y = (n * 97) % 220
      rect(g, x > 411 ? '#9ebeb0' : n % 2 ? '#9eae72' : '#728650', x + Math.floor(elapsed / 170) % (x > 411 ? 8 : 1), y, 2 + n % 4, 1)
    }
    rect(g, '#c1a674', 0, 149, 553, 29); rect(g, '#dbc38a', 0, 153, 553, 3)
    for (let x = 400; x < 525; x += 9) {
      rect(g, '#825840', x, 147, 9, 34)
      rect(g, '#c08a57', x, 148, 8, 31)
      rect(g, '#d8a86d', x, 149, 1, 30)
      if ((x - 400) % 27 === 0) {
        rect(g, '#5d4032', x, 140, 5, 12)
        rect(g, '#d8a86d', x, 140, 5, 3)
      }
    }
    for (let i = 0; i < 5; i++) {
      const drift = (elapsed / 2600 + i / 5) % 1
      const size = 3 + Math.floor(5 * drift)
      rect(g, '#f5ecc375', 210 + Math.round(12 * drift), 92 - Math.round(34 * drift), size, size)
    }
    rect(g, '#ae8b62', 233, 58, 18, 100)
    for (const [x, y] of [[45, 35], [89, 76], [130, 20], [287, 24], [354, 25], [379, 77], [73, 184]]) g.drawImage(this.trees[x % 2], x, y, 35, 50)
    g.drawImage(this.cottage, 153, 65, 76, 78); g.drawImage(this.market, 272, 73, 78, 70)
    g.drawImage(this.farm, 5, 79, 88, 65)
    const approach = ease(phase, .03, .39)
    const hero = Math.round(meeting ? 203 + approach * 54 : 94 + phase * 109)
    const nora = Math.round(meeting ? 325 - approach * 29 : 325)
    const nod = meeting ? Math.round(2 * Math.sin(Math.PI * ease(phase, .65, .73))) : 0
    g.drawImage(this.person[meeting && approach === 1 ? 0 : Math.floor(hero / 4) % 4], hero, 138 + nod, 36, 42)
    g.drawImage(this.nora[meeting && approach < 1 ? Math.floor((325 - nora) / 4) % 4 : 0], nora, 136, 36, 42)
    if (meeting) {
      const reach = ease(phase, .4, .51)
      const take = ease(phase, .53, .63)
      const hand = Math.round(303 - 9 * reach - 8 * take)
      sleeve(g, '#d1af55', 304, 161, Math.round(303 - 9 * (reach - take)), 164)
      sleeve(g, '#768c96', 285, 162, Math.round(285 + 9 * (reach - take)), 164 + nod)
      rect(g, '#65432f', hand - 6, 158 + nod, 12, 10)
      rect(g, '#ebd5a0', hand - 5, 159 + nod, 10, 6)
      rect(g, '#ecc477', hand - 3, 155 + nod, 8, 2)
      rect(g, '#f7dc91', hand - 4, 153 + nod, 3, 4)
    }
    g.restore()
  }
}
