import type { BuildingArt, Direction } from '../../types/game'
import type { PropKind } from '../world'
import { canvas, oval, poly, rect, type Brush } from './pixels'

const spruce = [
  ['#355e44', '#47794b', '#598b50', '#73a45a', '#9bb468'],
  ['#355c43', '#417046', '#54854c', '#70a15b', '#8caf68'],
  ['#3e6747', '#4c7a4d', '#639351', '#83a75f', '#a9b674'],
  ['#365740', '#456d47', '#567f4e', '#6f9857', '#87a962'],
  ['#435e46', '#517a4e', '#6b9754', '#8eaa5e', '#aab96e'],
  ['#365942', '#427247', '#57874d', '#76a35d', '#9db770'],
]
export function propSprite(kind: PropKind, variant: number) {
  const large = kind === 'pine' || kind === 'oak'
  const smallTree = variant % 3 === 1
  const node = canvas(large ? (smallTree ? 26 : 32) : 20, large ? (smallTree ? 33 : 39) : 20)
  const g = node.getContext('2d')!
  const [outline, shade, middle, light, glint] = spruce[variant % spruce.length]
  if (large) {
    const x = Math.round(node.width / 2), floor = node.height - 4, lift = smallTree ? 5 : 0
    oval(g, '#3b574b55', x - 11, floor - 4, 25, 7)
    rect(g, '#513e37', x - 2, floor - 9, 5, 9)
    rect(g, '#916953', x - 1, floor - 7, 2, 6)
    if (kind === 'pine') {
      const canopy = (y: number, width: number, height: number) => {
        poly(g, outline, [[x, y], [x + 4, y + 6], [x + 4, y + 8], [x + width, y + height - 2], [x + width - 3, y + height], [x - width + 1, y + height], [x - width, y + height - 2], [x - 5, y + 7]])
        poly(g, shade, [[x, y + 1], [x + 2, y + 5], [x + width - 2, y + height - 3], [x + 1, y + height - 2], [x - 3, y + height - 4], [x - width + 2, y + height - 2]])
        poly(g, middle, [[x, y + 1], [x + 1, y + 5], [x + 4, y + height - 4], [x - 2, y + height - 4], [x - width + 2, y + height - 3]])
        poly(g, light, [[x, y + 1], [x + 1, y + 8], [x - 4, y + height - 4], [x - width + 3, y + height - 4]])
        rect(g, glint, x - 3, y + Math.floor(height * .61), 2, 1)
      }
      canopy(14 - lift, smallTree ? 11 : 13, 16)
      canopy(7 - Math.floor(lift / 2), smallTree ? 9 : 11, 16)
      canopy(1, smallTree ? 7 : 9, 15)
      rect(g, glint, x - 1, 5, 1, 3)
    } else {
      oval(g, outline, x - 13 + (smallTree ? 3 : 0), 7, smallTree ? 22 : 28, floor - 10)
      oval(g, shade, x - 9, 4, 19, floor - 9)
      oval(g, middle, x - 11, 8, 22, floor - 15)
      oval(g, light, x - 9, 6, 17, floor - 16)
      oval(g, middle, x + 1, 11, 11, floor - 18)
      oval(g, shade, x + 3, 18 - Math.floor(lift / 2), 9, 9)
      oval(g, light, x - 12, 12, 10, 9)
      oval(g, glint, x - 8, 8, 9, 5)
      for (const [px, py] of [[-8, 15], [-5, 17], [3, 13], [-2, 10], [-10, 19], [2, 19]]) rect(g, glint, x + px, py, 2, 1)
      rect(g, outline, x - 5, floor - 8, 4, 2)
    }
    return node
  }
  if (kind === 'rock') {
    oval(g, '#43594a58', 2, 13, 17, 5)
    poly(g, '#636d6a', [[2, 14], [4, 8], [9, 5], [14, 6], [18, 11], [17, 15], [12, 17], [5, 16]])
    poly(g, '#8b9590', [[3, 13], [5, 8], [10, 5], [15, 7], [16, 11], [11, 14], [7, 12]])
    poly(g, '#b5b7a8', [[6, 9], [9, 6], [13, 7], [14, 9], [10, 10]])
    rect(g, '#748969', 5, 13, 3, 2)
  } else if (kind === 'flowers' || kind === 'grass' || kind === 'reeds') {
    const petal = ['#f5dda0', '#e9c282', '#ead6dc', '#d8abc0', '#f1e9bd', '#b8b3d6'][variant]
    for (const [x, y] of [[2, 15], [7, 10], [13, 15], [16, 11]]) {
      rect(g, kind === 'reeds' ? '#688a60' : '#648b4d', x, y - 3, 1, 4)
      rect(g, '#7da050', x - 1, y - 1, 3, 1)
      if (kind === 'flowers') {
        rect(g, petal, x - 1, y - 5, 3, 2)
        rect(g, '#c9925d', x, y - 5, 1, 1)
      } else if (kind === 'reeds') rect(g, '#a18b5e', x, y - 6, 1, 3)
    }
  } else if (kind === 'berry') {
    oval(g, '#537751', 1, 10, 17, 8)
    oval(g, '#78a059', 3, 7, 12, 8)
    for (const [x, y] of [[5, 11], [10, 9], [14, 13], [8, 14]]) {
      rect(g, '#914b57', x, y, 2, 2)
      rect(g, '#e39a89', x, y, 1, 1)
    }
  } else if (kind === 'fence') {
    rect(g, '#5e664a66', 3, 15, 16, 3)
    rect(g, '#8d674c', 0, 10, 20, 3)
    rect(g, '#c19b68', 0, 10, 20, 1)
    rect(g, '#876249', 3, 5, 4, 12)
    rect(g, '#c49b6a', 3, 5, 2, 11)
    rect(g, '#e0b985', 3, 5, 3, 1)
  } else if (kind === 'sign') {
    rect(g, '#674e38', 8, 6, 3, 11)
    rect(g, '#745439', 3, 5, 13, 7)
    rect(g, '#c3a579', 3, 4, 13, 6)
    rect(g, '#6c5a42', 6, 6, 7, 1)
    rect(g, '#8e7049', 7, 8, 4, 1)
  } else if (kind === 'lilies') {
    oval(g, '#528a6e', 5, 7, 9, 5)
    rect(g, '#9eb573', 7, 7, 4, 1)
    rect(g, '#70a699', 10, 9, 5, 1)
    rect(g, '#f1cbd8', 8, 6, 2, 2)
  } else if (kind === 'stump') {
    oval(g, '#4c5c436a', 4, 13, 12, 4)
    rect(g, '#745840', 6, 10, 8, 6)
    oval(g, '#c7a072', 6, 8, 8, 5)
    oval(g, '#a8835d', 8, 9, 4, 3)
  } else if (kind === 'crates') {
    rect(g, '#604c3d', 4, 10, 12, 8)
    rect(g, '#a88256', 5, 8, 10, 8)
    rect(g, '#d0ac75', 5, 8, 10, 2)
    rect(g, '#755735', 7, 12, 6, 2)
  }
  return node
}

