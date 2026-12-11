import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { entrance } from '../src/game/footprint'
import { MINUTE_MS } from '../src/game/systems/clock'
import { advanceConstruction, constructionMissing } from '../src/game/systems/construction'
import { attachDebugRules } from '../src/game/systems/debugRules'
import { cityStats } from '../src/game/systems/economy'
import { editZone } from '../src/game/systems/zones'
import { key } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'
import type { Building, GameState, Speed } from '../src/types/game'
import type { Profession } from '../src/game/systems/residents'

const now = (state: GameState) => state.day * 1440 + state.minute
function fixture(state = createState()) {
  const valley = new Valley(state)
  valley.world.tiles.fill('grass')
  valley.world.props.clear()
  valley.navigation.invalidate()
  state.tutorial.status = 'skipped'
  return valley
}
function station(valley: Valley, id: string, profession: Profession, building: Building) {
  const site = entrance(building, valley.state.content.buildings.find(def => def.id === building.kind)!)
  const actor = valley.actors[id]
  Object.assign(actor, { x: Math.floor(site.x) + .5, y: building.y + (valley.state.content.buildings.find(def => def.id === building.kind)?.height ?? 2) + .5 })
  Object.assign(valley.state.residents[id], { x: actor.x, y: actor.y, fatigue: 0 })
  expect(valley.residents.assign(id, profession, building.uid).ok).toBe(true)
}
function buildFixture(kind = 'cottage', crew = 1) {
  const valley = fixture(), { state } = valley
  state.stage = 4
  state.research.unlocked.push('construction')
  state.gold = 100000
  state.bag = { wood: 100, stone: 100, food: 50, lumber: 20 }
  state.minute = 480
  const before = cityStats(state)
  expect(valley.build(kind, 79, 79, 0, true).ok).toBe(true)
  const site = state.buildings.at(-1)!
  expect(site.construction).toBeDefined()
  expect(cityStats(state).jobs).toBe(before.jobs)
  expect(cityStats(state).housing).toBe(before.housing)
  for (const id of ['mira', 'oren'].slice(0, crew)) station(valley, id, 'builder', site)
  return { valley, state, site }
}
function complete(kind: string, crew: number, speed: Speed) {
  const { valley, state, site } = buildFixture(kind, crew)
  const start = now(state)
  valley.setSpeed(speed)
  while (site.construction && now(state) - start < 15 * 1440) valley.tick(MINUTE_MS / speed)
  expect(site.construction).toBeUndefined()
  expect(site.condition).toBe(100)
  expect(state.counters['build:' + kind]).toBe(1)
  expect(state.notices.filter(entry => entry.kind === 'construction' && entry.subject === kind)).toHaveLength(1)
  const minutes = now(state) - start
  console.log(kind, crew, speed, minutes)
  return minutes
}

