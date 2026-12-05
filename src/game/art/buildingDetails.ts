import type { BuildingArt } from '../../types/game'
import { oval, poly, rect, type Brush } from './pixels'

export function buildingDetails(g: Brush, art: BuildingArt, left: number, right: number, center: number, ground: number, body: number, level: number) {
  const pale = '#e9cca1', dark = '#5c4e40', slate = '#687b77'
  if (art === 'farm' || art === 'park') {
    const y = ground - 11
    if (art === 'park') {
      for (const x of [left + 4, right - 12]) {
        rect(g, dark, x, y + 2, 9, 4)
        rect(g, '#b48a5c', x, y, 9, 2)
        rect(g, pale, x, y, 9, 1)
        rect(g, dark, x + 1, y + 5, 1, 2)
        rect(g, dark, x + 7, y + 5, 1, 2)
      }
      oval(g, '#c7d2a5', center - 2, 20, 5, 6)
      rect(g, '#eff1ca', center, 20, 1, 5)
    } else {
      for (const x of [right - 11, right - 7, right - 3]) {
        rect(g, '#8d7155', x, 16, 1, 12)
        rect(g, '#dbbf85', x, 15, 1, 2)
      }
      rect(g, '#b49361', right - 12, 19, 10, 1)
      rect(g, '#b49361', right - 12, 23, 10, 1)
    }
    if (level > 1) {
      rect(g, '#5b5749', right - 5, y - 10, 2, 17)
      rect(g, '#aa8353', right - 7, y - 12, 6, 5)
      rect(g, '#efd48a', right - 6, y - 11, 4, 3)
    }
    if (level === 3) {
      rect(g, '#75614b', left + 1, y - 10, 8, 6)
      rect(g, '#dcbb7a', left + 2, y - 10, 6, 2)
    }
    return
  }
  if (art === 'cottage' || art === 'school') {
    const dormer = art === 'school' ? center - 15 : center
    const y = body - 12
    poly(g, dark, [[dormer - 8, y + 3], [dormer, y - 6], [dormer + 8, y + 3], [dormer + 7, y + 4], [dormer - 7, y + 4]])
    poly(g, '#d29a70', [[dormer - 5, y + 2], [dormer, y - 4], [dormer + 5, y + 2]])
    rect(g, '#e6cda2', dormer - 4, y + 3, 9, 6)
    rect(g, '#485c5d', dormer - 2, y + 4, 5, 4)
    rect(g, '#94a99a', dormer - 2, y + 4, 5, 1)
    rect(g, pale, dormer, y + 4, 1, 4)
    rect(g, dark, dormer - 5, y + 9, 11, 2)
    if (art === 'cottage') {
      for (const x of [left + 5, right - 13]) {
        rect(g, '#76544b', x, ground - 7, 8, 2)
        rect(g, '#689157', x + 1, ground - 8, 6, 1)
        rect(g, '#e7a2a0', x + 2, ground - 10, 2, 2)
        rect(g, '#e8c577', x + 6, ground - 9, 1, 2)
      }
      rect(g, '#ecd1a1', center - 8, ground - 2, 16, 1)
    }
  } else if (art === 'market') {
    for (const [x, color] of [[left + 3, '#d29161'], [right - 10, '#8aa957']] as const) {
      rect(g, dark, x, ground - 5, 7, 4)
      rect(g, '#c29160', x + 1, ground - 5, 6, 1)
      rect(g, color, x + 1, ground - 8, 5, 3)
      rect(g, '#e6c78f', x + 2, ground - 9, 1, 1)
    }
    rect(g, '#f1d595', center - 6, body + 2, 12, 1)
  } else if (art === 'apartment') {
    for (let y = body + 14; y < ground - 8; y += 12) {
      rect(g, '#564b47', left - 1, y, right - left + 3, 3)
      rect(g, '#c1aa87', left, y, right - left + 1, 1)
      for (let x = left + 2; x < right; x += 5) rect(g, '#8d7768', x, y + 1, 1, 2)
    }
    rect(g, '#71a08b', left + 7, ground - 5, 6, 4)
  } else if (art === 'clinic' || art === 'hall') {
    for (const x of [left + 2, center - 10, center + 7, right - 6]) {
      rect(g, '#b29d7b', x, body + 8, 4, ground - body - 7)
      rect(g, '#e8d9b5', x, body + 9, 2, ground - body - 9)
      rect(g, '#a48e70', x - 1, ground - 2, 6, 2)
    }
    rect(g, '#aaa590', center - 11, ground, 22, 2)
    if (art === 'hall') {
      oval(g, '#736b5c', center - 6, body - 16, 13, 13)
      oval(g, '#ece1b7', center - 5, body - 15, 11, 11)
      rect(g, '#676754', center, body - 13, 1, 5)
      rect(g, '#676754', center, body - 9, 4, 1)
    }
  } else {
    const width = art === 'warehouse' ? 15 : 9
    for (let x = center - Math.floor(width / 2); x <= center + width / 2; x += 3) {
      rect(g, '#765942', x, ground - 11, 1, 10)
      rect(g, '#9c8060', x + 1, ground - 11, 1, 10)
    }
    poly(g, dark, [[left + 3, body + 5], [left + 10, body + 1], [left + 16, body + 6]])
    rect(g, art === 'warehouse' ? '#b18657' : slate, left + 5, ground - 7, 8, 5)
    rect(g, pale, left + 5, ground - 7, 8, 1)
  }
  if (level >= 2) {
    rect(g, dark, center - 11, ground - 8, 3, 4)
    rect(g, '#f2c785', center - 10, ground - 7, 1, 2)
    rect(g, '#52795e', right - 9, ground - 4, 8, 3)
    rect(g, '#d7ad74', right - 8, ground - 5, 5, 2)
  }
  if (level === 3) {
    rect(g, dark, center + 8, body - 16, 2, 16)
    poly(g, '#d5ae74', [[center + 10, body - 15], [center + 20, body - 13], [center + 10, body - 9]])
    rect(g, '#f3d293', center + 12, body - 13, 4, 1)
    rect(g, '#c9b99b', center - 9, ground + 1, 18, 1)
  }
}
