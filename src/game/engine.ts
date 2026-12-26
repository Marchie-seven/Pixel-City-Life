import {questBadges} from './systems/questGuide'
import {jurisdiction} from './systems/districtLabor'
import {registerZoneWorld} from './systems/zones'
import {openUnits} from './systems/operations'
import {landing} from './systems/fishing'
import {fishery,marine} from '../data/fishing'
import {openFields} from './systems/fieldClimate'
import { orderFeed,animalDay,moveAnimals,pasture,syncAnimals } from './systems/animals'
import { isPen } from '../data/husbandry'
import { zoned as pastureZone } from './systems/zones'
import { scheduleShifts } from './systems/payroll'
import { defaultContent, DEFAULT_NAME } from '../data/content'
import { label, msg, type DisplayText } from '../types/localization'
import type { Building, Content, Direction, GameState, Interaction, Outcome, Point, Speed, Tool } from '../types/game'
import { climateWaters, forecast } from './systems/calendar'
import { buildCharge, buildCostCheck, byCount, findBuilding, money, promotion, settle, storage, trade, updateBag, upgrade, upgradeQuote } from './systems/economy'
import { farmAction, grow, irrigateWells } from './systems/farming'
import { announceReadyQuests, applyEffects, canApply, count, dawnNarrative, startMainQuest } from './systems/narrative'
import { advanceClock, setClockSpeed } from './systems/clock'
import { advanceTutorial, startTutorial } from './systems/tutorial'
import { recordNotice } from './systems/notices'
import { roadType, START, buildingAt, canStand, constructionObstacle, getTile, inBounds, key, propAt, region, safePosition, type World } from './world'

import {expandWorld,checkArrival} from './systems/frontier'
import {runRail} from './systems/rail'
import { DEFAULT_SEED, villagePoint, worldFor, type WorldType, type WorldVersion } from './generation'
import { Navigation } from './pathfinding'
import { legacyZones, zoned, zoneAt, homeGrade } from './systems/zones'
import { constructionBlocked, createConstruction, unspentMaterials } from './systems/construction'
import { clearLand, clearingMessage, clearingQuote, landCells } from './systems/landClearing'
import { entrance, footprint, type Orientation } from './footprint'
import { ResidentLife } from './systems/residents'
import { dawnRegion } from './systems/region'
import { hasTechnology, initialResearch, researchMinute, scholarIncome } from './systems/research'
import { debugEnabled, debugRules, stock } from './systems/debugRules'
import { Transport, initialLogistics } from './systems/transport'
import { emptyProduction, industryDay } from './systems/production'
import { addGovernance } from './systems/governance'
import { prosperity } from './systems/prosperity'
import { post, privatePayment, materialValue } from './systems/residentEconomy'
import { autonomousDay } from './systems/automation'
import { rehouse } from './systems/housing'

export { DEFAULT_SEED } from './generation'
export const DAY_START = 8 * 60
const STARTER_SUPPLIES = { wood: 64, stone: 36, food: 28, 'wheat-seed': 30, 'turnip-seed': 24, 'bean-seed': 6 } as const
const STARTER_BEDS = [[59, 66, 2], [60, 66, 1], [61, 66, 0], [59, 67, 2], [60, 67, 1], [61, 67, 0], [60, 68, 0]] as const
const result = (ok: boolean, text: DisplayText): Outcome => ({ ok, text })