describe('Commissioned construction', () => {
  it('charges shared materials once, stops at a missing-material milestone, and resumes after reload and reassign', () => {
    const { valley, state, site } = buildFixture('cottage', 2)
    const def = state.content.buildings.find(def => def.id === site.kind)!
    const stageOne = Math.ceil(def.materials.wood / 4)
    const paid = state.gold
    state.bag.wood = stageOne
    valley.tick(MINUTE_MS * 106)
    const progress = site.construction!.required / 4
    expect(site.construction?.progress).toBe(progress)
    expect(state.bag.wood).toBeUndefined()
    expect(constructionMissing(state, site.construction!)).toHaveProperty('wood')
    expect(valley.manage(site.uid, 'upgrade').ok).toBe(false)
    expect(state.counters['build:' + site.kind]).toBeUndefined()
    expect(valley.residents.assignBatch(['mira', 'oren'], null, null).ok).toBe(true)
    expect(site.construction?.progress).toBe(progress)
    expect(state.gold).toBe(paid)
    valley.setSpeed(0)
    const snapshot = encodeSave(state)
    valley.tick(MINUTE_MS * 100)
    expect(encodeSave(state).state).toEqual(snapshot.state)
    const restored = fixture(decodeSave(snapshot).state)
    const after = restored.state.buildings.find(b => b.uid === site.uid)!
    expect(after.construction?.progress).toBe(progress)
    station(restored, 'theo', 'builder', after)
    restored.state.bag.wood = 100
    const consumedStone = state.production.industries[site.uid].consumed.stone ?? 0
    const remainingStone = restored.state.bag.stone
    restored.setSpeed(4)
    for (let minute = 0; minute < 3000 && after.construction; minute++) restored.tick(MINUTE_MS / 4)
    expect(after.construction).toBeUndefined()
    expect(restored.state.bag.wood).toBe(100 - def.materials.wood + stageOne)
    expect((restored.state.bag.stone ?? 0) + (def.materials.stone ?? 0) - consumedStone).toBe(remainingStone)
    expect(restored.state.buildings.filter(b => b.uid === site.uid)).toHaveLength(1)
  })
  it('uses the same cumulative work at 1×, 2× and 4× and rewards crew collaboration', () => {
    const solo = complete('cottage', 1, 1)
    expect(complete('cottage', 1, 2)).toBe(solo)
    expect(complete('cottage', 1, 4)).toBe(solo)
    expect(complete('cottage', 2, 4)).toBeLessThan(solo * .65)
    expect(solo).toBeLessThan(2 * 1440 + 1)
  })
  it('keeps larger sites within game-day budgets, and preserves instant placement in the developer copy', () => {
    expect(complete('stone-house', 1, 4)).toBeLessThan(4 * 1440)
    expect(complete('apartment', 1, 4)).toBeLessThan(7 * 1440)
    expect(complete('hall', 1, 4)).toBeLessThan(15 * 1440)
    const valley = fixture(), debug = attachDebugRules(valley.state)
    debug.switches.freeBuild = true
    debug.switches.instantBuild = true
    expect(valley.build('cottage', 80, 80, 0, true).ok).toBe(true)
    expect(valley.state.buildings.at(-1)?.construction).toBeUndefined()
    expect(valley.state.gold).toBe(5000)
  })
  it('keeps high-speed simulation and a paused save on the same clock', () => {
    const regular = buildFixture(), accelerated = buildFixture()
    const rules = attachDebugRules(accelerated.state)
    rules.rate = 100
    for (let i = 0; i < 210; i++) {
      regular.valley.tick(MINUTE_MS)
      accelerated.valley.tick(MINUTE_MS / 100)
    }
    expect(accelerated.state.minute).toBe(regular.state.minute)
    expect(accelerated.site.construction?.progress).toBe(regular.site.construction?.progress)
    expect(accelerated.state.bag).toEqual(regular.state.bag)
    accelerated.valley.setSpeed(0)
    const points = accelerated.site.construction?.progress
    accelerated.valley.tick(10000)
    expect(accelerated.site.construction?.progress).toBe(points)
  })
  it('does not credit invalid or late contributions and preserves v6 inventory and building states', () => {
    const { valley, state, site } = buildFixture()
    const old = encodeSave(createState())
    const legacy = encodeSave(decodeSave({ ...old, version: 6 }).state)
    expect(legacy.state.buildings).toEqual(old.state.buildings)
    expect(legacy.state.bag).toEqual(old.state.bag)
    expect(advanceConstruction(state, site, NaN)).toBe('idle')
    expect(advanceConstruction(state, site, site.construction!.required)).toBe('complete')
    expect(advanceConstruction(state, site, 1000)).toBe('idle')
    expect(state.counters['build:cottage']).toBe(1)
    expect(valley.manage(site.uid, 'repair').ok).toBe(false)
  })
})

