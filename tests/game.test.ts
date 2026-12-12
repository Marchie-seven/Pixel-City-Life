import { finish } from './finish'
import { describe, expect, it } from 'vitest'
import { defaultContent } from '../src/data/content'
import { createState, Valley } from '../src/game/engine'
import { forecast, seasonOf, yearOf } from '../src/game/systems/calendar'
import { cityStats, costCheck, prices, promotion, settle, stages, storage } from '../src/game/systems/economy'
import { accept, claim, dawnNarrative, progress, selectEvent } from '../src/game/systems/narrative'
import { buildingAt, canStand, generateWorld, getTile, isBlocked, key, MAP_SIZE, nearbyPath, START } from '../src/game/world'
import type { GameState, Point } from '../src/types/game'

function plotLocation(valley: Valley) {
  for (let y = 63; y <= 66; y++) for (let x = 60; x < 66; x++) {
    if (Math.hypot(x + .5 - START.x, y + .5 - START.y) < 2.75
      && !isBlocked(valley.world, valley.state, x, y)
      && !valley.state.plots[key(x, y)]
      && ['grass', 'soil'].includes(getTile(valley.world, x, y))) return { x, y }
  }
  throw new Error('No clear starter bed')
}
function location(valley: Valley, kind: string): Point {
  for (let y = 49; y < 82; y++) for (let x = 46; x < 90; x++) if (valley.placement(kind, x, y).ok) return { x, y }
  throw new Error('No clear blueprint footprint')
}
function place(valley: Valley, kind: string) {
  const { x, y } = location(valley, kind)
  expect(valley.build(kind, x, y).ok).toBe(true)
  finish(valley)
  return valley.state.buildings.at(-1)!
}

describe('Seeded world and navigation', () => {
  it('generates an explorable 128 × 128 world reproducibly', () => {
    const a = generateWorld('alder'), b = generateWorld('alder'), c = generateWorld('foxglove')
    expect(a.tiles).toHaveLength(128 * 128)
    expect(a.tiles).toEqual(b.tiles)
    expect([...a.props.entries()]).toEqual([...b.props.entries()])
    expect([...a.props.keys()]).not.toEqual([...c.props.keys()])
    expect(new Set(a.tiles)).toEqual(new Set(['water', 'sand', 'grass', 'forest', 'bridge', 'soil', 'road']))
    expect(a.props.size).toBeGreaterThan(1000)
  })
  it('permits movement and stops at borders, water and structure footprints', () => {
    const state = createState(), game = new Valley(state)
    expect(canStand(game.world, state, START.x, START.y)).toBe(true)
    for (let i = 0; i < 18; i++) game.move(1, 0, 16)
    expect(state.player.x).toBeGreaterThan(START.x + 1)
    expect(state.player.direction).toBe('right')
    expect(isBlocked(game.world, state, -1, 64)).toBe(true)
    expect(isBlocked(game.world, state, MAP_SIZE, 64)).toBe(true)
    expect(isBlocked(game.world, state, 59, 59)).toBe(true)
    expect(getTile(game.world, 74, 62)).toBe('bridge')
    const terrain = game.world.tiles.indexOf('water')
    expect(isBlocked(game.world, state, terrain % MAP_SIZE, Math.floor(terrain / MAP_SIZE))).toBe(true)
    Object.assign(state.player, { x: 59.5, y: 61.8 })
    for (let frame = 0; frame < 30; frame++) game.move(0, -1, 16)
    expect(state.player.y).toBeGreaterThan(61.18)
  })
  it('routes NPCs through walkable tiles and tracks a new explored sector', () => {
    const game = new Valley(createState())
    const path = nearbyPath(game.world, game.state, { x: 63.5, y: 64.5 }, { x: 81.5, y: 62.5 })
    expect(path.length).toBeGreaterThan(15)
    expect(path.every(point => canStand(game.world, game.state, point.x, point.y))).toBe(true)
    Object.assign(game.state.player, { x: 63.5, y: 62.5 })
    for (let i = 0; i < 25; i++) game.move(1, 0, 16)
    expect(game.state.discovered.length).toBeGreaterThan(1)
    expect(game.state.counters.explore).toBe(game.state.discovered.length)
  })
})

