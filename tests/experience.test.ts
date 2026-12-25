import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { MINUTE_MS } from '../src/game/systems/clock'
import { councilReport } from '../src/game/systems/advisor'
import { forecastTown, settle } from '../src/game/systems/economy'
import { accept, claim } from '../src/game/systems/narrative'
import { edgeMarker, questBadges, trackedTargets } from '../src/game/systems/questGuide'
import { advanceTutorial, startTutorial, tutorialSteps } from '../src/game/systems/tutorial'
import { decodeSave, encodeSave, SAVE_VERSION } from '../src/services/saves'
import { validateContent } from '../src/services/content'
import type { Speed } from '../src/types/game'

describe('Simulation clock', () => {
  it.each([1, 2, 4] as const)('advances the calendar and NPCs at %sx without a second clock', speed => {
    const state = createState()
    state.minute = 659
    const valley = new Valley(state)
    valley.setSpeed(speed)
    valley.tick(MINUTE_MS)
    expect(state.minute).toBe(659 + speed)
    expect(Object.values(valley.actors).every(actor => actor.schedule === 2)).toBe(true)
    expect(state.resumeSpeed).toBe(speed)
  })

  it('freezes NPCs, growth, population, economy and events and settles midnight once after resuming', () => {
    const state = createState()
    state.bag.food = 14
    state.buildings[0].level = 2
    state.buildings.find(building => building.uid === 'cooperative')!.level = 2
    state.minute = 1439
    state.clockCarry = MINUTE_MS - 12
    const valley = new Valley(state)
    valley.setSpeed(4)
    valley.setSpeed(0)
    const before = structuredClone(state)
    const people = structuredClone(valley.actors)
    expect(valley.tick(50000)).toBe(false)
    expect(valley.nextDay().ok).toBe(false)
    expect(state).toEqual(before)
    expect(valley.actors).toEqual(people)
    valley.setSpeed(state.resumeSpeed)
    valley.tick(2)
    expect(state.day).toBe(1)
    valley.tick(1)
    expect(state.day).toBe(2)
    expect(state.ledger.map(row => row.day)).toEqual([1])
    expect(state.population).toBeGreaterThan(before.population)
    expect(Object.keys(valley.actors)).toHaveLength(state.population)
    expect(state.notices.some(note => note.kind === 'migration')).toBe(true)
    valley.setSpeed(0)
    const paused = structuredClone(state)
    valley.tick(999999)
    expect(state).toEqual(paused)
  })

  it('runs at four times speed through a full in-game year with bounded history', () => {
    const state = createState()
    state.minute = 0
    const valley = new Valley(state)
    valley.setSpeed(4)
    for (let day = 0; day < 112; day++) valley.tick(MINUTE_MS * 1440 / 4)
    expect(state.day).toBe(113)
    expect(state.minute).toBe(0)
    expect(state.ledger).toHaveLength(40)
    expect(new Set(state.ledger.map(row => row.day)).size).toBe(40)
    expect(state.notices.length).toBeLessThanOrEqual(72)
    expect(state.gold).toBeGreaterThanOrEqual(0)
    expect(decodeSave(encodeSave(state)).state).toEqual(state)
  })
})

