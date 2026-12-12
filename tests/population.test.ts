import { finish } from './finish'
import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { GENERATOR_VERSION, villagePoint } from '../src/game/generation'
import { canStand, getTile } from '../src/game/world'
import { MINUTE_MS } from '../src/game/systems/clock'
import { forecastTown } from '../src/game/systems/economy'
import { housingSummary, homeCapacity } from '../src/game/systems/housing'
import { advanceConstruction } from '../src/game/systems/construction'
import { applyEffects } from '../src/game/systems/narrative'
import { attachDebugRules } from '../src/game/systems/debugRules'
import { DeveloperTools } from '../src/game/systems/developer'
import { decodeSave, encodeSave } from '../src/services/saves'

function town() {
  const legacy = createState(undefined, undefined, undefined, GENERATOR_VERSION)
  legacy.buildings = legacy.buildings.filter(b => !b.uid.startsWith('village-'))
  const valley = new Valley(legacy)
  valley.state.bag.food = 90
  valley.state.buildings.find(b => b.uid === 'cooperative')!.level = 2
  valley.state.tutorial.status = 'skipped'
  return valley
}
const ids = (valley: Valley) => Object.keys(valley.actors)
function checkPopulation(valley: Valley) {
  const { state } = valley
  expect(state.population).toBe(state.content.npcs.length)
  expect(ids(valley)).toHaveLength(state.population)
  expect(Object.keys(state.residents).sort()).toEqual(ids(valley).sort())
  for (const building of state.buildings) {
    expect(Object.values(state.homes).filter(uid => uid === building.uid).length).toBeLessThanOrEqual(homeCapacity(state, building))
  }
}

