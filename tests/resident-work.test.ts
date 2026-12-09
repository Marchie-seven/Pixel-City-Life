import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { DEFAULT_SEED, GENERATOR_VERSION, villagePoint, worldFor } from '../src/game/generation'
import { MINUTE_MS } from '../src/game/systems/clock'
import { attachDebugRules } from '../src/game/systems/debugRules'
import { editZone, zoned } from '../src/game/systems/zones'
import { buildingAt, isBlocked, key, MAP_SIZE, propAt, treeProp, type PropKind } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'

function terrain() {
  const valley = new Valley(createState())
  valley.world.tiles.fill('grass')
  valley.world.props.clear()
  valley.state.tutorial.status = 'skipped'
  const prop = (x: number, y: number, kind: PropKind) => valley.world.props.set(key(x, y), { x, y, kind, variant: 1 })
  const advance = (minutes = 15) => valley.tick(minutes * MINUTE_MS / 4)
  valley.setSpeed(4)
  return { valley, state: valley.state, world: valley.world, prop, advance }
}

describe('forest movement and resident production', () => {
  it('lets player and pathfinder pass trees and brush while retaining wall, ore and water collisions', () => {
    const { valley, state, world, prop } = terrain()
    state.player.x = 75.5; state.player.y = 76.5
    for (let x = 76; x <= 82; x++) {
      world.tiles[76 * MAP_SIZE + x] = 'forest'
      prop(x, 76, x === 77 ? 'berry' : x === 79 ? 'grass' : x % 2 ? 'pine' : 'oak')
    }
    const route = valley.navigation.route(state.player, { x: 82.5, y: 76.5 })
    expect(route).toHaveLength(8)
    expect(route.every(p => p.y === 76.5)).toBe(true)
    for (let i = 0; i < 70; i++) valley.move(1, 0, 20)
    expect(state.player.x).toBeCloseTo(82.5)
    expect(propAt(world, state, 82, 76)?.kind).toBe('oak')
    world.tiles[76 * MAP_SIZE + 83] = 'water'
    prop(82, 77, 'rock')
    expect(isBlocked(world, state, 83, 76)).toBe(true)
    expect(isBlocked(world, state, 82, 77)).toBe(true)
    expect(buildingAt(state, 59, 59)?.kind).toBe('cottage')
    expect(isBlocked(world, state, 59, 59)).toBe(true)
    for (let i = 0; i < 20; i++) valley.move(1, 0, 20)
    expect(Math.floor(state.player.x)).toBe(82)
  })

  it('routes logging, mining and commutes through forest and delivers production without bypassing terrain', () => {
    const { valley, state, world, prop, advance } = terrain()
    for (let y = 60; y <= 67; y++) for (let x = 71; x <= 75; x++) {
      world.tiles[y * MAP_SIZE + x] = 'forest'
      prop(x, y, 'pine')
    }
    prop(77, 64, 'oak')
    prop(77, 65, 'rock')
    state.minute = 560
    state.buildings.push({ uid: 'outpost', kind: 'warehouse', x: 78, y: 62, condition: 100, level: 1 })
    editZone(state, 'forestry', { x: 77, y: 64, width: 1, height: 1 })
    editZone(state, 'mining', { x: 77, y: 65, width: 1, height: 1 })
    Object.assign(valley.actors.oren, { x: 70.5, y: 64.5 })
    Object.assign(valley.actors.finn, { x: 70.5, y: 65.5 })
    valley.refresh()
    valley.reloadResidents()
    expect(valley.residents.assign('oren', 'logger', 'outpost').ok).toBe(true)
    expect(valley.residents.assign('finn', 'miner', 'outpost').ok).toBe(true)
    expect(valley.actors.oren.path.some(p => world.props.get(key(Math.floor(p.x), Math.floor(p.y)))?.kind === 'pine')).toBe(true)
    expect(valley.actors.finn.path.some(p => world.props.get(key(Math.floor(p.x), Math.floor(p.y)))?.kind === 'pine')).toBe(true)
    const { wood, stone } = state.bag
    for (let i = 0; i < 192; i++) advance()
    expect(state.residents.oren.produced?.wood).toBe(4)
    expect(state.residents.finn.produced?.stone).toBe(3)
    expect(state.bag.wood).toBe(wood + 4)
    expect(state.bag.stone).toBe(stone + 3)
  })

  it.each([
    ['logger', 'forestry', 'pine', 'wood', 24, 32],
    ['miner', 'mining', 'rock', 'stone', 21, 4],
  ] as const)('matches the v0.3.3 single-shift output and walking for %s', (role, zone, prop, item, output, distance) => {
    const state = createState()
    state.minute = 540
    state.bag = { wood: 20, stone: 20, food: 40, 'turnip-seed': 30 }
    state.zones = []
    state.tutorial.status = 'skipped'
    state.buildings.push({ uid: 'store', kind: 'warehouse', level: 1, condition: 100, x: 71, y: 66 })
    const valley = new Valley(state)
    valley.world.tiles.fill('grass')
    valley.world.props.clear()
    editZone(state, zone, { x: 83, y: 64, width: 6, height: 2 })
    for (let y = 64; y < 66; y++) for (let x = 83; x < 89; x++) {
      valley.world.props.set(key(x, y), { x, y, kind: prop, variant: 1 })
    }
    valley.navigation.invalidate()
    valley.reloadResidents()
    const actor = valley.actors.mira
    Object.assign(actor, { x: 82.5, y: 64.5 })
    Object.assign(state.residents.mira, { x: actor.x, y: actor.y, fatigue: 0, lastWork: 0 })
    expect(valley.residents.assign('mira', role, 'store').ok).toBe(true)
    let previous = state.residents.mira.activity, deliveries = 0, walked = 0
    for (let i = 0; i < 510; i++) {
      const { x, y } = actor
      valley.tick(MINUTE_MS)
      const { activity } = state.residents.mira
      if (activity === 'deliver' && previous !== activity) deliveries++
      walked += Math.hypot(actor.x - x, actor.y - y)
      previous = activity
    }
    expect(state.residents.mira.produced?.[item]).toBe(output)
    expect(deliveries).toBe(1)
    expect(walked).toBeLessThanOrEqual(distance)
  })

  it('thins excessive canopy only in new worlds, retaining terrain, deposits, and the legacy starting area', () => {
    const seed = 'valley-with-crowded-trees'
    const old = worldFor(seed, 3, 'forest'), current = worldFor(seed, GENERATOR_VERSION, 'forest')
    expect(old.tiles).toEqual(current.tiles)
    const depositsAndBrush = (world: typeof old) => new Map([...world.props].filter(([, p]) => !treeProp(p.kind)))
    expect(depositsAndBrush(current)).toEqual(depositsAndBrush(old))
    const trees = (world: typeof old) => [...world.props.values()].filter(p => treeProp(p.kind)).length
    expect(trees(current)).toBeLessThan(trees(old))
    expect(trees(current)).toBeGreaterThan(trees(old) * .85)
    expect(worldFor(seed, GENERATOR_VERSION, 'forest')).toEqual(current)
    const historic = createState(undefined, DEFAULT_SEED, undefined, 3)
    expect(decodeSave(encodeSave(historic)).state.worldVersion).toBe(3)
    expect(villagePoint(DEFAULT_SEED, 3, { x: 63, y: 63 })).toEqual(villagePoint(DEFAULT_SEED, GENERATOR_VERSION, { x: 63, y: 63 }))
  })
})

