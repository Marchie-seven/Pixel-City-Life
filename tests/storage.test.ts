import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { defaultContent } from '../src/data/content'
import { createState } from '../src/game/engine'
import { validateContent } from '../src/services/content'
import { decodeSave, encodeSave, IndexedSaveRepository, SAVE_VERSION } from '../src/services/saves'
import { errorText, msg } from '../src/types/localization'

describe('IndexedDB persistence and content packs', () => {
  it('round-trips separate slots, JSON, equipped tool and complete simulation state', async () => {
    const repository = new IndexedSaveRepository('slots-test')
    const first = createState('Alwet', 'north-7')
    first.day = 7
    first.player.x = 42.15
    first.equippedTool = 'axe'
    first.bag.stone = 54
    await repository.write(1, encodeSave(first))
    await repository.write(2, encodeSave(createState('Mallow', 'south-4')))
    const freshConnection = new IndexedSaveRepository('slots-test')
    const loaded = await freshConnection.read(1)
    expect(loaded?.state).toEqual(first)
    expect(loaded?.version).toBe(SAVE_VERSION)
    const imported = decodeSave(JSON.parse(JSON.stringify(loaded)))
    expect(imported.state).toEqual(first)
    expect((await repository.list()).map(record => [record.slot, record.name])).toEqual([[1, 'Alwet'], [2, 'Mallow'], [3, undefined]])
    await repository.remove(1)
    expect(await repository.read(1)).toBeUndefined()
    expect((await repository.read(2))?.state.name).toBe('Mallow')
  })
  it('reports damaged slots without removing or blocking other slots', async () => {
    const repository = new IndexedSaveRepository('damage-test')
    const archive = encodeSave(createState())
    await repository.write(1, { ...archive, version: SAVE_VERSION + 1 })
    await repository.write(2, archive)
    const slots = await repository.list()
    expect(slots[0].error).toEqual(msg('save.invalid', { reason: msg('save.error.newer') }))
    expect(slots[1].name).toBe(archive.state.name)
    await expect(repository.read(1).catch(error => errorText(error, 'unexpected'))).resolves.toEqual(slots[0].error)
    function reason(input: unknown) {
      try { decodeSave(input) } catch (error) { return errorText(error, 'unexpected').params?.reason }
    }
    expect(reason({ ...archive, state: { ...archive.state, plots: { bad: false } } })).toEqual(msg('save.error.garden'))
    expect(reason({ ...archive, state: { ...archive.state, day: 0 } })).toEqual(msg('save.error.calendar'))
    expect(reason({ ...archive, state: { ...archive.state, buildings: [...archive.state.buildings, { ...archive.state.buildings[0], uid: 'overlap' }] } })).toEqual(msg('save.error.overlap'))
  })
  it('validates the authored pack, edits and cross references', () => {
    const draft = structuredClone(defaultContent)
    expect(validateContent(draft).issues).toEqual([])
    draft.items.push({ id: 'ceramics', name: 'Ceramics', description: 'Fired at the workshop.', buy: 33, sell: 14, art: 'brick' })
    draft.buildings.find(b => b.id === 'workshop')!.output.ceramics = 2
    expect(validateContent(JSON.parse(JSON.stringify(draft))).data?.items.at(-1)?.id).toBe('ceramics')
    draft.items.pop()
    expect(validateContent(draft).issues).toContainEqual(msg('editor.field', { category: msg('editor.buildings'), id: 'workshop', field: 'output' }))
    const broken = structuredClone(defaultContent)
    broken.quests[0].after = 'basket'
    expect(validateContent(broken).issues[0]).toEqual(msg('editor.circular', { id: 'roots' }))
  })
})

