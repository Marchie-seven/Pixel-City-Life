import type { CropDef, GameState, Point, Tool } from '../../types/game'
import { villagePoint } from '../generation'
import type { Navigation } from '../pathfinding'
import { buildingAt, constructionObstacle, getTile, key, propAt, type World } from '../world'
import { seasonOf } from './calendar'
import { debugEnabled, stock } from './debugRules'
import { updateBag } from './economy'
import { clearingQuote, removeVegetation } from './landClearing'
import type { Resident } from './residents'
import { zoned, type Zone } from './zones'

export const FARM_WORK = { baseMinutes: 45, speed: 2, dispatchMinutes: 5 } as const
export function farmWorkMinutes(training: number, condition: number) {
  return Math.ceil(FARM_WORK.baseMinutes / (FARM_WORK.speed * (1 + training * .15) * Math.max(.4, condition / 100)))
}

type Task = 'harvest' | 'water' | 'firstPlant' | 'till' | 'replant'
export type FarmIssue = 'seeds' | 'season' | 'unreachable' | 'storage'
const priority: Record<Task, number> = { harvest: 0, water: 1, firstPlant: 2, till: 3, replant: 4 }

export class FarmWork {
  private readonly reservations = new Map<string, string>()
  private readonly targets = new Map<string, Point>()
  private readonly issues = new Map<string, FarmIssue>()
  private readonly tutorialBeds = new Set<string>()
  private zoneSource?: Zone[]
  private cells: Point[] = []
  constructor(private state: GameState, private world: World, private nav: Navigation) {
    for (let y = 65; y <= 68; y++) for (let x = 58; x <= 62; x++) {
      const p = villagePoint(state.seed, state.worldVersion, { x, y })
      this.tutorialBeds.add(key(p.x, p.y))
    }
  }
  private fields() {
    if (this.zoneSource === this.state.zones) return this.cells
    this.zoneSource = this.state.zones
    const cells = new Map<string, Point>()
    for (const zone of this.state.zones) if (zone.kind === 'agriculture') for (const area of zone.bounds) {
      for (let y = area.y; y < area.y + area.height; y++) for (let x = area.x; x < area.x + area.width; x++) cells.set(key(x, y), { x, y })
    }
    this.cells = [...cells.values()]
    return this.cells
  }
  private usable({ x, y }: Point, id: string) {
    const { state, world } = this
    if (state.tutorial.status === 'active' && this.tutorialBeds.has(id)) return false
    const terrain = getTile(world, x, y)
    if (terrain !== 'grass' && terrain !== 'soil' && terrain !== 'forest' || buildingAt(state, x, y)) return false
    const prop = propAt(world, state, x, y)
    return !prop || !constructionObstacle(prop.kind)
  }
  private crops() {
    const season = seasonOf(this.state.day)
    const inSeason = this.state.content.crops.filter(crop => crop.seasons.includes(season))
    return { inSeason, seed: inSeason.find(crop => stock(this.state, crop.seed) > 0) }
  }
  private task(id: string, seed: CropDef | undefined, crop: CropDef | undefined): Task | undefined {
    const plot = this.state.plots[id]
    if (crop && plot) {
      if (plot.growth >= crop.days) return 'harvest'
      if (!plot.watered && this.state.weather !== 'Snow' && crop.seasons.includes(seasonOf(this.state.day))) return 'water'
      return
    }
    if (seed) return !plot ? 'till' : plot.cultivated ? 'replant' : 'firstPlant'
  }
  hasFields() { return this.fields().length > 0 }
  issue(id: string) { return this.issues.get(id) }
  setIssue(id: string, issue: FarmIssue) { this.issues.set(id, issue) }
  release(id: string) {
    this.issues.delete(id)
    const point = this.targets.get(id)
    if (!point) return
    this.reservations.delete(key(point.x, point.y))
    this.targets.delete(id)
  }
  target(id: string, actor: Point) {
    const { state, nav } = this
    const { seed, inSeason } = this.crops()
    const crops = new Map(state.content.crops.map(crop => [crop.id, crop]))
    const cropAt = (where: string) => crops.get(state.plots[where]?.crop ?? '')
    const current = this.targets.get(id)
    if (current) {
      const where = key(current.x, current.y)
      if (zoned(state, current.x, current.y, 'agriculture') && this.usable(current, where) && this.task(where, seed, cropAt(where)) && nav.canReach(actor, current)) return current
    }
    this.release(id)
    let point: Point | undefined
    let bestPriority = Infinity, bestDate = Infinity, bestDistance = Infinity
    let blocked = false, needsSeed = false
    for (const field of this.fields()) {
      const where = key(field.x, field.y)
      if (!this.usable(field, where) || this.reservations.has(where)) continue
      const crop = cropAt(where)
      const action = this.task(where, seed, crop)
      if (!action) { if (!crop) needsSeed = true; continue }
      const rank = priority[action]
      const date = action === 'replant' ? state.plots[where].planted : 0
      const distance = Math.abs(field.x + .5 - actor.x) + Math.abs(field.y + .5 - actor.y)
      if (rank > bestPriority || rank === bestPriority && (date > bestDate || date === bestDate && distance >= bestDistance)) continue
      if (!nav.canReach(actor, field)) { blocked = true; continue }
      point = field; bestPriority = rank; bestDate = date; bestDistance = distance
    }
    if (point) {
      this.targets.set(id, point)
      this.reservations.set(key(point.x, point.y), id)
    } else if (blocked) this.setIssue(id, 'unreachable')
    else if (needsSeed) this.setIssue(id, inSeason.length ? 'seeds' : 'season')
    return point
  }
  perform(id: string, person: Resident, point: Point): { tool: Tool; wood?: number } | undefined {
    this.release(id)
    const { state } = this
    const where = key(point.x, point.y)
    if (!zoned(state, point.x, point.y, 'agriculture') || !this.usable(point, where)) return
    const plot = state.plots[where]
    const crop = state.content.crops.find(c => c.id === plot?.crop)
    const { seed } = this.crops()
    switch (this.task(where, seed, crop)) {
      case 'till': {
        const clearing = clearingQuote(this.world, state, [point])
        removeVegetation(state, clearing.vegetation)
        state.plots[where] = { ...point, growth: 0, watered: state.weather === 'Rain', planted: state.day }
        if (clearing.wood) person.cargo.wood = clearing.wood
        return { tool: 'hoe', wood: clearing.wood }
      }
      case 'firstPlant':
      case 'replant':
        if (!plot || !seed) return
        updateBag(state, { [seed.seed]: -1 })
        Object.assign(plot, { crop: seed.id, cultivated: true, growth: debugEnabled(state, 'instantCrops') ? seed.days : 0, planted: state.day })
        return { tool: 'seeds' }
      case 'water':
        if (!plot) return
        plot.watered = true
        return { tool: 'water' }
      case 'harvest':
        if (!crop || !plot) return
        person.cargo[crop.product] = crop.yield
        delete plot.crop
        plot.cultivated = true
        plot.growth = 0
        return { tool: 'sickle' }
    }
  }
  overview() {
    const { state } = this
    const { seed, inSeason } = this.crops()
    let valid = 0, open = 0
    for (const field of this.fields()) {
      const where = key(field.x, field.y)
      if (!this.usable(field, where)) continue
      valid++
      if (!state.plots[where]?.crop) open++
    }
    const sites = new Set(state.buildings.filter(site => site.condition > 0).map(site => site.uid))
    const workers = Object.values(state.residents).filter(person => person.profession === 'farmer' && person.workplace && sites.has(person.workplace)).length
    const issue = open && !seed ? (inSeason.length ? 'seeds' : 'season') : undefined
    return { valid, open, workers, issue }
  }
}
