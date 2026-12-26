import {jurisdiction} from './districtLabor'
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
  for(const n of Object.values(state.residents)){
    const a=n.posting
    if(a&&a.status!=='returning'&&spaces.get(a.bed))spaces.set(a.bed,spaces.get(a.bed)!-1)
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
  const local=new Map<string,typeof vacant>()
  if(state.realm){
    const sites=new Map(state.buildings.map(b=>[b.uid,b]))
    for(const pair of vacant){
      const key=jurisdiction(state,sites.get(pair[0])!)
      if(!local.has(key))local.set(key,[])
      local.get(key)!.push(pair)
    }
  }
  let index = 0
  for (const id of waiting) {
    const origin=state.residents[id]?.origin
    const near=origin&&local.get(origin)?.find(pair=>pair[1]>0)
    while(vacant[index]?.[1]===0)index++
    const next = near||vacant[index]
    if (!next) break
    homes[id] = next[0]
    next[1]--
  }
  if (Object.keys(state.homes).length !== Object.keys(homes).length || Object.entries(homes).some(([id, uid]) => state.homes[id] !== uid)) state.homes = homes
}
