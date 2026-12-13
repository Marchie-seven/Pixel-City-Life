import { finish } from './finish'
import { describe, expect, it } from 'vitest'
import type { Building } from '../src/types/game'
import { createState, Valley } from '../src/game/engine'
import { GENERATOR_VERSION, worldFor } from '../src/game/generation'
import { autonomousDay } from '../src/game/systems/automation'
import { MINUTE_MS } from '../src/game/systems/clock'
import { advanceConstruction } from '../src/game/systems/construction'
import { editZone, removeZone, updateZone } from '../src/game/systems/zones'
import { applyPlan, quotePlan, traceRoad } from '../src/game/systems/planning'
import { privateQuote, reserve } from '../src/game/systems/residentEconomy'
import { addResidents } from '../src/game/systems/population'
import { MAP_SIZE, key, roadMask, roadType } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'

const frame = (valley: Valley, count: number) => {
  for (let i = 0; i < count; i++) valley.tick(MINUTE_MS)
}
function flatValley() {
  const valley = new Valley(createState())
  valley.world.tiles.fill('grass')
  valley.world.props.clear()
  valley.navigation.invalidate()
  valley.state.zones = []
  valley.state.tutorial.status = 'skipped'
  valley.state.minute = 550
  return valley
}
function station(valley: Valley, id: string, position: { x: number; y: number }) {
  Object.assign(valley.state.residents[id], position)
  Object.assign(valley.actors[id], position)
  valley.residents.rebuild()
}

