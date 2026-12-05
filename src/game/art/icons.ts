import type { Tool } from '../../types/game'
import { canvas, oval, poly, rect } from './pixels'

const icons = new Map<string, string>()
export function artIcon(id: string) {
  const cached = icons.get(id)
  if (cached) return cached
  const node = canvas(24, 24)
  const g = node.getContext('2d')!
  const shadow = '#4b4239', stick = '#9c6e4e', ochre = '#d3a668', steel = '#687f7b', light = '#c3d0ba'
  if (id === 'hand') {
    poly(g, shadow, [[5, 15], [5, 10], [8, 10], [8, 5], [11, 5], [11, 3], [14, 3], [14, 8], [18, 8], [19, 15], [15, 21], [9, 21]])
    poly(g, '#d9ac83', [[6, 14], [6, 11], [8, 11], [9, 14], [9, 6], [12, 6], [12, 4], [13, 4], [13, 9], [17, 9], [18, 15], [14, 20], [10, 20]])
    rect(g, '#f1cba3', 11, 12, 5, 3)
  } else if (id === 'hoe' || id === 'axe' || id === 'pick' || id === 'sickle') {
    poly(g, shadow, [[3, 19], [5, 22], [19, 8], [16, 5]])
    poly(g, stick, [[4, 19], [5, 21], [18, 8], [16, 6]])
    poly(g, ochre, [[5, 19], [6, 20], [17, 8], [16, 7]])
    if (id === 'hoe') {
      poly(g, shadow, [[11, 6], [15, 3], [21, 4], [22, 7], [17, 9], [15, 7], [12, 9]])
      poly(g, steel, [[12, 6], [16, 4], [21, 4], [21, 6], [17, 8], [15, 6], [13, 8]])
      rect(g, light, 16, 4, 5, 1)
    } else if (id === 'axe') {
      poly(g, shadow, [[10, 3], [17, 2], [22, 7], [21, 11], [16, 13], [15, 9], [10, 7]])
      poly(g, steel, [[11, 4], [17, 3], [21, 7], [20, 10], [17, 12], [16, 8], [11, 6]])
      rect(g, light, 14, 4, 4, 1)
    } else if (id === 'sickle') {
      poly(g, shadow, [[12, 5], [15, 2], [21, 3], [23, 7], [22, 13], [18, 15], [16, 13], [19, 11], [20, 7], [17, 5], [14, 7]])
      poly(g, steel, [[13, 5], [16, 3], [20, 4], [22, 7], [21, 12], [18, 14], [18, 13], [21, 10], [21, 7], [18, 4], [15, 6]])
      rect(g, light, 16, 3, 4, 1)
    } else {
      poly(g, shadow, [[8, 6], [12, 3], [18, 3], [22, 7], [22, 13], [20, 15], [19, 8], [15, 6], [10, 8]])
      poly(g, steel, [[9, 6], [12, 4], [17, 4], [21, 7], [21, 13], [20, 10], [18, 6], [14, 5], [10, 7]])
      rect(g, light, 13, 4, 5, 1)
    }
  } else if (id === 'seeds') {
    poly(g, '#675744', [[6, 3], [17, 3], [20, 20], [4, 20]])
    poly(g, '#dcc399', [[7, 4], [16, 4], [19, 19], [5, 19]])
    rect(g, '#b18057', 7, 6, 10, 3)
    rect(g, '#eee0ad', 8, 10, 8, 6)
    rect(g, '#73936b', 11, 11, 2, 5)
    rect(g, '#8da771', 9, 11, 3, 2)
    rect(g, '#92a969', 13, 10, 2, 2)
  } else if (id === 'water') {
    poly(g, shadow, [[6, 9], [17, 9], [17, 13], [21, 9], [23, 10], [20, 15], [17, 16], [16, 20], [6, 20], [5, 17], [2, 17], [1, 11], [4, 9]])
    poly(g, '#779895', [[6, 10], [16, 10], [16, 15], [22, 10], [22, 12], [16, 16], [15, 19], [7, 19]])
    rect(g, '#acbcad', 7, 11, 8, 2)
    rect(g, '#869d9b', 3, 11, 2, 5)
    rect(g, '#89aca9', 20, 16, 1, 2)
    rect(g, '#89aca9', 22, 14, 1, 2)
  } else if (id === 'wood') {
    for (const [x, y] of [[6, 7], [3, 12], [9, 14]]) {
      rect(g, '#654f40', x, y, 12, 6)
      rect(g, '#967055', x + 1, y, 10, 4)
      rect(g, '#d1a675', x + 9, y + 1, 3, 4)
      rect(g, '#bf9264', x + 3, y, 5, 1)
    }
  } else if (id === 'stone' || id === 'keepsake' || id === 'brick') {
    poly(g, '#5e635b', [[3, 16], [5, 9], [11, 5], [18, 7], [21, 15], [17, 20], [6, 20]])
    poly(g, id === 'keepsake' ? '#709e9e' : id === 'brick' ? '#b7755e' : '#8a9287', [[4, 15], [7, 9], [12, 6], [17, 8], [19, 14], [13, 18], [6, 18]])
    poly(g, '#c4c2a8', [[7, 11], [12, 7], [17, 9], [16, 11], [11, 13]])
  } else if (id === 'food') {
    oval(g, '#655343', 3, 8, 18, 13)
    oval(g, '#c09b60', 4, 7, 16, 12)
    oval(g, '#e0b979', 6, 8, 10, 7)
    for (const x of [8, 12, 16]) rect(g, '#946e4b', x, 9, 1, 4)
  } else {
    const color = ({ turnip: '#d293ae', carrot: '#df9758', bean: '#a1b963', tomato: '#d4715c', pumpkin: '#d79b51', kale: '#81a571', berry: '#bc7089' })[id] ?? '#a2ad72'
    oval(g, '#694e51', 5, 8, 15, 13)
    oval(g, color, 6, 8, 13, 11)
    rect(g, '#f0cbad', 8, 10, 3, 2)
    rect(g, '#62895c', 11, 4, 2, 6)
    rect(g, '#86a66a', 8, 5, 8, 2)
  }
  const url = node.toDataURL()
  icons.set(id, url)
  return url
}
export const tools: { id: Tool; key: string }[] = [
  { id: 'hand', key: '1' },
  { id: 'hoe', key: '2' },
  { id: 'seeds', key: '3' },
  { id: 'water', key: '4' },
  { id: 'sickle', key: '5' },
  { id: 'axe', key: '6' },
  { id: 'pick', key: '7' },
]

