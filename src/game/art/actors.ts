import type { Direction } from '../../types/game'
import { canvas, oval, rect } from './pixels'
import { hash } from '../world'

type Look = [skin: string, hair: string, highlight: string, trousers: string, headwear: 'hat' | 'bun' | 'braid' | 'short' | 'hood', accent: string]
const neighbours: Record<string, Look> = {
  mira: ['#e6b08f', '#754c42', '#b47754', '#6f5b74', 'braid', '#ecd0a0'],
  theo: ['#bf8b6a', '#48443e', '#80604e', '#495869', 'short', '#bca284'],
  nora: ['#efd1a4', '#876647', '#bd8e60', '#6d684b', 'bun', '#8e6b54'],
  oren: ['#c09370', '#6e695c', '#aa9781', '#414f61', 'hat', '#9f8b67'],
  ada: ['#b98369', '#3b393b', '#71544a', '#6d577a', 'bun', '#ead3a1'],
  finn: ['#dca385', '#5d4c40', '#9c7457', '#495e4d', 'hood', '#ba985b'],
  bea: ['#d9a687', '#604d40', '#a37258', '#744f4c', 'braid', '#ece0b6'],
  jun: ['#e1ac84', '#423f45', '#71616c', '#465a73', 'short', '#e4c28c'],
  iris: ['#e7ba99', '#945b5c', '#cc9070', '#72546a', 'hat', '#c6a47b'],
  sol: ['#aa745b', '#51463b', '#856c5a', '#4f6863', 'short', '#e5d9af'],
}
const farmer: Look = ['#e8b68e', '#66483d', '#a0694a', '#425b60', 'hat', '#c68a64']

const newcomerLooks: Look[] = [
  ['#e8b599', '#734532', '#bc7e56', '#435863', 'braid', '#f2ca87'],
  ['#bd8863', '#433d37', '#89724c', '#586857', 'hat', '#d88d66'],
  ['#8e5d49', '#313032', '#805b50', '#504460', 'short', '#d4b38b'],
  ['#f0c6a2', '#8b6346', '#c1a46a', '#4a585e', 'hood', '#aea6d0'],
  ['#d39b78', '#634550', '#a76b58', '#436356', 'bun', '#edba7d'],
  ['#ae7457', '#483c3d', '#8a6860', '#514d75', 'braid', '#8dbbb2'],
  ['#ecc1a2', '#986750', '#d2a274', '#5b5261', 'short', '#c0c982'],
  ['#9f7056', '#514638', '#947b58', '#4b6367', 'hood', '#dcb081'],
]
const actorVariant = (id: string) => id.startsWith('pcl-') ? hash(id) % newcomerLooks.length : undefined
export function actorArtKey(id: string) { return actorVariant(id) ?? id }