describe('population and housing', () => {
  it('fills completed housing, pauses while full and counts safe, playable arrivals when room opens', () => {
    const valley = town(), { state, world } = valley
    expect(housingSummary(state)).toEqual({ total: 8, housed: 8, free: 0, unhoused: 2 })
    checkPopulation(valley)
    expect(forecastTown(state).blocks).toContain('housing')
    valley.nextDay()
    expect(state.population).toBe(10)
    expect(valley.build('cottage', 65, 54).ok).toBe(true)
    finish(valley)
    expect(housingSummary(state)).toEqual({ total: 12, housed: 10, free: 2, unhoused: 0 })
    const forecast = forecastTown(state)
    expect(forecast.arrivals).toBe(2)
    expect(valley.nextDay().ok).toBe(true)
    checkPopulation(valley)
    expect(housingSummary(state)).toMatchObject({ total: 12, housed: 12, free: 0, unhoused: 0 })
    const arrivals = state.content.npcs.filter(npc => npc.id.startsWith('pcl-resident-'))
    expect(arrivals).toHaveLength(2)
    expect(new Set(arrivals.map(npc => npc.name)).size).toBe(2)
    expect(new Set(arrivals.map(npc => valley.actors[npc.id].x)).size).toBe(2)
    for (const { id } of arrivals) {
      const actor = valley.actors[id]
      expect(canStand(world, state, actor.x, actor.y)).toBe(true)
      expect(['road', 'bridge']).toContain(getTile(world, Math.floor(actor.x), Math.floor(actor.y)))
      expect(actor.y).toBe(villagePoint(state.seed, state.worldVersion, { x: 50.5, y: 62.5 }).y)
      expect(state.residents[id]).toMatchObject({ profession: null, workplace: null, training: 0 })
      expect(valley.converse(id, 0).ok).toBe(true)
      expect(valley.residents.assign(id, 'farmer', 'cooperative').ok).toBe(true)
    }
    expect(state.notices.filter(notice => notice.kind === 'migration').at(-1)?.amount).toBe(2)
  })

  it('keeps housing closed until construction completes and transfers occupants after demolition', () => {
    const valley = town(), { state } = valley
    expect(valley.build('cottage', 65, 54, 0, true).ok).toBe(true)
    const site = state.buildings.at(-1)!
    expect(homeCapacity(state, site)).toBe(0)
    expect(forecastTown(state).arrivals).toBe(0)
    expect(advanceConstruction(state, site, site.construction!.required)).toBe('complete')
    valley.refresh()
    valley.nextDay()
    const occupants = Object.keys(state.homes).filter(id => state.homes[id] === site.uid)
    expect(occupants).toHaveLength(4)
    const population = state.population
    const origin = [{ x: 69, y: 54 }, { x: 70, y: 54 }, { x: 67, y: 55 }, { x: 65, y: 55 }, { x: 61, y: 55 }]
      .find(({ x, y }) => valley.placement('cottage', x, y).ok)!
    expect(origin).toBeDefined()
    expect(valley.build('cottage', origin.x, origin.y).ok).toBe(true)
    finish(valley)
    const alternate = state.buildings.at(-1)!
    expect(valley.manage(site.uid, 'remove').ok).toBe(true)
    expect(occupants.every(id => state.homes[id] === alternate.uid)).toBe(true)
    expect(valley.manage(alternate.uid, 'remove').ok).toBe(true)
    expect(occupants.every(id => !state.homes[id] && valley.actors[id])).toBe(true)
    expect(state.population).toBe(population)
    expect(housingSummary(state)).toMatchObject({ housed: 8, unhoused: population - 8 })
    checkPopulation(valley)
  })

  it('migrates a numeric v7 surplus once and preserves existing assignments and town records', () => {
    const valley = town(), { state } = valley
    expect(valley.residents.assign('mira', 'farmer', 'cooperative').ok).toBe(true)
    const encoded = encodeSave(state)
    encoded.state.population = 16
    const { homes: _homes, residentSerial: _serial, ...old } = encoded.state
    const imported = decodeSave({ ...encoded, version: 7, state: old })
    expect(imported.state.content.npcs).toHaveLength(16)
    expect(imported.state.bag).toEqual(state.bag)
    for (const field of ['buildings', 'quests', 'research', 'governance'] as const) expect(imported.state[field]).toEqual(state[field])
    const loaded = new Valley(imported.state)
    checkPopulation(loaded)
    const saved = encodeSave(loaded.state)
    saved.state.population = 99
    const restored = new Valley(decodeSave(saved).state)
    checkPopulation(restored)
    expect(ids(restored)).toEqual(ids(loaded))
    expect(restored.state.population).toBe(16)
    expect(restored.state.homes).toEqual(loaded.state.homes)
    expect(restored.state.residentSerial).toBe(loaded.state.residentSerial)
    expect(restored.state.residents.mira.workplace).toBe('cooperative')
  })

  it('limits story arrivals to beds and carries normal day changes across pause and speed', () => {
    const valley = town(), { state } = valley
    expect(valley.build('cottage', 65, 54).ok).toBe(true)
    finish(valley)
    applyEffects(state, [{ population: 1 }])
    valley.refresh()
    expect(state.population).toBe(11)
    expect(forecastTown(state).arrivals).toBe(1)
    state.minute = 1439
    valley.setSpeed(0)
    valley.tick(4 * MINUTE_MS)
    expect(state.population).toBe(11)
    valley.setSpeed(4)
    valley.tick(MINUTE_MS / 4)
    expect(state.population).toBe(12)
    expect(state.day).toBe(2)
    applyEffects(state, [{ population: 8 }])
    valley.refresh()
    expect(state.population).toBe(12)
    checkPopulation(valley)
  })

  it('uses the same roster in the developer copy and can create and remove test residents', () => {
    const valley = town()
    const tools = new DeveloperTools(valley)
    expect(tools.stat('population', 25).ok).toBe(false)
    attachDebugRules(valley.state)
    expect(tools.stat('population', 25).ok).toBe(true)
    expect(valley.state.population).toBe(25)
    expect(housingSummary(valley.state).unhoused).toBe(17)
    expect(tools.stat('population', 10).ok).toBe(true)
    expect(housingSummary(valley.state).unhoused).toBe(2)
    expect(tools.stat('population', 11).ok).toBe(true)
    expect(ids(valley)).not.toContain('pcl-test-resident-1')
    expect(ids(valley)).toContain('pcl-test-resident-16')
    checkPopulation(valley)
  })
})
