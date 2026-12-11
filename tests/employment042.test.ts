import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { GENERATOR_VERSION, worldFor } from '../src/game/generation'
import { careerFit, professionTerms, temperament, WAGE_MINUTES } from '../src/game/systems/career'
import { assignCareers, employmentReport } from '../src/game/systems/employment'
import { creditLabor, settleWages } from '../src/game/systems/residentEconomy'
import { editZone, zoneAt } from '../src/game/systems/zones'
import { key, MAP_SIZE } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'

function town() {
  const valley = new Valley(createState())
  valley.world.tiles.fill('grass')
  valley.world.props.clear()
  valley.state.zones = []
  valley.state.autoManage = true
  valley.state.tutorial.status = 'skipped'
  valley.navigation.invalidate()
  return valley
}

describe('v0.4.2 careers and pay', () => {
  it('pays by role and actual minutes, remembers the role before a transfer, and settles once', () => {
    const { state } = town()
    const startingGold = state.gold
    const farmer = state.residents.mira, miner = state.residents.oren, roadWorker = state.residents.sol
    farmer.profession = 'farmer'
    miner.profession = 'miner'
    roadWorker.profession = 'road-worker'
    creditLabor(farmer, WAGE_MINUTES)
    creditLabor(miner, WAGE_MINUTES / 2)
    miner.profession = 'builder'
    creditLabor(miner, WAGE_MINUTES / 2)
    creditLabor(miner, WAGE_MINUTES / 2)
    creditLabor(roadWorker, WAGE_MINUTES)
    settleWages(state, 1_000)
    expect(farmer.account?.lastWage).toBe(professionTerms.farmer.wage)
    expect(miner.account?.lastWage).toBe(47)
    expect(roadWorker.account?.lastWage).toBe(35)
    expect(state.gold).toBe(startingGold - 102)
    expect(state.dayExpenses).toBe(102)
    const loaded = decodeSave(encodeSave(state)).state
    settleWages(loaded, 1_000)
    expect(loaded.gold).toBe(state.gold)
    expect(loaded.residents.oren.account?.savings).toBe(47)
  })

  it('uses a finite town surplus and carries a legacy partial shift through migration', () => {
    const valley = town(), { state } = valley
    state.residents.oren.account!.workedMinutes = 80
    state.residents.oren.profession = 'miner'
    const archived = encodeSave(state)
    const restored = decodeSave({ ...archived, version: 10 }).state
    expect(restored.residents.oren.account?.wageUnits).toBe(10 * WAGE_MINUTES)
    const balance = restored.gold
    settleWages(restored, 10)
    expect(restored.residents.oren.account).toMatchObject({ workedMinutes: 0, lastWage: 3, savings: 3, wageUnits: 0 })
    expect(restored.gold).toBe(balance - 3)
  })

  it('changes career preferences with personality, fatigue and housing pressure', () => {
    const person = town().state.residents.oren
    person.account!.savings = 1200
    const hardWorker = { type: 'ambitious', wealth: 90, ambition: 90, leisure: 15, tolerance: 90 } as const
    const relaxed = { type: 'leisure', wealth: 24, ambition: 20, leisure: 94, tolerance: 22 } as const
    expect(careerFit(person, hardWorker, 'miner', false).total).toBeGreaterThan(careerFit(person, hardWorker, 'farmer', false).total)
    expect(careerFit(person, relaxed, 'farmer', false).total).toBeGreaterThan(careerFit(person, relaxed, 'miner', false).total)
    person.fatigue = 95
    expect(careerFit(person, relaxed, 'farmer', false).strain).toBeGreaterThan(careerFit(person, relaxed, 'miner', false).strain)
    expect(careerFit(person, relaxed, 'miner', true).wage).toBeGreaterThan(careerFit(person, relaxed, 'miner', false).wage)
    expect(temperament('oren')).toEqual(temperament('oren'))
  })

  it('fills a quarry with real, reachable reserves and keeps manual staff and recent transfers locked', () => {
    const valley = town(), { state } = valley
    const quarry = { uid: 'quarry042', x: 73, y: 57, level: 1, condition: 100, kind: 'ore-quarry' }
    const depot = { uid: 'depot042', x: 78, y: 57, level: 1, condition: 100, kind: 'warehouse' }
    state.buildings.push(quarry, depot)
    editZone(state, 'mining', { x: 76, y: 52, width: 4, height: 3 })
    expect(valley.residents.assign('mira', null, null).ok).toBe(true)
    assignCareers(valley)
    expect(employmentReport(valley).byRole.find(row => row.role === 'miner')?.vacancies).toBe(0)

    valley.world.props.set(key(77, 53), { ...{ x: 77, y: 53 }, kind: 'rock', variant: 0, mineral: 'ore' })
    valley.reloadResidents()
    state.day++
    assignCareers(valley)
    const hires = Object.entries(state.residents).filter(([, person]) => person.profession === 'miner')
    expect(hires.length).toBeGreaterThan(0)
    expect(hires.length).toBeLessThanOrEqual(6)
    expect(state.residents.mira).toMatchObject({ manualJob: true, profession: null })
    const [id, hire] = hires[0]
    const first = hire.workplace
    expect(hire.career?.changed).toBe(state.day)
    state.zones = []
    state.buildings.push({ uid: 'alternate042', x: 62, y: 54, level: 3, condition: 100, kind: 'market' })
    editZone(state, 'commerce', { x: 62, y: 54, width: 2, height: 2 })
    state.day++
    assignCareers(valley)
    expect(state.residents[id].workplace).toBe(first)
    state.day += 2
    assignCareers(valley)
    expect(state.residents[id].workplace).toBe('alternate042')
    expect(employmentReport(valley).reasons).toContainEqual(['manual', 1])
  })

  it('skips a matching mining district when water cuts the route and selects planned zones by tile', () => {
    const valley = town(), { state, world } = valley
    const quarry = { uid: 'no-cross', x: 73, y: 57, level: 1, condition: 100, kind: 'ore-quarry' }
    state.buildings.push(quarry)
    const mine = editZone(state, 'mining', { x: 79, y: 55, width: 3, height: 4 })!
    expect(zoneAt(state.zones, { x: 80, y: 56 })).toBe(mine)
    expect(zoneAt(state.zones, { x: 82, y: 56 })).toBeUndefined()
    for (let y = 0; y < MAP_SIZE; y++) world.tiles[y * MAP_SIZE + 77] = 'water'
    world.props.set(key(80, 57), { x: 80, y: 57, kind: 'rock', variant: 0 })
    valley.navigation.invalidate()
    valley.reloadResidents()
    assignCareers(valley)
    expect(employmentReport(valley).byRole.find(row => row.role === 'miner')).toMatchObject({ workers: 0, vacancies: 0 })
  })

  it('keeps G5 maps intact while lowering surface deposit density in G6', () => {
    const old = worldFor('foxglove-1978', 5, 'valley')
    const current = worldFor('foxglove-1978', GENERATOR_VERSION, 'valley')
    const count = (world: typeof old) => [...world.props.values()].filter(prop => prop.kind === 'rock').length
    expect(current.tiles).toEqual(old.tiles)
    expect(count(current)).toBeLessThan(count(old) * .86)
    expect(current.districts!.filter(d => d.kind === 'mining').length).toBeLessThan(old.districts!.filter(d => d.kind === 'mining').length)
    expect(new Valley(decodeSave(encodeSave(createState(undefined, undefined, undefined, 5))).state).world).toEqual(old)
  })
})