describe('Blueprints and town finance', () => {
  it('charges construction and upgrades once, adds collision and returns partial salvage', () => {
    const state = createState(), game = new Valley(state)
    const x = 65, y = 58
    const gold = state.gold, wood = state.bag.wood
    expect(game.build('hall', x, y).ok).toBe(false)
    const building = place(game, 'cottage')
    expect(buildingAt(state, building.x + 1, building.y + 1)?.uid).toBe(building.uid)
    expect(isBlocked(game.world, state, building.x, building.y)).toBe(true)
    expect(game.build('cottage', building.x, building.y).ok).toBe(false)
    expect(state.gold).toBe(gold - 480)
    expect(state.bag.wood).toBe(wood - 12)
    expect(game.manage(building.uid, 'upgrade').ok).toBe(true)
    finish(game, building)
    expect(building.level).toBe(2)
    expect(game.manage(building.uid, 'remove').ok).toBe(true)
    expect(buildingAt(state, building.x, building.y)).toBeUndefined()
    expect(state.gold).toBeGreaterThan(gold - 480 - 360)
    expect(game.manage('homestead', 'remove').ok).toBe(false)
    expect(game.build('cottage', -1, -1).ok).toBe(false)
    expect(game.build('road', 74, 62).ok).toBe(false)
    expect(costCheck(state, state.gold + 1, {}).ok).toBe(false)
  })
  it('settles sales, food, jobs and maintenance and records actual cash movement', () => {
    const state = createState(), game = new Valley(state)
    const purchase = game.exchange('turnip-seed', 3, 'buy')
    expect(purchase.ok).toBe(true)
    const cost = prices(state, 'turnip-seed').buy * 3
    const population = state.population
    const beforeFood = state.bag.food
    const before = cityStats(state)
    game.nextDay()
    const row = state.ledger[0]
    expect(row.expenses).toBe(cost + before.upkeep)
    expect(row.income).toBeGreaterThan(before.upkeep)
    expect(row.gold).toBe(5000 + row.income - row.expenses)
    expect(row.changes.food).toBe(state.bag.food - beforeFood)
    expect(state.population).toBe(population)
    expect(cityStats(state).employed).toBeGreaterThan(0)
    expect(game.exchange('turnip-seed', 999, 'sell').ok).toBe(false)
  })
  it('promotes a growing settlement and makes storage and civic services meaningful', () => {
    const state = createState(), game = new Valley(state)
    place(game, 'park')
    state.population = stages[1].population
    state.research.unlocked.push('agriculture')
    state.governance.active.push('irrigation')
    state.quests.basket = { day: 1, start: {}, status: 'complete' }
    expect(promotion(state)).toBe(1)
    state.bag.wood = 60; state.bag.stone = 60
    const capacity = storage(state)
    place(game, 'warehouse')
    expect(storage(state)).toBe(capacity + 220)
    state.stage = 3
    const clinic = place(game, 'clinic')
    state.player.energy = 25
    expect(game.visitFacility(clinic.uid, 'care').ok).toBe(true)
    expect(state.player.energy).toBe(85)
    expect(game.visitFacility(clinic.uid, 'care').ok).toBe(false)
    const next = stages[4]
    state.population = next.population
    state.research.unlocked.push('services')
    state.governance.active.push('schools', 'welfare')
    state.quests['district-charter'] = { day: 1, start: {}, status: 'complete' }
    expect(promotion(state)).toBe(4)
  })
  it('stops workshop production in a shortage and keeps depleted treasuries nonnegative', () => {
    const state = createState()
    state.buildings = [{ uid: 'test-shop', kind: 'workshop', x: 11, y: 11, level: 1, condition: 100 }]
    state.bag = {}; state.gold = 0; state.population = 3
    settle(state)
    expect(state.bag.brick).toBeUndefined()
    expect(state.gold).toBeGreaterThanOrEqual(0)
    expect(state.ledger.at(-1)?.expenses).toBeLessThanOrEqual(state.ledger.at(-1)!.income)
  })
})

