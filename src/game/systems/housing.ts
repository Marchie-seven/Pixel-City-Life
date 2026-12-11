import type { Building, GameState } from '../../types/game'

export function homeCapacity(state: GameState, building: Building) {
  if (building.construction && !building.construction.upgradeTo) return 0
  return (state.content.buildings.find(def => def.id === building.kind)?.housing ?? 0) * building.level
}

export function housingSummary(state: GameState) {
  const total = state.buildings.reduce((sum, building) => sum + homeCapacity(state, building), 0)
  const housed = Object.keys(state.homes).length
  return { total, housed, free: Math.max(0, total - housed), unhoused: Math.max(0, state.population - housed) }
}

/** Keep valid assignments, then fill vacant beds in building order. The resident is never removed. */
export function rehouse(state: GameState) {
  const spaces = new Map(state.buildings.flatMap(building => {
    const capacity = homeCapacity(state, building)
    return capacity > 0 ? [[building.uid, capacity] as const] : []
  }))
  const homes: Record<string, string> = {}
  const waiting: string[] = []
  const residents = new Set(state.content.npcs.map(npc => npc.id))
  for (const building of state.buildings) {
    if (!building.owner || !residents.has(building.owner) || homes[building.owner] || !spaces.get(building.uid)) continue
    homes[building.owner] = building.uid
    spaces.set(building.uid, spaces.get(building.uid)! - 1)
  }
  for (const npc of state.content.npcs) {
    if (homes[npc.id]) continue
    const home = state.homes[npc.id]
    const space = spaces.get(home) ?? 0
    if (space <= 0) { waiting.push(npc.id); continue }
    homes[npc.id] = home
    spaces.set(home, space - 1)
  }
  const vacant = [...spaces].filter(([, amount]) => amount > 0)
  let index = 0
  for (const id of waiting) {
    const next = vacant[index]
    if (!next) break
    homes[id] = next[0]
    if (--next[1] === 0) index++
  }
  if (Object.keys(state.homes).length !== Object.keys(homes).length || Object.entries(homes).some(([id, uid]) => state.homes[id] !== uid)) state.homes = homes
}
