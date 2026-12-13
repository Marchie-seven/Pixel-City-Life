import { debugRules, developerBuild } from '../game/systems/debugRules'
import { decodeSave, type SavedGame } from './saves'
import type { GameState } from '../types/game'

export function validateSnapshot(input: unknown) {
  const save = decodeSave(input)
  if (!save.test) throw Error('Expected test archive')
  return save
}

// One independent database. No user-provided database names or normal slot keys.
export async function snapshots(state: GameState, action: 'list'|'read'|'create'|'remove', name = '', data?: SavedGame) {
  if (!developerBuild || !debugRules(state)) throw Error('Developer session required')
  name = name.trim()
  if (action !== 'list' && (!name || name.length > 48)) throw Error('Invalid name')
  const archive = action === 'create' ? validateSnapshot(data) : undefined
  const db = await new Promise<IDBDatabase>((resolve,reject) => {
    const open = indexedDB.open('pixel-city-life-lab',1)
    open.onupgradeneeded = () => open.result.createObjectStore('snapshots')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => resolve(open.result)
  })
  try {
    const result = await new Promise<unknown>((resolve,reject) => {
      const tx = db.transaction('snapshots', action === 'list' || action === 'read' ? 'readonly' : 'readwrite')
      const store = tx.objectStore('snapshots')
      const req = action === 'list' ? store.getAllKeys() : action === 'read' ? store.get(name)
        : action === 'remove' ? store.delete(name) : store.add(archive,name)
      tx.oncomplete = () => resolve(req.result)
      tx.onabort = () => reject(tx.error)
    })
    return { names: action === 'list' ? result as string[] : [], archive: action === 'read' ? validateSnapshot(result) : undefined }
  } finally { db.close() }
}