describe('Continuous work across industries', () => {
  it('continues a partially completed maintenance task after reload and clears it on reassignment', () => {
    const valley = fixture(), { state } = valley
    state.minute = 540
    const site = state.buildings[0]
    site.condition = 60
    station(valley, 'mira', 'builder', site)
    valley.tick(25 * MINUTE_MS)
    const partial = state.residents.mira.labor!.points
    expect(partial).toBeGreaterThan(0)
    expect(site.condition).toBe(60)
    const restored = fixture(decodeSave(encodeSave(state)).state)
    expect(restored.state.residents.mira.labor?.points).toBe(partial)
    restored.tick(90 * MINUTE_MS)
    expect(restored.state.buildings[0].condition).toBeGreaterThan(60)
    expect(restored.state.bag.wood).toBeLessThan(state.bag.wood)
    expect(restored.residents.assign('mira', 'farmer', 'cooperative').ok).toBe(true)
    expect(restored.state.residents.mira.labor?.points ?? 0).toBe(0)
  })
  it('runs gathering, delivery, processing, sales, education and research on the same shift', () => {
    const valley = fixture(), { state, world } = valley
    state.buildings.push(
      { uid: 'wood-yard', kind: 'warehouse', x: 76, y: 76, level: 1, condition: 100 },
      { uid: 'shop-yard', kind: 'workshop', x: 80, y: 76, level: 1, condition: 100 },
      { uid: 'school-yard', kind: 'school', x: 80, y: 80, level: 1, condition: 100 },
    )
    for (let i = 0; i < 6; i++) {
      world.props.set(key(76 + i, 70), { x: 76 + i, y: 70, kind: 'pine', variant: 1 })
      world.props.set(key(76 + i, 73), { x: 76 + i, y: 73, kind: 'rock', variant: 1, mineral: 'ore' })
    }
    editZone(state, 'forestry', { x: 74, y: 69, width: 9, height: 2 })
    editZone(state, 'mining', { x: 74, y: 72, width: 9, height: 3 })
    editZone(state, 'industry', { x: 78, y: 75, width: 8, height: 10 })
    valley.navigation.invalidate()
    valley.reloadResidents()
    const pairs = [['mira', 'logger', 'wood-yard'], ['oren', 'miner', 'wood-yard'], ['theo', 'hauler', 'wood-yard'],
      ['nora', 'merchant', 'supply'], ['ada', 'teacher', 'school-yard']] as const
    for (const [who, role, work] of pairs) station(valley, who, role, state.buildings.find(b => b.uid === work)!)
    const available = Object.keys(valley.actors).filter(id => !pairs.some(([who]) => who === id))
    const [artisan, research] = available
    station(valley, artisan, 'artisan', state.buildings.find(b => b.uid === 'shop-yard')!)
    station(valley, research, 'researcher', state.buildings.find(b => b.uid === 'school-yard')!)
    const seen = new Map<string, Set<string>>()
    valley.setSpeed(4)
    for (let minute = 0; minute < 950; minute++) {
      valley.tick(MINUTE_MS / 4)
      for (const [id, resident] of Object.entries(state.residents)) {
        if (!seen.has(id)) seen.set(id, new Set())
        seen.get(id)!.add(resident.activity)
      }
    }
    expect(state.residents.mira.produced?.wood).toBeGreaterThanOrEqual(8)
    expect(state.residents.oren.produced?.ore).toBeGreaterThanOrEqual(6)
    expect(state.residents[artisan].produced?.brick).toBeGreaterThanOrEqual(6)
    expect(state.bag.ore).toBeGreaterThan(0)
    expect(state.production.consumed.stone).toBeGreaterThanOrEqual(4)
    expect(seen.get('theo')).toContain('deliver')
    expect(seen.get('ada')).toContain('work')
    expect(state.research.points).toBeGreaterThan(7)
    expect(state.residents.ada.lastWork).toBeGreaterThan(1440 + 480)
    expect(state.dayIncome).toBeGreaterThan(4)
    for (const [who] of pairs.filter(([, role]) => role !== 'hauler')) expect(seen.get(who)).toContain('meal')
    expect(valley.residents.assign('mira', null, null).ok).toBe(true)
    expect(state.residents.mira.labor).toBeUndefined()
  })
})
