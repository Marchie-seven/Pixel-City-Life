import { entrance } from '../footprint'
import type { GameState, Objective, Point } from '../../types/game'
import { label, msg, type DisplayText } from '../../types/localization'
import { propAt, TILE_SIZE, type World } from '../world'
import { available, progress, readyToSubmit } from './narrative'
import { findBuilding } from './economy'
import { villagePoint } from '../generation'

export interface QuestMarker extends Point {
  kind: 'npc' | 'building' | 'resource' | 'area'
  id?: string
  name: DisplayText
}
export type QuestBadges = Record<string, 'offer' | 'submit'>
export interface EdgeMarker {
  x: number; y: number; angle: number; distance: number; name: DisplayText
}
type Actors = Record<string, Point>

export function objectiveMethod(objective: Objective) {
  const gather = objective.metric === 'gather' && (objective.target === 'wood' || objective.target === 'stone') ? objective.target : objective.metric
  return msg('method.' + gather)
}

export function questBadges(state: GameState): QuestBadges {
  const badges: QuestBadges = {}
  for (const quest of state.content.quests) {
    if (!quest.giver) continue
    if (readyToSubmit(state, quest)) badges[quest.giver] = 'submit'
    else if (!badges[quest.giver] && available(state, quest)) badges[quest.giver] = 'offer'
  }
  return badges
}

function actorMarker(actors: Actors, id?: string): QuestMarker | undefined {
  const actor = id && actors[id]
  return actor ? { x: actor.x, y: actor.y, kind: 'npc', id, name: label('npcs', id, 'name') } : undefined
}

export function trackedTargets(state: GameState, world: World, actors: Actors): QuestMarker[] {
  const quest = state.content.quests.find(entry => entry.id === state.trackedQuest)
  if (!quest || state.quests[quest.id]?.status !== 'active') return []
  if (readyToSubmit(state, quest)) {
    const giver = actorMarker(actors, quest.giver)
    return giver ? [giver] : []
  }
  const markers = new Map<string, QuestMarker>()
  for (const objective of quest.objectives) {
    if (progress(state, quest, objective) >= objective.count) continue
    const guide = objective.guide
    let marker: QuestMarker | undefined
    if (guide?.kind === 'npc' || objective.metric === 'visit') {
      marker = actorMarker(actors, guide?.kind === 'npc' ? guide.id : objective.target)
    } else if (guide?.kind === 'building' || objective.metric === 'trade' || objective.metric === 'upgrade') {
      const eligible = state.buildings.filter(b => guide?.kind === 'building' ? b.kind === guide.id
        : objective.metric === 'trade' ? findBuilding(state, b.kind)?.art === 'market' : b.kind === (objective.target ?? b.kind) && b.level < 3)
      const first = eligible.sort((a, b) => Math.hypot(a.x - state.player.x, a.y - state.player.y) - Math.hypot(b.x - state.player.x, b.y - state.player.y))[0]
      const def = first && findBuilding(state, first.kind)
      if (def) marker = { ...entrance(first, def), kind: 'building', id: first.uid, name: label('buildings', def.id, 'name') }
    } else if (guide?.kind === 'area' || (!guide && ['roots', 'basket'].includes(quest.id))) {
      const point = guide?.kind === 'area' ? { x: guide.x + .5, y: guide.y + .5 } : villagePoint(state.seed, state.worldVersion, { x: 60.5, y: 66.5 })
      marker = { ...point, kind: 'area', name: msg(guide ? 'marker.area' : 'marker.garden') }
    } else if (guide?.kind === 'resource' || (!guide && quest.id === 'stone-survey')) {
      const { x, y } = guide?.kind === 'resource' ? guide : villagePoint(state.seed, state.worldVersion, { x: 53, y: 63 })
      const prop = propAt(world, state, x, y)
      const resources = { rock: 'stone', oak: 'wood', pine: 'wood', berry: 'berry' } as const
      const item = prop && resources[prop.kind as keyof typeof resources]
      if (item && (!objective.target || objective.metric !== 'gather' || objective.target === item)) marker = { x: x + .5, y: y + .5, kind: 'resource', name: label('items', item, 'name') }
    }
    if (marker) markers.set(marker.kind + ':' + (marker.id ?? marker.x + ',' + marker.y), marker)
  }
  return [...markers.values()].slice(0, 8)
}

export function edgeMarker(markers: QuestMarker[], player: Point, view: Point & { width: number; height: number }): EdgeMarker | undefined {
  if (view.width <= 0 || view.height <= 0) return
  const target = markers[0]
  if (!target) return
  const x = (target.x * TILE_SIZE - view.x) / view.width, y = (target.y * TILE_SIZE - view.y) / view.height
  if (x >= .055 && x <= .945 && y >= .08 && y <= .91) return
  const dx = x - .5, dy = y - .5
  const fraction = Math.min(.42 / Math.abs(dx), .34 / Math.abs(dy))
  return { x: (.5 + dx * fraction) * 100, y: (.5 + dy * fraction) * 100,
    angle: Math.atan2(dy * view.height, dx * view.width) * 180 / Math.PI,
    distance: Math.ceil(Math.hypot(target.x - player.x, target.y - player.y)), name: target.name }
}