export function actorSprite(direction: Direction, frame: number, shirt: string, player = false, id = '') {
  const node = canvas(22, 29)
  const g = node.getContext('2d')!
  const variant = actorVariant(id)
  const [skin, hair, highlight, trousers, headwear, accent] = player ? farmer : variant === undefined ? neighbours[id] ?? neighbours.mira : newcomerLooks[variant]
  const outline = '#403d38', boots = '#57473c'
  const stepping = frame === 1 || frame === 3
  const bob = stepping ? 1 : 0
  const blink = frame === 4
  const front = direction === 'down'
  const back = direction === 'up'
  const side = direction === 'left' ? -1 : direction === 'right' ? 1 : 0
  const faceX = 6 + side
  const leftStep = frame === 1 ? 2 : 0, rightStep = frame === 3 ? 2 : 0
  oval(g, '#35483b64', 3, 23, 17, 5)
  rect(g, outline, 6, 19 - bob, 10, 6)
  rect(g, trousers, 7, 19 - bob, 3, 6 - leftStep)
  rect(g, trousers, 12, 19 - bob, 3, 6 - rightStep)
  rect(g, boots, 5 + side, 24 - leftStep, 5, 2)
  rect(g, boots, 11 + side, 24 - rightStep, 5, 2)
  rect(g, '#937a60', 6 + side, 24 - leftStep, 3, 1)
  rect(g, outline, 5, 13 - bob, 12, 9)
  rect(g, shirt, 6, 12 - bob, 10, 8)
  rect(g, accent + '92', 7, 13 - bob, 5, 2)
  rect(g, '#2f4e454f', 8, 18 - bob, 8, 2)
  rect(g, outline, 4 + Math.max(side, 0), 15 - rightStep, 3, 6)
  rect(g, shirt, 4 + Math.max(side, 0), 15 - rightStep, 2, 4)
  rect(g, skin, 4 + Math.max(side, 0), 19 - rightStep, 2, 2)
  rect(g, outline, 15 + Math.min(side, 0), 15 - leftStep, 3, 6)
  rect(g, shirt, 16 + Math.min(side, 0), 15 - leftStep, 2, 4)
  rect(g, skin, 16 + Math.min(side, 0), 19 - leftStep, 2, 2)
  if (back || (player && side !== 0)) {
    rect(g, '#725441', 7 - side, 13 - bob, 8, 7)
    rect(g, '#ad845c', 8 - side, 13 - bob, 6, 6)
    rect(g, '#d7ab73', 8 - side, 13 - bob, 5, 1)
    rect(g, '#f1cc91', 10 - side, 17 - bob, 2, 1)
  } else if (player || id === 'bea' || id === 'sol') {
    rect(g, accent, 8, 14 - bob, 6, 2)
    rect(g, accent, 10, 16 - bob, 4, 4)
    rect(g, '#674d43', 10, 18 - bob, 4, 1)
  } else {
    rect(g, accent, 7, 16 - bob, 2, 3)
    rect(g, accent, 14, 13 - bob, 1, 5)
  }
  oval(g, outline, faceX - 1, 1 - bob, 11, 13)
  rect(g, hair, faceX, 2 - bob, 9, 10)
  if (!back) {
    rect(g, skin, faceX + 1, 6 - bob, 8, 6)
    rect(g, '#f4cb9f65', faceX + 2, 6 - bob, 4, 2)
    rect(g, '#774a3c48', faceX + 5, 10 - bob, 3, 1)
    const eye = side < 0 ? faceX + 2 : faceX + 6
    rect(g, outline, eye, 8 - bob, blink ? 2 : 1, blink ? 1 : 2)
    if (front) rect(g, outline, faceX + 2, 8 - bob, blink ? 2 : 1, blink ? 1 : 2)
    if (front) rect(g, '#a66b5b', faceX + 4, 11 - bob, 2, 1)
    if (id === 'ada' || id === 'jun') rect(g, '#756356', faceX + 2, 8 - bob, 5, 1)
  } else {
    rect(g, highlight, faceX + 1, 4 - bob, 5, 1)
    rect(g, hair, faceX + 1, 9 - bob, 7, 3)
  }
  if (headwear === 'hat' || headwear === 'hood') {
    const hat = headwear === 'hat' ? (player ? '#b88155' : accent) : '#5d8060'
    rect(g, outline, faceX - 2, 4 - bob, 13, 2)
    rect(g, hat, faceX - 1, 4 - bob, 11, 1)
    oval(g, hat, faceX, 0 - bob, 9, 5)
    rect(g, '#e2bf8389', faceX + 1, 1 - bob, 6, 1)
    rect(g, highlight, faceX + 1, 3 - bob, 7, 1)
  } else {
    rect(g, highlight, faceX + 1, 3 - bob, 5, 2)
    rect(g, hair, faceX + (side > 0 ? 0 : 7), 5 - bob, 2, 4)
    if (headwear === 'braid') {
      rect(g, hair, faceX - 1, 8 - bob, 3, 7)
      rect(g, highlight, faceX, 10 - bob, 1, 3)
      rect(g, accent, faceX, 13 - bob, 2, 1)
    }
    if (headwear === 'bun') oval(g, highlight, faceX + 7, 1 - bob, 4, 4)
  }
  return node
}