describe('district-wide farm work', () => {
  it('schedules distinct work, tends existing crops, and cultivates and replants expanded areas in normal play', () => {
    const { valley, state, world, prop, advance } = terrain()
    state.zones = []
    state.bag['turnip-seed'] = 120
    state.buildings.push({ uid: 'farm-depot', kind: 'warehouse', x: 68, y: 71, condition: 100, level: 3 })
    const initial = { x: 71, y: 64, width: 4, height: 2 }
    const expansion = { x: 75, y: 64, width: 3, height: 2 }
    const office = editZone(state, 'agriculture', initial)!
    const ripe = { x: 71, y: 64 }
    state.plots['71,64'] = { ...ripe, crop: 'turnip', planted: 1, growth: 2, watered: true }
    prop(72, 65, 'pine')
    prop(73, 65, 'rock')
    world.tiles[64 * MAP_SIZE + 74] = 'water'
    expect(valley.residents.assignBatch(['mira', 'nora', 'oren'], 'farmer', 'cooperative').ok).toBe(true)
    const farm = valley.residents.farms
    expect(farm.target('mira', valley.actors.mira)).toEqual(ripe)
    expect(farm.target('nora', valley.actors.nora)).not.toEqual(ripe)
    expect(farm.target('oren', valley.actors.oren)).not.toEqual(farm.target('nora', valley.actors.nora))
    for (let i = 0; i < 460; i++) advance()
    expect(farm.overview().valid).toBe(6)
    expect(Object.values(state.plots).filter(p => zoned(state, p.x, p.y, 'agriculture') && p.cultivated)).toHaveLength(6)
    expect(state.residents.mira.produced?.turnip).toBeGreaterThan(0)
    expect(state.residents.nora.produced?.turnip).toBeGreaterThan(0)
    expect(state.clearedVegetation?.['72,65']).toBe(true)
    const harvests = Object.values(state.residents).reduce((sum, person) => sum + (person.produced?.turnip ?? 0), 0)
    editZone(state, 'agriculture', expansion, office.id)
    for (let i = 0; i < 900; i++) advance()
    expect(farm.overview().valid).toBe(12)
    const cultivated = Object.values(state.plots).filter(p => zoned(state, p.x, p.y, 'agriculture') && p.cultivated)
    expect(cultivated).toHaveLength(12)
    expect(cultivated.some(p => p.x >= 75 && p.planted > 5)).toBe(true)
    expect(cultivated.find(p => p.x === 71 && p.y === 64)!.planted).toBeGreaterThan(1)
    expect(Object.values(state.residents).reduce((sum, person) => sum + (person.produced?.turnip ?? 0), 0)).toBeGreaterThan(harvests + 6)
    expect(state.plots['73,65']).toBeUndefined()
    expect(state.plots['74,64']).toBeUndefined()
    expect(decodeSave(encodeSave(state)).state.plots).toEqual(state.plots)
  })

  it('exposes absent labor and seasonal seeds after tilling, then honors developer seed rules', () => {
    const { valley, state, advance } = terrain()
    state.zones = []
    const field = editZone(state, 'agriculture', { x: 65, y: 67, width: 2, height: 2 })!
    expect(valley.residents.farms.overview()).toMatchObject({ valid: 4, open: 4, workers: 0 })
    for (const crop of state.content.crops) delete state.bag[crop.seed]
    expect(valley.residents.assign('mira', 'farmer', 'cooperative').ok).toBe(true)
    for (let i = 0; i < 30; i++) advance()
    expect(valley.residents.farms.issue('mira')).toBe('seeds')
    expect(Object.values(state.plots).filter(p => zoned(state, p.x, p.y, 'agriculture'))).toHaveLength(4)
    expect(Object.values(state.plots).some(p => zoned(state, p.x, p.y, 'agriculture') && p.crop)).toBe(false)
    const rules = attachDebugRules(state)
    rules.switches.seeds = true
    rules.switches.instantCrops = true
    editZone(state, 'agriculture', field.bounds[0], field.id)
    for (let i = 0; i < 380; i++) advance()
    expect(state.residents.mira.produced?.turnip).toBeGreaterThan(0)
    expect(valley.residents.farms.overview().issue).toBeUndefined()
    expect(Object.values(state.plots).filter(p => zoned(state, p.x, p.y, 'agriculture') && p.cultivated)).toHaveLength(4)
  })
})
