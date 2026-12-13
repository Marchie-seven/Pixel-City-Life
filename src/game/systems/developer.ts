import type { GameState, Outcome, Point, Season, Weather } from '../../types/game'
import { msg } from '../../types/localization'
import type { Valley } from '../engine'
import { canStand, inBounds, region, safePosition } from '../world'
import { climateWaters, DAYS_PER_SEASON, SEASONS, SEASON_LENGTH } from './calendar'
import { debugEnabled, debugRules, resetDebugRules, type DebugSwitch } from './debugRules'
import { announceReadyQuests, claim, refreshDailyQuest, triggerEvent } from './narrative'
import { grantTechnology, technologies, technology, type Technology } from './research'
import { addResidents, MAX_TEST_POPULATION, removeResidents, rosterSlots } from './population'
import { rehouse } from './housing'

export const result = (ok: boolean, key: string): Outcome => ({ ok, text: msg('dev.' + key) })
const done = () => result(true, 'updated')
const invalid = () => result(false, 'invalid')
const valid = (value: number, max: number, min = 0) => Number.isSafeInteger(value) && value >= min && value <= max
const statsLimits = { gold: 1e9, energy: 100, science: 10000, governance: 10000, population: MAX_TEST_POPULATION, satisfaction: 100, stage: 4, rank: 5 }
export type TestStat = keyof typeof statsLimits
export const testStats = Object.keys(statsLimits) as TestStat[]
export const testWeather: Weather[] = ['Clear', 'Cloudy', 'Rain', 'Snow']
export const MAX_TEST_DAY = 100000

function setStat(valley: Valley, field: TestStat, value: number, add: boolean): Outcome {
  const state = valley.state
  const old = field === 'energy' ? state.player.energy : field === 'science' ? state.research.points : field === 'governance' ? state.governance.points : state[field]
  const next = add ? Math.min(statsLimits[field], old + value) : value
  if (!valid(value, statsLimits[field]) || !valid(next, statsLimits[field])) return invalid()
  if (field === 'energy') state.player.energy = next
  else if (field === 'science') state.research.points = next
  else if (field === 'governance') state.governance.points = next
  else if (field === 'population') {
    if (next > old && next - old > rosterSlots(state)) return invalid()
    if (next > old) addResidents(state, next - old, true)
    else if (next < old && removeResidents(state, old - next, true) !== old - next) return invalid()
    rehouse(state)
    valley.residents.syncRoster()
  } else state[field] = next
  announceReadyQuests(state)
  return done()
}
function rebaseDates(state: GameState, day: number, minute: number) {
  const shift = day - state.day
  const elapsed = shift * 1440 + minute - state.minute
  const date = (value: number) => Math.max(1, value + shift)
  const optionalDate = (value: number) => value ? date(value) : 0
  if (shift) {
    state.ledger = [...new Map(state.ledger.map(row => [date(row.day), { ...row, day: date(row.day) }])).values()]
    for (const quest of Object.values(state.quests)) quest.day = date(quest.day)
    for (const event of state.activeEvents) { event.day = date(event.day); event.expires = Math.max(event.day + 1, date(event.expires)) }
    for (const event of state.eventLog) event.day = date(event.day)
    for (const notice of state.notices) notice.day = date(notice.day)
    for (const effect of state.priceEffects) effect.expires = date(effect.expires)
    for (const plot of Object.values(state.plots)) plot.planted = date(plot.planted)
    for (const [where, until] of Object.entries(state.depleted)) state.depleted[where] = date(until)
    const counters = { ...state.counters }
    for (const [id, value] of Object.entries(state.counters)) {
      if (id.startsWith('service:') || id.startsWith('quest-ready:')) counters[id] = optionalDate(value)
      else if (/^talk-.*-\d+$/.test(id)) {
        const split = id.lastIndexOf('-')
        delete counters[id]
        counters[id.slice(0, split + 1) + date(Number(id.slice(split + 1)))] = value
      }
    }
    state.counters = counters
    for (const town of Object.values(state.region)) {
      const period = town.contract?.period
      if (town.contract && period !== undefined) town.contract.period = Math.floor((date(period * 5 + 1) - 1) / 5)
      town.day = date(town.day)
      town.aid = optionalDate(town.aid); town.study = optionalDate(town.study); town.festival = optionalDate(town.festival)
    }
  }
  for (const person of Object.values(state.residents)) {
    person.lastWork = Math.max(0, person.lastWork + elapsed)
    if (person.labor?.restUntil) person.labor.restUntil = Math.max(0, person.labor.restUntil + elapsed)
    person.lastMeal = optionalDate(person.lastMeal)
    person.lastShop = optionalDate(person.lastShop)
  }
  for (const shipment of state.logistics.shipments) shipment.started = Math.max(0, shipment.started + elapsed)
  state.day = day
  state.minute = minute
  state.clockCarry = 0
  if (shift) refreshDailyQuest(state)
}
function currentChapter(state: GameState, id: string): Outcome {
  const chapter = state.content.quests.find(q => q.id === id && q.type === 'main')
  if (!chapter) return invalid()
  for (const quest of state.content.quests) if (quest.type === 'main' && state.quests[quest.id]?.status === 'active') delete state.quests[quest.id]
  state.quests[id] ??= { status: 'active', start: {}, day: state.day }
  // Keep completed rewards settled when revisiting a chapter.
  state.trackedQuest = state.quests[id].status === 'active' ? id : null
  return result(true, 'chapterSelected')
}
export class DeveloperTools {
  constructor(readonly valley: Valley) {}
  get state() { return this.valley.state }
  get rules() { return debugRules(this.state) }
  private run(action: () => Outcome): Outcome { return this.rules ? action() : result(false, 'saveIsolation') }