describe('v0.4.1 resident economy and land development', () => {
  it('pays real labor from town revenue once and commissions a privately funded home', () => {
    const valley = flatValley(), { state, world } = valley
    state.bag.food = 100
    editZone(state, 'commerce', { x: 66, y: 59, width: 2, height: 2 })
    world.tiles[56 * MAP_SIZE + 61] = 'road'
    station(valley, 'mira', { x: 67.5, y: 61.5 })
    expect(valley.residents.assign('mira', 'merchant', 'supply').ok).toBe(true)
    frame(valley, 150)
    const account = state.residents.mira.account!
    expect(account.workedMinutes).toBeGreaterThan(0)
    expect(account.savings).toBe(0)
    valley.nextDay()
    expect(account.savings).toBe(account.history!.reduce((n,row)=>n+row.amount,0))
    expect(account.lastWage).toBeGreaterThan(0)
    expect(state.ledger[0].expenses).toBeGreaterThan(account.lastWage)
    const paid = account.lifetimeWages
    valley.nextDay()
    expect(account.lifetimeWages).toBe(paid)

    state.autoManage = true
    const before = state.gold
    autonomousDay(valley)
    expect(state.buildings.some(b => b.owner)).toBe(false)
    const definition = state.content.buildings.find(b => b.id === 'cottage')!
    Object.assign(state.bag, { wood: 70, stone: 60 })
    const quote = privateQuote(state, definition.price, definition.materials)
    editZone(state, 'housing', { x: 60, y: 54, width: 2, height: 2 })
    const cushion = reserve(state.residents.mira)
    account.savings = quote.total + cushion - 1
    autonomousDay(valley)
    expect(state.buildings.some(b=>b.owner==='mira')).toBe(false)
    account.savings++
    const wood = state.bag.wood
    autonomousDay(valley)
    const home = state.buildings.find(b => b.owner === 'mira')!
    expect(home?.construction).toMatchObject({ progress: 0, prepaid: true })
    expect(account.savings).toBe(cushion)
    expect(state.gold).toBe(before)
    expect(home.construction?.materialEscrow).toEqual(quote.rates)
    expect(state.bag.wood).toBe(wood - definition.materials.wood)
    expect(state.homes.mira).not.toBe(home.uid)
    const restored = new Valley(decodeSave(encodeSave(state)).state)
    const reloaded = restored.state.buildings.find(b => b.uid === home.uid)!
    expect(reloaded.construction?.materials).toEqual(definition.materials)
    expect(advanceConstruction(restored.state, reloaded, reloaded.construction!.required)).toBe('complete')
    restored.refresh()
    expect(restored.state.homes.mira).toBe(home.uid)
    expect(restored.state.bag.wood).toBe(state.bag.wood)
    restored.state.residents.mira.account!.savings = 2000
    expect(restored.commissionHomeUpgrade(reloaded, 'mira')).toBe(true)
    expect(restored.state.homes.mira).toBe(home.uid)
    expect(decodeSave(encodeSave(restored.state)).state.buildings.find(b => b.uid === home.uid)?.construction?.upgradeTo).toBe(2)
    expect(advanceConstruction(restored.state, reloaded, reloaded.construction!.required)).toBe('complete')
    expect(reloaded.level).toBe(2)
  })

  it('reserves unique farm jobs, then retargets if a district shrinks, changes use or is removed', () => {
    const valley = flatValley(), { state } = valley
    const field = editZone(state, 'agriculture', { x: 76, y: 60, width: 6, height: 1 })!
    state.buildings.find(b => b.uid === 'cooperative')!.workZone = field.id
    const logger = editZone(state, 'forestry', { x: 82, y: 60, width: 2, height: 1 })!
    expect(editZone(state, 'agriculture', { x: 81, y: 60, width: 3, height: 1 }, field.id)).toBeUndefined()
    expect(updateZone(state, field.id, 'mining', 'Old Orchard Mine')).toBe(true)
    expect(state.zones.find(z => z.id === field.id)?.name).toBe('Old Orchard Mine')
    expect(updateZone(state, field.id, 'agriculture', 'New field')).toBe(true)
    expect(valley.residents.assignBatch(['mira', 'oren'], 'farmer', 'cooperative').ok).toBe(true)
    valley.residents.refreshDistricts()
    const destinations = ['mira', 'oren'].map(id => valley.actors[id].path.at(-1))
    expect(destinations.every(point => point && point.x >= 76 && point.x < 82)).toBe(true)
    expect(destinations[0]).not.toEqual(destinations[1])
    const originalBuilding = state.buildings.length
    const tree = { x: 82, y: 60, kind: 'oak', variant: 0 } as const
    valley.world.props.set(key(82, 60), tree)
    removeZone(state, logger.id)
    expect(valley.world.props.get(key(82, 60))).toEqual(tree)
    expect(state.buildings).toHaveLength(originalBuilding)
    editZone(state, 'agriculture', { x: 76, y: 60, width: 2, height: 1 }, field.id, true)
    valley.residents.refreshDistricts()
    expect(['mira', 'oren'].every(id => (valley.actors[id].path.at(-1)?.x ?? 0) >= 78)).toBe(true)
    expect(updateZone(state, field.id, 'industry', 'Worksite')).toBe(true)
    valley.residents.refreshDistricts()
    expect(state.residents.mira.activity).toBe('waiting-zone')
  })

  it('commissioned roads use the engineering station, settle materials, and reconnect the base route', () => {
    const valley = flatValley(), { state, world } = valley
    world.tiles[62 * MAP_SIZE + 72] = 'road'
    world.tiles[62 * MAP_SIZE + 73] = 'sand'
    expect(valley.build('roadworks', 72, 57).ok).toBe(true)
    finish(valley)
    const depot = state.buildings.at(-1)!
    expect(valley.residents.assign('oren', 'road-worker', depot.uid).ok).toBe(true)
    station(valley, 'oren', { x: 73.5, y: 61.5 })
    const points = traceRoad([{ x: 72, y: 62 }], { x: 74, y: 62 })
    const stone = state.bag.stone
    expect(quotePlan(valley, 'road', points, 'road', true).effective).toHaveLength(2)
    expect(applyPlan(valley, 'road', points, 'road', true).ok).toBe(true)
    expect(roadType(world, state, 73, 62)).toBeUndefined()
    expect(state.bag.stone).toBe(stone)
    const saved = decodeSave(encodeSave(state))
    expect(saved.state.buildings.filter(b => b.construction)).toHaveLength(2)
    frame(valley, 200)
    expect(roadType(world, state, 73, 62)).toBe('dirt')
    expect(roadType(world, state, 74, 62)).toBe('dirt')
    expect(roadMask(world, state, 73, 62)).toBe(10)
    expect(state.bag.stone).toBe(stone - 2)
    expect(valley.navigation.route({ x: 71.5, y: 62.5 }, { x: 74.5, y: 62.5 }).map(p => p.y)).toEqual([62.5, 62.5, 62.5, 62.5])
  })

  it('fills demand across occupations and respects manual assignments', () => {
    const valley = flatValley(), { state } = valley
    state.autoManage = true
    state.bag.wood = 10; state.bag.stone = 5
    addResidents(state, 15); valley.refresh()
    const works: Building[] = [
      { x: 65, y: 54, kind: 'roadworks', uid: 'roads', condition: 100, level: 1 },
      { x: 72, y: 55, kind: 'ore-quarry', uid: 'quarry', condition: 100, level: 1 },
      { x: 53, y: 56, kind: 'timber-yard', uid: 'timber', condition: 100, level: 1 },
      { x: 63, y: 70, kind: 'workshop', uid: 'shop', condition: 100, level: 1 },
    ]
    state.buildings.push(...works)
    editZone(state, 'agriculture', { x: 51, y: 65, width: 14, height: 4 })
    editZone(state, 'mining', { x: 75, y: 56, width: 2, height: 2 })
    editZone(state, 'forestry', { x: 50, y: 55, width: 2, height: 2 })
    editZone(state, 'industry', { x: 63, y: 70, width: 2, height: 2 })
    valley.world.props.set(key(76, 56), { x: 76, y: 56, kind: 'rock', variant: 0, mineral: 'ore' })
    valley.world.props.set(key(51, 55), { x: 51, y: 55, kind: 'oak', variant: 0 })
    valley.navigation.invalidate()
    valley.reloadResidents()
    expect(valley.residents.assign('mira', null, null).ok).toBe(true)
    autonomousDay(valley)
    const roles = Object.values(state.residents).map(person => person.profession)
    expect(roles).toEqual(expect.arrayContaining(['farmer', 'logger', 'miner', 'road-worker', 'artisan']))
    expect(state.residents.mira.profession).toBeNull()
    expect(state.residents.mira.manualJob).toBe(true)
  })

  it('redistributes excessive automatic farm assignments without touching a manual farmer', () => {
    const valley = flatValley(), { state } = valley
    state.autoManage = true
    state.bag.stone = 4
    state.bag.wood = 4
    const farm = state.buildings.find(building => building.uid === 'cooperative')!
    farm.level = 3
    state.buildings.push({ x: 73, y: 58, kind: 'ore-quarry', uid: 'mine', condition: 100, level: 1 })
    editZone(state, 'agriculture', { x: 51, y: 64, width: 13, height: 10 })
    editZone(state, 'mining', { x: 75, y: 57, width: 3, height: 3 })
    valley.world.props.set(key(76, 58), { x: 76, y: 58, kind: 'rock', variant: 0, mineral: 'ore' })
    valley.navigation.invalidate()
    valley.reloadResidents()
    expect(valley.residents.assign('mira', 'farmer', farm.uid).ok).toBe(true)
    for (const id of Object.keys(state.residents).slice(1)) valley.residents.automaticAssign(id, 'farmer', farm.uid)
    autonomousDay(valley)
    expect(state.residents.mira).toMatchObject({ profession: 'farmer', workplace: farm.uid, manualJob: true })
    expect(Object.values(state.residents).filter(person => person.workplace === 'mine').length).toBeGreaterThan(0)
    expect(Object.values(state.residents).filter(person => person.profession === 'farmer').length).toBeGreaterThanOrEqual(6)
  })

  it('keeps historic map generation while reducing deposits for new worlds and initializing old accounts', () => {
    const seed = 'foxglove-1978'
    const prior = worldFor(seed, 4, 'valley'), next = worldFor(seed, GENERATOR_VERSION, 'valley')
    expect(next.tiles).toEqual(prior.tiles)
    const rocks = (world: typeof prior) => [...world.props.values()].filter(prop => prop.kind === 'rock')
    expect(rocks(next).length).toBeLessThan(rocks(prior).length * .8)
    expect(new Set(rocks(next).map(p => p.mineral)).size).toBeGreaterThanOrEqual(6)
    const old = new Valley(createState(undefined, seed, undefined, 4))
    const oldSave = encodeSave(old.state)
    delete oldSave.state.residents.mira.account
    const restored = decodeSave({ ...oldSave, version: 9 }).state
    expect(restored.residents.mira.account).toMatchObject({ savings: 0, workedMinutes: 0 })
    expect(restored.worldVersion).toBe(4)
    expect(new Valley(restored).world).toEqual(prior)
  })
})
