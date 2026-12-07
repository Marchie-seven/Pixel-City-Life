import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { surveyDistricts } from '../src/game/naturalDistricts'
import { MINUTE_MS } from '../src/game/systems/clock'
import { attachDebugRules } from '../src/game/systems/debugRules'
import { byCount, stockOnHand, storage, trade } from '../src/game/systems/economy'
import { FARM_WORK, farmWorkMinutes } from '../src/game/systems/farmWork'
import { discardItem, discardLimit } from '../src/game/systems/inventory'
import { applyPlan } from '../src/game/systems/planning'
import { editZone } from '../src/game/systems/zones'
import { key, MAP_SIZE, propAt, type World } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'
import type { GameState, Point, Speed } from '../src/types/game'

function farmAtSpeed(speed: Speed, minutes: number) {
  const state = createState(), valley = new Valley(state)
  valley.world.tiles.fill('grass')
  valley.world.props.clear()
  state.tutorial.status = 'skipped'
  state.zones = []
  state.minute = 541
  editZone(state, 'agriculture', { x: 81, y: 81, width: 3, height: 1 })
  Object.assign(valley.actors.mira, { x: 81.5, y: 81.5 })
  Object.assign(valley.actors.nora, { x: 83.5, y: 81.5 })
  expect(valley.residents.assignBatch(['mira', 'nora'], 'farmer', 'cooperative').ok).toBe(true)
  valley.setSpeed(speed)
  valley.tick(minutes * MINUTE_MS)
  return state
}
function setStock(state: GameState, used: number) {
  state.bag.food += used - byCount(state.bag)
}
function tree(valley: Valley, point: Point, kind: 'pine' | 'rock' = 'pine') {
  valley.world.props.set(key(point.x, point.y), { ...point, kind, variant: 1, ...(kind === 'rock' ? { mineral: 'ore' as const } : {}) })
}