export function createState(name = DEFAULT_NAME, seed = DEFAULT_SEED, content = defaultContent, worldVersion: WorldVersion = 1, worldType: WorldType = 'valley'): GameState {
  const anchor = (point: Point) => villagePoint(seed, worldVersion, point)
  const start = anchor(START)
  const state: GameState = {
    name, seed, worldVersion, worldType, pins: [], zones: [], zoneSerial: 1, zoneOverlay: true, production: emptyProduction(), logistics: initialLogistics(), governance: { points: 0, active: [], roadLinks: 0, appointed: false }, residents: {}, marketStock: {}, research: initialResearch(), rank: 0, region: {}, player: { ...start, direction: 'down', energy: 100 },
    day: 1, minute: DAY_START, speed: 1, weather: 'Clear', gold: 5000,
    bag: Object.fromEntries(Object.entries(STARTER_SUPPLIES).filter(([id]) => content.items.some(item => item.id === id))),
    buildings: [
      { uid: 'homestead', kind: 'cottage', x: 59, y: 59, level: 1, condition: 100, original: true },
      { uid: 'supply', kind: 'market', x: 66, y: 59, level: 1, condition: 100, original: true },
      ...(worldVersion >= 2 ? [
        { uid: 'village-guild', kind: 'builders-guild', x: 54, y: 64, level: 1, condition: 100, original: true },
        { uid: 'village-roads', kind: 'roadworks', x: 64, y: 59, level: 1, condition: 100, original: true },
        { uid: 'village-lodge', kind: 'cottage', x: 66, y: 67, level: 1, condition: 100 },
      ] : []),
      { uid: 'cooperative', kind: 'farm', x: 54, y: 66, level: 1, condition: 100 },
      { uid: 'riverside', kind: 'cottage', x: 66, y: 65, level: 1, condition: 100 },
    ].filter(entry => content.buildings.some(building => building.id === entry.kind)).map(entry => ({ ...entry, ...anchor(entry) })),
    plots: {}, depleted: {}, discovered: [region(start.x, start.y)], homes: {}, residentSerial: 1, autoManage: false, population: content.npcs.length, satisfaction: 72,
    stage: 0, reputation: 0, friendships: {}, counters: { explore: 1 }, quests: {}, flags: [],
    activeEvents: [], eventLog: [], ledger: [], dayIncome: 0, dayExpenses: 0, dayStock: {},
    serial: 1, selectedCrop: content.crops[0]?.id ?? '', content: structuredClone(content), priceEffects: [], equippedTool: 'hand',
    clockCarry: 0, resumeSpeed: 1, trackedQuest: null, notices: [],
    tutorial: startTutorial({ counters: {} }),
  }
  for (const [x, y, growth] of STARTER_BEDS) {
    const bed = anchor({ x, y })
    state.plots[key(bed.x, bed.y)] = { ...bed, crop: growth > 0 ? content.crops[0]?.id : undefined, watered: false, growth, planted: 1 }
  }
  state.zones = legacyZones(state)
  state.zoneSerial = state.zones.length + 1
  rehouse(state)
  state.dayStock = { ...state.bag, brick: 0 }
  dawnNarrative(state)
  state.trackedQuest = state.content.quests.find(quest => quest.type === 'main' && state.quests[quest.id]?.status === 'active')?.id ?? null
  return state
}

export class Valley {
  readonly world: World
  readonly state: GameState
  readonly navigation: Navigation
  readonly transport: Transport
  route: Point[] = []
  destination?: { point: Point; approach: number }
  private navigationKey = ''
  private roadKey = ''
  residents: ResidentLife
  readonly timings = { logicMs: 0, gameMinutes: 0, updates: 0 }
  get actors() { return this.residents.actors }
  revision = 0
  resourceRevision = 0
  moving = false
  action?: { tool: Tool; target: Point }

