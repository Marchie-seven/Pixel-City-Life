import {townSprite} from './town'
import {marine} from '../../data/fishing'
import {shoreHouse} from './fishing'
import { isPen,ranches } from '../../data/husbandry'
import { faunaSprite } from './fauna'
import { mineralColors, type Mineral } from '../../data/minerals'
import type { BuildingArt } from '../../types/game'
import type { PropKind } from '../world'
import { canvas, oval, poly, rect, type Brush } from './pixels'
import { buildingDetails } from './buildingDetails'
export { actorSprite } from './actors'

const spruce = [
  ['#355e44', '#47794b', '#598b50', '#73a45a', '#9bb468'],
  ['#355c43', '#417046', '#54854c', '#70a15b', '#8caf68'],
  ['#3e6747', '#4c7a4d', '#639351', '#83a75f', '#a9b674'],
  ['#365740', '#456d47', '#567f4e', '#6f9857', '#87a962'],
  ['#435e46', '#517a4e', '#6b9754', '#8eaa5e', '#aab96e'],
  ['#365942', '#427247', '#57874d', '#76a35d', '#9db770'],
]
export function propSprite(kind: PropKind, variant: number, mineral?: Mineral) {
  const large = kind === 'pine' || kind === 'oak'
  const smallTree = variant % 3 === 1
  const node = canvas(large ? (smallTree ? 26 : 32) : 20, large ? (smallTree ? 33 : 39) : 20)
  const g = node.getContext('2d')!
  const [outline, shade, middle, light, glint] = spruce[variant % spruce.length]
  if (large) {
    const x = Math.round(node.width / 2), floor = node.height - 4, lift = smallTree ? 5 : 0
    oval(g, '#374d4052', x - 9, floor - 8, 26, 11)
    oval(g, '#354b3b66', x - 8, floor - 4, 20, 7)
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
      for (const [px, py] of [[-6, 7], [-3, 10], [4, 14], [8, 19], [-7, 21]]) {
        rect(g, light, x + px, py, 3, 1)
        rect(g, glint, x + px + 1, py - 1, 1, 1)
      }
    }
    rect(g, '#b68b62', x - 2, floor - 6, 1, 5)
    rect(g, '#78985c', x + 4, floor - 3, 3, 2)
    return node
  }
  if (kind === 'rock') {
    oval(g, '#43594a58', 2, 13, 17, 5)
    poly(g, '#636d6a', [[2, 14], [4, 8], [9, 5], [14, 6], [18, 11], [17, 15], [12, 17], [5, 16]])
    poly(g, '#8b9590', [[3, 13], [5, 8], [10, 5], [15, 7], [16, 11], [11, 14], [7, 12]])
    poly(g, '#b5b7a8', [[6, 9], [9, 6], [13, 7], [14, 9], [10, 10]])
    rect(g, '#748969', 5, 13, 3, 2)
    if (mineral) for (const [x, y] of [[6, 10], [9, 7], [11, 12], [15, 10]]) {
      rect(g, '#4d5656', x - 1, y, 3, 2); rect(g, mineralColors[mineral], x, y - 1, 2, 2)
    }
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

export function buildingSprite(art: BuildingArt, width: number, height: number, level = 1, kind = '', orientation = 0, snow=0) {
  const industry = art === 'workshop' || art === 'warehouse'
  const floors = (level - 1) * (art === 'cottage' || art === 'apartment' ? 12 : industry ? 7 : 0)
  const w = Math.max(18, width * 16 + 10), h = Math.max(19, height * 16 + 15 + floors)
  const town=kind.startsWith('town-') && art!=='road'
  const node = canvas(w, town ? Math.max(h,kind==='town-flats'?120:kind==='town-council'?110:96) : h)
  const g = node.getContext('2d')!
  const left = 5, right = w - 5, center = Math.floor(w / 2), ground = node.height - 3
  if(townSprite(g,kind.replace(/^compact-(town-v2-)?/,''),level,snow,town)){gate(g,left,right,12,ground,orientation);return node}
  if(marine(kind)){shoreHouse(g,kind,center,ground,level,snow);return node}
  if (kind === 'stone-road') {
    rect(g, '#625b50', 4, 4, 17, 17)
    for (let row = 0; row < 4; row++) for (let column = 0; column < 4; column++) {
      const x = 5 + column * 4, y = 5 + row * 4
      rect(g, row % 2 === column % 2 ? '#aca394' : '#9a9586', x, y, 3, 3)
      rect(g, '#c4baa1', x, y, 3, 1)
    }
    return node
  }
  if (kind === 'well') {
    oval(g, '#304f3d55', 3, ground - 10, 20, 10)
    oval(g, '#706d61', 4, ground - 14, 18, 11)
    oval(g, '#b0a891', 5, ground - 16, 16, 11)
    oval(g, '#47727b', 8, ground - 14, 10, 6)
    rect(g, '#715747', 6, ground - 23, 2, 15); rect(g, '#715747', 18, ground - 23, 2, 15)
    poly(g, '#5b5646', [[3, ground - 21], [10, ground - 28], [18, ground - 28], [23, ground - 21]])
    rect(g, '#b18b5c', 6, ground - 23, 14, 2)
    rect(g, '#e3b77c', 10, ground - 27, 8, 1)
    gate(g, left, right, ground - 15, ground, orientation)
    return node
  }
  if (kind === 'windmill') {
    const y = 17
    oval(g, '#3c524744', 5, ground - 7, w - 7, 9)
    poly(g, '#746859', [[center - 5, y], [center + 6, y], [center + 11, ground], [center - 10, ground]])
    poly(g, '#dfce9e', [[center - 4, y + 1], [center + 4, y + 1], [center + 7, ground - 1], [center - 9, ground - 1]])
    if (orientation) gate(g, center - 8, center + 8, 19, ground, orientation)
    else rect(g, '#685448', center - 3, ground - 9, 6, 8)
    roof(g, center - 9, center + 10, 4, y + 2, moss)
    for (let i = 1; i <= 14; i++) {
      rect(g, '#6d5b50', center + i, y - i, 2, 3); rect(g, '#e3d7b4', center + i, y - i - 2, 3, 2)
      rect(g, '#6d5b50', center - i, y + i, 2, 3); rect(g, '#e3d7b4', center - i - 2, y + i + 1, 3, 2)
      rect(g, '#6d5b50', center - i, y - i, 2, 2); rect(g, '#f0e2bc', center - i - 2, y - i + 1, 3, 2)
      rect(g, '#6d5b50', center + i, y + i, 2, 2); rect(g, '#f0e2bc', center + i + 1, y + i - 2, 3, 2)
    }
    rect(g, '#493e33', center - 2, y - 2, 5, 5)
    return node
  }
  if (art === 'road') {
    rect(g, '#c3a575', 4, 4, 17, 17)
    rect(g, '#d4b981', 5, 5, 15, 15)
    for (let i = 0; i < 5; i++) rect(g, i % 2 ? '#bfa271' : '#e3c791', 7 + i * 2, 7 + ((i * 5) % 11), 2, 1)
    rect(g, '#a59067', 5, 16, 14, 1)
    rect(g, '#e4c995', 6, 8, 13, 1)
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
    if (level > 1) {
      rect(g, '#756955', left, 10, right - left, 3); rect(g, '#cbb994', left + 1, 10, right - left - 2, 1)
      for (const x of [left + 3, right - 9]) { rect(g, '#504d3d', x, ground - 10, 5, 6); rect(g, level === 3 ? '#e5c280' : '#6fa393', x + 1, ground - 9, 3, 4) }
      if (level === 3) { rect(g, '#59584a', center - 8, 10, 16, 9); rect(g, '#a59b76', center - 7, 10, 14, 2); rect(g, '#75968a', center - 6, 12, 12, 5) }
    }
    buildingDetails(g, art, left, right, center, ground, 11, level)
    if(isPen(kind)){
      const color={coop:'#b45036',fold:'#699280',cowshed:'#627291',pigsty:'#be7865'}[kind]
      const base=ground-4,top=base-16-level
      rect(g,'#4c3732',center-17,top,34,base-top)
      for(let x=center-16;x<center+16;x+=3){
        rect(g,'#ae6442',x,top+1,2,base-top-2)
        rect(g,'#efb974',x,top+2,1,base-top-4)
      }
      for(const x of [center-15,center+9]){
        rect(g,'#472f31',x,top+6,6,7);rect(g,'#ffdf87',x+1,top+7,4,4)
        rect(g,'#704539',x+2,top+7,1,5)
      }
      rect(g,'#3f3434',center-8,top+3,16,base-top-3)
      g.drawImage(faunaSprite(ranches[kind].species,0),center-10,base-19)
      for(let i=0;i<9;i++){
        rect(g,'#47333b',center-14-i,top-8+i,28+2*i,2)
        rect(g,color,center-13-i,top-8+i,26+2*i,1)
        if(i%3===1)rect(g,'#31192645',center-13-i,top-8+i,26+2*i,1)
      }
      rect(g,snow>.5?'#e9fcff':'#ffcf86',center-14,top-8,28,snow>.5?3:1)
      rect(g,'#553831',center-5,top-6,10,6)
      rect(g,'#fac36e',center-4,top-5,8,4)
      for(let i=0;i<4;i++)rect(g,'#9c5533',center-3+2*i,top-5,1,4)
      for(const x of [center-21,center+14]){
        rect(g,'#6e422d',x,base-5,8,6);rect(g,'#d59b40',x,base-5,7,5)
        rect(g,'#ffe49a',x,base-5,7,1);rect(g,'#975734',x+3,base-5,1,5)
      }
    }
    gate(g, left, right, 13, ground, orientation)
    return node
  }

  const palette = level === 3 ? gold : level === 2 ? moss : kind === 'stone-house' ? slate : kind === 'fire-station' ? brick : kind === 'library' ? moss : art === 'market' ? moss : art === 'workshop' || art === 'warehouse' ? gold : ['apartment', 'clinic', 'hall'].includes(art) ? slate : brick
  const [, shade, mid, light] = palette
  const bodyTop = art === 'apartment' ? 18 : h - (art === 'market' ? 24 : 26) - floors
  const wall = kind === 'stone-house' ? '#b8b5a3' : art === 'clinic' || art === 'hall' ? '#e0d7b8' : art === 'workshop' ? '#c9a97c' : '#e1c399'
  const wallShadow = art === 'warehouse' ? '#9f8058' : '#aa8769'
  poly(g, '#354f3d48', [[left + 1, ground - 10], [right, ground - 10], [w - 1, ground - 4], [w - 1, ground + 1], [left + 2, ground + 1], [left - 1, ground - 3]])
  oval(g, '#3f564957', left - 2, ground - 8, right - left + 9, 12)
  rect(g, '#574b40', left, bodyTop, right - left, ground - bodyTop)
  rect(g, wallShadow, left + 1, bodyTop + 2, right - left - 2, ground - bodyTop - 2)
  rect(g, wall, left + 2, bodyTop + 3, right - left - 8, ground - bodyTop - 5)
  rect(g, '#796d60', left + 1, ground - 3, right - left - 2, 3)
  for (let x = left + 2; x < right - 2; x += 5) rect(g, '#a89673', x, ground - 3, 3, 1)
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
    for (let y = ground - 15 - floors; y < ground - 16; y += 12) {
      for (let x = left + 5; x < right - 8; x += 12) window(g, x, y, 7, 7)
      rect(g, '#785641', left + 1, y + 8, right - left - 2, 2)
    }
  }
  const door = art === 'warehouse' ? 15 : 8
  if (!orientation) {
    rect(g, '#655144', center - Math.floor(door / 2), ground - 13, door, 13)
    rect(g, '#98755a', center - Math.floor(door / 2) + 1, ground - 12, door - 2, 11)
    rect(g, '#523f34', center - 2, ground - 11, 4, 10)
    rect(g, '#e3bf82', center + 1, ground - 6, 1, 1)
    rect(g, '#b49a7d', center - 6, ground - 1, 12, 2)
    rect(g, '#776a55', center - 7, ground + 1, 14, 1)
  }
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
    rect(g, '#735748', left + 2, ground - 17, 14, 6)
    rect(g, '#ddbd86', left + 3, ground - 17, 12, 2)
    if (level === 3) { window(g, center - 4, Math.max(8, bodyTop - 13), 8, 7); rect(g, '#d2bc91', left, ground - 3, right - left, 2) }
    rect(g, '#4b483b', right - 6, bodyTop - 11, 1, 18)
    poly(g, level === 2 ? '#e2b476' : '#c98b8b', [[right - 5, bodyTop - 10], [right + 2, bodyTop - 8], [right - 5, bodyTop - 5]])
  }
  if (art === 'workshop') rect(g, light, left + 4, ground - 5, 4, 3)
  if (industry && level > 1) {
    if (kind === 'ore-quarry') {
      for (let i = 0; i < level; i++) { rect(g, '#695f54', left + i * 6, ground - 12, 4, 13); rect(g, '#a2a79a', left + i * 6, ground - 13, 5, 3) }
      rect(g, '#463c35', left, ground - 2, right - left, 2)
      if (level === 3) rect(g, '#e3ad6b', right - 11, bodyTop - 11, 10, 3)
    } else if (kind === 'timber-yard' || kind === 'sawmill') {
      for (let i = 0; i < level + 1; i++) { rect(g, '#705137', left, ground - 2 - i * 3, 15, 3); rect(g, '#c19457', left + 11, ground - 2 - i * 3, 3, 2) }
      if (level === 3) { rect(g, '#5d5141', right - 9, bodyTop - 6, 3, 18); rect(g, '#c7a974', right - 15, bodyTop - 6, 13, 3) }
    } else if (art === 'warehouse') {
      rect(g, '#6b5b4a', left, ground - 13, 13, 13)
      for (let y = ground - 11; y < ground; y += 3) rect(g, '#b09570', left + 2, y, 9, 1)
      if (level === 3) { rect(g, '#8a7054', right - 12, ground - 10, 12, 11); rect(g, '#d1ba85', right - 10, ground - 12, 8, 3) }
    } else {
      roof(g, left - 2, left + (level === 3 ? 21 : 14), bodyTop - 3, bodyTop + 7, slate)
      rect(g, '#59564d', left + 2, bodyTop + 7, level === 3 ? 16 : 10, ground - bodyTop - 8)
      if (level === 3) { window(g, left + 5, bodyTop + 9, 8, 7); rect(g, '#dc9652', right - 7, 6, 5, 10) }
    }
  }
  if (kind === 'sawmill') {
    for (let n = 0; n < 4; n++) { rect(g, '#846341', right - 18, ground - 7 + n * 2, 15, 2); rect(g, '#d0ad71', right - 17, ground - 7 + n * 2, 12, 1) }
  } else if (kind === 'forge') {
    rect(g, '#5a5052', left + 2, ground - 9, 11, 8); rect(g, '#bf5643', left + 4, ground - 8, 7, 5); rect(g, '#efb462', left + 6, ground - 6, 3, 2)
  }
  buildingDetails(g, art, left, right, center, ground, bodyTop, level)
  if (orientation) {
    const x = orientation === 1 ? left - 2 : orientation === 3 ? right - 4 : center - 4
    const y = orientation === 2 ? bodyTop - 7 : ground - 12 - Math.floor((height - 1) * 3)
    rect(g, '#443a34', x, y, 7, 13)
    rect(g, '#9d785a', x + 1, y + 2, 5, 9)
    rect(g, '#e0c598', x - 1, y + 11, 9, 2)
    rect(g, '#d4a966', x + 4, y + 7, 1, 2)
  }
  return node
}
function gate(g: Brush, left: number, right: number, top: number, ground: number, orientation: number) {
  if (!orientation) return
  const x = orientation === 1 ? left - 2 : orientation === 3 ? right - 4 : Math.floor((left + right) / 2) - 3
  const y = orientation === 2 ? top : Math.round((top + ground) / 2)
  rect(g, '#574636', x, y - 3, 7, 6); rect(g, '#ccb283', x + 1, y - 1, 5, 4)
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
