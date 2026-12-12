import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { autonomousDay } from '../src/game/systems/automation'
import { MINUTE_MS } from '../src/game/systems/clock'
import { forecastTown, money } from '../src/game/systems/economy'
import { GENERATOR_VERSION } from '../src/game/generation'
import { setPolicy } from '../src/game/systems/governance'
import { housingSummary } from '../src/game/systems/housing'
import { appoint } from '../src/game/systems/leadership'
import { accept, claim, count } from '../src/game/systems/narrative'
import { addResidents } from '../src/game/systems/population'
import { queueResearch, researchMinute, technology, type Technology } from '../src/game/systems/research'
import { regionalTrade } from '../src/game/systems/region'
import { breakthrough } from '../src/game/systems/stageProgress'
import { editZone } from '../src/game/systems/zones'
import { getTile, key, MAP_SIZE, roadMask, roadType } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'

describe('Alpha.2 management and progression', () => {
  it('uses normal research, rank, policy and quest paths and never widens a capped roster early', () => {
    const valley = new Valley(createState()), { state } = valley
    const research = (id: Technology) => {
      expect(queueResearch(state, id).ok).toBe(true)
      for (let minute = 0; minute < technology(id)!.minutes; minute++) researchMinute(state)
    }
    const complete = (id: string) => {
      if (state.quests[id]?.status !== 'active') expect(accept(state, id).ok).toBe(true)
      expect(claim(state, id).ok).toBe(true)
    }
    const grow = (population: number) => {
      expect(addResidents(state, population - state.population)).toBeGreaterThan(0)
      expect(forecastTown(state).blocks).toContain('populationCap')
      expect(breakthrough(state).next?.met.population).toBe(true)
    }
    const checkReward = (stage: number) => {
      const points = state.governance.points
      expect(valley.refresh()).toBe(stage)
      expect(state.governance.points).toBe(points + 3)
    }
    state.governance.appointed = true
    state.rank = 1
    state.governance.points = 30
    state.gold = 25_000
    state.research.points = 35
    state.satisfaction = 85
    state.bag.food = 1600
    state.bag.stone = 75
    grow(50)
    expect(valley.refresh()).toBeUndefined()
    count(state, 'till', 4); count(state, 'plant', 4)
    complete('roots')
    count(state, 'harvest', 3)
    complete('basket')
    research('agriculture')
    expect(valley.refresh()).toBeUndefined()
    expect(setPolicy(state, 'irrigation', 24).ok).toBe(true)
    checkReward(1)

    grow(200)
    count(state, 'build', 1, 'cottage')
    complete('welcome')
    count(state, 'visit', 1, 'jun'); count(state, 'explore', 8)
    complete('crossing')
    research('construction')
    expect(setPolicy(state, 'trade', 35).ok).toBe(true)
    checkReward(2)
    expect(regionalTrade(state, 'alder', 'export', 20).ok).toBe(true)
    expect(regionalTrade(state, 'basalt', 'export', 20).ok).toBe(true)
    state.governance.roadLinks = 2
    expect(appoint(state).ok).toBe(true)

    grow(500)
    research('education')
    expect(setPolicy(state, 'paving', 40).ok).toBe(true)
    expect(valley.refresh()).toBeUndefined()
    expect(state.content.buildings.find(b => b.id === 'school')?.stage).toBeLessThanOrEqual(state.stage)
    count(state, 'build', 1, 'school')
    complete('charter')
    checkReward(3)

    grow(1000)
    expect(state.content.buildings.find(b => b.id === 'clinic')?.stage).toBeLessThanOrEqual(state.stage)
    research('services')
    expect(appoint(state).ok).toBe(true)
    expect(setPolicy(state, 'welfare', 44).ok).toBe(false)
    expect(setPolicy(state, 'schools', 44).ok).toBe(true)
    expect(setPolicy(state, 'welfare', 44).ok).toBe(true)
    count(state, 'build', 1, 'clinic'); count(state, 'upgrade', 8)
    complete('district-charter')
    checkReward(4)
    expect(breakthrough(state)).toEqual({ cap: 2000 })
    expect(Object.keys(valley.actors)).toHaveLength(1000)
  })

  it('stops extra arrivals at the cap even with spare beds and jobs, then resumes after breakthrough', () => {
    const state = createState()
    for (let index = 0; index < 12; index++) {
      const x = 12 + index * 4
      state.buildings.push({ uid: 'home-' + index, kind: 'cottage', x, y: 18, condition: 100, level: 3 },
        { uid: 'market-' + index, kind: 'market', x, y: 23, condition: 100, level: 3 })
    }
    state.bag.food = 600
    state.satisfaction = 90
    addResidents(state, 39)
    const valley = new Valley(state)
    expect(forecastTown(state)).toMatchObject({ arrivals: 1, blocks: [] })
    valley.nextDay()
    expect(Object.keys(valley.actors)).toHaveLength(50)
    expect(forecastTown(state)).toMatchObject({ arrivals: 0, blocks: ['populationCap'] })
    state.research.unlocked.push('agriculture')
    state.governance.active.push('irrigation')
    state.quests.basket = { status: 'complete', start: {}, day: state.day }
    expect(valley.refresh()).toBe(1)
    const expected = forecastTown(state).arrivals
    expect(expected).toBeGreaterThan(0)
    valley.nextDay()
    expect(Object.keys(valley.actors)).toHaveLength(50 + expected)
  })

  it('commissions actual housing, protects manual assignment and trains with a real cost', () => {
    const valley = new Valley(createState(undefined, undefined, undefined, GENERATOR_VERSION)), { state } = valley
    const trained = state.residents.mira
    expect(valley.residents.assign('mira', 'farmer', 'cooperative').ok).toBe(true)
    trained.workExperience = 260
    state.bag.food = 90
    state.bag.wood = 85
    state.bag.stone = 60
    state.bag['tool-kit'] = 1
    money(state, 5000)
    trained.account!.savings = 2000
    const startGold = state.gold
    const road = state.buildings.find(b => b.uid === 'homestead')!
    state.zones.push({ id: state.zoneSerial++, kind: 'housing', name: '', bounds: [{ x: road.x - 2, y: road.y, width: 2, height: 2 }] })
    const beds = housingSummary(state).total
    autonomousDay(valley)
    expect(state.buildings.some(b => b.construction)).toBe(false)
    state.autoManage = true
    autonomousDay(valley)
    const project = state.buildings.find(b => b.construction)!
    expect(project?.kind).toBe('cottage')
    expect(project.owner).toBe('mira')
    expect(state.gold).toBe(startGold)
    expect(trained.account!.savings).toBeLessThan(2000)
    expect(state.bag['tool-kit'] ?? 0).toBe(0)
    expect(trained).toMatchObject({ profession: 'farmer', workplace: 'cooperative', manualJob: true, training: 1 })
    expect(Object.values(state.residents).filter(p => p.workplace === project.uid && p.profession === 'builder')).toHaveLength(2)
    expect(housingSummary(state).total).toBe(beds)
    for (let i = 0; i < 350 && project.construction; i++) valley.tick(4 * MINUTE_MS)
    expect(project.construction).toBeUndefined()
    expect(housingSummary(state).total).toBe(beds + 4)
    expect(housingSummary(state).unhoused).toBe(0)
  })

  it('exercises shop, workshop, hauling and classroom roles across a continuous working shift', () => {
    const state = createState()
    const valley = new Valley(state)
    valley.world.tiles.fill('grass')
    valley.world.props.clear()
    state.minute = 560
    state.zones = []
    state.bag = { food: 90, stone: 16, lumber: 8, brick: 16 }
    state.buildings.push(
      { uid: 'craft', kind: 'workshop', x: 58, y: 69, condition: 100, level: 1, recipe: 'tools' },
      { uid: 'classroom', kind: 'school', x: 62, y: 69, condition: 100, level: 1 },
    )
    editZone(state, 'industry', { x: 57, y: 67, width: 9, height: 6 })
    editZone(state, 'commerce', { x: 64, y: 56, width: 5, height: 7 })
    valley.refresh()
    const assignments = [
      ['mira', 'merchant', 'supply', 66.5, 61.5],
      ['oren', 'artisan', 'craft', 59.5, 71.5],
      ['jun', 'teacher', 'classroom', 63.5, 71.5],
      ['iris', 'researcher', 'classroom', 64.5, 71.5],
      ['sol', 'hauler', 'supply', 62.5, 64.5],
    ] as const
    for (const [id, role, uid, x, y] of assignments) {
      Object.assign(state.residents[id], { x, y, fatigue: 0 })
      Object.assign(valley.actors[id], { x, y })
      expect(valley.residents.assign(id, role, uid).ok).toBe(true)
    }
    Object.assign(state.residents.finn, { x: 62.5, y: 64.5, cargo: { stone: 5 }, manualJob: true })
    Object.assign(valley.actors.finn, { x: 62.5, y: 64.5 })
    const { gold } = state, science = state.research.points
    valley.setSpeed(4)
    for (let i = 0; i < 390; i++) valley.tick(MINUTE_MS / 4)
    expect(state.gold).toBeGreaterThan(gold)
    expect(state.residents.oren.produced?.['tool-kit']).toBeGreaterThanOrEqual(2)
    expect(state.residents.jun.workExperience).toBeGreaterThan(150)
    expect(state.research.points).toBeGreaterThan(science)
    expect(state.residents.sol.workExperience).toBeGreaterThan(0)
    expect(state.bag.stone).toBe(21)
  })

  it('has dedicated gathering sites collect in their own district and ship material on combined roads', () => {
    const state = createState()
    state.minute = 545
    state.zones = []
    state.buildings = [
      { uid: 'yard', kind: 'timber-yard', x: 56, y: 60, condition: 100, level: 1, name: 'West Timber' },
      { uid: 'quarry', kind: 'ore-quarry', x: 59, y: 64, condition: 100, level: 1 },
      { uid: 'depot', kind: 'market', x: 62, y: 60, condition: 100, level: 1 },
      { uid: 'east', kind: 'road', x: 61, y: 62, condition: 100, level: 1 },
      { uid: 'turn', kind: 'road', x: 60, y: 63, condition: 100, level: 1 },
    ]
    const valley = new Valley(state), { world } = valley
    world.tiles.fill('grass')
    world.props.clear()
    for (let x = 56; x <= 60; x++) world.tiles[62 * MAP_SIZE + x] = 'road'
    world.tiles[62 * MAP_SIZE + 62] = 'road'
    world.props.set(key(54, 61), { x: 54, y: 61, kind: 'oak', variant: 0 })
    world.props.set(key(55, 61), { x: 55, y: 61, kind: 'pine', variant: 0 })
    world.props.set(key(64, 65), { x: 64, y: 65, kind: 'rock', variant: 0, mineral: 'coal' })
    expect(editZone(state, 'forestry', { x: 54, y: 61, width: 1, height: 1 })).toBeTruthy()
    expect(editZone(state, 'mining', { x: 64, y: 65, width: 1, height: 1 })).toBeTruthy()
    state.buildings[0].workZone = state.zones[0].id
    state.buildings[1].workZone = state.zones[1].id
    valley.navigation.invalidate()
    valley.reloadResidents()
    expect(valley.residents.assign('mira', 'miner', 'yard').ok).toBe(false)
    expect(valley.residents.assign('mira', 'logger', 'yard').ok).toBe(true)
    expect(valley.residents.assign('oren', 'miner', 'quarry').ok).toBe(true)
    expect(getTile(world, 61, 62)).toBe('grass')
    expect(roadType(world, state, 61, 62)).toBe('dirt')
    expect(roadMask(world, state, 61, 62)).toBe(10)
    expect(roadMask(world, state, 60, 62)).toBe(14)
    const wood = state.bag.wood
    for (let i = 0; i < 440; i++) valley.tick(MINUTE_MS)
    expect(state.residents.mira.produced?.wood).toBe(4)
    expect(state.residents.oren.produced?.coal).toBe(3)
    expect(state.depleted[key(55, 61)]).toBeUndefined()
    expect(state.bag.wood).toBe(wood + 4)
    expect(state.bag.coal).toBe(3)
    const old = encodeSave(state)
    delete old.state.residents.mira.manualJob
    expect(decodeSave({ ...old, version: 8 }).state.residents.mira.manualJob).toBe(true)
    expect(decodeSave(encodeSave(state)).state.buildings[0]).toMatchObject({ name: 'West Timber', workZone: state.zones[0].id })
  })
})
