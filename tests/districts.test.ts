import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { entrance, footprint } from '../src/game/footprint'
import { worldFor } from '../src/game/generation'
import { buildingAt, getTile, isBlocked, key, MAP_SIZE, propAt } from '../src/game/world'
import { MINUTE_MS } from '../src/game/systems/clock'
import { attachDebugRules } from '../src/game/systems/debugRules'
import { forecastTown, settle } from '../src/game/systems/economy'
import { applyPlan, quotePlan, traceRoad } from '../src/game/systems/planning'
import { editZone, mergeZones, zoned } from '../src/game/systems/zones'
import { decodeSave, encodeSave } from '../src/services/saves'

function clearValley() {
  const valley = new Valley(createState())
  valley.world.tiles.fill('grass')
  valley.world.props.clear()
  return valley
}
const feedbackKey = (result: ReturnType<Valley['placement']>) => typeof result.text === 'object' && 'key' in result.text ? result.text.key : ''

describe('Specialty Districts', () => {
  it('trims a curved road to an earlier tile and charges only the remaining cells', () => {
    const valley = clearValley()
    const start = [{ x: 80, y: 80 }]
    const bent = traceRoad(traceRoad(start, { x: 86, y: 80 }), { x: 86, y: 85 })
    const trimmed = traceRoad(bent, { x: 84, y: 80 })
    expect(trimmed).toHaveLength(5)
    expect(quotePlan(valley, 'road', trimmed).cost).toBeLessThan(quotePlan(valley, 'road', bent).cost)
    expect(applyPlan(valley, 'road', trimmed).ok).toBe(true)
    expect(buildingAt(valley.state, 84, 80)?.kind).toBe('road')
    expect(buildingAt(valley.state, 85, 80)).toBeUndefined()
  })

  it('explains sandbox road restrictions and paves both generated trails and built dirt roads', () => {
    const valley = clearValley(), { state, world } = valley
    Object.assign(attachDebugRules(state).switches, { freeBuild: true, ignoreLocks: true, instantBuild: true })
    const water = { x: 80, y: 80 }, earth = { x: 81, y: 80 }, stone = { x: 82, y: 80 }, trail = { x: 83, y: 80 }
    world.tiles[80 * MAP_SIZE + 80] = 'water'
    world.tiles[80 * MAP_SIZE + 83] = 'road'
    world.props.set(key(stone.x, stone.y), { ...stone, kind: 'rock', variant: 1 })
    expect(feedbackKey(quotePlan(valley, 'road', [water, earth]).outcome)).toBe('projects.banks')
    expect(feedbackKey(quotePlan(valley, 'road', [stone, earth]).outcome)).toBe('district.stone')
    expect(applyPlan(valley, 'road', [earth]).ok).toBe(true)
    const initial = state.gold
    expect(applyPlan(valley, 'road', [earth, trail], 'stone-road').ok).toBe(true)
    expect(state.gold).toBe(initial)
    expect(state.buildings.filter(b => b.x === earth.x && b.y === earth.y).map(b => b.kind)).toEqual(['stone-road'])
    expect(buildingAt(state, trail.x, trail.y)?.kind).toBe('stone-road')
    expect(decodeSave(encodeSave(state)).state.buildings).toEqual(state.buildings)
  })

  it('rotates a rectangular collision footprint, doorway and save validation', () => {
    const valley = clearValley(), { state, world } = valley
    const def = state.content.buildings.find(d => d.id === 'farm')!
    expect(footprint(def, 1)).toEqual({ width: 2, height: 3 })
    expect(valley.placement(def.id, 126, 125).ok).toBe(false)
    expect(valley.build(def.id, 126, 125, 1).ok).toBe(true)
    const building = state.buildings.at(-1)!
    expect(entrance(building, def)).toEqual({ x: 126.25, y: 126.5 })
    expect(isBlocked(world, state, 127, 127)).toBe(true)
    expect(isBlocked(world, state, 125, 127)).toBe(false)
    expect(decodeSave(encodeSave(state)).state.buildings.at(-1)).toEqual(building)
    const archive = encodeSave(state)
    Object.assign(archive.state.buildings.at(-1)!, { orientation: 4 })
    expect(() => decodeSave(archive)).toThrow()
  })

  it('concentrates five mineral types on legal land while preserving seeded terrain and early stone', () => {
    const seed = 'ore-survey-31'
    const old = worldFor(seed, 2, 'highland'), next = worldFor(seed, 3, 'highland')
    const stone = Array.from(next.props.values()).filter(p => p.kind === 'rock')
    const deposits = stone.filter(p => p.mineral)
    const districts = next.districts!.filter(d => d.kind === 'mining')
    expect(new Set(deposits.map(p => p.mineral)).size).toBe(5)
    expect(deposits.every(p => districts.some(({ bounds: b }) => p.x >= b.x && p.y >= b.y && p.x < b.x + b.width && p.y < b.y + b.height))).toBe(true)
    expect(deposits.every(p => ['grass', 'forest', 'sand'].includes(getTile(next, p.x, p.y)))).toBe(true)
    expect(stone.some(p => !p.mineral)).toBe(true)
    expect(stone.filter(p => !p.mineral).length).toBeLessThan([...old.props.values()].filter(p => p.kind === 'rock').length / 2)
    expect(next.tiles).toEqual(old.tiles)
    expect(next).toEqual(worldFor(seed, 3, 'highland'))
  })

  it('blocks resource regrowth in planned or developed tiles and gathers a mineral into live inventory', () => {
    const valley = clearValley(), { state, world } = valley
    const point = { x: 64, y: 64 }
    world.props.set(key(point.x, point.y), { ...point, kind: 'rock', mineral: 'copper-ore', variant: 3 })
    expect(valley.useTool('pick', point).ok).toBe(true)
    expect(state.bag['copper-ore']).toBe(3)
    expect(state.production.produced['copper-ore']).toBe(3)
    editZone(state, 'mining', { ...point, width: 1, height: 1 })
    state.day = state.depleted[key(point.x, point.y)]
    expect(propAt(world, state, point.x, point.y)).toBeUndefined()
    valley.nextDay()
    expect(state.depleted[key(point.x, point.y)]).toBeGreaterThan(state.day)
    state.zones = []
    state.plots[key(point.x, point.y)] = { ...point, planted: state.day, growth: 0, watered: false }
    expect(propAt(world, state, point.x, point.y)).toBeUndefined()
  })

  it('edits zone coverage with a subtractive hole and restores old workplaces and plots on migration', () => {
    const valley = clearValley(), { state } = valley
    state.buildings.push({ uid: 'works', kind: 'sawmill', x: 75, y: 70, level: 1, condition: 100 })
    expect(valley.residents.assign('mira', 'artisan', 'works').ok).toBe(true)
    expect(state.residents.mira.activity).toBe('waiting-zone')
    const first = editZone(state, 'industry', { x: 75, y: 70, width: 3, height: 2 })!
    const second = editZone(state, 'industry', { x: 76, y: 71, width: 3, height: 2 })!
    expect(mergeZones(state, first.id, second.id)).toBe(true)
    expect(zoned(state, 78, 72, 'industry')).toBe(true)
    editZone(state, 'industry', { x: 76, y: 71, width: 1, height: 1 }, first.id, true)
    expect(zoned(state, 76, 71, 'industry')).toBe(false)
    const archive = encodeSave(state)
    archive.version = 4
    const migrated = decodeSave(archive).state
    expect(migrated.residents.mira.workplace).toBe('works')
    expect(zoned(migrated, 76, 71, 'industry')).toBe(true)
    expect(zoned(migrated, 60, 66, 'agriculture')).toBe(true)
    expect(migrated.buildings).toEqual(state.buildings)
  })

  it('waits for an agricultural district and confines farm work to its designated tiles', () => {
    const valley = clearValley(), { state } = valley
    state.zones = state.zones.filter(zone => zone.kind !== 'agriculture')
    expect(valley.residents.assign('mira', 'farmer', 'cooperative').ok).toBe(true)
    expect(state.residents.mira.activity).toBe('waiting-zone')
    const previouslyTilled = new Set(Object.keys(state.plots))
    const reserved = { x: 53, y: 65 }
    editZone(state, 'agriculture', { ...reserved, width: 1, height: 1 })
    valley.residents.update(true)
    valley.setSpeed(4)
    for (let step = 0; step < 120; step++) valley.tick(MINUTE_MS * 15)
    expect(Object.keys(state.plots).filter(id => !previouslyTilled.has(id))).toEqual([key(reserved.x, reserved.y)])
    expect(state.residents.mira.produced?.turnip).toBeGreaterThan(0)
  })

  it('routes new minerals through the smelter using real input reservations and fuel', () => {
    const valley = clearValley(), { world, state } = valley
    const smelter = { uid: 'mineral-smelter', kind: 'smelter', x: 61, y: 54, level: 1, condition: 100 }
    state.buildings.push(smelter)
    for (let x = 61; x <= 66; x++) world.tiles[57 * MAP_SIZE + x] = 'road'
    state.bag['copper-ore'] = 3
    state.bag.coal = 1
    expect(valley.residents.assign('mira', 'artisan', smelter.uid).ok).toBe(true)
    state.residents.mira.activity = 'work'
    valley.transport.step(true)
    expect(state.logistics.shipments).toHaveLength(0)
    editZone(state, 'industry', { ...smelter, width: 2, height: 2 })
    valley.transport.step(true)
    expect(state.logistics.shipments[0].goods).toEqual({ 'copper-ore': 3, coal: 1 })
    for (let i = 0; i < 3; i++) { state.minute += 85; valley.transport.step(true) }
    expect(state.bag['copper-ore']).toBeUndefined()
    expect(state.bag.coal).toBeUndefined()
    expect(state.bag.copper).toBeGreaterThan(0)
    expect(state.production.consumed.coal).toBe(1)
    expect(state.production.consumed['copper-ore']).toBe(3)
  })

  it('uses housing, jobs, food, satisfaction, prosperity and stage in the same forecast and settlement', () => {
    const state = createState()
    for (let i = 0; i < 8; i++) {
      state.buildings.push({ uid: 'lodging-' + i, kind: 'apartment', x: 30 + i * 4, y: 20, level: 2, condition: 100 })
      state.buildings.push({ uid: 'services-' + i, kind: 'clinic', x: 30 + i * 4, y: 25, level: 2, condition: 100 })
    }
    state.bag.food = 100
    state.satisfaction = 97
    state.gold = 40000
    state.stage = 4
    const initial = state.population
    const forecast = forecastTown(state)
    expect(forecast.arrivals).toBeGreaterThan(2)
    state.stage = 0
    expect(forecastTown(state).arrivals).toBeLessThan(forecast.arrivals)
    state.stage = 4
    state.bag.food = 4
    expect(forecastTown(state).arrivals).toBe(2)
    state.bag.food = 100
    expect(settle(state).arrivals).toBe(forecast.arrivals)
    expect(state.population).toBe(initial + forecast.arrivals)
  })
})
