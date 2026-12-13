import { editZone } from '../src/game/systems/zones'
import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { MINUTE_MS } from '../src/game/systems/clock'
import { maxTrade, prices, stockOnHand, storage } from '../src/game/systems/economy'
import { canStand } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'

describe('resident work and inventory', () => {
  it('keeps work and movement on the shared clock and completes a seasonal farm cycle', () => {
    const state = createState('Living', 'greenland', undefined, 2, 'valley')
    const valley = new Valley(state)
    expect(state.residents.mira.profession).toBe('farmer')
    const activity = new Set<string>()
    const work = new Set<string>()
    const bedCount = Object.keys(state.plots).length
    valley.setSpeed(0)
    const frozen = structuredClone(state.residents)
    expect(valley.tick(40000)).toBe(false)
    expect(state.residents).toEqual(frozen)
    valley.setSpeed(4)
    let failure: { minute: number; id: string } | undefined
    for (let minute = 0; minute < 1440 * 7; minute++) {
      valley.tick(MINUTE_MS / 4)
      activity.add(state.residents.mira.activity)
      const performed = valley.actors.mira.tool
      if (performed) work.add(performed)
      const blocked = Object.entries(valley.actors).find(([, actor]) => !canStand(valley.world, state, actor.x, actor.y))
      if (blocked) { failure = { minute, id: blocked[0] }; break }
    }
    expect(failure).toBeUndefined()
    expect([...work]).toEqual(expect.arrayContaining(['hoe', 'seeds', 'water', 'sickle']))
    expect([...activity]).toEqual(expect.arrayContaining(['work', 'meal', 'sleep', 'deliver']))
    expect(Object.keys(state.plots).length).toBeGreaterThan(bedCount)
    expect(state.bag.turnip).toBeGreaterThan(0)
    const saved = decodeSave(encodeSave(state)).state
    expect(saved.residents.mira).toEqual(state.residents.mira)
  })

  it('requires an operating workplace, caps assignments, and mines only existing rocks', () => {
    const state = createState()
    const valley = new Valley(state)
    expect(valley.residents.assign('oren', 'miner', 'cooperative').ok).toBe(false)
    state.buildings.push({ uid: 'stone-depot', kind: 'warehouse', level: 1, condition: 100, x: 48, y: 59 })
    state.zones = []
    editZone(state, 'mining', { x: 25, y: 36, width: 47, height: 47 })
    valley.refresh()
    for (const id of Object.keys(valley.actors).slice(0, 3)) expect(valley.residents.assign(id, 'miner', 'stone-depot').ok).toBe(true)
    const fourth = Object.keys(valley.actors)[3]
    expect(valley.residents.assign(fourth, 'miner', 'stone-depot').ok).toBe(false)
    expect(valley.residents.assign(Object.keys(valley.actors)[0], null, null).ok).toBe(true)
    expect(valley.residents.assign(fourth,'miner','stone-depot').ok).toBe(true)
    valley.setSpeed(4)
    for (let hour = 0; hour < 34; hour++) valley.tick(MINUTE_MS * 15)
    expect(state.bag.stone).toBeGreaterThan(createState().bag.stone)
    expect(Object.keys(state.depleted).length).toBeGreaterThan(0)
    expect(valley.residents.assign(Object.keys(valley.actors)[0], null, null).ok).toBe(true)
    // The launch grant expires after real operations. A vacancy alone cannot fund replacement.
    expect(valley.residents.assign(fourth,null,null).ok).toBe(true)
    expect(state.units!['site:stone-depot'].days).toBeGreaterThan(0)
    expect(valley.residents.assign(fourth, 'miner', 'stone-depot')).toMatchObject({ok:false,text:{key:'living.budget'}})
  })

  it('validates stock, wallet, bag space and quantity before applying a batch', () => {
    const state = createState()
    const valley = new Valley(state)
    const gold = state.gold, available = stockOnHand(state, 'wood'), price = prices(state, 'wood').buy
    const maximum = maxTrade(state, 'wood', 'buy')
    expect(maximum).toBeGreaterThan(10)
    const before = structuredClone(state)
    for (const amount of [0, -1, 1.5, NaN, 101, maximum + 1]) expect(valley.exchange('wood', amount, 'buy').ok).toBe(false)
    expect(state).toEqual(before)
    expect(valley.exchange('wood', maximum, 'buy').ok).toBe(true)
    expect(state.gold).toBe(gold - maximum * price)
    expect(state.bag.wood).toBe(before.bag.wood + maximum)
    expect(stockOnHand(state, 'wood')).toBe(available - maximum)
    expect(valley.exchange('wood', 15, 'sell').ok).toBe(true)
    expect(stockOnHand(state, 'wood')).toBe(available - maximum + 15)
    state.bag.food = storage(state)
    expect(maxTrade(state, 'wood', 'buy')).toBe(0)
    expect(valley.exchange('wood', 1, 'buy').ok).toBe(false)
    expect(state.gold).toBeGreaterThanOrEqual(0)
  })
})