describe('Quest routes, completion and tutorials', () => {
  it('follows a resource, a building, a moving neighbour and an offscreen direction', () => {
    const state = createState(), valley = new Valley(state)
    const marks = () => trackedTargets(state, valley.world, valley.actors)
    expect(marks()[0].kind).toBe('area')
    expect(questBadges(state).nora).toBe('offer')
    expect(accept(state, 'stone-survey').ok).toBe(true)
    state.trackedQuest = 'stone-survey'
    expect(marks()[0]).toMatchObject({ kind: 'resource', x: 53.5, y: 63.5 })
    expect(edgeMarker(marks(), state.player, { x: 995, y: 1000, width: 85, height: 80 })).toMatchObject({ x: expect.any(Number), distance: expect.any(Number) })
    expect(accept(state, 'coppice').ok).toBe(true)
    state.trackedQuest = 'coppice'
    expect(marks()).toEqual([])
    expect(accept(state, 'market-day').ok).toBe(true)
    state.trackedQuest = 'market-day'
    expect(marks()[0].kind).toBe('building')
    state.counters.trade = 6
    expect(marks()[0]).toMatchObject({ kind: 'npc', id: 'nora', x: valley.actors.nora.x })
    valley.actors.nora.x += 1
    expect(marks()[0].x).toBe(valley.actors.nora.x)
    expect(questBadges(state).nora).toBe('submit')
    const gold = state.gold
    expect(claim(state, 'market-day').ok).toBe(false)
    expect(claim(state, 'market-day', 'nora').ok).toBe(true)
    expect(state.gold).toBeGreaterThan(gold)
    expect(claim(state, 'market-day', 'nora').ok).toBe(false)
    expect(questBadges(state).nora).toBeUndefined()
    expect(state.trackedQuest).toBe('roots')
  })

  it('validates data-driven map markers against content and map bounds', () => {
    const { content } = createState()
    const objective = content.quests[0].objectives[0]
    objective.guide = { kind: 'building', id: 'not-a-building' }
    expect(validateContent(content).issues).not.toHaveLength(0)
    objective.guide = { kind: 'area', x: 128, y: 0 }
    expect(validateContent(content).issues).toEqual([])
    objective.guide = { kind: 'area', x: 384, y: 0 }
    expect(validateContent(content).issues).not.toHaveLength(0)
    objective.guide = { kind: 'area', x: 60, y: 66 }
    expect(validateContent(content).issues).toEqual([])
  })

  it('advances each tutorial step only after the corresponding action and supports a fresh baseline', () => {
    const state = createState()
    for (const [index, { metric, count }] of tutorialSteps.entries()) {
      expect(state.tutorial.step).toBe(index)
      advanceTutorial(state)
      expect(state.tutorial.step).toBe(index)
      state.counters[metric] = count
      advanceTutorial(state)
      expect(state.tutorial.step).toBe(index + 1)
    }
    expect(state.tutorial.status).toBe('complete')
    state.tutorial = startTutorial(state)
    advanceTutorial(state)
    expect(state.tutorial.step).toBe(0)
    state.tutorial = startTutorial(state, 'skipped')
    state.counters.movedCells += 10
    advanceTutorial(state)
    expect(state.tutorial).toMatchObject({ step: 0, status: 'skipped' })
  })
})

describe('Council and compatibility', () => {
  it('matches the council forecast to the actual settlement and reports actionable blockers', () => {
    const state = createState(), valley = new Valley(state)
    state.bag.food = 14
    state.buildings[0].level = 2
    state.buildings.find(building => building.uid === 'cooperative')!.level = 2
    const initial = state.population
    const estimate = councilReport(state)
    expect(estimate.arrivals).toBeGreaterThan(0)
    expect(estimate.requirements).toEqual([{ key: 'population', current: initial, goal: 50 }])
    expect(estimate.development.next?.met).toEqual({ population: false, science: false, policy: false, quest: false })
    expect(estimate.unlocks.map(def => def.id)).toEqual(['warehouse', 'workshop'])
    valley.nextDay()
    expect(state.population).toBe(initial + estimate.arrivals)
    expect(state.satisfaction).toBe(estimate.satisfaction)
    state.buildings[0].level = 1; state.bag.food = 0; state.satisfaction = 40
    const blocked = councilReport(state)
    expect(blocked.arrivals).toBe(0)
    expect(blocked.blocks).toEqual(['housing', 'food', 'satisfaction'])
    expect(blocked.advice.map(entry => entry.text.key)).toEqual(expect.arrayContaining(['advisor.housing', 'advisor.food', 'advisor.satisfaction']))
    expect(forecastTown(state).satisfaction).toBe(settle(state).satisfaction)
  })

  it('migrates the previous version safely and round-trips the new pause and tracking fields', () => {
    const state = createState()
    const { clockCarry, resumeSpeed, trackedQuest, tutorial, notices, ...legacy } = state
    const migrated = decodeSave({ version: 1, savedAt: Date.now(), state: { ...legacy, speed: 0, gold: 1492 } })
    expect(migrated.version).toBe(SAVE_VERSION)
    expect(migrated.state).toMatchObject({ gold: 1492, speed: 0, resumeSpeed: 1, clockCarry: 0, trackedQuest: 'roots', tutorial: { status: 'skipped' } })
    const valley = new Valley(migrated.state)
    for (const speed of [1, 2, 4, 0] as Speed[]) valley.setSpeed(speed)
    expect(decodeSave(encodeSave(migrated.state)).state.resumeSpeed).toBe(4)
    expect(decodeSave(encodeSave(migrated.state)).state).toEqual(migrated.state)
  })
})
