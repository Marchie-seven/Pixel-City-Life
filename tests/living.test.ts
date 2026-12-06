import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { GENERATOR_VERSION, villagePoint, worldFor, worldTypes } from '../src/game/generation'
import { Navigation } from '../src/game/pathfinding'
import { generateWorld, getTile, isBlocked, MAP_SIZE, START } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'

describe('versioned world generation', () => {
  it('replays the same seed and varies the main geography', () => {
    const a = worldFor('greenland', GENERATOR_VERSION, 'valley')
    const again = worldFor('greenland', GENERATOR_VERSION, 'valley')
    const b = worldFor('pine country', GENERATOR_VERSION, 'valley')
    expect(again).toEqual(a)
    expect(a.tiles.filter((tile, index) => (tile === 'water') !== (b.tiles[index] === 'water')).length).toBeGreaterThan(1200)
    expect(villagePoint('greenland', 2, START)).not.toEqual(villagePoint('pine country', 2, START))
  })

  it('produces distinct biomes with safe village infrastructure and resources', () => {
    const samples = worldTypes.map(type => {
      const valley = new Valley(createState('Hollow', 'meadow', undefined, 2, type))
      const { state, world, navigation } = valley
      const point = (x: number, y: number) => villagePoint(state.seed, state.worldVersion, { x, y })
      expect(state.player).toMatchObject(point(START.x, START.y))
      for (const [x, y] of [[53, 63], [55, 58], [60, 66], [67, 62], [50, 62], [71, 62]])
        expect(navigation.route(state.player, point(x, y), 2).length).toBeGreaterThan(1)
      expect(world.tiles).toEqual(worldFor(state.seed, 2, type).tiles)
      return world
    })
    const count = (i: number, tile: string) => samples[i].tiles.filter(value => value === tile).length
    expect(count(1, 'forest')).toBeGreaterThan(count(4, 'forest') * 2)
    expect(count(3, 'water')).toBeGreaterThan(count(0, 'water') * 2)
    expect([...samples[2].props.values()].filter(v => v.kind === 'rock').length).toBeGreaterThan(450)
  })

  it('keeps the public village and a trail reachable across seed samples', () => {
    for (const type of worldTypes) for (let index = 0; index < 6; index++) {
      const seed = 'roundtrip-' + index + '-' + type
      const valley = new Valley(createState(undefined, seed, undefined, 2, type))
      const origin = valley.state.player
      expect(valley.navigation.route(origin, villagePoint(seed, 2, { x: 53, y: 63 }), 1).length).toBeGreaterThan(0)
      expect(valley.navigation.route(origin, villagePoint(seed, 2, { x: 60, y: 66 })).length).toBeGreaterThan(0)
      expect(valley.navigation.route(origin, villagePoint(seed, 2, { x: 71, y: 62 })).length).toBeGreaterThan(0)
    }
  })

  it('pins legacy saves to their original geography and isolates new saves', () => {
    const old = encodeSave(createState('Legacy', 'foxglove-1978'))
    const { worldVersion: _version, worldType: _type, pins: _pins, ...legacy } = old.state
    const migrated = decodeSave({ ...old, version: 2, state: legacy }).state
    const priorWorld = generateWorld(legacy.seed)
    const restoredWorld = new Valley(migrated).world
    expect(restoredWorld.tiles).toEqual(priorWorld.tiles)
    expect(restoredWorld.props).toEqual(priorWorld.props)
    const generated = new Valley(createState('New', legacy.seed, undefined, 2, 'forest'))
    generated.state.pins.push({ x: 42, y: 43 })
    expect(decodeSave(encodeSave(generated.state)).state).toMatchObject({ worldVersion: 2, worldType: 'forest', pins: [{ x: 42, y: 43 }] })
    expect(migrated.pins).toEqual([])
  })

  it('uses the bridge and avoids solid props and dynamic construction', () => {
    const valley = new Valley(createState())
    const { state, world } = valley
    const navigation = new Navigation(world, state)
    const path = navigation.route(state.player, { x: 84, y: 62 })
    expect(path.some(p => getTile(world, Math.floor(p.x), Math.floor(p.y)) === 'bridge')).toBe(true)
    expect(path.every(p => !isBlocked(world, state, Math.floor(p.x), Math.floor(p.y)))).toBe(true)
    const next = path[2]
    state.buildings.push({ uid: 'test', kind: 'cottage', x: Math.floor(next.x), y: Math.floor(next.y), level: 1, condition: 100 })
    navigation.invalidate()
    expect(navigation.route(state.player, { x: 84, y: 62 })).not.toContainEqual(next)
    expect(navigation.route(state.player, { x: MAP_SIZE, y: 25 })).toEqual([])
  })
})

