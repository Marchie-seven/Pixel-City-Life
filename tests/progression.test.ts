import { finish } from './finish'
import { editZone } from '../src/game/systems/zones'
import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { MINUTE_MS } from '../src/game/systems/clock'
import { appoint, leadership, titles } from '../src/game/systems/leadership'
import { cooperate, delivery, deliveryQuote, regionalTrade, regionTerms } from '../src/game/systems/region'
import { queueResearch, technologies } from '../src/game/systems/research'
import { decodeSave, encodeSave } from '../src/services/saves'

describe('living world progression', () => {
  it('researches on the clock across save/load and unlocks functional construction', () => {
    const state = createState()
    let valley = new Valley(state)
    const x = 62, y = 68
    expect(valley.placement('well', x, y).ok).toBe(false)
    expect(queueResearch(state, 'energy').ok).toBe(false)
    expect(queueResearch(state, 'agriculture').ok).toBe(true)
    expect(queueResearch(state, 'construction').ok).toBe(true)
    valley.setSpeed(2)
    valley.tick(MINUTE_MS * 37)
    expect(state.research.elapsed).toBe(74)
    valley.setSpeed(0)
    valley.tick(MINUTE_MS * 200)
    expect(state.research.elapsed).toBe(74)
    valley = new Valley(decodeSave(encodeSave(state)).state)
    valley.setSpeed(4)
    valley.tick(MINUTE_MS * 26.5)
    expect(valley.state.research.unlocked).toEqual(['agriculture'])
    expect(valley.state.research.queue).toEqual(['construction'])
    expect(valley.state.notices.some(n => n.kind === 'research')).toBe(true)
    expect(valley.build('well', x, y).ok).toBe(true)
    finish(valley)
    const bed = valley.state.plots['60,66']
    bed.watered = false
    const previous = bed.growth
    valley.nextDay()
    expect(bed.growth).toBe(previous + 1)
  })

  it('runs an assigned industry recipe and delivers the goods before sale', () => {
    const state = createState()
    const valley = new Valley(state)
    state.stage = 1
    state.research.unlocked = ['construction', 'industry']
    const candidates = Array.from({ length: 22 ** 2 }, (_, i) => ({ x: 52 + i % 22, y: 52 + Math.floor(i / 22) })).sort((a, b) => Math.hypot(a.x - 66, a.y - 59) - Math.hypot(b.x - 66, b.y - 59))
    const site = candidates.find(p => valley.placement('sawmill', p.x, p.y).ok)
    expect(site).toBeDefined()
    expect(valley.build('sawmill', site!.x, site!.y).ok).toBe(true)
    finish(valley)
    state.zones = []
    editZone(state, 'industry', { ...site!, width: 3, height: 3 })
    const mill = state.buildings.at(-1)!
    expect(valley.residents.assign('theo', 'artisan', mill.uid).ok).toBe(true)
    const wood = state.bag.wood
    valley.setSpeed(4)
    for (let hour = 0; hour < 16; hour++) valley.tick(MINUTE_MS * 15)
    expect(state.bag.wood).toBeLessThan(wood)
    expect(state.bag.lumber).toBeGreaterThan(0)
    const balance = state.gold
    expect(regionalTrade(state, 'southbank', 'export', 1).ok).toBe(true)
    expect(state.gold).toBeGreaterThan(balance)
  })

  it('enforces trade quotas and appoints only after all real milestones', () => {
    const state = createState()
    const valley = new Valley(state)
    expect(appoint(state).ok).toBe(false)
    expect(cooperate(state, 'alder', 'aid').ok).toBe(false)
    const original = structuredClone(state)
    expect(regionalTrade(state, 'alder', 'import', 21).ok).toBe(false)
    expect(state).toEqual(original)
    expect(regionalTrade(state, 'alder', 'import', 20).ok).toBe(true)
    expect(regionalTrade(state, 'alder', 'export', 5).ok).toBe(true)
    expect(regionTerms(state, 'alder').importLimit).toBe(0)
    expect(state.region.alder?.shipments).toBe(25)
    expect(cooperate(state, 'alder', 'aid').ok).toBe(false)
    valley.nextDay()
    expect(regionTerms(state, 'alder').importLimit).toBe(20)
    // Set completed milestones to exercise the whole ladder with the real appointment function.
    state.stage = 4; state.population = 1000; state.gold = 8000; state.satisfaction = 90
    state.research.unlocked = technologies.map(tech => tech.id)
    for (const quest of state.content.quests.filter(quest => quest.type === 'main')) state.quests[quest.id] = { status: 'complete', start: {}, day: 1 }
    state.region.alder!.shipments = 150
    state.governance.roadLinks = 10
    state.production.produced = { food: 90 }
    state.bag.food = 250
    for (let rank = 1; rank < titles.length; rank++) expect(appoint(state).ok).toBe(true)
    expect(leadership(state).active.id).toBe('president')
    expect(appoint(state).ok).toBe(false)
    expect(cooperate(state, 'alder', 'aid').ok).toBe(true)
    expect(cooperate(state, 'alder', 'aid').ok).toBe(false)
    const quote = deliveryQuote(state, 'alder')!
    const before = state.bag[quote.item]
    expect(delivery(state, 'alder', true).ok).toBe(false)
    expect(delivery(state, 'alder', false).ok).toBe(true)
    expect(delivery(state, 'alder', true).ok).toBe(true)
    expect(state.bag[quote.item]).toBe(before - quote.quantity)
    expect(delivery(state, 'alder', true).ok).toBe(false)
    expect(decodeSave(encodeSave(state)).state.region).toEqual(state.region)
  })
})
