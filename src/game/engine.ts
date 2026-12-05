import { defaultContent, DEFAULT_NAME } from '../data/content'
import { label, msg, type DisplayText } from '../types/localization'
import type { Content, Direction, GameState, Interaction, Outcome, Point, Speed, Tool } from '../types/game'
import { climateWaters, forecast } from './systems/calendar'
import { buildCharge, byCount, cityStats, costCheck, findBuilding, money, promotion, settle, storage, trade, updateBag, upgrade } from './systems/economy'
import { farmAction, grow } from './systems/farming'
import { announceReadyQuests, applyEffects, canApply, count, dawnNarrative } from './systems/narrative'
import { advanceClock, setClockSpeed } from './systems/clock'
import { advanceTutorial, startTutorial } from './systems/tutorial'
import { recordNotice } from './systems/notices'
import { START, buildingAt, canStand, getTile, inBounds, key, propAt, region, safePosition, solidProp, type World } from './world'

import { villagePoint, worldFor, type WorldType, type WorldVersion } from './generation'
import { Navigation } from './pathfinding'

export const DEFAULT_SEED = 'foxglove-1978'
export const DAY_START = 8 * 60
const STARTER_BEDS = [[59, 66, 2], [60, 66, 1], [61, 66, 0], [59, 67, 2], [60, 67, 1], [61, 67, 0], [60, 68, 0]] as const
const result = (ok: boolean, text: DisplayText): Outcome => ({ ok, text })

export function createState(name = DEFAULT_NAME, seed = DEFAULT_SEED, content = defaultContent, worldVersion: WorldVersion = 1, worldType: WorldType = 'valley'): GameState {
  const anchor = (point: Point) => villagePoint(seed, worldVersion, point)
  const start = anchor(START)
  const state: GameState = {
    name, seed, worldVersion, worldType, pins: [], player: { ...start, direction: 'down', energy: 100 },
    day: 1, minute: DAY_START, speed: 1, weather: 'Clear', gold: 5000,
    bag: { wood: 38, stone: 23, food: 14, 'turnip-seed': 9, 'bean-seed': 4 },
    buildings: [
      { uid: 'homestead', kind: 'cottage', x: 59, y: 59, level: 1, condition: 100, original: true },
      { uid: 'supply', kind: 'market', x: 66, y: 59, level: 1, condition: 100, original: true },
      { uid: 'cooperative', kind: 'farm', x: 54, y: 66, level: 1, condition: 100 },
      { uid: 'riverside', kind: 'cottage', x: 66, y: 65, level: 1, condition: 100 },
    ].filter(entry => content.buildings.some(building => building.id === entry.kind)).map(entry => ({ ...entry, ...anchor(entry) })),
    plots: {}, depleted: {}, discovered: [region(start.x, start.y)], population: 4, satisfaction: 72,
    stage: 0, reputation: 0, friendships: {}, counters: { explore: 1 }, quests: {}, flags: [],
    activeEvents: [], eventLog: [], ledger: [], dayIncome: 0, dayExpenses: 0, dayStock: { wood: 38, stone: 23, food: 14, brick: 0 },
    serial: 1, selectedCrop: content.crops[0]?.id ?? '', content: structuredClone(content), priceEffects: [], equippedTool: 'hand',
    clockCarry: 0, resumeSpeed: 1, trackedQuest: null, notices: [],
    tutorial: startTutorial({ counters: {} }),
  }
  for (const [x, y, growth] of STARTER_BEDS) {
    const bed = anchor({ x, y })
    state.plots[key(bed.x, bed.y)] = { ...bed, crop: growth > 0 ? content.crops[0]?.id : undefined, watered: false, growth, planted: 1 }
  }
  dawnNarrative(state)
  state.trackedQuest = state.content.quests.find(quest => quest.type === 'main' && state.quests[quest.id]?.status === 'active')?.id ?? null
  return state
}

interface Walker { x: number; y: number; direction: Direction; walking: boolean; path: Point[]; step: number; schedule: number }
export class Valley {
  readonly world: World
  readonly state: GameState
  readonly navigation: Navigation
  route: Point[] = []
  destination?: { point: Point; approach: number }
  private navigationKey = ''
  actors: Record<string, Walker> = {}
  revision = 0
  moving = false
  action?: { tool: Tool; target: Point }
  private lastSchedule = -1

