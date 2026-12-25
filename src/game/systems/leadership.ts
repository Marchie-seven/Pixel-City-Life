import type { GameState, Outcome } from '../../types/game'
import { msg } from '../../types/localization'
import {atOffice} from './frontier'
import { STAGE_LIMITS } from './stageProgress'
import { addGovernance } from './governance'
import { prosperity } from './prosperity'
import type { Transport } from './transport'
import { recordNotice } from './notices'

export const titles = [
  { id: 'pioneer', stage: 0, population: 0, gold: 0, science: 0, support: 0, quests: 0, trade: 0 },
  { id: 'reeve', stage: 0, population: 6, gold: 450, science: 1, support: 62, quests: 2, trade: 0 },
  { id: 'town-mayor', stage: 2, population: STAGE_LIMITS[1], gold: 1200, science: 2, support: 67, quests: 3, trade: 15 },
  { id: 'city-mayor', stage: 3, population: STAGE_LIMITS[2], gold: 2400, science: 4, support: 75, quests: 4, trade: 35 },
  { id: 'governor', stage: 3, population: STAGE_LIMITS[2], gold: 4100, science: 6, support: 82, quests: 5, trade: 75 },
  { id: 'president', stage: 4, population: STAGE_LIMITS[3], gold: 7500, science: 8, support: 88, quests: 5, trade: 150 },
] as const

// Two titles share stage 3. Only the displayed settlement name changes.
export function stageLabel(stage: number, rank: number) {
  if (stage >= 3 && rank === 4) return 'stage.governor'
  if (stage >= 3 && rank === 3) return 'stage.3'
  return 'stage.' + stage
}
export function leadership(state: GameState, transport?: Transport) {
  const active = titles[state.rank]
  const next = titles[state.rank + 1]
  const totals = {
    stage: state.stage, population: state.population, gold: state.gold, science: state.research.unlocked.length, support: state.satisfaction,
    quests: state.content.quests.filter(quest => quest.type === 'main' && state.quests[quest.id]?.status === 'complete').length,
    trade: Object.values(state.region).reduce((total, town) => total + town.shipments, 0),
  }
  const keys = ['stage', 'population', 'gold', 'science', 'support', 'quests', 'trade'] as const
  const milestones: { key: string; current: number; target: number; met: boolean }[] = next ? keys.map(key => ({ key, current: totals[key], target: next[key], met: totals[key] >= next[key] })) : []
  if (next && (state.governance.appointed || state.rank >= 1)) {
    const region = prosperity(state, transport)
    const targets = [{ key: 'prosperity', current: region.score, target: 12 + state.rank * 8 }, { key: 'network', current: region.links, target: state.rank }]
    milestones.push(...targets.map(target => ({ ...target, met: target.current >= target.target })))
  }
  return { active, next, milestones, eligible: !!next && milestones.every(goal => goal.met) }
}
export function appoint(state: GameState, transport?: Transport): Outcome {
  const { next, eligible } = leadership(state, transport)
  if (!next || (!eligible && state.realm?.transfer?.rank!==state.rank+1)) return { ok: false, text: msg('living.rankRequirements') }
  if(state.realm&&state.rank===1&&(!state.realm.transfer||!atOffice(state)))return {ok:false,text:'请先抵达任命书指定的镇公所'}
  state.rank++
  state.governance.appointed = true
  if(state.realm?.transfer?.awarded)return {ok:true,text:'已抵达任职地'}
  addGovernance(state, 4)
  recordNotice(state, 'appointment', { subject: next.id })
  return { ok: true, text: msg('living.rankSuccess', { name: msg('living.rank.' + next.id) }) }
}
