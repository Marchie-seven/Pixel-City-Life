import { finish } from './finish'
import { editZone } from '../src/game/systems/zones'
import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { applyBuildingBatch, applyPlan, pathSegment, quotePlan, rectangle } from '../src/game/systems/planning'
import { prices, settle, trade } from '../src/game/systems/economy'
import { prosperity } from '../src/game/systems/prosperity'
import { setPolicy } from '../src/game/systems/governance'
import { regionTerms } from '../src/game/systems/region'
import { attachDebugRules } from '../src/game/systems/debugRules'
import { DeveloperTools } from '../src/game/systems/developer'
import { decodeSave, encodeSave } from '../src/services/saves'
import { MAP_SIZE, key } from '../src/game/world'
import { introFrame, INTRO_LENGTH } from '../src/game/art/intro'

describe('regional planning and production', () => {
  it('plans continuous roads, tills valid cells and leaves a failed road batch untouched', () => {
    const game = new Valley(createState())
    const { state } = game
    const line = pathSegment({ x: 5, y: 5 }, { x: 9, y: 9 })
    expect(line).toHaveLength(9)
    for (let i = 1; i < line.length; i++) expect(Math.abs(line[i].x - line[i - 1].x) + Math.abs(line[i].y - line[i - 1].y)).toBe(1)
    const area = rectangle({ x: 2, y: 3 }, { x: 3, y: 4 })
    game.world.tiles.fill('grass')
    game.world.props.clear()
    game.world.tiles[3 * MAP_SIZE + 2] = 'water'
    const quote = quotePlan(game, 'till', area)
    expect(quote.energy).toBe(9)
    expect(quote.invalid).toEqual([{ x: 2, y: 3 }])
    expect(applyPlan(game, 'till', area).ok).toBe(true)
    expect(applyPlan(game, 'plant', quote.effective).ok).toBe(true)
    expect(state.player.energy).toBe(91)
    expect(state.bag['turnip-seed']).toBe(createState().bag['turnip-seed'] - 3)
    expect(applyPlan(game, 'road', line).ok).toBe(true)
    expect(state.gold).toBe(5000 - 9 * 26)
    state.gold = 0
    const extra = { x: 10, y: 9 }
    expect(applyPlan(game, 'road', [extra]).ok).toBe(false)
    expect(state.buildings.some(b => b.x === extra.x && b.y === extra.y)).toBe(false)
  })

  it('validates bulk building and resident operations against total cost and job slots', () => {
    const game = new Valley(createState())
    const { state } = game
    const houses = ['riverside', 'homestead']
    expect(applyBuildingBatch(game, houses, 'upgrade').ok).toBe(true)
    for (const house of state.buildings.filter(b => houses.includes(b.uid))) finish(game, house)
    expect(state.buildings.filter(b => houses.includes(b.uid)).every(b => b.level === 2)).toBe(true)
    for (const b of state.buildings) b.condition = 65
    expect(applyBuildingBatch(game, houses, 'repair').ok).toBe(true)
    expect(state.buildings.filter(b => houses.includes(b.uid)).every(b => b.condition === 100)).toBe(true)
    expect(applyBuildingBatch(game, houses, 'remove').ok).toBe(true)
    expect(state.buildings.some(b => b.uid === 'homestead')).toBe(true)
    expect(state.buildings.some(b => b.uid === 'riverside')).toBe(false)
    const workers = Object.keys(state.residents)
    expect(game.residents.assignBatch(workers, 'farmer', 'cooperative').ok).toBe(false)
    expect(workers.every(id => !state.residents[id].workplace)).toBe(true)
    expect(game.residents.assignBatch(workers.slice(0, 2), 'farmer', 'cooperative').ok).toBe(true)
    expect(game.residents.train(workers.slice(0, 2)).ok).toBe(true)
    expect(workers.slice(0, 2).every(id => state.residents[id].training === 1)).toBe(true)
  })

  it('ships reserves over real roads and runs the wheat–flour–bread chain without duplicating stock', () => {
    const game = new Valley(createState())
    const { state, world } = game
    world.tiles.fill('grass'); world.props.clear()
    state.buildings.push(
      { uid: 'mill', kind: 'grain-mill', x: 58, y: 54, condition: 100, level: 1 },
      { uid: 'bakes', kind: 'bakery', x: 61, y: 54, condition: 100, level: 1 },
    )
    editZone(state, 'industry', { x: 58, y: 54, width: 5, height: 2 })
    expect(game.residents.assignBatch(['mira'], 'artisan', 'mill').ok).toBe(true)
    expect(game.residents.assignBatch(['nora'], 'artisan', 'bakes').ok).toBe(true)
    state.residents.mira.activity = 'work'; state.residents.nora.activity = 'work'
    state.bag.wheat = 6
    game.transport.step(true)
    expect(state.logistics.shipments).toHaveLength(0)
    expect(state.bag.wheat).toBe(6)
    for (let x = 58; x <= 66; x++) world.tiles[57 * MAP_SIZE + x] = 'road'
    state.buildings.push({ uid: 'paved', kind: 'stone-road', x: 63, y: 57, condition: 100, level: 1 })
    game.transport.step(true)
    expect(state.logistics.shipments[0].phase).toBe('supply')
    expect(state.bag.wheat).toBe(3)
    const before = decodeSave(encodeSave(state)).state
    expect(before.logistics).toEqual(state.logistics)
    for (let i = 0; i < 8; i++) { state.minute += 75; game.transport.step(true) }
    expect(state.bag.bread).toBeGreaterThanOrEqual(3)
    expect(state.production.consumed.wheat).toBe(6)
    expect(state.production.produced.flour).toBe(4)
    expect(state.production.produced.bread).toBeGreaterThanOrEqual(3)
    expect(game.transport.connections().find(entry => entry.building.uid === 'mill')?.route?.path.every(p => world.tiles[p.y * MAP_SIZE + p.x] === 'road')).toBe(true)
    settle(state)
    expect(state.ledger.at(-1)?.production?.consumed.wheat).toBe(6)
    expect(state.production.consumed.wheat).toBeUndefined()
  })

  it('prices real supply, prevents local round trips and applies/revokes paid policy effects', () => {
    const game = new Valley(createState())
    const { state } = game
    const first = prices(state, 'food')
    const cash = state.gold
    expect(trade(state, 'food', 4, 'buy').ok).toBe(true)
    expect(trade(state, 'food', 4, 'sell').ok).toBe(true)
    expect(state.gold).toBeLessThan(cash)
    expect(state.production.imports.food).toBe(4)
    expect(state.production.exports.food).toBe(4)
    state.bag.food = 200
    expect(prices(state, 'food').buy).toBeLessThanOrEqual(first.buy)
    const without = prosperity(state, game.transport).score
    state.rank = 1; state.governance.points = 5
    expect(setPolicy(state, 'irrigation', without).ok).toBe(true)
    expect(state.governance.points).toBe(3)
    const growth = state.plots[key(60, 66)].growth
    game.nextDay()
    expect(state.plots[key(60, 66)].growth).toBe(growth + 1)
    expect(state.ledger.at(-1)?.expenses).toBeGreaterThan(8)
    expect(setPolicy(state, 'irrigation', without).ok).toBe(true)
    expect(state.governance.active).toHaveLength(0)
    expect(regionTerms(state, 'maltford').locked).toBe(true)
    state.rank = 2; state.stage = 1; state.research.unlocked.push('commerce')
    expect(regionTerms(state, 'maltford').locked).toBe(false)
    const debug = attachDebugRules(state)
    debug.switches.governance = true
    expect(new DeveloperTools(game).stat('governance', 100, true).ok).toBe(true)
  })

  it('preserves G1 and previous progress on migration while rejecting malformed shipment records', () => {
    const state = createState()
    const { logistics: _logistics, governance: _governance, production: _production, ...old } = state
    const upgraded = decodeSave({ version: 3, savedAt: 2, state: old })
    expect(upgraded.version).toBe(11)
    expect(upgraded.state.worldVersion).toBe(1)
    expect(upgraded.state.logistics.shipments).toEqual([])
    expect(upgraded.state.rank).toBe(state.rank)
    const archive = encodeSave(state)
    archive.state.logistics.shipments.push({ id: 1, source: 'missing', depot: 'missing', phase: 'delivery', goods: { bread: 3 }, path: [{x: -1, y: 2}], started: 1, duration: 20 })
    expect(() => decodeSave(archive)).toThrow()
    expect([0, 9000, 20000, 30000, INTRO_LENGTH].map(t => introFrame(t).index)).toEqual([0, 1, 2, 3, 3])
  })
})