describe('v0.3.2 final refinements', () => {
  it('uses one game clock for the faster work cadence, travel and growth at 1x, 2x and 4x', () => {
    expect(farmWorkMinutes(0, 100)).toBe(Math.ceil(FARM_WORK.baseMinutes / 2))
    const snapshots = ([1, 2, 4] as const).map(speed => farmAtSpeed(speed, 150 / speed))
    for (const state of snapshots) {
      expect(state.minute).toBe(691)
      expect(Object.values(state.plots).filter(plot => plot.y === 81 && plot.crop)).toHaveLength(3)
      expect(state.bag['turnip-seed']).toBe(6)
    }
    expect(snapshots[1]).toMatchObject({ plots: snapshots[0].plots, residents: snapshots[0].residents })
    expect(snapshots[2]).toMatchObject({ plots: snapshots[0].plots, residents: snapshots[0].residents })
    const realTime = ([1, 2, 4] as const).map(speed => farmAtSpeed(speed, 34))
    expect(realTime.map(state => Object.values(state.plots).filter(plot => plot.y === 81 && plot.crop).length)).toEqual([0, 2, 3])
    const midnight = ([1, 2, 4] as const).map(speed => farmAtSpeed(speed, 900 / speed))
    expect(midnight.every(state => state.day === 2 && state.plots['81,81'].growth === 1)).toBe(true)
    expect(midnight[2].plots).toEqual(midnight[0].plots)
  })

  it.each([260, 280, 300])('allows construction with %i inventory used and keeps only recoverable timber', used => {
    const valley = new Valley(createState()), { state, world } = valley
    world.tiles.fill('grass'); world.props.clear()
    setStock(state, used)
    const initialWood = state.bag.wood
    for (const [x, y] of [[80, 80], [81, 80], [80, 81], [81, 81]]) tree(valley, { x, y })
    expect(valley.placement('cottage', 80, 80).ok).toBe(true)
    expect(state.clearedVegetation).toBeUndefined()
    const outcome = valley.build('cottage', 80, 80)
    const recovered = Math.max(0, Math.min(16, 280 - (used - 12)))
    expect(state.bag.wood).toBe(initialWood - 12 + recovered)
    expect(outcome.text).toMatchObject({ key: recovered === 16 ? 'clearing.withWood' : 'clearing.overflow' })
    expect(Object.keys(state.clearedVegetation!)).toHaveLength(4)
    tree(valley, { x: 83, y: 80 }, 'rock')
    expect(valley.build('cottage', 83, 80).ok).toBe(false)
    expect(propAt(world, state, 83, 80)?.mineral).toBe('ore')
  })

  it('tills at a full backpack, preserves prior stock and bypasses bag capacity only in the test session', () => {
    const valley = new Valley(createState()), { state, world } = valley
    world.tiles.fill('grass'); world.props.clear()
    setStock(state, 405)
    tree(valley, { x: 80, y: 80 })
    const before = state.bag.wood
    expect(applyPlan(valley, 'till', [{ x: 80, y: 80 }]).ok).toBe(true)
    expect(state.bag.wood).toBe(before)
    expect(trade(state, 'food', 1, 'buy').ok).toBe(false)
    const archive = encodeSave(state)
    attachDebugRules(state)
    expect(storage(state)).toBe(Infinity)
    expect(stockOnHand(state, 'food')).toBeGreaterThan(0)
    expect(trade(state, 'food', 1, 'buy').ok).toBe(true)
    tree(valley, { x: 81, y: 80 })
    expect(applyPlan(valley, 'till', [{ x: 81, y: 80 }]).ok).toBe(true)
    expect(state.bag.wood).toBe(before + 4)
    expect(storage(decodeSave(archive).state)).toBe(280)
  })

  it('validates actual quantities, protects active objectives and custom key items in both modes', () => {
    const state = createState()
    state.quests.pantry = { status: 'active', start: {}, day: 1 }
    state.bag.food = 18
    const stone = state.content.items.find(item => item.id === 'stone')!
    stone.discardable = false
    expect(discardLimit(state, 'food')).toBe(4)
    expect(discardItem(state, 'food', 5).ok).toBe(false)
    expect(discardItem(state, 'stone', 1).ok).toBe(false)
    expect(discardItem(state, 'wood', 1.5).ok).toBe(false)
    expect(discardItem(state, 'wood', 39).ok).toBe(false)
    expect(discardItem(state, 'food', 4).ok).toBe(true)
    expect(state.bag.food).toBe(14)
    attachDebugRules(state).switches.wood = true
    expect(discardItem(state, 'wood', 38).ok).toBe(true)
    expect(state.bag.wood).toBeUndefined()
    expect(state.production.consumed.wood).toBe(38)
    expect(decodeSave(encodeSave(state, true)).state.content.items.find(item => item.id === 'stone')?.discardable).toBe(false)
  })

  it('traces irregular forest areas across old grid seams and clusters typed ores without crossing a river', () => {
    const world: World = { tiles: Array(MAP_SIZE ** 2).fill('grass'), props: new Map(), seed: 1 }
    const fillForest = (left: number, top: number, right: number, bottom: number) => {
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) world.tiles[y * MAP_SIZE + x] = 'forest'
    }
    fillForest(8, 13, 27, 19); fillForest(10, 14, 17, 26); fillForest(30, 13, 40, 25)
    for (let y = 0; y < MAP_SIZE; y++) world.tiles[y * MAP_SIZE + 28] = 'water'
    for (let y = 13; y < 19; y++) world.tiles[y * MAP_SIZE + 19] = 'road'
    for (const [x, y, mineral] of [[24, 14, 'ore'], [26, 15, 'ore'], [29, 15, 'ore'], [25, 17, 'quartz']] as const) {
      world.props.set(key(x, y), { x, y, kind: 'rock', mineral, variant: 1 })
    }
    const regions = surveyDistricts(world)
    const woods = regions.filter(region => region.kind === 'forestry')
    expect(woods).toHaveLength(2)
    expect(woods[0].bounds).toEqual({ x: 8, y: 13, width: 19, height: 13 })
    expect(woods[0].shape.some(run => run.width === 7)).toBe(true)
    expect(regions.filter(region => region.mineral === 'ore')).toHaveLength(2)
    expect(regions.filter(region => region.mineral === 'quartz')).toHaveLength(1)
    expect(regions.every(region => region.shape.every(run => !(run.x <= 28 && run.x + run.width > 28)))).toBe(true)
    expect(surveyDistricts(world)).toEqual(regions)
  })
})
