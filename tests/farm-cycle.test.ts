import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { GENERATOR_VERSION } from '../src/game/generation'
import { MINUTE_MS } from '../src/game/systems/clock'
import { byCount, storage } from '../src/game/systems/economy'
import { editZone } from '../src/game/systems/zones'
import { key, MAP_SIZE } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'

const tick = (valley: Valley, minutes: number) => valley.tick(MINUTE_MS * minutes)
function farm() {
  const state = createState()
  state.minute = 540
  state.weather = 'Clear'
  state.tutorial.status = 'skipped'
  state.zones = []
  state.plots = {}
  state.bag = { food: 30 }
  const valley = new Valley(state)
  valley.world.tiles.fill('grass')
  valley.world.props.clear()
  valley.navigation.invalidate()
  return { valley, state }
}
function startFarmer(valley: Valley, x: number, y: number) {
  Object.assign(valley.actors.mira, { x: x + .5, y: y + .5 })
  Object.assign(valley.state.residents.mira, { x: x + .5, y: y + .5, fatigue: 0 })
  expect(valley.residents.assign('mira', 'farmer', 'cooperative').ok).toBe(true)
}

describe('v0.3.4 starting supplies and crop cycle', () => {
  it('provides starter materials and seeds only when creating the world', () => {
    const state = createState(undefined, 'new-world-034', undefined, GENERATOR_VERSION)
    const startingBag = { wood: 64, stone: 36, food: 28, 'wheat-seed': 30, 'turnip-seed': 24, 'bean-seed': 6 }
    expect(state.gold).toBe(5000)
    expect(state.bag).toEqual(startingBag)
    expect(state.dayStock).toMatchObject(startingBag)
    expect(storage(state) - byCount(state.bag)).toBe(92)
    expect(state.production.produced).toEqual({})
    state.bag = { wood: 2, food: 1 }
    state.gold -= 50
    const saved = encodeSave(state)
    for (const version of [6, 7]) {
      const restored = new Valley(decodeSave({ ...saved, version }).state)
      expect(restored.state.bag).toEqual(state.bag)
      expect(restored.state.gold).toBe(state.gold)
      expect(restored.state.worldVersion).toBe(state.worldVersion)
    }
  })

  it('tills valid plots with zero seeds, reports the blocker, and sows after buying supplies', () => {
    const { valley, state } = farm()
    editZone(state, 'agriculture', { x: 80, y: 80, width: 4, height: 1 })
    valley.world.tiles[80 * MAP_SIZE + 83] = 'water'
    startFarmer(valley, 80, 80)
    tick(valley, 160)
    expect(Object.keys(state.plots).sort()).toEqual(['80,80', '81,80', '82,80'])
    expect(Object.values(state.plots).every(plot => !plot.crop)).toBe(true)
    expect(state.residents.mira.activity).toBe('waiting')
    expect(valley.residents.farms.issue('mira')).toBe('seeds')
    expect(valley.exchange('wheat-seed', 3, 'buy').ok).toBe(true)
    tick(valley, 230)
    expect(Object.values(state.plots).map(plot => plot.crop)).toEqual(['wheat', 'wheat', 'wheat'])
    expect(state.bag['wheat-seed']).toBeUndefined()
    expect(state.residents.mira.workplace).toBe('cooperative')
    expect(valley.residents.farms.issue('mira')).toBe('growing')
  })

  it('harvests with no reserve seeds, then replants one recovered seed without duplicate output', () => {
    const { valley, state } = farm()
    editZone(state, 'agriculture', { x: 82, y: 80, width: 1, height: 1 })
    const id = key(82, 80)
    state.plots[id] = { x: 82, y: 80, crop: 'wheat', cultivated: true, growth: 3, watered: true, planted: 1 }
    startFarmer(valley, 82, 80)
    tick(valley, 39)
    expect(state.residents.mira.cargo).toMatchObject({ wheat: 4, 'wheat-seed': 1 })
    expect(state.residents.mira.produced).toMatchObject({ wheat: 4, 'wheat-seed': 1 })
    expect(state.plots[id].crop).toBeUndefined()
    const restored = new Valley(decodeSave(encodeSave(state)).state)
    restored.world.tiles.fill('grass')
    restored.world.props.clear()
    restored.residents.rebuild()
    tick(restored, 100)
    expect(restored.state.plots[id].crop).toBe('wheat')
    expect(restored.state.residents.mira.produced).toMatchObject({ wheat: 4, 'wheat-seed': 1 })
    expect(restored.state.production.produced['wheat-seed']).toBe(1)
    expect(restored.state.production.consumed['wheat-seed']).toBe(1)
    expect(restored.state.residents.mira.cargo['wheat-seed']).toBeUndefined()
    expect(restored.state.bag['wheat-seed']).toBeUndefined()
  })

  it('returns the matching seed on manual harvest and keeps the crop intact when storage is short', () => {
    const { valley, state } = farm()
    state.player.x = 82.5; state.player.y = 80.5
    const tile = { x: 82, y: 80 }
    const id = key(tile.x, tile.y)
    state.plots[id] = { ...tile, crop: 'wheat', growth: 3, planted: 1, watered: true }
    state.bag.food = storage(state) - 4
    expect(valley.useTool('sickle', tile)).toMatchObject({ ok: false, text: { key: 'farmWork.harvestSpace' } })
    expect(state.plots[id].crop).toBe('wheat')
    state.bag.food--
    expect(valley.useTool('sickle', tile)).toMatchObject({ ok: true, text: { key: 'farmWork.harvested' } })
    expect(state.bag).toMatchObject({ wheat: 4, 'wheat-seed': 1 })
    expect(state.production.produced['wheat-seed']).toBe(1)
    expect(valley.useTool('sickle', tile).ok).toBe(false)
  })
})
