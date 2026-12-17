import {waterKind} from './fishing'
import type { Building, Point } from '../../types/game'
import type { Valley } from '../engine'
import { buildingAt, getTile, inBounds, key } from '../world'

export const timberDeck = { maxLength:16, price: 80, materials: { wood: 4, stone: 2 }, minutes: 90 }
type Span = NonNullable<Building['bridge']>
export function banks(origin: Point, span: Span) {
  const { x, y } = origin
  return span.axis === 'x' ? [{ x: x - 1, y }, { x: x + span.length, y }]
    : [{ x, y: y - 1 }, { x, y: y + span.length }]
}

// A crossing is one commission, even when dragged from the opposite bank.
export function crossings(valley: Valley, path: Point[]) {
  const { world, state } = valley
  const spans = new Map<string, Span>(), water = new Set<string>()
  const invalid: Point[] = []
  const wet = (p: Point) => getTile(world, p.x, p.y) === 'water' && !buildingAt(state, p.x, p.y)
  for (let i = 0; i < path.length;) {
    if (!wet(path[i])) { i++; continue }
    const start = i
    while (i < path.length && wet(path[i])) i++
    const before = path[start - 1], after = path[i], run = path.slice(start, i)
    const length = run.length
    if (!before || !after || length>timberDeck.maxLength || run.some(p => !inBounds(p.x, p.y)||waterKind(world,p.x,p.y)!=='river') || ![before, after].every(p => inBounds(p.x, p.y) && !['water','bridge'].includes(getTile(world,p.x,p.y))&&!buildingAt(state,p.x,p.y)?.bridge)) {
      invalid.push(...run); continue
    }
    const axis = before.x === after.x ? 'y' : 'x'
    const sign = Math.sign(after[axis] - before[axis])
    const other = axis === 'x' ? 'y' : 'x'
    if (before[other] !== after[other] || Math.abs(after[axis] - before[axis]) !== length + 1 ||
      run.some((p, j) => p[axis] !== before[axis] + sign * (j + 1) || p[other] !== before[other])) {
      invalid.push(...run); continue
    }
    const first = sign > 0 ? run[0] : run[length - 1]
    spans.set(key(first.x, first.y), { axis, length })
    for (const p of run) water.add(key(p.x, p.y))
  }
  return { spans, water, invalid }
}
