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
  private official = actorSprite('down', 0, '#7b6f81', false, 'theo')

  draw(g: Brush, elapsed: number) {
    const { index, phase } = introFrame(elapsed)
    g.resetTransform(); g.imageSmoothingEnabled = false
    if (index === 0) this.office(g, phase)
    else if (index === 1) this.journey(g, phase, elapsed)
    else this.village(g, phase, elapsed, index === 3)
    const fade = Math.max(0, 1 - Math.min(phase * 9, (1 - phase) * 10))
    rect(g, 'rgba(21, 34, 29, ' + fade.toFixed(3) + ')', 0, 0, 448, 220)
  }
  private office(g: Brush, phase: number) {
    rect(g, '#443f3c', 0, 0, 448, 220)
    rect(g, '#85684d', 0, 140, 448, 80)
    for (let y = 143; y < 220; y += 13) {
      rect(g, '#6e5948', 0, y, 448, 1)
      for (let x = y % 21; x < 448; x += 47) rect(g, '#a07b56', x, y + 3, 27, 1)
    }
    for (const x of [47, 295]) {
      rect(g, '#373936', x, 27, 105, 84); rect(g, '#9ea6a1', x + 4, 31, 97, 76)
      poly(g, '#c8b982', [[x + 4, 31], [x + 30, 31], [x + 88, 107], [x + 62, 107]])
      rect(g, '#585049', x + 50, 30, 5, 79); rect(g, '#585049', x + 4, 68, 97, 5)
    }
    const approach = Math.min(phase / .32, 1)
    const turn = Math.min(Math.max(0, (phase - .32) / .18), 1)
    const leave = Math.min(Math.max(0, (phase - .76) / .24), 1)
    const player = 62 + approach * 91 + turn * 29 - leave * 116
    const feet = 184 + turn * 25
    g.drawImage(this.official, 244, 91, 44, 51)
    rect(g, '#463f35', 181, 128, 119, 53); rect(g, '#ae8357', 181, 128, 119, 15); rect(g, '#7f5c42', 186, 147, 109, 22)
    const letter = Math.round(246 - Math.min(phase * 2, 1) * 55)
    rect(g, '#dccc9d', letter, 128, 29, 9); rect(g, '#a7594c', letter + 21, 131, 4, 4)
    for (let y = 130; y < 136; y += 2) rect(g, '#a99674', letter + 3, y, 12, 1)
    const walking = phase < .5 || phase > .76
    const frames = leave > 0 ? this.departure : this.person
    g.drawImage(frames[walking ? Math.floor(phase * 43) % 4 : 0], Math.round(player), Math.round(feet) - 44, 36, 44)
    if (phase >= .5) {
      rect(g, '#baa276', letter, 128, 29, 9)
      rect(g, '#ead9a8', Math.round(player) + 22, Math.round(feet) - 24, 14, 9)
      rect(g, '#9b584a', Math.round(player) + 30, Math.round(feet) - 21, 3, 3)
    }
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
    for (let i = 0; i < 15; i++) rect(g, '#c9af7c', Math.floor(i * 45 - phase * 226), 182, 15, 2)
    const x = Math.round(86 + phase * 177), bounce = Math.floor(elapsed / 110) % 2
    rect(g, '#535848', x - 4, 187, 68, 5)
    poly(g, '#415956', [[x, 185], [x + 4, 169], [x + 18, 167], [x + 25, 150 + bounce], [x + 47, 150 + bounce], [x + 60, 172], [x + 64, 174], [x + 64, 185]])
    rect(g, '#b0bfad', x + 26, 153 + bounce, 17, 10); rect(g, '#6b8d7c', x + 4, 173, 54, 8); rect(g, '#ffe298', x + 58, 175, 6, 3)
    for (const wheel of [9, 45]) { rect(g, '#353935', x + wheel, 181, 11, 10); rect(g, '#b9aa8d', x + wheel + 4, 184 + bounce, 4, 4) }
  }
  private village(g: Brush, phase: number, elapsed: number, meeting: boolean) {
    rect(g, '#8fa663', 0, 0, 448, 220)
    const pan = meeting ? -75 : Math.round(15 - phase * 124)
    g.save(); g.translate(pan, 0)
    rect(g, '#699796', 410, 0, 115, 220); rect(g, '#c4bb85', 404, 0, 6, 220)
    for (let n = 0; n < 170; n++) {
      const x = (n * 59) % 538, y = (n * 97) % 220
      rect(g, x > 411 ? '#9ebeb0' : n % 2 ? '#9eae72' : '#728650', x + Math.floor(elapsed / 170) % (x > 411 ? 8 : 1), y, 2 + n % 4, 1)
    }
    rect(g, '#c1a674', 0, 149, 553, 29); rect(g, '#dbc38a', 0, 153, 553, 3)
    rect(g, '#ae8b62', 233, 58, 18, 100)
    for (const [x, y] of [[45, 35], [89, 76], [130, 20], [287, 24], [354, 25], [379, 77], [73, 184]]) g.drawImage(this.trees[x % 2], x, y, 35, 50)
    g.drawImage(this.cottage, 153, 65, 76, 78); g.drawImage(this.market, 272, 73, 78, 70)
    g.drawImage(this.farm, 5, 79, 88, 65)
    g.drawImage(this.person[Math.floor(elapsed / 125) % 4], Math.round(meeting ? 203 + Math.min(phase * 1.9, 1) * 54 : 112 + phase * 176), 138, 36, 42)
    g.drawImage(this.nora[meeting && phase > .58 ? 0 : Math.floor(elapsed / 170) % 4], Math.round(meeting ? 325 - Math.min(phase * 2, 1) * 29 : 307), 134, 36, 42)
    if (meeting && phase > .53) {
      const exchange = Math.round(318 - Math.min(1, (phase - .53) * 3) * 36)
      rect(g, '#83644a', exchange, 160, 10, 9); rect(g, '#ebd5a0', exchange + 1, 161, 8, 6)
      rect(g, '#ecc477', exchange + 6, 156, 8, 2); rect(g, '#f7dc91', exchange + 6, 154, 3, 4)
    }
    g.restore()
  }
}