  stat(field: TestStat, value: number, add = false) { return this.run(() => testStats.includes(field) ? setStat(this.valley, field, value, add) : invalid()) }
  item(id: string, amount: number, add = false) {
    return this.run(() => {
      if (!valid(amount, 1e9) || !this.state.content.items.some(item => item.id === id)) return invalid()
      const next = add ? Math.min(1e9, (this.state.bag[id] ?? 0) + amount) : amount
      if (next === 0) delete this.state.bag[id]
      else this.state.bag[id] = next
      announceReadyQuests(this.state)
      return done()
    })
  }
  toggle(flag: DebugSwitch, value: boolean) {
    return this.run(() => {
      const rules = this.rules!
      rules.switches[flag] = value
      if (flag === 'instantCrops' && value) {
        for (const plot of Object.values(this.state.plots)) {
          const crop = this.state.content.crops.find(entry => entry.id === plot.crop)
          if (crop) plot.growth = crop.days
        }
        this.valley.revision++
      }
      if (flag === 'instantResearch' && value) {
        for (const id of [...this.state.research.queue]) grantTechnology(this.state, id)
      }
      if (flag === 'instantBuild' && value && rules.pending) {
        const { at, kind } = rules.pending
        rules.pending = undefined
        rules.constructionResult = this.valley.build(kind, at.x, at.y)
      }
      return done()
    })
  }
  reset() { return this.run(() => { resetDebugRules(this.state); return done() }) }
  technology(id: Technology | 'all') {
    return this.run(() => {
      if (id !== 'all' && !technology(id)) return invalid()
      for (const entry of id === 'all' ? technologies : [{ id }]) grantTechnology(this.state, entry.id)
      return done()
    })
  }
  unlockRecipes() {
    return this.run(() => {
      for (const building of this.state.content.buildings) {
        if (building.technology && Object.keys(building.output).length) grantTechnology(this.state, building.technology)
      }
      return done()
    })
  }
  finishStudy() { return this.run(() => this.state.research.queue.length ? this.technology(this.state.research.queue[0]) : result(false, 'noStudy')) }
  construction(kind: string, point: Point) {
    return this.run(() => {
      if (!valid(point.x, 127) || !valid(point.y, 127)) return invalid()
      const check = this.valley.placement(kind, point.x, point.y)
      if (!check.ok) return check
      if (debugEnabled(this.state, 'instantBuild')) return this.valley.build(kind, point.x, point.y)
      const rules = this.rules!
      if (rules.pending) return result(false, 'constructionBusy')
      rules.pending = { kind, at: point, remaining: 30 }
      rules.constructionResult = undefined
      return result(true, 'constructionQueued')
    })
  }
  upgrade(uid: string) {
    return this.run(() => {
      if (!uid) return invalid()
      let outcome = this.valley.manage(uid, 'upgrade')
      if (outcome.ok && this.state.buildings.find(b => b.uid === uid)?.level === 2) {
        const final = this.valley.manage(uid, 'upgrade')
        if (final.ok) outcome = final
      }
      return outcome
    })
  }
  restResidents() {
    return this.run(() => {
      for (const resident of Object.values(this.state.residents)) { resident.hunger = 0; resident.fatigue = 0 }
      return done()
    })
  }
  calendar(day: number, minute: number, weather: Weather) {
    return this.run(() => {
      if (!valid(day, MAX_TEST_DAY, 1) || !valid(minute, 1439) || !testWeather.includes(weather)) return invalid()
      rebaseDates(this.state, day, minute)
      this.state.weather = weather
      climateWaters(this.state)
      this.valley.navigation.invalidate()
      this.valley.residents.rebuild()
      this.valley.revision++
      return done()
    })
  }
  season(season: Season) {
    const index = SEASONS.indexOf(season)
    if (index < 0) return invalid()
    return this.calendar(Math.floor((this.state.day - 1) / SEASON_LENGTH) * SEASON_LENGTH + index * DAYS_PER_SEASON + (this.state.day - 1) % DAYS_PER_SEASON + 1, this.state.minute, this.state.weather)
  }
  advance(days: number) {
    return this.run(() => {
      if (!valid(days, 7, 1) || this.state.day + days > MAX_TEST_DAY) return invalid()
      const { speed, resumeSpeed } = this.state
      this.state.speed = 1
      try {
        for (let i = 0; i < days; i++) this.valley.nextDay()
      } finally { this.state.speed = speed; this.state.resumeSpeed = resumeSpeed }
      return done()
    })
  }
  teleport(point: Point) {
    return this.run(() => {
      if (!Number.isInteger(point.x) || !Number.isInteger(point.y) || !inBounds(point.x, point.y)) return invalid()
      const place = safePosition(this.valley.world, this.state, { x: point.x + .5, y: point.y + .5 })
      if (!canStand(this.valley.world, this.state, place.x, place.y)) return invalid()
      Object.assign(this.state.player, place)
      const sector = region(place.x, place.y)
      if (!this.state.discovered.includes(sector)) this.state.discovered.push(sector)
      this.valley.guide()
      this.valley.revision++
      return result(true, 'teleported')
    })
  }
  event(id: string) {
    return this.run(() => {
      const outcome = triggerEvent(this.state, id)
      if (outcome.ok) this.valley.residents.syncRoster()
      return outcome
    })
  }
  chapter(id: string) { return this.run(() => currentChapter(this.state, id)) }
  quest(id: string) {
    return this.run(() => {
      const quest = this.state.content.quests.find(q => q.id === id)
      if (!quest || this.state.quests[id]?.status === 'complete') return invalid()
      const prior = this.state.quests[id]
      this.state.quests[id] ??= { status: 'active', start: {}, day: this.state.day }
      const outcome = claim(this.state, id, quest.giver, true)
      if (!outcome.ok && !prior) delete this.state.quests[id]
      if (outcome.ok) this.valley.residents.syncRoster()
      return outcome
    })
  }
}
