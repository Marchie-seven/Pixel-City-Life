import { finish } from './finish'
import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { initialViewport, mapCell, mapPoint, panMap, zoomMap } from '../src/game/mapViewport'
import { attachDebugRules } from '../src/game/systems/debugRules'
import { storage } from '../src/game/systems/economy'
import { TIMBER_PER_TREE } from '../src/game/systems/landClearing'
import { applyPlan, quotePlan, rectangle, TILL_LIMIT } from '../src/game/systems/planning'
import { buildingAt, isBlocked, key, MAP_SIZE, propAt, type PropKind } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'

function field() {
  const valley = new Valley(createState())
  valley.world.tiles.fill('grass')
  valley.world.props.clear()
  const plant = (x: number, y: number, kind: PropKind, mineral?: 'ore') => {
    const point = { x, y, kind, variant: 0, mineral }
    valley.world.props.set(key(x, y), point)
    return point
  }
  return { valley, state: valley.state, plant }
}

describe('construction and land clearing', () => {
  it('quotes without side effects and charges and credits normal roads only on confirmation', () => {
    const { valley, state, plant } = field()
    const road = [plant(80, 80, 'oak'), plant(81, 80, 'berry'), plant(82, 80, 'grass')]
    const def = state.content.buildings.find(entry => entry.id === 'road')!
    const start = structuredClone(state)
    expect(isBlocked(valley.world, state, 80, 80)).toBe(false)
    for (let i = 0; i < 2; i++) {
      const quote = quotePlan(valley, 'road', road)
      expect(quote.outcome.ok).toBe(true)
      expect(quote.clearing.wood).toBe(TIMBER_PER_TREE)
    }
    expect(state).toEqual(start)
    expect(applyPlan(valley, 'road', road).ok).toBe(true)
    expect(state.gold).toBe(start.gold - 3 * def.price)
    expect(state.bag.wood).toBe(start.bag.wood - 3 * (def.materials.wood ?? 0) + TIMBER_PER_TREE)
    expect(state.production.produced.wood).toBe(TIMBER_PER_TREE)
    expect(isBlocked(valley.world, state, 80, 80)).toBe(false)
    for (const { x, y } of road) expect(state.clearedVegetation?.[key(x, y)]).toBe(true)
    expect(quotePlan(valley, 'road', road).outcome.ok).toBe(false)
    expect(state.production.produced.wood).toBe(TIMBER_PER_TREE)
  })

  it('clears rotated building footprints but leaves adjacent trees and prevents regrowth after demolition and reload', () => {
    const { valley, state, plant } = field()
    plant(80, 80, 'pine'); plant(81, 82, 'oak'); plant(82, 81, 'pine')
    const wood = state.bag.wood
    const gold = state.gold
    const farm = state.content.buildings.find(entry => entry.id === 'farm')!
    expect(valley.placement('farm', 80, 80, false, 1).ok).toBe(true)
    expect(state.clearedVegetation).toBeUndefined()
    expect(valley.build('farm', 80, 80, 1).ok).toBe(true)
    finish(valley)
    expect(state.bag.wood).toBe(wood - farm.materials.wood + 8)
    expect(state.gold).toBe(gold - farm.price)
    expect(buildingAt(state, 81, 82)?.orientation).toBe(1)
    expect(propAt(valley.world, state, 82, 81)?.kind).toBe('pine')
    expect(valley.manage(state.buildings.at(-1)!.uid, 'remove').ok).toBe(true)
    const reloaded = decodeSave(JSON.parse(JSON.stringify(encodeSave(state)))).state
    reloaded.day += 12
    expect(propAt(valley.world, reloaded, 80, 80)).toBeUndefined()
    expect(propAt(valley.world, reloaded, 81, 82)).toBeUndefined()
    expect(propAt(valley.world, reloaded, 82, 81)?.kind).toBe('pine')
  })

  it('blocks ore but clears at capacity and keeps the wood that fits', () => {
    const { valley, state, plant } = field()
    plant(80, 80, 'pine')
    plant(81, 80, 'rock', 'ore')
    const before = structuredClone(state)
    expect(applyPlan(valley, 'road', [{ x: 80, y: 80 }, { x: 81, y: 80 }]).ok).toBe(false)
    expect(valley.build('cottage', 80, 80).ok).toBe(false)
    expect(state).toEqual(before)
    state.bag.food += storage(state) - Object.values(state.bag).reduce((sum, count) => sum + count, 0)
    const full = structuredClone(state)
    const road = [{ x: 80, y: 80 }]
    expect(quotePlan(valley, 'road', road).recovery).toEqual({ kept: 0, discarded: 4 })
    expect(applyPlan(valley, 'road', road).ok).toBe(true)
    expect(state.bag.wood).toBe(full.bag.wood)
    finish(valley)
    expect(state.bag.stone).toBe(full.bag.stone - 1)
    expect(state.clearedVegetation?.['80,80']).toBe(true)
  })

  it('skips water, rocks, buildings and existing fields and charges only successful tiles', () => {
    const { valley, state, plant } = field()
    const points = rectangle({ x: 58, y: 59 }, { x: 63, y: 64 }, TILL_LIMIT)
    plant(62, 61, 'oak'); plant(62, 62, 'berry'); plant(62, 63, 'rock', 'ore')
    valley.world.tiles[63 * MAP_SIZE + 63] = 'water'
    state.plots['63,64'] = { x: 63, y: 64, watered: false, growth: 0, planted: 1 }
    const quote = quotePlan(valley, 'till', points)
    expect(quote.invalid).toEqual(expect.arrayContaining([{ x: 62, y: 63 }, { x: 63, y: 63 }, { x: 59, y: 59 }, { x: 63, y: 64 }]))
    expect(quote.energy).toBe(quote.effective.length * 3)
    expect(state.clearedVegetation).toBeUndefined()
    expect(quote.outcome.ok).toBe(true)
    expect(applyPlan(valley, 'till', points).ok).toBe(true)
    expect(state.player.energy).toBe(100 - quote.energy)
    expect(state.bag.wood).toBe(createState().bag.wood + TIMBER_PER_TREE)
    expect(state.plots['62,61']).toBeDefined()
    expect(state.plots['62,63']).toBeUndefined()
  })

  it('preserves sandbox exemptions without bypassing terrain or reharvesting stumps', () => {
    const { valley, state, plant } = field()
    Object.assign(attachDebugRules(state).switches, { freeBuild: true, energy: true })
    state.gold = 0
    state.bag.wood = 0
    plant(80, 80, 'pine'); plant(81, 80, 'oak'); plant(82, 80, 'rock', 'ore')
    state.depleted['81,80'] = state.day + 3
    expect(valley.build('cottage', 81, 80).ok).toBe(false)
    expect(valley.build('cottage', 80, 80).ok).toBe(true)
    expect(state.gold).toBe(0)
    expect(state.bag.wood).toBe(TIMBER_PER_TREE)
    expect(state.depleted['81,80']).toBeUndefined()
    expect(state.clearedVegetation?.['81,80']).toBe(true)
    const large = rectangle({ x: 90, y: 90 }, { x: 103, y: 99 }, TILL_LIMIT)
    expect(large).toHaveLength(140)
    expect(applyPlan(valley, 'till', large).ok).toBe(true)
    expect(state.player.energy).toBe(100)
  })

  it('uses the same vegetation clearing for the hoe, and accepts v0.3.1 saves', () => {
    const { valley, state, plant } = field()
    plant(64, 64, 'pine')
    const previous = { ...encodeSave(state), version: 5 }
    const reloaded = decodeSave(previous)
    expect(reloaded.state).toEqual(state)
    expect(reloaded.version).toBe(11)
    expect(valley.useTool('hoe', { x: 64, y: 64 }).ok).toBe(true)
    expect(state.player.energy).toBe(97)
    expect(state.bag.wood).toBe(previous.state.bag.wood + TIMBER_PER_TREE)
    expect(state.clearedVegetation?.['64,64']).toBe(true)
    const corrupt = encodeSave(state)
    corrupt.state.clearedVegetation!['128,1'] = true
    expect(decodeSave(corrupt).state.clearedVegetation?.['128,1']).toBe(true)
    corrupt.state.clearedVegetation!['384,1'] = true
    expect(() => decodeSave(corrupt)).toThrow()
  })
})

describe('district map viewport', () => {
  it('keeps the world point under the wheel and maps a panned selection to the correct tile', () => {
    const original = initialViewport()
    const anchor = { x: .6, y: .4 }
    const zoomed = zoomMap(original, 2, anchor)
    expect(zoomed.zoom).toBe(1.5625)
    expect(mapPoint(zoomed, anchor)).toEqual(mapPoint(original, anchor))
    const moved = panMap(zoomed, { x: .7, y: .4 }, { x: .5, y: .5 })
    const tile = mapCell(moved, { x: .7, y: .4 })
    expect(tile).toEqual({ x: 101, y: 43 })
    expect(mapCell(moved, { x: 3, y: -1 })).toEqual({ x: 127, y: 0 })
    expect(zoomMap(moved, -10, anchor)).toEqual(initialViewport())
  })
})
