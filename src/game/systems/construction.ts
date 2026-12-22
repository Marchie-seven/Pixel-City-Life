import type { Building, BuildingDef, GameState, Resources } from '../../types/game'
import { msg } from '../../types/localization'
import { stock } from './debugRules'
import { materialValue } from './residentEconomy'
import { money, removeResources } from './economy'
import { recordNotice } from './notices'
import { count } from './narrative'

export interface Construction {
  /** Integer work points, at 100 points per untrained builder-minute. */
  progress: number
  required: number
  materials: Resources
  paid: number
  prepaid?: true
  materialEscrow?: Resources
  delivered?: boolean
  upgradeTo?: number
  overRoad?: true
}

export function constructionMinutes(def: BuildingDef) {
  if (def.art === 'road') return def.id==='town-lamps'?90:def.id==='brick-road'?65:def.id==='stone-road'?45:30
  if (def.id === 'cottage') return 540
  if (def.art === 'cottage') return Math.max(960, def.width * def.height * 180)
  if (def.art === 'apartment') return Math.max(2200, def.width * def.height * 220)
  if (def.art === 'hall' || def.art === 'clinic' || def.art === 'school') return Math.max(3500, def.width * def.height * 360)
  return Math.max(450, def.width * def.height * 180)
}
export function createConstruction(def: BuildingDef, free: boolean, paid: number): Construction {
  return { progress: 0, required: constructionMinutes(def) * 100, materials: free ? {} : { ...def.materials }, paid }
}
export const scaffoldSlots = (def: BuildingDef) => Math.min(4, Math.max(2, Math.ceil(def.width * def.height / 2)))

function due(project: Construction, progress: number) {
  const phase = Math.ceil(progress * 4 / project.required)
  const funded = Math.ceil(project.progress * 4 / project.required)
  return Object.fromEntries(Object.entries(project.materials).flatMap(([id, amount]) => {
    const quantity = Math.ceil(amount * phase / 4) - Math.ceil(amount * funded / 4)
    return quantity > 0 ? [[id, quantity]] : []
  }))
}
export function constructionMissing(state: GameState, project: Construction) {
  if (project.prepaid) return {}
  return Object.fromEntries(Object.entries(due(project, project.progress + 1)).filter(([id, amount]) => stock(state, id) < amount))
}

/** Shared by player-commissioned sites and any future autonomous construction orders. */
export function advanceConstruction(state: GameState, building: Building, points: number) {
  const project = building.construction
  if (!project || !Number.isSafeInteger(points) || points < 1) return 'idle'
  let remaining = points
  while (remaining && project.progress < project.required) {
    const until = Math.min(project.required, (Math.floor(project.progress * 4 / project.required) + 1) * project.required / 4)
    const next = Math.min(until, project.progress + remaining)
    const materials = due(project, next)
    if (!project.prepaid) {
      if (Object.entries(materials).some(([id, amount]) => stock(state, id) < amount)) return 'materials'
      removeResources(state, materials, building.uid)
    }
    remaining -= next - project.progress
    project.progress = next
  }
  if (project.progress < project.required) return 'work'
  if (project.materialEscrow) money(state, materialValue(project.materials, project.materialEscrow))
  const buyer = building.owner && state.residents[building.owner]?.account
  if (buyer) buyer.moved = state.day
  delete building.construction
  building.condition = 100
  if (project.upgradeTo) building.level = project.upgradeTo
  count(state, project.upgradeTo ? 'upgrade' : 'build', 1, building.kind)
  recordNotice(state, 'construction', { subject: building.kind })
  return 'complete'
}
export function unspentMaterials(project: Construction) { return due(project, project.required) }
export const constructionBlocked = () => ({ ok: false, text: msg('worksite.unfinished') })