describe('Growing and resting', () => {
  it('tills, plants, waters over two days, harvests and sells a real crop', () => {
    const state = createState(), game = new Valley(state)
    const { x, y } = plotLocation(game)
    expect(game.useTool('seeds', { x, y }).ok).toBe(false)
    expect(game.useTool('hoe', { x, y }).ok).toBe(true)
    expect(game.useTool('seeds', { x, y }).ok).toBe(true)
    expect(game.useTool('sickle', { x, y }).ok).toBe(false)
    expect(game.useTool('water', { x, y }).ok).toBe(true)
    game.nextDay()
    game.useTool('water', { x, y })
    game.nextDay()
    expect(game.useTool('sickle', { x, y }).ok).toBe(true)
    expect(state.bag.turnip).toBe(3)
    expect(game.exchange('turnip', 3, 'sell').ok).toBe(true)
    expect(state.bag.turnip).toBeUndefined()
  })
  it('supports all seasons and separates paused, normal and accelerated time', () => {
    const state = createState(), game = new Valley(state)
    game.setSpeed(0); game.tick(940); expect(state.minute).toBe(480)
    game.setSpeed(1); game.tick(235); expect(state.minute).toBe(481)
    game.setSpeed(2); game.tick(235); expect(state.minute).toBe(483)
    game.setSpeed(4); game.tick(235); expect(state.minute).toBe(487)
    state.day = 28
    state.minute = 1439
    game.tick(60)
    expect(seasonOf(state.day)).toBe('Summer')
    expect(state.minute).toBe(0)
    expect(seasonOf(57)).toBe('Autumn')
    expect(seasonOf(85)).toBe('Winter')
    expect(yearOf(113)).toBe(2)
    expect(defaultContent.crops).toHaveLength(7)
    expect(new Set(Array.from({ length: 200 }, (_, i) => forecast(state.seed, i + 1)))).toEqual(new Set(['Clear', 'Cloudy', 'Rain', 'Snow']))
  })
})

describe('Narrative and daily valley events', () => {
  it('tracks NPC introductions, branches and capped daily dialogue rewards', () => {
    const state = createState(), game = new Valley(state)
    Object.assign(state.player, { x: 67.5, y: 64.3 })
    expect(game.near()?.id).toBe('nora')
    game.meet('nora'); game.meet('nora')
    expect(state.counters['visit:nora']).toBe(1)
    expect(game.converse('nora', 0).ok).toBe(true)
    expect(state.gold).toBe(5035)
    expect(state.friendships.nora).toBe(2)
    expect(state.flags).toContain('nora-promise')
    game.converse('nora', 0)
    expect(state.gold).toBe(5035)
    expect(defaultContent.npcs).toHaveLength(10)
  })
  it('accepts quests, tracks objectives, completes them and pays only once', () => {
    const state = createState(), game = new Valley(state)
    const roots = state.content.quests.find(q => q.id === 'roots')!
    expect(state.quests.roots.status).toBe('active')
    expect(claim(state, 'roots').ok).toBe(false)
    expect(accept(state, 'seed-library').ok).toBe(true)
    for (let i = 0; i < 3; i++) {
      const point = plotLocation(game)
      expect(game.useTool('hoe', point).ok).toBe(true)
      expect(game.useTool('seeds', point).ok).toBe(true)
    }
    expect(progress(state, roots, roots.objectives[0])).toBe(3)
    expect(claim(state, 'roots').ok).toBe(true)
    expect(claim(state, 'roots').ok).toBe(false)
    expect(state.gold).toBe(5180)
    expect(state.quests.basket.status).toBe('active')
    expect(state.quests['daily-water'].status).toBe('active')
    game.nextDay()
    expect(state.quests['daily-water']).toBeUndefined()
    expect(state.quests['daily-wood'].status).toBe('active')
  })
  it('opens every authored event when eligible and applies each choice once', () => {
    expect(defaultContent.events).toHaveLength(12)
    for (const event of defaultContent.events) {
      const state = createState('Valley', 'event-' + event.id)
      state.day = Math.max(6, event.requires?.day ?? 1)
      state.population = Math.max(8, event.requires?.population ?? 1)
      state.stage = event.requires?.stage ?? 0
      state.content.events = [{ ...event, chance: 1 }]
      dawnNarrative(state)
      const occurrence = state.activeEvents[0]
      expect(occurrence.id).toBe(event.id)
      expect(occurrence.expires).toBe(state.day + event.duration)
      expect(selectEvent(state, event.id, 0).ok).toBe(true)
      expect(selectEvent(state, event.id, 0).ok).toBe(false)
      expect(state.counters.events).toBe(1)
      state.day += event.duration
      dawnNarrative(state)
      expect(state.activeEvents).toHaveLength(0)
    }
  })
  it('keeps seeded event selections reproducible across days', () => {
    const result = (state: GameState) => {
      const game = new Valley(state)
      for (let day = 0; day < 15; day++) game.nextDay()
      return state.eventLog.map(entry => [entry.day, entry.id])
    }
    const a = result(createState()), b = result(createState())
    expect(a.length).toBeGreaterThan(2)
    expect(a).toEqual(b)
  })
})