type Roof = [string, string, string, string]
const brick: Roof = ['#66493f', '#945949', '#ad6853', '#c57c60']
const moss: Roof = ['#375b4e', '#487566', '#5f8a73', '#78a187']
const slate: Roof = ['#465667', '#596f86', '#70869a', '#879bae']
const gold: Roof = ['#6f563e', '#997747', '#b99556', '#ceaa6b']

export function buildingSprite(art: BuildingArt, width: number, height: number, level = 1) {
  const w = Math.max(18, width * 16 + 10), h = Math.max(19, height * 16 + 15)
  const node = canvas(w, h)
  const g = node.getContext('2d')!
  const left = 5, right = w - 5, center = Math.floor(w / 2), ground = h - 3
  if (art === 'road') {
    rect(g, '#c3a575', 4, 4, 17, 17)
    rect(g, '#d4b981', 5, 5, 15, 15)
    for (let i = 0; i < 5; i++) rect(g, i % 2 ? '#bfa271' : '#e3c791', 7 + i * 2, 7 + ((i * 5) % 11), 2, 1)
    return node
  }
  if (art === 'park' || art === 'farm') {
    const garden = art === 'farm'
    oval(g, '#45644345', left - 2, ground - 14, w - 7, 17)
    rect(g, garden ? '#906f4e' : '#719852', left, 11, right - left, h - 15)
    rect(g, garden ? '#b39060' : '#94af60', left + 2, 13, right - left - 4, h - 19)
    if (garden) {
      for (let x = left + 3; x < right - 3; x += 7) {
        rect(g, '#826145', x, 17, 3, ground - 18)
        for (let y = 20; y < ground - 2; y += 5) {
          rect(g, '#47784b', x, y, 4, 2)
          rect(g, '#9cb55c', x + 1, y - 1, 2, 1)
          rect(g, '#ceaa57', x + 2, y + 2, 1, 1)
        }
      }
      fence(g, left, right, 13)
      fence(g, left, right, ground - 2)
      rect(g, '#685445', left + 1, 4, 12, 10)
      poly(g, '#836646', [[left - 1, 6], [left + 6, 0], [left + 14, 6]])
      rect(g, '#c19b65', left + 4, 7, 7, 6)
    } else {
      rect(g, '#c7b17a', left, 24, right - left, 6)
      rect(g, '#c7b17a', center - 3, 12, 7, ground - 13)
      oval(g, '#517252', center - 7, 19, 15, 13)
      oval(g, '#b6b6a0', center - 6, 19, 13, 10)
      oval(g, '#77a59b', center - 4, 20, 9, 7)
      rect(g, '#c4dbcd', center, 21, 1, 4)
      for (const x of [left + 3, right - 9]) for (const y of [15, ground - 7]) {
        oval(g, '#618b53', x, y, 7, 6)
        rect(g, '#ebc4ad', x + 2, y + 2, 2, 2)
        rect(g, '#f3dc92', x + 4, y, 2, 2)
      }
    }
    return node
  }

  const palette = art === 'market' ? moss : art === 'workshop' || art === 'warehouse' ? gold : ['apartment', 'clinic', 'hall'].includes(art) ? slate : brick
  const [, shade, mid, light] = palette
  const bodyTop = art === 'apartment' ? 18 : h - (art === 'market' ? 24 : 26)
  const wall = art === 'clinic' || art === 'hall' ? '#e0d7b8' : art === 'workshop' ? '#c9a97c' : '#e1c399'
  const wallShadow = art === 'warehouse' ? '#9f8058' : '#aa8769'
  oval(g, '#3f564957', left - 2, ground - 8, right - left + 9, 12)
  rect(g, '#574b40', left, bodyTop, right - left, ground - bodyTop)
  rect(g, wallShadow, left + 1, bodyTop + 2, right - left - 2, ground - bodyTop - 2)
  rect(g, wall, left + 2, bodyTop + 3, right - left - 8, ground - bodyTop - 5)
  for (let y = bodyTop + 5; y < ground - 3; y += 4) {
    rect(g, '#86654c55', left + 2, y, right - left - 8, 1)
    rect(g, '#f7d7a755', left + 3, y + 1, right - left - 10, 1)
  }
  for (const x of [left + 2, right - 5]) rect(g, '#7b5b49', x, bodyTop + 2, 2, ground - bodyTop - 3)
  if (art === 'apartment') {
    for (let y = bodyTop + 7; y < ground - 12; y += 12) {
      for (let x = left + 5; x < right - 8; x += 12) window(g, x, y, 7, 8)
      rect(g, '#746d64', left + 1, y + 9, right - left - 2, 2)
    }
  } else {
    for (const x of [left + 5, right - 13]) window(g, x, ground - 15, 7, 8)
    if (width > 2 && art !== 'market') window(g, left + 16, ground - 15, 7, 8)
  }
  const door = art === 'warehouse' ? 15 : 8
  rect(g, '#655144', center - Math.floor(door / 2), ground - 13, door, 13)
  rect(g, '#98755a', center - Math.floor(door / 2) + 1, ground - 12, door - 2, 11)
  rect(g, '#523f34', center - 2, ground - 11, 4, 10)
  rect(g, '#e3bf82', center + 1, ground - 6, 1, 1)
  rect(g, '#b49a7d', center - 6, ground - 1, 12, 2)
  rect(g, '#776a55', center - 7, ground + 1, 14, 1)
  if (art === 'cottage' || art === 'school' || art === 'workshop') {
    rect(g, '#68534c', right - 12, 4, 7, 17)
    rect(g, '#a9806a', right - 12, 5, 5, 14)
    rect(g, '#d4aa90', right - 13, 3, 8, 2)
    rect(g, '#70564f', right - 11, 9, 4, 1)
  }
  roof(g, left - 3, right + 3, art === 'apartment' ? 6 : Math.max(2, bodyTop - 21), bodyTop + 5, palette)
  if (art === 'market') {
    rect(g, '#624f3b', center - 11, bodyTop + 1, 22, 7)
    rect(g, '#d3b982', center - 10, bodyTop + 2, 20, 5)
    for (let i = 0; i < 5; i++) rect(g, '#6e694c', center - 7 + i * 3, bodyTop + 4, 2, 1)
    rect(g, '#674f41', left - 1, ground - 16, right - left + 2, 8)
    for (let x = left - 1, stripe = 0; x <= right; x += 4, stripe++) {
      rect(g, stripe % 2 ? '#e4c892' : '#be7654', x, ground - 15, Math.min(4, right - x + 1), 6)
      rect(g, stripe % 2 ? '#f3d8aa' : '#d99165', x, ground - 15, Math.min(4, right - x + 1), 2)
    }
    rect(g, '#e0a964', left + 4, ground - 7, 5, 3)
    rect(g, '#7e9d60', right - 9, ground - 7, 5, 3)
  }
  if (art === 'hall' || art === 'clinic' || art === 'school') {
    rect(g, '#594d46', center - 5, bodyTop - 9, 10, 9)
    rect(g, '#ede0ac', center - 4, bodyTop - 8, 8, 7)
    rect(g, shade, center - 1, bodyTop - 7, 2, 5)
    if (art === 'clinic') rect(g, mid, center - 3, bodyTop - 5, 6, 2)
    if (art === 'school') rect(g, '#ba9260', center - 3, bodyTop - 6, 6, 4)
  }
  if (art === 'cottage') {
    rect(g, '#756151', left + 5, ground - 6, 8, 2)
    rect(g, '#e3d2a8', left + 6, ground - 7, 2, 1)
    rect(g, '#b96558', left + 9, ground - 7, 2, 1)
    rect(g, '#788c55', right - 8, ground - 3, 6, 2)
    rect(g, '#d59683', right - 7, ground - 5, 2, 2)
  }
  if (level > 1) {
    rect(g, '#4b483b', right - 6, bodyTop - 11, 1, 18)
    poly(g, level === 2 ? '#e2b476' : '#c98b8b', [[right - 5, bodyTop - 10], [right + 2, bodyTop - 8], [right - 5, bodyTop - 5]])
  }
  if (art === 'workshop') rect(g, light, left + 4, ground - 5, 4, 3)
  return node
}
function fence(g: Brush, left: number, right: number, y: number) {
  rect(g, '#745943', left, y, right - left, 2)
  rect(g, '#c09b6a', left, y, right - left, 1)
  for (let x = left; x <= right; x += 8) {
    rect(g, '#76583f', x, y - 3, 2, 6)
    rect(g, '#ccaa76', x, y - 3, 1, 5)
  }
}
function window(g: Brush, x: number, y: number, w: number, h: number) {
  rect(g, '#634f44', x - 1, y - 1, w + 2, h + 2)
  rect(g, '#4b646a', x, y, w, h)
  rect(g, '#849b99', x, y, w, 2)
  rect(g, '#e7c89a', x + Math.floor(w / 2), y, 1, h)
  rect(g, '#d5b58d', x, y + 3, w, 1)
  rect(g, '#a4805e', x - 1, y + h, w + 2, 1)
}
function roof(g: Brush, left: number, right: number, top: number, base: number, color: Roof) {
  const [edge, shade, mid, light] = color
  const w = right - left
  const ridgeLeft = left + Math.ceil(w * .23), ridgeRight = right - Math.ceil(w * .27)
  poly(g, edge, [[left, base - 1], [ridgeLeft, top], [ridgeRight, top], [right, base - 2], [right - 1, base + 1], [left + 1, base + 1]])
  poly(g, shade, [[left + 2, base - 2], [ridgeLeft + 1, top + 1], [ridgeRight, top + 1], [right - 2, base - 2]])
  poly(g, mid, [[left + 3, base - 2], [ridgeLeft + 1, top + 1], [ridgeRight - 2, top + 1], [right - 10, base - 2]])
  for (let y = top + 3; y < base - 1; y += 3) {
    const amount = (y - top) / (base - top)
    const from = Math.round(ridgeLeft - (ridgeLeft - left - 2) * amount)
    const to = Math.round(ridgeRight + (right - ridgeRight - 3) * amount)
    rect(g, edge + '76', from, y, to - from, 1)
    rect(g, light, from + 1, y + 1, Math.max(2, to - from - 8), 1)
    for (let x = from + 4 + (y % 2) * 3; x < to - 2; x += 6) rect(g, shade, x, y + 1, 1, 2)
  }
  rect(g, light, ridgeLeft + 1, top + 1, ridgeRight - ridgeLeft - 1, 1)
  rect(g, edge, left + 1, base, w - 2, 2)
  rect(g, shade, left + 3, base - 1, w - 6, 1)
}