  constructor(state: GameState) {
    this.state = state
    this.world = worldFor(state.seed, state.worldVersion, state.worldType)
    this.navigation = new Navigation(this.world, state)
    Object.assign(state.player, safePosition(this.world, state, state.player))
    this.updateSchedule(true)
  }
  refresh() {
    this.revision++
    const topology = this.state.day + ':' + this.state.buildings.map(b => b.uid + ':' + b.kind + ':' + b.x + ':' + b.y).join('/') + ':' + Object.keys(this.state.depleted).length
    if (this.navigationKey !== topology) {
      this.navigationKey = topology
      this.navigation.invalidate()
      if (this.destination) this.guide(this.destination.point, this.destination.approach)
    }
    advanceTutorial(this.state)
    announceReadyQuests(this.state)
    const step = promotion(this.state)
    if (step !== undefined) recordNotice(this.state, 'stage', { amount: step })
    return step
  }
  guide(point?: Point, approach = 0) {
    this.destination = point ? { point, approach } : undefined
    this.route = point ? this.navigation.route(this.state.player, point, approach) : []
    return this.route.length > 0
  }
  move(dx: number, dy: number, delta: number) {
    const magnitude = Math.hypot(dx, dy)
    const player = this.state.player
    const startX = Math.floor(player.x), startY = Math.floor(player.y)
    this.moving = false
    if (!magnitude) return
    const tile = getTile(this.world, Math.floor(player.x), Math.floor(player.y))
    const path = tile === 'road' || tile === 'bridge' || findBuilding(this.state, buildingAt(this.state, Math.floor(player.x), Math.floor(player.y))?.kind ?? '')?.art === 'road'
    const step = delta * (path ? .00575 : .005)
    const nextX = player.x + dx / magnitude * step
    const nextY = player.y + dy / magnitude * step
    if (Math.abs(dx) > Math.abs(dy)) player.direction = dx > 0 ? 'right' : 'left'
    else player.direction = dy > 0 ? 'down' : 'up'
    if (canStand(this.world, this.state, nextX, player.y)) { this.moving ||= dx !== 0; player.x = nextX }
    if (canStand(this.world, this.state, player.x, nextY)) { this.moving ||= dy !== 0; player.y = nextY }
    if (Math.floor(player.x) !== startX || Math.floor(player.y) !== startY) {
      this.state.counters.movedCells = (this.state.counters.movedCells ?? 0) + 1
      advanceTutorial(this.state)
      if (this.destination) this.guide(this.destination.point, this.destination.approach)
    }
    const cell = region(player.x, player.y)
    if (!this.state.discovered.includes(cell)) {
      this.state.discovered.push(cell)
      count(this.state, 'explore')
      this.revision++
      announceReadyQuests(this.state)
    }
  }
  tick(delta: number) {
    return advanceClock(this.state, delta, () => {
      this.state.minute++
      if (this.state.minute >= 1440) this.nextDay(false)
      this.updateSchedule()
    }, step => this.walkActors(step))
  }
  nextDay(rest = true) {
    const state = this.state
    if (!state.speed) return result(false, msg('feedback.resumeToSleep'))
    state.clockCarry = 0
    const ripe = grow(state, state.day + 1)
    const finance = settle(state)
    state.day++
    state.minute = rest ? DAY_START : 0
    state.weather = forecast(state.seed, state.day)
    if (finance.arrivals) recordNotice(state, 'migration', { amount: finance.arrivals })
    if (!finance.paid) recordNotice(state, 'finance', { subject: 'unpaid' })
    else if (finance.income < finance.stats.upkeep) recordNotice(state, 'finance', { subject: 'deficit', amount: finance.stats.upkeep - finance.income })
    if (!finance.fed) recordNotice(state, 'supplies', { subject: 'food', amount: finance.foodRequired })
    if (finance.idle) recordNotice(state, 'supplies', { subject: 'workshops', amount: finance.idle })
    for (const [subject, amount] of Object.entries(ripe)) recordNotice(state, 'ripe', { subject, amount })
    state.player.energy = rest ? 100 : Math.min(100, state.player.energy + 55)
    for (const [where, until] of Object.entries(state.depleted)) {
      if (until > state.day) continue
      const prop = this.world.props.get(where)
      if (prop && Math.hypot(state.player.x - prop.x - .5, state.player.y - prop.y - .5) < .9) state.depleted[where]++
      else delete state.depleted[where]
    }
    climateWaters(state)
    dawnNarrative(state)
    this.updateSchedule()
    this.refresh()
    return result(true, msg('feedback.newDay', { day: state.day, weather: msg('weather.' + state.weather) }))
  }
  placement(kind: string, x: number, y: number): Outcome {
    const state = this.state
    const def = findBuilding(state, kind)
    if (!def) return result(false, msg('feedback.unknownBlueprint'))
    if (state.stage < def.stage) return result(false, msg('feedback.blueprintLocked'))
    for (let py = y; py < y + def.height; py++) for (let px = x; px < x + def.width; px++) {
      if (!inBounds(px, py) || !['grass', 'forest', 'soil'].includes(getTile(this.world, px, py))) return result(false, msg('feedback.buildGround'))
      if (buildingAt(state, px, py) || state.plots[key(px, py)]) return result(false, msg('feedback.buildOccupied'))
      const prop = propAt(this.world, state, px, py)
      if (prop && solidProp(prop.kind)) return result(false, msg('feedback.buildClear'))
      if (!def.walkable && Math.abs(state.player.x - px - .5) < .72 && Math.abs(state.player.y - py - .5) < .72) return result(false, msg('feedback.buildPlayer'))
      if (!def.walkable && Object.values(this.actors).some(actor => Math.floor(actor.x) === px && Math.floor(actor.y) === py)) return result(false, msg('feedback.buildNpc'))
    }
    return costCheck(state, def.price, def.materials)
  }
  build(kind: string, x: number, y: number) {
    const check = this.placement(kind, x, y)
    if (!check.ok) return check
    const def = findBuilding(this.state, kind)!
    buildCharge(this.state, def)
    this.state.buildings.push({ uid: 'build-' + this.state.serial++, kind, x, y, level: 1, condition: 100 })
    count(this.state, 'build', 1, kind)
    this.updateSchedule(true)
    const stage = this.refresh()
    const building = label('buildings', def.id, 'name')
    return result(true, stage === undefined ? msg('feedback.built', { building }) : msg('feedback.builtPromoted', { building, stage: msg('stage.' + stage) }))
  }
  manage(uid: string, action: 'upgrade' | 'remove' | 'repair') {
    const state = this.state
    const index = state.buildings.findIndex(entry => entry.uid === uid)
    const building = state.buildings[index]
    if (!building) return result(false, msg('feedback.chooseBuilding'))
    const def = findBuilding(state, building.kind)!
    let outcome: Outcome
    if (action === 'upgrade') {
      outcome = upgrade(state, building)
      if (outcome.ok) count(state, 'upgrade', 1, building.kind)
    } else if (action === 'repair') {
      if (building.condition === 100) return result(false, msg('feedback.goodCondition'))
      const fee = Math.max(8, Math.ceil(def.price * (100 - building.condition) / 340))
      if (state.gold < fee) return result(false, msg('feedback.repairCost', { price: msg('ui.gold', { count: fee }) }))
      money(state, -fee)
      building.condition = 100
      outcome = result(true, msg('feedback.repaired', { building: label('buildings', def.id, 'name') }))
    } else {
      if (building.original) return result(false, msg('feedback.protected'))
      state.buildings.splice(index, 1)
      money(state, Math.floor(def.price * .22))
      const salvage = Object.fromEntries(Object.entries(def.materials).map(([id, n]) => [id, Math.floor(n / 3)]))
      if (byCount(state.bag) + byCount(salvage) <= storage(state)) updateBag(state, salvage)
      state.population = Math.min(state.population, Math.max(2, cityStats(state).housing))
      outcome = result(true, msg('feedback.removed', { building: label('buildings', def.id, 'name') }))
    }
    if (outcome.ok) { this.refresh(); this.updateSchedule(true) }
    return outcome
  }
  useTool(tool: Tool, point: Point) {
    const outcome = farmAction(this.world, this.state, tool, point)
    if (outcome.ok) { this.action = { tool, target: point }; this.refresh() }
    return outcome
  }
  exchange(id: string, quantity: number, direction: 'buy' | 'sell') {
    const outcome = trade(this.state, id, quantity, direction)
    if (outcome.ok) {
      count(this.state, 'trade', quantity, id)
      if (direction === 'sell') this.state.counters.sold = (this.state.counters.sold ?? 0) + quantity
      this.refresh()
    }
    return outcome
  }
  eat(id: string) {
    const item = this.state.content.items.find(entry => entry.id === id)
    if (!item?.energy || !this.state.bag[id]) return result(false, msg('feedback.cannotEat'))
    if (this.state.player.energy === 100) return result(false, msg('feedback.fullEnergy'))
    this.state.player.energy = Math.min(100, this.state.player.energy + item.energy)
    updateBag(this.state, { [id]: -1 })
    return result(true, msg('feedback.ate', { item: label('items', item.id, 'name') }))
  }
  visitFacility(uid: string, service: 'care' | 'grant') {
    const state = this.state
    const building = state.buildings.find(entry => entry.uid === uid)
    const def = building && findBuilding(state, building.kind)
    if (!building || building.condition < 40 || (service === 'care' ? def?.art !== 'clinic' : def?.art !== 'hall')) return result(false, msg('feedback.serviceUnavailable'))
    const previous = state.counters['service:' + service] ?? 0
    const price = service === 'care' ? [{ gold: -55, energy: 60 }] : [{ gold: 210, items: { food: -6 }, satisfaction: 3 }]
    if (service === 'care' && state.player.energy >= 100) return result(false, msg('feedback.fullEnergy'))
    if (previous && state.day - previous < (service === 'care' ? 1 : 7)) return result(false, service === 'care' ? msg('feedback.careRepeat') : msg('feedback.grantRepeat', { day: previous + 7 }))
    if (!canApply(state, price)) return result(false, msg(service === 'care' ? 'feedback.careCost' : 'feedback.grantCost'))
    state.counters['service:' + service] = state.day
    applyEffects(state, price)
    this.refresh()
    return result(true, msg(service === 'care' ? 'feedback.care' : 'feedback.grant'))
  }
  converse(id: string, index: number) {
    const npc = this.state.content.npcs.find(entry => entry.id === id)
    const story = this.state.content.stories.find(story => story.id === npc?.story)
    const choice = story?.choices[index]
    if (!story || !choice) return result(false, msg('feedback.noTalk'))
    const reply = label('stories', story.id, 'choices.' + index + '.reply', choice.reply)
    const key = 'talk-' + id + '-' + this.state.day
    if (this.state.counters[key]) return result(true, reply)
    if (choice.effects && !canApply(this.state, choice.effects)) return result(false, msg('feedback.dialogueSupplies'))
    this.state.counters[key] = 1
    applyEffects(this.state, choice.effects ?? [])
    this.refresh()
    return result(true, reply)
  }
  meet(id: string) {
    if (!this.state.counters['visit:' + id]) count(this.state, 'visit', 1, id)
    this.state.counters.talked = (this.state.counters.talked ?? 0) + 1
    advanceTutorial(this.state)
    announceReadyQuests(this.state)
  }
  near(): Interaction | undefined {
    const focus = this.state.player
    const candidates: { target: Interaction; distance: number }[] = []
    for (const npc of this.state.content.npcs) {
      const actor = this.actors[npc.id]
      if (!actor) continue
      const distance = Math.hypot(focus.x - actor.x, focus.y - actor.y)
      if (distance < 1.5) candidates.push({ distance, target: { type: 'npc', id: npc.id, name: label('npcs', npc.id, 'name'), x: actor.x, y: actor.y } })
    }
    for (const b of this.state.buildings) {
      const def = findBuilding(this.state, b.kind)
      if (!def || def.art === 'road') continue
      const x = b.x + def.width / 2
      const y = b.y + def.height - .25
      const distance = Math.hypot(focus.x - x, focus.y - y)
      if (distance < 1.9) candidates.push({ distance, target: { type: 'building', id: b.uid, name: label('buildings', def.id, 'name'), x, y } })
    }
    return candidates.sort((a, b) => a.distance - b.distance)[0]?.target
  }
  faceTile() {
    const player = this.state.player
    const delta: Record<Direction, Point> = { down: { x: 0, y: .85 }, up: { x: 0, y: -.85 }, left: { x: -.85, y: 0 }, right: { x: .85, y: 0 } }
    return { x: Math.floor(player.x + delta[player.direction].x), y: Math.floor(player.y + delta[player.direction].y) }
  }
  setSpeed(speed: Speed) { setClockSpeed(this.state, speed) }
  private updateSchedule(reset = false) {
    const state = this.state
    const block = state.minute < 420 ? 0 : state.minute < 660 ? 1 : state.minute < 920 ? 2 : state.minute < 1140 ? 3 : 0
    if (!reset && block === this.lastSchedule) return
    this.lastSchedule = block
    for (const npc of state.content.npcs) {
      const wanted = block > 0 ? npc.route[(block - 1) % npc.route.length] ?? npc.home : npc.home
      const base = defaultContent.npcs.find(entry => entry.id === npc.id)
      const authored = base && (base.home.x === wanted.x && base.home.y === wanted.y || base.route.some(point => point.x === wanted.x && point.y === wanted.y))
      const point = authored ? villagePoint(state.seed, state.worldVersion, wanted) : wanted
      const goal = { x: point.x + .5, y: point.y + .5 }
      const old = this.actors[npc.id]
      const origin = old ? { x: old.x, y: old.y } : safePosition(this.world, state, goal)
      const path = this.navigation.route(origin, goal, 3)
      this.actors[npc.id] = { ...origin, direction: old?.direction ?? 'down', walking: false, path, step: 0, schedule: block }
    }
    for (const id of Object.keys(this.actors)) if (!state.content.npcs.some(npc => npc.id === id)) delete this.actors[id]
  }
  private walkActors(delta: number) {
    for (const actor of Object.values(this.actors)) {
      const target = actor.path[actor.step]
      actor.walking = !!target
      if (!target) continue
      const dx = target.x - actor.x, dy = target.y - actor.y
      const distance = Math.hypot(dx, dy)
      const step = .0019 * delta
      actor.direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')
      const ratio = distance <= step ? 1 : step / distance
      const x = actor.x + dx * ratio, y = actor.y + dy * ratio
      if (!canStand(this.world, this.state, x, y)) { actor.path = []; actor.walking = false; continue }
      actor.x = x; actor.y = y
      if (ratio === 1) actor.step++
    }
  }
}