  constructor(state: GameState) {
    this.state = state
    this.world = worldFor(state.seed, state.worldVersion, state.worldType, !!state.village)
    expandWorld(this.world,state)
    registerZoneWorld(state,this.world)
    syncAnimals(state,this.world)
    openUnits(state)
    this.navigation = new Navigation(this.world, state)
    this.transport = new Transport(state, this.world)
    state.population = state.content.npcs.length
    rehouse(state)
    if(!state.rail?.aboard)Object.assign(state.player, safePosition(this.world, state, state.player))
    startMainQuest(state)
    this.residents = new ResidentLife(state, this.world, this.navigation)
  }
  refresh() {
    this.revision++
    const topology = this.state.day + ':' + this.state.buildings.map(b => b.uid + ':' + b.kind + ':' + b.x + ':' + b.y + ':' + (b.orientation ?? 0) + ':' + b.level + ':' + Number(!!b.construction) + ':' + Number(b.condition > 0)).join('/') + ':' + Object.keys(this.state.depleted).filter(where => this.world.props.get(where)?.kind === 'rock').join('/')
    if (this.navigationKey !== topology) {
      rehouse(this.state)
      this.state.governance.roadLinks = this.transport.connections().filter(entry => entry.route).length
      syncAnimals(this.state,this.world)
      openUnits(this.state)
      this.navigationKey = topology
      this.navigation.invalidate()
      const roads = this.state.buildings.filter(b => findBuilding(this.state, b.kind)?.art === 'road')
        .map(b => b.kind + ':' + b.x + ':' + b.y + ':' + Number(!!b.construction) + ':' + Number(b.condition > 0)).join('/')
      if (roads !== this.roadKey) { this.roadKey = roads; this.navigation.roadVersion++ }
      if (this.destination) this.guide(this.destination.point, this.destination.approach)
    }
    this.residents.syncRoster()
    advanceTutorial(this.state)
    announceReadyQuests(this.state)
    const step = promotion(this.state)
    if (step !== undefined) { addGovernance(this.state, 3); recordNotice(this.state, 'stage', { amount: step }) }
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
    if (!magnitude||this.state.rail?.aboard) return
    const path = roadType(this.world, this.state, Math.floor(player.x), Math.floor(player.y))
    const step = delta * (path==='brick'?.0068:path==='lit'?.00615:path==='paved'?.0064:path ? .00575:.005)
    const nextX = player.x + dx / magnitude * step
    const nextY = player.y + dy / magnitude * step
    if (Math.abs(dx) > Math.abs(dy)) player.direction = dx > 0 ? 'right' : 'left'
    else player.direction = dy > 0 ? 'down' : 'up'
    if (canStand(this.world, this.state, nextX, player.y)) { this.moving ||= dx !== 0; player.x = nextX }
    if (canStand(this.world, this.state, player.x, nextY)) { this.moving ||= dy !== 0; player.y = nextY }
    if (Math.floor(player.x) !== startX || Math.floor(player.y) !== startY) {
      this.state.counters.movedCells = (this.state.counters.movedCells ?? 0) + 1
      advanceTutorial(this.state)
      if (this.destination) {
        const next = this.route[1]
        if (next && Math.floor(next.x) === Math.floor(player.x) && Math.floor(next.y) === Math.floor(player.y)) this.route = this.route.slice(1)
        else this.guide(this.destination.point, this.destination.approach)
      }
    }
    checkArrival(this.state)
    this.discoverRegion()
  }
  discoverRegion() {
    const {player}=this.state
    const cell = region(player.x, player.y)
    if (!this.state.discovered.includes(cell)) {
      this.state.discovered.push(cell)
      count(this.state, 'explore')
      this.revision++
      announceReadyQuests(this.state)
    }
  }
  tick(delta: number) {
    const rules = debugRules(this.state)
    const started = rules ? performance.now() : 0
    const revision = this.residents.revision
    const logistics = this.transport.revision
    const researchCount = this.state.research.unlocked.length
    let minutes = 0
    const changed = advanceClock(this.state, delta, () => {
      minutes++
      this.state.minute++
      if (this.state.minute >= 1440) this.nextDay(false)
      moveAnimals(this.state,this.world)
      this.residents.update()
      researchMinute(this.state)
      this.transport.step()
      if (rules?.pending && --rules.pending.remaining <= 0) {
        const { kind, at } = rules.pending
        rules.pending = undefined
        rules.constructionResult = this.build(kind, at.x, at.y)
      }
    }, step => {this.residents.walk(step);if(this.state.rail)runRail(this,step)}, rules?.rate)
    if (rules) { this.timings.logicMs = performance.now() - started; this.timings.gameMinutes = minutes; this.timings.updates++ }
    if (this.residents.revision !== revision || this.transport.revision !== logistics || this.state.research.unlocked.length !== researchCount) this.refresh()
    return changed
  }
  nextDay(rest = true) {
    const state = this.state
    if (!state.speed) return result(false, msg('feedback.resumeToSleep'))
    state.clockCarry = 0
    irrigateWells(state)
    const ripe = grow(state)
    scholarIncome(state)
    for (const building of state.buildings) {
      if (state.production.industries[building.uid]) industryDay(state, building.uid).expenses = (findBuilding(state, building.kind)?.upkeep ?? 0) * building.level
    }
    orderFeed(state)
    const finance = settle(state)
    animalDay(state,this.world)
    state.day++
    if(openFields(state.day)&&!openFields(state.day-1))this.residents.farms.thaw()
    state.marketStock = {}
    state.minute = rest ? DAY_START : 0
    if (rest) this.transport.step()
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
      if (prop && (state.plots[where] || buildingAt(state, prop.x, prop.y) || ['road', 'bridge'].includes(getTile(this.world, prop.x, prop.y)) || zoned(state, prop.x, prop.y) || Math.hypot(state.player.x - prop.x - .5, state.player.y - prop.y - .5) < .9)) state.depleted[where] = state.day + 1
      else delete state.depleted[where]
    }
    climateWaters(state)
    dawnNarrative(state)
    dawnRegion(state)
    this.refresh()
    this.residents.rebuild()
    autonomousDay(this)
    scheduleShifts(state)
    return result(true, msg('feedback.newDay', { day: state.day, weather: msg('weather.' + state.weather) }))
  }
  reloadResidents() { this.residents = new ResidentLife(this.state, this.world, this.navigation) }
  placement(kind: string, x: number, y: number, terrainOnly = false, orientation: Orientation = 0, commissioned = false, privateHome=false): Outcome {
    const state = this.state
    const def = findBuilding(state, kind)
    if(kind==='town-rail-station'){
      const district=state.realm?.places.find(p=>p.id===jurisdiction(state,{x,y}))
      if(!district||district.station)return result(false,'每个聚落限建一座火车站')
      if(orientation||y<3)return result(false,'车站朝南，北侧第三格为接轨点')
    }
    if (!def || kind.startsWith('town-rail-')&&kind!=='town-rail-station') return result(false, msg('feedback.unknownBlueprint'))
    if (!debugEnabled(state, 'ignoreLocks') && (def.office !== undefined && state.rank < def.office || def.prosperity !== undefined && prosperity(state, this.transport).score < def.prosperity)) return result(false, msg('alpha.buildCivic', { score: def.prosperity ?? 0, office: def.office ?? 1 }))
    if (!debugEnabled(state, 'ignoreLocks') && state.stage < def.stage) return result(false, msg('feedback.blueprintLocked'))
    if (!debugEnabled(state, 'ignoreLocks') && def.technology && !hasTechnology(state, def.technology)) return result(false, msg('living.buildResearch', { technology: msg('living.tech.' + def.technology) }))
    const staged = !debugEnabled(state, 'instantBuild')
    const blocksTravel = !def.walkable
    const { width, height } = footprint(def, orientation)
    if(fishery(kind)){
      const bank=landing(state,this.world,{x,y,kind},p=>this.navigation.canReach(state.player,p))
      if(!bank)return result(false,msg('fish.bank'))
    }
    if(isPen(kind)){
      const area=pasture(state,this.world,x,y,width,height)
      if(!area.road||area.grass.length<4)return result(false,msg('life.site'))
    }
    for (let py = y; py < y + height; py++) for (let px = x; px < x + width; px++) {
      const where = { x: px, y: py }
      if(isPen(kind)&&!pastureZone(state,px,py,'livestock'))return result(false,msg('life.site'))
      if (!inBounds(px, py)) return result(false, msg('district.outside', where))
      if(def.housing && (privateHome ? !zoned(state,px,py,'housing') || (zoneAt(state.zones,where)?.grade??1)!==homeGrade(kind) || zoned(state,px,py,'publicHousing') : zoned(state,px,py,'housing'))) return result(false,msg('finance.zoning'))
      const tile = getTile(this.world, px, py)
      if (tile === 'water') return result(false, msg('district.water', where))
      const occupied = buildingAt(state, px, py)
      const pave = kind === 'stone-road' && tile !== 'bridge' && (occupied?.kind === 'road' && !occupied.construction && state.buildings.includes(occupied) || tile === 'road' && !occupied)
      if (!pave && (tile === 'road' || tile === 'bridge')) return result(false, msg('district.existingRoad', where))
      if (!pave && !['grass', 'forest', 'soil'].includes(tile) && !((def.art === 'road'||marine(kind)) && tile === 'sand')) return result(false, msg('district.ground', where))
      if (occupied && !pave) return result(false, msg('district.building', where))
      if (state.plots[key(px, py)]) return result(false, msg('district.field', where))
      const prop = propAt(this.world, state, px, py)
      if (prop && constructionObstacle(prop.kind)) return result(false, msg(prop.kind === 'rock' ? 'district.stone' : 'clearing.obstacle', where))
      if (blocksTravel && Math.abs(state.player.x - px - .5) < .72 && Math.abs(state.player.y - py - .5) < .72) return result(false, msg('feedback.buildPlayer'))
      if (blocksTravel && (state.realm?.locals.some(n=>!n.ride&&Math.floor(n.x)===px&&Math.floor(n.y)===py) || Object.values(this.actors).some(actor => Math.floor(actor.x) === px && Math.floor(actor.y) === py))) return result(false, msg('feedback.buildNpc'))
    }
    return terrainOnly ? result(true, '') : buildCostCheck(state, def.price, staged ? {} : def.materials)
  }
  build(kind: string, x: number, y: number, orientation: Orientation = 0, commissioned = false, owner?: string) {
    const state = this.state
    const def = findBuilding(state, kind)
    if (!def) return result(false, msg('feedback.unknownBlueprint'))
    const staged = !!owner || !debugEnabled(state, 'instantBuild')
    const check = this.placement(kind, x, y, !!owner, orientation, commissioned, !!owner)
    if (!check.ok) return check
    const { width, height } = footprint(def, orientation)
    const clearing = clearingQuote(this.world, this.state, landCells(x, y, width, height))
    const waived = debugEnabled(state, 'freeBuild')
    const paid = waived || debugEnabled(state, 'gold') ? 0 : def.price
    let materialEscrow
    const former = owner && state.buildings.find(b=>b.owner===owner)
    if (owner) {
      const moving = former && state.realm && !former.construction && !former.original &&
        homeGrade(former.kind)<homeGrade(kind) &&
        !state.buildings.some(b=>b.owner===owner && b.construction)
      if (!def.housing || former && !moving) return result(false, msg('v041.privateFunds'))
      const rates = privatePayment(state, owner, def.price, def.materials)
      if (!rates) return result(false, msg('v041.privateFunds'))
      materialEscrow = rates
    } else if (staged) money(state, -paid)
    else buildCharge(state, def)
    const previousRoad = kind === 'stone-road' && buildingAt(this.state, x, y)
    if (previousRoad && previousRoad.kind === 'road') this.state.buildings = this.state.buildings.filter(b => b !== previousRoad)
    const overRoad = previousRoad && previousRoad.kind === 'road'
    this.state.buildings.push({ ...(owner ? { owner } : {}), uid: 'build-' + this.state.serial++, kind, x, y, level: 1, condition: staged ? 0 : 100, ...(orientation ? { orientation } : {}),
      ...(staged ? { construction: { ...createConstruction(def, waived && !owner, owner ? def.price : paid), ...(owner ? { prepaid: true as const, materialEscrow, ...(former ? {replaces:former.uid} : {}) } : {}), ...(overRoad ? { overRoad: true as const } : {}) } } : {}) })
    if(kind==='town-rail-station')state.realm!.places.find(p=>p.id===jurisdiction(state,{x,y}))!.station=state.buildings.at(-1)!.uid
    const recovery = clearLand(this.state, clearing)
    if (!staged) count(state, 'build', 1, kind)
    const stage = this.refresh()
    this.residents.rebuild()
    const building = label('buildings', def.id, 'name')
    const confirmation = staged ? msg('worksite.placed', { building }) : stage === undefined ? msg('feedback.built', { building }) : msg('feedback.builtPromoted', { building, stage: msg('stage.' + stage) })
    return result(true, clearingMessage(confirmation, recovery))
  }
  commissionHomeUpgrade(building: Building, owner: string) {
    const def = findBuilding(this.state, building.kind)
    if (!def?.housing || building.owner !== owner || building.construction || building.level >= 3) return false
    const quote = upgradeQuote(def, building.level)
    const materialEscrow = privatePayment(this.state, owner, quote.price, quote.materials)
    if (!materialEscrow) return false
    building.construction = { ...createConstruction({ ...def, materials: quote.materials }, false, quote.price), prepaid: true, materialEscrow, upgradeTo: building.level + 1 }
    this.refresh()
    return true
  }
  manage(uid: string, action: 'upgrade' | 'remove' | 'repair', defer = false) {
    const state = this.state
    const index = state.buildings.findIndex(entry => entry.uid === uid)
    const building = state.buildings[index]
    if (!building) return result(false, msg('feedback.chooseBuilding'))
    const def = findBuilding(state, building.kind)!
    if (action === 'upgrade' && building.kind.startsWith('town-rail-')) return result(false, msg('feedback.protected'))
    if (action !== 'repair' && (building.seller || building.owner && state.buildings.some(b=>b.construction?.replaces===uid))) return result(false, msg('projects.privateOnly'))
    if (building.construction && action !== 'remove') return constructionBlocked()
    let outcome: Outcome
    if (action === 'upgrade') {
      if (building.owner) return result(false, msg('projects.privateOnly'))
      if (!debugEnabled(state, 'instantBuild') && def.art !== 'road' && building.level < 3) {
        const cost = upgradeQuote(def, building.level)
        const check = buildCostCheck(state, cost.price, {})
        if (!check.ok) return check
        const free = debugEnabled(state, 'freeBuild')
        const paid = free || debugEnabled(state, 'gold') ? 0 : cost.price
        money(state, -paid)
        delete building.forSale
        building.construction = { ...createConstruction({ ...def, materials: cost.materials }, free, paid), upgradeTo: building.level + 1 }
        if (!defer) { this.refresh(); this.residents.rebuild() }
        return result(true, msg('worksite.placed', { building: label('buildings', def.id, 'name') }))
      }
      outcome = upgrade(state, building)
      if (outcome.ok) count(state, 'upgrade', 1, building.kind)
    } else if (action === 'repair') {
      if (building.condition === 100) return result(false, msg('feedback.goodCondition'))
      const fee = Math.max(8, Math.ceil(def.price * (100 - building.condition) / 340))
      if (state.gold < fee && !debugEnabled(state, 'gold') && !debugEnabled(state, 'freeBuild')) return result(false, msg('feedback.repairCost', { price: msg('ui.gold', { count: fee }) }))
      if (!debugEnabled(state, 'freeBuild')) money(state, -fee)
      building.condition = 100
      outcome = result(true, msg('feedback.repaired', { building: label('buildings', def.id, 'name') }))
    } else {
      if (!building.construction?.upgradeTo && state.units?.['site:'+uid]?.loan?.remaining) return result(false,msg('ops.outstanding'))
      if (building.original && !building.construction?.upgradeTo) return result(false, msg('feedback.protected'))
      const place=state.realm?.places.find(p=>p.station===uid)
      if(place){
        if(state.rail?.lines.some(l=>l.stops.includes(place.id))||Object.values(state.rail?.stores[place.id]??{}).some(Boolean))return result(false,'请先撤销线路并取回库存')
        delete place.station
      }
      this.transport.refund(uid)
      const order = building.construction
      if (order?.upgradeTo) delete building.construction
      else state.buildings.splice(index, 1)
      // A restored road leaves the count unchanged. Replace the array so
      // the footprint index cannot keep the cancelled paving site.
      if(building.under){
        if(state.realm&&building.under.uid.startsWith('region-')&&!building.under.uid.startsWith('region-'+state.realm.office+'-'))state.realm.lots.push(building.under)
        else state.buildings=[...state.buildings,building.under]
      }
      if (order?.overRoad) state.buildings = [...state.buildings, { uid: 'build-' + state.serial++, kind: 'road', level: 1, condition: 100, x: building.x, y: building.y }]
      const refund = order ? Math.floor(order.paid * (1 - order.progress / order.required)) : Math.floor(def.price * .22)
      if (building.owner) {
        const account = state.residents[building.owner]?.account
        const rates = order?.materialEscrow ?? {}
        const escrow = order ? materialValue(order.materials, rates) : 0
        const unused = order ? materialValue(unspentMaterials(order), rates) : 0
        if (account) {
          // Cancellation returns reserved funds. A completed home's compensation
          // is a real treasury transfer, never a second refund of the build fee.
          const compensation = order ? refund : Math.min(state.gold, refund, 1e9 - account.savings)
          if (!order) money(state, -compensation, true)
          post(account,state.day,'refund',Math.min(1e9-account.savings,compensation+unused))
        }
        money(state, escrow - unused)
        if (order?.prepaid) updateBag(state, unspentMaterials(order), 'transfer')
      } else money(state, refund)
      const salvage = order ? {} : Object.fromEntries(Object.entries(def.materials).map(([id, n]) => [id, Math.floor(n / 3)]))
      if (byCount(state.bag) + byCount(salvage) <= storage(state)) updateBag(state, salvage)
      if (building.bridge) Object.assign(state.player, safePosition(this.world, state, state.player))
      outcome = result(true, msg('feedback.removed', { building: label('buildings', def.id, 'name') }))
    }
    if (outcome.ok && !defer) { this.refresh(); this.residents.rebuild() }
    return outcome
  }
  useTool(tool: Tool, point: Point) {
    const outcome = farmAction(this.world, this.state, tool, point)
    if (outcome.ok && (tool === 'hand' || tool === 'hoe' || tool === 'pick')) this.resourceRevision++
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
    if (!item?.energy || !stock(this.state, id)) return result(false, msg('feedback.cannotEat'))
    if (this.state.player.energy === 100) return result(false, msg('feedback.fullEnergy'))
    this.state.player.energy = Math.min(100, this.state.player.energy + item.energy)
    updateBag(this.state, { [id]: -1 })
    return result(true, msg('feedback.ate', { item: label('items', item.id, 'name') }))
  }
  visitFacility(uid: string, service: 'care' | 'grant') {
    const state = this.state
    const building = state.buildings.find(entry => entry.uid === uid)
    const def = building && findBuilding(state, building.kind)
    if (!building || building.condition < 40 || (service === 'care' ? def?.art !== 'clinic' || def.id === 'fire-station' : def?.art !== 'hall')) return result(false, msg('feedback.serviceUnavailable'))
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
    this.residents.syncRoster()
    advanceTutorial(this.state)
    announceReadyQuests(this.state)
  }
  near(displayed?: Interaction): Interaction | undefined {
    if(this.state.rail?.aboard)return
    const focus = this.state.player
    const candidates: { target: Interaction; distance: number }[] = []
    // The HUD is sampled between frames. Give its still-visible target a brief interaction margin.
    const margin = (type: Interaction['type'], id: string) => displayed?.type === type && displayed.id === id ? .8 : 0
    for (const npc of this.residents.nearby(focus.x - 3, focus.y - 3, focus.x + 3, focus.y + 3)) {
      const actor = this.actors[npc.id]
      if (!actor||this.state.residents[npc.id]?.journey?.aboard) continue
      const distance = Math.hypot(focus.x - actor.x, focus.y - actor.y)
      if (distance < 1.5 + margin('npc', npc.id)) candidates.push({ distance, target: { type: 'npc', id: npc.id, name: label('npcs', npc.id, 'name'), x: actor.x, y: actor.y } })
    }
    for (const b of this.state.buildings) {
      if (b.x > focus.x + 3 || b.y > focus.y + 3 || b.kind === 'rail' || (b.kind.startsWith('town-rail-') && b.kind !== 'town-rail-station')) continue
      const def = findBuilding(this.state, b.kind)
      if (!def || def.art === 'road') continue
      const { x, y } = entrance(b, def)
      const distance = Math.hypot(focus.x - x, focus.y - y)
      if (distance < 1.9 + margin('building', b.uid)) {
        const station = b.kind==='town-rail-station' && this.state.realm?.places.find(p=>p.station===b.uid)
        const name=station?station.name+'站':label('buildings',def.id,'name')
        candidates.push({distance,target:{type:'building',id:b.uid,name,x,y}})
      }
    }
    candidates.sort((a,b)=>a.distance-b.distance)
    const first=candidates[0]?.target
    if(first?.type!=='npc'||candidates.length<2)return first
    const badges=questBadges(this.state)
    const tracked=this.state.content.quests.find(q=>q.id===this.state.trackedQuest)?.giver
    return candidates.find(c=>c.target.type==='npc'&&c.target.id===tracked)?.target
      ?? candidates.find(c=>c.target.type==='npc'&&badges[c.target.id]==='submit')?.target
      ?? candidates.find(c=>c.target.type==='npc'&&badges[c.target.id])?.target
      ?? first
  }
  faceTile() {
    const player = this.state.player
    const delta: Record<Direction, Point> = { down: { x: 0, y: .85 }, up: { x: 0, y: -.85 }, left: { x: -.85, y: 0 }, right: { x: .85, y: 0 } }
    return { x: Math.floor(player.x + delta[player.direction].x), y: Math.floor(player.y + delta[player.direction].y) }
  }
  setSpeed(speed: Speed) { setClockSpeed(this.state, speed) }
}