export function cropSprite(color: string, growth: number, watered: boolean) {
  const node = canvas(16, 16)
  const g = node.getContext('2d')!
  rect(g, watered ? '#79573e' : '#96714d', 0, 0, 16, 16)
  rect(g, watered ? '#644c39' : '#795d42', 1, 2, 14, 12)
  for (let y = 2; y < 15; y += 4) {
    rect(g, watered ? '#94684a' : '#af8258', 1, y, 14, 1)
    rect(g, watered ? '#73523d' : '#92704c', 2, y + 2, 11, 1)
  }
  if (growth > 0) for (const [x, y] of [[4, 6], [11, 5], [7, 12]]) {
    if (growth >= .85) {
      oval(g, '#514c46', x - 3, y - 2, 7, 6)
      oval(g, color, x - 2, y - 2, 5, 5)
      rect(g, '#f5dcbb', x - 1, y - 1, 2, 1)
    }
    rect(g, '#426b44', x, y - 4, 1, growth > .8 ? 3 : 5)
    rect(g, '#699857', x - 2, y - 3, 5, 2)
    rect(g, '#a4b867', x - 2, y - 4, 2, 1)
  }
  return node
}

export function actorSprite(direction: Direction, step: number, shirt: string, player = false) {
  const node = canvas(16, 22)
  const g = node.getContext('2d')!
  const bob = step === 1 || step === 3 ? 1 : 0
  const floor = 19
  oval(g, '#2d493e6b', 2, 17, 13, 4)
  const feet = step === 1 ? [2, 0] : step === 3 ? [0, 2] : [0, 0]
  rect(g, '#3d474d', 5, floor - 5 - bob, 3, 4)
  rect(g, '#3d474d', 9, floor - 5 - bob, 3, 4)
  rect(g, '#493f39', 4, floor - 1 - feet[0], 4, 2)
  rect(g, '#493f39', 9, floor - 1 - feet[1], 4, 2)
  rect(g, '#414f49', 3, 8 - bob, 10, 7)
  rect(g, shirt, 4, 8 - bob, 8, 6)
  rect(g, '#dda882', 3, 11 - bob, 2, 4)
  rect(g, '#dda882', 12, 11 - bob, 2, 4)
  rect(g, '#4c423c', 4, 2 - bob, 9, 7)
  rect(g, '#e8b48b', 5, 4 - bob, 7, 5)
  rect(g, player ? '#be784e' : '#765748', 4, 1 - bob, 9, 4)
  rect(g, player ? '#e7bc7a' : '#a68060', 5, 1 - bob, 7, 1)
  if (direction === 'up') {
    rect(g, '#725240', 5, 4 - bob, 7, 4)
    if (player) {
      rect(g, '#745643', 5, 9 - bob, 7, 5)
      rect(g, '#c39a6a', 6, 9 - bob, 5, 4)
    }
  } else if (direction === 'left' || direction === 'right') {
    const side = direction === 'left' ? 5 : 11, far = direction === 'left' ? 11 : 5
    rect(g, '#4b433c', side, 6 - bob, 1, 1)
    rect(g, '#92694c', far, 5 - bob, 2, 3)
    if (player) rect(g, '#cb875e', far, 10 - bob, 2, 4)
  } else {
    rect(g, '#54463e', 6, 6 - bob, 1, 1)
    rect(g, '#54463e', 10, 6 - bob, 1, 1)
    if (player) rect(g, '#ddab69', 7, 9 - bob, 3, 2)
  }
  return node
}

