import type { CropDef, GameState, Outcome, Point, Resources, Tool } from '../../types/game'
import { label, msg, type DisplayText } from '../../types/localization'
import { buildingAt, constructionObstacle, getTile, key, propAt, treeProp, type World } from '../world'
import { clearingQuote, clearingMessage, clearLand, TIMBER_PER_TREE } from './landClearing'
import { seasonOf } from './calendar'
import { byCount, storage, updateBag } from './economy'
import { activePolicy } from './governance'
import { count } from './narrative'
import { debugEnabled, stock } from './debugRules'

const SEEDS_PER_HARVEST = 1
export function cropHarvest(crop: CropDef): Resources {
  const harvest = { [crop.product]: crop.yield }
  harvest[crop.seed] = (harvest[crop.seed] ?? 0) + SEEDS_PER_HARVEST
  return harvest
}

const fail = (text: DisplayText): Outcome => ({ ok: false, text })
const success = (text: DisplayText): Outcome => ({ ok: true, text })
function useEnergy(state: GameState, amount: number) {
  if (debugEnabled(state, 'energy')) return true
  if (state.player.energy < amount) return false
  state.player.energy -= amount
  return true
}
export function farmAction(world: World, state: GameState, tool: Tool, point: Point): Outcome {
  const { x, y } = point
  const tile = getTile(world, x, y)
  const pos = key(x, y)
  const plot = state.plots[pos]
  const prop = propAt(world, state, x, y)
  if (Math.hypot(state.player.x - x - .5, state.player.y - y - .5) > 2.8) return fail(msg('feedback.closer'))
  if (tool === 'axe' || tool === 'pick' || (tool === 'hand' && prop?.kind === 'berry')) {
    const harvest = tool === 'axe' && prop && treeProp(prop.kind) ? { id: 'wood', quantity: TIMBER_PER_TREE, energy: 4, regrow: 3 }
      : tool === 'pick' && prop?.kind === 'rock' ? { id: prop.mineral ?? 'stone', quantity: 3, energy: 4, regrow: prop.mineral ? 8 : 3 }
        : tool === 'hand' && prop?.kind === 'berry' ? { id: 'berry', quantity: 3, energy: 0, regrow: 2 } : undefined
    if (!harvest) return fail(tool === 'axe' ? msg('feedback.targetTree') : msg('feedback.targetRock'))
    if (!state.content.items.some(item => item.id === harvest.id)) return fail(msg('district.unavailableMineral'))
    if (byCount(state.bag) + harvest.quantity > storage(state)) return fail(msg('feedback.storageFull'))
    if (!useEnergy(state, harvest.energy)) return fail(msg('feedback.tired'))
    state.depleted[pos] = state.day + harvest.regrow
    updateBag(state, { [harvest.id]: harvest.quantity }, 'production', 'player')
    count(state, 'gather', harvest.quantity, harvest.id)
    return success(msg('feedback.gathered', { quantity: harvest.quantity, item: label('items', harvest.id, 'name') }))
  }
  if (buildingAt(state, x, y) || (prop && constructionObstacle(prop.kind)) || !['grass', 'soil', 'forest'].includes(tile)) return fail(msg('feedback.clearSoil'))
  if (tool === 'hoe') {
    if (plot) return fail(msg('feedback.alreadyTilled'))
    const clearing = clearingQuote(world, state, [point])
    if (!useEnergy(state, 3)) return fail(msg('feedback.tired'))
    const recovery = clearLand(state, clearing)
    state.plots[pos] = { x, y, growth: 0, watered: state.weather === 'Rain', planted: state.day }
    count(state, 'till')
    const confirmation = msg('feedback.tilled')
    return success(clearingMessage(confirmation, recovery))
  }
  if (!plot) return fail(msg('feedback.tillFirst'))
  if (tool === 'seeds') {
    const crop = state.content.crops.find(entry => entry.id === state.selectedCrop)
    if (!crop) return fail(msg('feedback.chooseCrop'))
    if (plot.crop) return fail(msg('feedback.cropOccupied'))
    if (!stock(state, crop.seed)) return fail(msg('feedback.moreSeeds'))
    if (!crop.seasons.includes(seasonOf(state.day))) return fail(msg('feedback.cropSeasons', { crop: label('crops', crop.id, 'name'), seasons: crop.seasons.map(season => msg('season.' + season)) }))
    plot.crop = crop.id
    plot.cultivated = true
    plot.growth = debugEnabled(state, 'instantCrops') ? crop.days : 0
    plot.planted = state.day
    updateBag(state, { [crop.seed]: -1 })
    count(state, 'plant', 1, crop.id)
    return success(msg('feedback.planted', { crop: label('crops', crop.id, 'name') }))
  }
  if (tool === 'water') {
    if (plot.watered) return fail(msg('feedback.alreadyWatered'))
    if (!useEnergy(state, 2)) return fail(msg('feedback.tired'))
    plot.watered = true
    count(state, 'water')
    return success(msg('feedback.watered'))
  }
  const crop = state.content.crops.find(entry => entry.id === plot.crop)
  if (!crop || plot.growth < crop.days) return fail(msg('feedback.unripe'))
  const harvest = cropHarvest(crop)
  if (byCount(state.bag) + byCount(harvest) > storage(state)) return fail(msg('farmWork.harvestSpace', { count: byCount(harvest) }))
  updateBag(state, harvest, 'production', 'player')
  count(state, 'harvest', 1, crop.id)
  delete plot.crop
  plot.cultivated = true
  plot.growth = 0
  return success(msg('farmWork.harvested', { quantity: crop.yield, crop: label('crops', crop.id, 'name'), seeds: SEEDS_PER_HARVEST, seed: label('items', crop.seed, 'name') }))
}
export function irrigateWells(state: GameState) {
  for (const well of state.buildings.filter(b => b.kind === 'well' && b.condition > 0)) {
    const radius = 3 + well.level
    for (let y = well.y - radius; y <= well.y + radius; y++) for (let x = well.x - radius; x <= well.x + radius; x++) {
      if (Math.abs(x - well.x) + Math.abs(y - well.y) > radius) continue
      const plot = state.plots[key(x, y)]
      if (plot?.crop) plot.watered = true
    }
  }
}
export function grow(state: GameState, tomorrow: number) {
  const ripe: Record<string, number> = {}
  for (const plot of Object.values(state.plots)) {
    const crop = state.content.crops.find(def => def.id === plot.crop)
    if (crop && crop.seasons.includes(seasonOf(state.day))) {
      const previousGrowth = plot.growth
      if ((plot.watered || activePolicy(state, 'irrigation')) && state.weather !== 'Snow') plot.growth = Math.min(crop.days, plot.growth + 1)
      if (previousGrowth < crop.days && plot.growth >= crop.days) ripe[crop.id] = (ripe[crop.id] ?? 0) + 1
      if (plot.growth < crop.days && !crop.seasons.includes(seasonOf(tomorrow))) {
        delete plot.crop
        plot.cultivated = true
        plot.growth = 0
      }
    } else if (crop && plot.growth < crop.days) {
      delete plot.crop
      plot.cultivated = true
      plot.growth = 0
    }
    plot.watered = false
  }
  return ripe
}
