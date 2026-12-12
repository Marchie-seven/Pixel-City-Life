import { describe, expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { DeveloperTools } from '../src/game/systems/developer'
import { attachDebugRules, debugRules, detachDebugRules, effectiveSpeed } from '../src/game/systems/debugRules'
import { prices } from '../src/game/systems/economy'
import { queueResearch } from '../src/game/systems/research'
import { canStand } from '../src/game/world'
import { decodeSave, encodeSave, IndexedSaveRepository } from '../src/services/saves'
import 'fake-indexeddb/auto'

function testWorld() {
  const state = createState()
  const rules = attachDebugRules(state)
  const valley = new Valley(state)
  const tool = new DeveloperTools(valley)
  return { rules, valley, state, tool }
}
const caller = () => createState('Original')

describe('developer resources and permissions', () => {
  it('requires attached test rules and protects a regular game from debug mutations', () => {
    const normal = new Valley(caller())
    const before = structuredClone(normal.state)
    expect(new DeveloperTools(normal).stat('gold', 1000, true).ok).toBe(false)
    expect(new DeveloperTools(normal).toggle('freeBuild', true).ok).toBe(false)
    expect(normal.state).toEqual(before)
  })

  it('uses real spending, stamina and seed checks, with independent unlimited switches', () => {
    const { tool, state, valley } = testWorld()
    tool.stat('gold', 0)
    tool.stat('energy', 0)
    const stone = state.bag.stone
    tool.item('wood', 0)
    tool.item('turnip-seed', 0)
    tool.toggle('gold', true)
    expect(valley.exchange('stone', 1, 'buy').ok).toBe(true)
    expect(state.gold).toBe(0)
    expect(state.bag.stone).toBe(stone + 1)
    expect(valley.useTool('hoe', { x: 62, y: 63 }).ok).toBe(false)
    tool.toggle('energy', true)
    expect(valley.useTool('hoe', { x: 62, y: 63 }).ok).toBe(true)
    expect(state.player.energy).toBe(0)
    expect(valley.useTool('seeds', { x: 62, y: 63 }).ok).toBe(false)
    tool.toggle('seeds', true)
    tool.toggle('instantCrops', true)
    expect(valley.useTool('seeds', { x: 62, y: 63 }).ok).toBe(true)
    expect(valley.useTool('sickle', { x: 62, y: 63 }).ok).toBe(true)
    expect(state.bag['turnip-seed']).toBe(1)
    expect(state.bag.turnip).toBeGreaterThan(0)
    tool.toggle('instantBuild', true)
    expect(valley.build('cottage', 64, 64).ok).toBe(false)
    tool.toggle('freeBuild', true)
    expect(valley.build('park', 64, 64).ok).toBe(true)
    expect(state.bag.stone).toBe(stone + 1)
    expect(state.gold).toBe(0)
    expect(valley.manage('homestead', 'upgrade').ok).toBe(true)
    expect(state.buildings[0].level).toBe(2)
    tool.reset()
    expect(valley.exchange('stone', 1, 'buy').ok).toBe(false)
    tool.stat('gold', prices(state, 'stone').buy)
    expect(valley.exchange('stone', 1, 'buy').ok).toBe(true)
  })

  it('completes real technology, construction and research without Infinity or duplicate rewards', () => {
    const { tool, valley, state } = testWorld()
    tool.stat('science', 0)
    tool.toggle('science', true)
    expect(queueResearch(state, 'agriculture').ok).toBe(true)
    tool.toggle('instantResearch', true)
    expect(state.research.unlocked).toContain('agriculture')
    expect(state.research.points).toBe(0)
    expect(tool.technology('energy').ok).toBe(true)
    expect(state.research.unlocked).toEqual(expect.arrayContaining(['construction', 'industry', 'energy']))
    tool.toggle('freeBuild', true)
    expect(tool.construction('well', { x: 62, y: 68 }).ok).toBe(true)
    expect(state.buildings.some(b => b.kind === 'well')).toBe(false)
    tool.toggle('instantBuild', true)
    expect(state.buildings.some(b => b.kind === 'well')).toBe(true)
    expect(tool.event('storm').ok).toBe(true)
    expect(tool.event('storm').ok).toBe(false)
    expect(tool.quest('roots').ok).toBe(true)
    expect(tool.quest('roots').ok).toBe(false)
    expect(state.quests.roots.status).toBe('complete')
    expect(valley.state.notices.some(n => n.kind === 'research')).toBe(true)
    expect(JSON.stringify(encodeSave(state, true))).not.toContain('Infinity')
  })

  it('adds assignable residents, advances settlement once, and rebases dates and coordinates safely', () => {
    const { tool, state, valley, rules } = testWorld()
    expect(tool.stat('population', 10, true).ok).toBe(true)
    expect(state.population).toBe(20)
    expect(Object.keys(valley.actors)).toHaveLength(20)
    expect(valley.residents.assign('pcl-test-resident-1', 'farmer', 'cooperative').ok).toBe(true)
    expect(tool.advance(3).ok).toBe(true)
    expect(state.ledger.map(row => row.day)).toEqual([1, 2, 3])
    rules.rate = 100
    tool.calendar(state.day, 1439, 'Rain')
    valley.setSpeed(0)
    const snapshot = structuredClone(state)
    valley.tick(100)
    expect(state).toEqual(snapshot)
    valley.setSpeed(1)
    expect(effectiveSpeed(state)).toBe(100)
    valley.tick(20)
    expect(state.day).toBe(5)
    expect(state.ledger.map(row => row.day)).toEqual([1, 2, 3, 4])
    expect(tool.teleport({ x: 75, y: 63 }).ok).toBe(true)
    expect(canStand(valley.world, state, state.player.x, state.player.y)).toBe(true)
    expect(tool.calendar(1, 600, 'Snow').ok).toBe(true)
    const copy = decodeSave(encodeSave(state, true))
    expect(copy.test).toBe(true)
    expect(copy.state.residents['pcl-test-resident-1'].profession).toBe('farmer')
    detachDebugRules(state)
    expect(debugRules(state)).toBeUndefined()
    expect(effectiveSpeed(state)).toBe(1)
  })

  it('rejects tagged developer saves in a regular repository and retains independent data', async () => {
    const normal = new IndexedSaveRepository('regular-check')
    const test = new IndexedSaveRepository('test-check', true)
    const source = caller()
    const modified = structuredClone(source)
    modified.gold = 20
    await normal.write(1, encodeSave(source))
    await test.write(1, encodeSave(modified, true))
    await expect(normal.write(1, encodeSave(modified, true))).rejects.toBeDefined()
    await expect(test.write(1, encodeSave(source))).rejects.toBeDefined()
    expect((await normal.read(1))?.state.gold).toBe(5000)
    expect((await test.read(1))?.state.gold).toBe(20)
  })
})
