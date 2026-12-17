import type { CropDef, GameState, Point, Tool } from '../../types/game'
import { villagePoint } from '../generation'
import type { Navigation } from '../pathfinding'
import { buildingAt, constructionObstacle, getTile, key, propAt, type World } from '../world'
import { canSow, growthRate, openFields } from './fieldClimate'
import { debugEnabled, stock, unlimitedItem } from './debugRules'
import { updateBag } from './economy'
import { cropHarvest } from './farming'
import { logFlow } from './production'
import { clearingQuote, removeVegetation } from './landClearing'
import type { Resident } from './residents'
import { type Zone } from './zones'
import { inWorkDistrict } from './worksites'

type Task = 'harvest' | 'water' | 'firstPlant' | 'till' | 'replant'
export type FarmIssue = 'winter' | 'seeds' | 'season' | 'unreachable' | 'storage' | 'growing' | 'weather' | 'noFields' | 'idle'
const priority: Record<Task, number> = { harvest: 0, water: 1, firstPlant: 2, till: 3, replant: 4 }

export class FarmWork {
  private readonly reservations = new Map<string, string>()
  private readonly targets = new Map<string, { point: Point; task: Task }>()
  private preparedAt = -1
  private prepared: (Point & { key: string })[] = []
  private readonly winterRetry = new Map<string, number>()
  private readonly issues = new Map<string, FarmIssue>()
  private readonly tutorialBeds = new Set<string>()
  private zoneSource?: Zone[]
  private cells: (Point & { key: string })[] = []
  private districts = new Map<number, typeof this.cells>()
  private readonly cropsById = new Map<string, CropDef>()
  constructor(private state: GameState, private world: World, private nav: Navigation) {
    for (const crop of state.content.crops) this.cropsById.set(crop.id, crop)
    for (let y = 65; y <= 68; y++) for (let x = 58; x <= 62; x++) {
      const p = villagePoint(state.seed, state.worldVersion, { x, y })
      this.tutorialBeds.add(key(p.x, p.y))
    }
  }
  private fields() {
    if (this.zoneSource === this.state.zones) return this.cells
    this.zoneSource = this.state.zones
    const cells = new Map<string, (typeof this.cells)[number]>()
    this.districts.clear()
    for (const zone of this.state.zones) if (zone.kind === 'agriculture') {
      const fields = new Map<string, (typeof this.cells)[number]>()
      for (const area of zone.bounds) for (let y = area.y; y < area.y + area.height; y++) for (let x = area.x; x < area.x + area.width; x++) {
        const where = key(x, y), cell = { x, y, key: where }
        fields.set(where, cell)
        cells.set(where, cell)
      }
      this.districts.set(zone.id, [...fields.values()])
    }
    this.cells = [...cells.values()]
    return this.cells
  }
  // In winter no new beds can be tilled by workers. Share a sparse snapshot
  // across crews; recheck occupancy, crop and reservation at assignment time.
  private winterBeds(now: number) {
    const period = Math.floor(now / 30)
    if (period !== this.preparedAt) {
      this.prepared = Object.entries(this.state.plots).map(([key, { x, y }]) => ({ x, y, key }))
      this.preparedAt = period
    }
    return this.prepared
  }
  private usable({ x, y }: Point, id: string) {
    const { state, world } = this
    if (state.tutorial.status === 'active' && this.tutorialBeds.has(id)) return false
    const terrain = getTile(world, x, y)
    if (terrain !== 'grass' && terrain !== 'soil' && terrain !== 'forest' || buildingAt(state, x, y)) return false
    const prop = propAt(world, state, x, y)
    return !prop || !constructionObstacle(prop.kind)
  }
  private crops(person?: Resident) {
    const inSeason = this.state.content.crops.filter(crop => canSow(crop, this.state.day))
    return { inSeason, seed: inSeason.find(crop => (person?.cargo[crop.seed] ?? 0) > 0) ?? inSeason.find(crop => stock(this.state, crop.seed) > 0) }
  }
  private task(id: string, seed: CropDef | undefined, crop: CropDef | undefined): Task | undefined {
    const plot = this.state.plots[id]
    if (crop && plot) {
      if (plot.growth >= crop.days) return 'harvest'
      if (!plot.watered && this.state.weather !== 'Snow' && growthRate(crop, this.state.day) > 0) return 'water'
      return
    }
    if (!plot) return openFields(this.state.day) ? 'till' : undefined
    if (seed) return plot.cultivated ? 'replant' : 'firstPlant'
  }
  hasFields() { return this.fields().length > 0 }
  issue(id: string) { return this.issues.get(id) }
  operation(id: string) { return this.targets.get(id)?.task }
  setIssue(id: string, issue: FarmIssue) { this.issues.set(id, issue) }
  thaw(){
    this.winterRetry.clear()
    this.issues.clear()
    this.targets.clear()
    this.reservations.clear()
  }
  release(id: string) {
    this.winterRetry.delete(id)
    this.issues.delete(id)
    const point = this.targets.get(id)?.point
    if (!point) return
    this.reservations.delete(key(point.x, point.y))
    this.targets.delete(id)
  }
  target(id: string, actor: Point, site = this.state.buildings.find(b => b.uid === this.state.residents[id]?.workplace)) {
    const { state, nav } = this
    const winter = !openFields(state.day)
    const now = state.day * 1440 + state.minute
    const retry = this.winterRetry.get(id)
    if (winter && retry && retry > now && retry - now <= 30 && this.zoneSource === state.zones) return
    const { seed, inSeason } = this.crops(state.residents[id])
    const fields = this.fields()
    const cropAt = (where: string) => this.cropsById.get(state.plots[where]?.crop ?? '')
    const current = this.targets.get(id)
    if (current) {
      const { point } = current
      const where = key(point.x, point.y)
      const task = this.task(where, seed, cropAt(where))
      if (task === current.task && inWorkDistrict(state, site, 'agriculture', point) && this.usable(point, where) && nav.canReach(actor, point)) return point
    }
    this.release(id)
    let best: { point: Point; task: Task } | undefined
    let bestPriority = Infinity, bestDate = Infinity, bestDistance = Infinity
    let valid = false, blocked = false, needsSeed = false, growing = false, snowed = false
    const area = site?.workZone === undefined ? fields : this.districts.get(site.workZone) ?? []
    const sparse = winter && this.winterBeds(now).length < area.length
    for (const field of sparse ? this.prepared : area) {
      if (sparse && !inWorkDistrict(state, site, 'agriculture', field)) continue
      const where = field.key
      if (!this.usable(field, where)) continue
      valid = true
      if (this.reservations.has(where)) continue
      const crop = cropAt(where)
      const action = this.task(where, seed, crop)
      if (!action) {
        if (!crop) needsSeed = true
        else if (state.weather === 'Snow' && !state.plots[where].watered) snowed = true
        else growing = true
        continue
      }
      const rank = priority[action]
      const date = action === 'replant' ? state.plots[where].planted : 0
      const distance = Math.abs(field.x + .5 - actor.x) + Math.abs(field.y + .5 - actor.y)
      if (rank > bestPriority || rank === bestPriority && (date > bestDate || date === bestDate && distance >= bestDistance)) continue
      if (!nav.canReach(actor, field)) { blocked = true; continue }
      best = { point: { x: field.x, y: field.y }, task: action }; bestPriority = rank; bestDate = date; bestDistance = distance
    }
    if (best) {
      this.targets.set(id, best)
      this.reservations.set(key(best.point.x, best.point.y), id)
      return best.point
    }
    const issue = !area.length ? 'noFields' : blocked ? 'unreachable' : winter ? 'winter' : !valid ? 'noFields' : needsSeed ? (inSeason.length ? 'seeds' : 'season')
      : snowed ? 'weather' : growing ? 'growing' : 'idle'
    if (winter) this.winterRetry.set(id, now + 30)
    this.setIssue(id, issue)
  }
  perform(id: string, person: Resident, point: Point): { tool: Tool; wood?: number } | undefined {
    this.release(id)
    const { state } = this
    const where = key(point.x, point.y)
    const site = state.buildings.find(b => b.uid === person.workplace)
    if (!inWorkDistrict(state, site, 'agriculture', point) || !this.usable(point, where)) return
    const plot = state.plots[where]
    const crop = state.content.crops.find(c => c.id === plot?.crop)
    const { seed } = this.crops(person)
    switch (this.task(where, seed, crop)) {
      case 'till': {
        const clearing = clearingQuote(this.world, state, [point])
        removeVegetation(state, clearing.vegetation)
        state.plots[where] = { ...point, growth: 0, watered: state.weather === 'Rain', planted: state.day }
        if (clearing.wood) person.cargo.wood = (person.cargo.wood ?? 0) + clearing.wood
        return { tool: 'hoe', wood: clearing.wood }
      }
      case 'firstPlant':
      case 'replant':
        if (!plot || !seed) return
        const carried = person.cargo[seed.seed] ?? 0
        if (!unlimitedItem(state, seed.seed) && carried > 0) {
          if (carried === 1) delete person.cargo[seed.seed]
          else person.cargo[seed.seed]--
          logFlow(state, seed.seed, -1, 'usage', person.workplace ?? undefined)
        } else updateBag(state, { [seed.seed]: -1 })
        Object.assign(plot, { crop: seed.id, cultivated: true, growth: debugEnabled(state, 'instantCrops') ? seed.days : 0, planted: state.day })
        return { tool: 'seeds' }
      case 'water':
        if (!plot) return
        plot.watered = true
        return { tool: 'water' }
      case 'harvest':
        if (!crop || !plot) return
        for (const [item, amount] of Object.entries(cropHarvest(crop, state.day))) person.cargo[item] = (person.cargo[item] ?? 0) + amount
        delete plot.crop
        plot.cultivated = true
        plot.growth = 0
        return { tool: 'sickle' }
    }
  }
  overview() {
    const { state } = this
    const { seed, inSeason } = this.crops()
    let valid = 0, open = 0, unseeded = 0
    for (const field of this.fields()) {
      const where = key(field.x, field.y)
      if (!this.usable(field, where)) continue
      valid++
      const plot = state.plots[where]
      if (!plot?.crop) open++
      if (plot && !plot.crop) unseeded++
    }
    const sites = new Set(state.buildings.filter(site => site.condition > 0).map(site => site.uid))
    const farmers = Object.values(state.residents).filter(person => person.profession === 'farmer' && person.workplace && sites.has(person.workplace))
    const hasLocalSeeds = farmers.some(person => inSeason.some(crop => (person.cargo[crop.seed] ?? 0) > 0))
    const issue = !openFields(state.day) && !seed && !hasLocalSeeds ? 'winter' : unseeded && !seed && !hasLocalSeeds ? (inSeason.length ? 'seeds' : 'season') : undefined
    return { valid, open, workers: farmers.length, issue }
  }
}
