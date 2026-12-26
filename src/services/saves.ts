import {expandWorld,migrateTransfer} from '../game/systems/frontier'
import {retrofitStation} from '../game/systems/station'
import {backup,commitMigration,latestBackup} from './migrationBackup'
import {withTown} from '../data/town'
import {validLoan} from '../game/systems/loans'
import {withFishing} from '../data/fishing'
import { ages } from '../game/systems/animals'
import { isPen, ranches } from '../data/husbandry'
import { withHusbandry } from '../data/husbandry'
import { precipitation } from '../game/systems/calendar'
import type { GameState } from '../types/game'
import { errorText, LocalizedError, msg, type Message } from '../types/localization'
import { getTile, bridgeSize, WORLD_SIZE as MAP_SIZE, key, REGIONS } from '../game/world'
import { finite, object, resourceMap, validateContent, whole } from './content'
import { MINUTE_MS } from '../game/systems/clock'

import { worldFor, worldTypes } from '../game/generation'
import { activities, professions } from '../game/systems/residents'
import { withLivingContent } from '../data/living-content'
import { initialResearch, technology } from '../game/systems/research'
import { settlements } from '../game/systems/region'

import { withRegionalContent } from '../data/regional-content'
import { footprint, type Orientation } from '../game/footprint'
import { legacyZones, migrateGrades, validZones } from '../game/systems/zones'
import { withMinerals } from '../data/minerals'
import { regionalSave, validProduction } from './regional-saves'

import { addResidents, ROSTER_LIMIT } from '../game/systems/population'
import { withRoadworks } from '../data/update041'
import { careerReasons, WAGE_MINUTES, type CareerReason } from '../game/systems/career'
import { legacyWageUnits, newAccount } from '../game/systems/residentEconomy'
import { withPhaseTwo } from '../data/phaseTwo'
import { rehouse } from '../game/systems/housing'

// version stays at 11 for the historical envelope and its compatibility rules.
// Append one deterministic state upgrade per schema revision, in order.
export const SAVE_VERSION = 11
const migrations: readonly ((state:GameState)=>void)[] = [retrofitStation,migrateTransfer,migrateGrades]
export const SCHEMA_VERSION = migrations.length
export const SLOTS = [1, 2, 3] as const
export type Slot = typeof SLOTS[number]
export interface SavedGame { version: number; schemaVersion: number; state: GameState; savedAt: number; test?: true }
type SaveRow = SavedGame & { slot: Slot }
export interface SlotInfo { slot: Slot; savedAt?: number; name?: string; day?: number; error?: Message }

function invariant(valid: unknown, reason: string | Message): asserts valid {
  if (!valid) throw new LocalizedError(msg('save.invalid', { reason: typeof reason === 'string' ? msg('save.error.' + reason) : reason }))
}
const strings = (values: unknown) => Array.isArray(values) && values.every(value => typeof value === 'string' && value.length <= 2000)
const valuesFit = (values: unknown, test: (value: unknown) => boolean) => object(values) && Object.values(values).every(test)
const position = (input: unknown, fractional = false): input is Record<string, unknown> & { x: number; y: number } => object(input) && (fractional
  ? finite(input.x, 0, MAP_SIZE - .001) && finite(input.y, 0, MAP_SIZE - .001)
  : whole(input.x, 0, MAP_SIZE - 1) && whole(input.y, 0, MAP_SIZE - 1))
const gridKey = (value: string, limit: number) => /^\d+,\d+$/.test(value) && value.split(',').every(part => whole(Number(part), 0, limit - 1))

function schemaOf(input:Record<string,unknown>){
  const schema=input.schemaVersion===undefined?0:input.schemaVersion
  invariant(whole(schema,0,SCHEMA_VERSION),typeof schema==='number'&&schema>SCHEMA_VERSION?'newer':'version')
  return schema
}
export function needsMigration(input:unknown){
  return object(input)&&(schemaOf(input)<SCHEMA_VERSION||Number(input.version)<SAVE_VERSION)
}

export function decodeSave(input: unknown): SavedGame {
  // Older steps may edit nested data. Keep the caller's raw document immutable.
  const save=validateSave(needsMigration(input)?structuredClone(input):input)
  const from=save.schemaVersion
  for(let i=from;i<SCHEMA_VERSION;i++){
    migrations[i](save.state)
    save.schemaVersion=i+1
  }
  // Recheck cross references, footprints, homes and accounts before committing.
  return from<SCHEMA_VERSION?validateSave(save):save
}

function validateSave(input:unknown):SavedGame {
  invariant(object(input), 'document')
  const schemaVersion=schemaOf(input)
  const version = input.version
  invariant(version === 1 || version === 2 || version === 3 || version === 4 || version === 5 || version === 6 || version === 7 || version === 8 || version === 9 || version === 10 || version === SAVE_VERSION, typeof version === 'number' && version > SAVE_VERSION ? 'newer' : 'version')
  invariant(whole(input.savedAt, 0, Number.MAX_SAFE_INTEGER), 'timestamp')
  invariant(object(input.state), 'state')
  invariant(input.test === undefined || input.test === true, msg('dev.saveIsolation'))
  const state = {...input.state, buildings:Array.isArray(input.state.buildings)?structuredClone(input.state.buildings):input.state.buildings} as Record<string,unknown>
  invariant(state.departing===undefined || state.departing===true && (state.rank===2 || state.rank===1 && object(state.realm)&&object(state.realm.transfer)) && !state.village,'state')
  if(state.village!==undefined){
    invariant(object(state.village)&&state.village.village===undefined&&state.village.departing===undefined&&whole(state.rank,2,5),'state')
    state.village=validateSave({version,schemaVersion,savedAt:input.savedAt,state:state.village}).state
  }
  invariant(typeof state.name === 'string' && state.name.trim().length && state.name.length <= 42, 'name')
  invariant(typeof state.seed === 'string' && state.seed.trim().length && state.seed.length <= 80, 'seed')
  invariant(position(state.player, true) && object(state.player) && finite(state.player.energy, 0, 100) && ['up', 'down', 'left', 'right'].includes(String(state.player.direction)), 'player')
  invariant(state.units===undefined || object(state.units) && Object.entries(state.units).every(([k,u])=>
    /^(public|public:.+|legacy|escrow|site:.+)$/.test(k) && object(u) && validLoan(u.loan) && (u.rejectedDay===undefined||whole(u.rejectedDay,1,1e9)) && ['capital','pendingCapital','maintenance'].every(f=>u[f]===undefined||whole(u[f],0,1e9)) && ['balance','income','wages','startup','history','days','average','debt','transfer'].every(f=>whole(u[f],0,Number.MAX_SAFE_INTEGER))), 'unit accounts')
  invariant(whole(state.day, 1, 1000000) && whole(state.minute, 0, 1439) && [0, 1, 2, 4].includes(Number(state.speed)) && typeof state.speed === 'number' && ['Clear', 'Cloudy', 'Rain', 'Snow'].includes(String(state.weather)), 'calendar')
  invariant(state.fisheries===undefined||object(state.fisheries)&&Object.entries(state.fisheries).every(([id,v])=>
    /^(sea|lake|river)-(?:[0-9]|1[0-5])-(?:[0-9]|1[0-5])$/.test(id)&&object(v)&&whole(v.day,1)&&whole(v.remaining,0,80)),'state')
  const ecology=state.ecology
  if(ecology!==undefined){
    invariant(object(ecology)&&Array.isArray(ecology.animals)&&object(ecology.pens)
      &&whole(ecology.serial)&&whole(ecology.lastDay)&&ecology.animals.length<=MAP_SIZE**2,'state')
    const ids=new Set<number>(),sizes=new Map<string,number>()
    for(const [uid,p] of Object.entries(ecology.pens)){
      invariant(object(p)&&typeof p.kind==='string'&&isPen(p.kind)&&typeof p.short==='boolean'
        &&['feed','consumed','cared','spent','lastCost','lastUsed'].every(k=>whole(p[k])),'state')
      sizes.set(uid,ranches[p.kind].capacity)
    }
    for(const a of ecology.animals){
      invariant(position(a)&&typeof a.species==='string'&&Object.hasOwn(ages,a.species)
        &&typeof a.id==='number'&&whole(a.id,1,Number(ecology.serial))&&!ids.has(a.id)
        &&whole(a.age)&&whole(a.cooldown)&&whole(a.hunger,0,100)&&whole(a.health,1,100)
        &&['roam','graze','rest'].includes(String(a.activity))
        &&(a.from===undefined||position(a.from))&&(a.moved===undefined||whole(a.moved,0,2e9)),'state')
      ids.add(a.id)
      if(a.pen!==undefined){
        invariant(typeof a.pen==='string'&&(sizes.get(a.pen)??0)>0,'state')
        sizes.set(a.pen,sizes.get(a.pen)!-1)
      }else invariant(['deer','rabbit','boar'].includes(a.species),'state')
    }
  }
  const validated = validateContent(state.content)
  invariant(validated.data, validated.issues[0] ?? 'content')
  const previousContent = state.research === undefined ? withLivingContent(validated.data) : validated.data
  const legacyContent = version < 4 ? withRegionalContent(previousContent) : version < 5 ? withMinerals(previousContent) : previousContent
  const phaseTwo = version < 9 ? withPhaseTwo(legacyContent) : legacyContent
  const content = withTown(withFishing(withHusbandry(version < 10 ? withRoadworks(phaseTwo) : phaseTwo)),Array.isArray(state.buildings)?state.buildings:[])
  const npcIds = new Set(content.npcs.map(npc => npc.id))
  const itemIds = new Set(content.items.map(item => item.id))
  const cropIds = new Set(content.crops.map(crop => crop.id))
  const buildingDefs = new Map(content.buildings.map(building => [building.id, building]))
  const questIds = new Set(content.quests.map(quest => quest.id))
  const eventIds = new Set(content.events.map(event => event.id))
  invariant(resourceMap(state.bag) && Object.keys(state.bag as object).every(id => itemIds.has(id)), 'bag')
  invariant(['gold', 'population', 'reputation', 'dayIncome', 'dayExpenses'].every(field => whole(state[field])) && whole(state.stage, 0, 4) && whole(state.satisfaction, 0, 100) && whole(state.serial, 1), 'statistics')
  invariant(typeof state.selectedCrop === 'string' && cropIds.has(state.selectedCrop), 'seeds')
  const occupied = new Set<string>()
  const buildingIds = new Set<string>()
  const owners = new Map<string,string>()
  const relocations = new Map<string,string>()
  invariant(Array.isArray(state.buildings) && state.buildings.length <= MAP_SIZE * MAP_SIZE, 'buildings')
  for (const building of state.buildings) {
    invariant(object(building) && position(building) && typeof building.uid === 'string' && !buildingIds.has(building.uid) && typeof building.kind === 'string' && whole(building.level, 1, 3) && whole(building.condition, 0, 100) && (building.original === undefined || typeof building.original === 'boolean'), 'building')
    const def = buildingDefs.get(building.kind)
    invariant((building.suspended===undefined||typeof building.suspended==='boolean')&&
      (building.widened===undefined||building.widened===true&&def?.art==='road'&&!building.bridge),'operation flags')
    invariant(def && (building.orientation === undefined || whole(building.orientation, 0, 3)), 'footprint')
    invariant((building.name === undefined || typeof building.name === 'string' && building.name.trim().length > 0 && building.name.length <= 42)
      && (building.workZone === undefined || whole(building.workZone, 1)) && (building.recipe === undefined || building.recipe === 'tools' && building.kind === 'workshop'), 'building')
    invariant(building.under===undefined||building.kind==='rail'&&object(building.under)&&building.under.x===building.x&&building.under.y===building.y&&typeof building.under.uid==='string'&&['road','stone-road','town-lamps','brick-road'].includes(String(building.under.kind))&&!building.under.construction&&!building.under.bridge,'building')
    const project = building.construction
    invariant(building.seller === undefined || def.housing>0 && !building.owner && building.forSale===true && typeof building.seller==="string" && npcIds.has(building.seller), "building")
    if(object(project) && project.replaces!==undefined){
      invariant(typeof building.owner==='string' && typeof project.replaces==='string' && project.prepaid===true &&
        !project.upgradeTo && ['town-terrace','town-flats','apartment'].includes(building.kind) && !relocations.has(building.owner),'building')
      relocations.set(building.owner,project.replaces)
    }else if(building.owner!==undefined){
      invariant(def.housing>0 && typeof building.owner==='string' && npcIds.has(building.owner) && !owners.has(building.owner),'building')
      owners.set(building.owner,building.uid)
    }
    invariant(project === undefined || object(project)
      && (project.upgradeTo === undefined ? building.condition === 0 && building.level === 1 && !building.original
        : (!building.owner || project.prepaid === true) && whole(project.upgradeTo, 2, 3) && project.upgradeTo === Number(building.level) + 1)
      && (project.prepaid === undefined || project.prepaid === true && !!building.owner)
      && (project.delivered === undefined || typeof project.delivered === "boolean")
      && (project.materialEscrow === undefined || project.prepaid === true && resourceMap(project.materialEscrow))
      && (project.overRoad === undefined || project.overRoad === true && building.kind === 'stone-road')
      && whole(project.required, 100, 100_000_000) && project.required % 4 === 0 && whole(project.progress, 0, project.required - 1)
      && whole(project.paid, 0, 1_000_000) && resourceMap(project.materials) && Object.keys(project.materials as object).every(id => itemIds.has(id)), msg('worksite.invalidSave'))
    const span = building.bridge
    invariant(span === undefined || (building.kind === 'road'||building.kind==='rail') && object(span) && ['x','y'].includes(String(span.axis)) && whole(span.length, 1, 94), 'bridge')
    invariant(building.forSale === undefined || def.housing > 0 && typeof building.forSale === 'boolean', 'listing')
    const { width, height } = span ? bridgeSize(span as { axis: 'x' | 'y'; length: number }) : footprint(def, building.orientation as Orientation | undefined)
    invariant(building.x + width <= MAP_SIZE && building.y + height <= MAP_SIZE, 'footprint')
    buildingIds.add(building.uid)
    for (let y = building.y; y < building.y + height; y++) for (let x = building.x; x < building.x + width; x++) {
      const coordinate = key(x, y)
      invariant(!occupied.has(coordinate), 'overlap')
      occupied.add(coordinate)
    }
  }
  for(const [owner,uid] of relocations)invariant(owners.get(owner)===uid,'building')
  invariant(object(state.plots) && Object.entries(state.plots).every(([coordinate, plot]) => object(plot) && position(plot) && coordinate === key(plot.x, plot.y) && !occupied.has(coordinate) && finite(plot.growth, 0, 1e8) && whole(plot.planted, 1) && typeof plot.watered === 'boolean' && (plot.cultivated === undefined || plot.cultivated === true) && (plot.crop === undefined || typeof plot.crop === 'string' && cropIds.has(plot.crop))), 'garden')
  invariant(state.clearedVegetation === undefined || object(state.clearedVegetation) && Object.keys(state.clearedVegetation).length <= MAP_SIZE ** 2
    && Object.entries(state.clearedVegetation).every(([coordinate, removed]) => gridKey(coordinate, MAP_SIZE) && removed === true), msg('clearing.invalidSave'))
  invariant(object(state.depleted) && Object.entries(state.depleted).every(([coordinate, day]) => gridKey(coordinate, MAP_SIZE) && whole(day, 1)), 'depleted')
  invariant(Array.isArray(state.discovered) && state.discovered.every(r => typeof r === 'string' && gridKey(r, REGIONS)), 'exploration')
  invariant(strings(state.flags) && valuesFit(state.friendships, value => whole(value, 0, 100)) && valuesFit(state.counters, value => whole(value)), 'flags')
  const questStatus = (value: unknown) => object(value) && ['active', 'complete'].includes(String(value.status)) && valuesFit(value.start, v => whole(v)) && whole(value.day, 1)
  invariant(object(state.quests) && Object.entries(state.quests).every(([id, status]) => questIds.has(id) && questStatus(status)), 'quests')
  invariant(Array.isArray(state.activeEvents) && state.activeEvents.every(e => object(e) && typeof e.id === 'string' && eventIds.has(e.id) && whole(e.day, 1) && whole(e.expires, Number(e.day) + 1) && (e.choice === undefined || whole(e.choice, 0, (content.events.find(event => event.id === e.id)?.choices.length ?? 1) - 1))), 'events')
  invariant(Array.isArray(state.eventLog) && state.eventLog.every(e => object(e) && whole(e.day, 1) && typeof e.id === 'string' && typeof e.text === 'string'), 'eventLog')
  invariant(resourceMap(state.dayStock) && Array.isArray(state.ledger) && state.ledger.length <= 40 && state.ledger.every(entry => object(entry) && whole(entry.day, 1) && whole(entry.income) && whole(entry.expenses) && whole(entry.gold) && resourceMap(entry.resources) && resourceMap(entry.changes, true) && (entry.production === undefined || validProduction(entry.production)) && (entry.quotes === undefined || valuesFit(entry.quotes, quote => object(quote) && whole(quote.buy) && whole(quote.sell)))), 'ledger')
  invariant(Array.isArray(state.priceEffects) && state.priceEffects.every(effect => object(effect) && finite(effect.multiplier, .25, 3) && whole(effect.expires, 1)), 'prices')
  const tool = state.equippedTool ?? 'hand'
  invariant(typeof tool === 'string' && ['hand', 'hoe', 'seeds', 'water', 'sickle', 'axe', 'pick'].includes(tool), 'tool')
  const experience = version === 1 ? {
    clockCarry: 0, resumeSpeed: state.speed || 1,
    trackedQuest: content.quests.find(quest => {
      const progress = object(state.quests) ? state.quests[quest.id] : undefined
      return quest.type === 'main' && object(progress) && progress.status === 'active'
    })?.id ?? null,
    tutorial: { status: 'skipped', step: 0, baseline: {} }, notices: [],
  } : state
  invariant(finite(experience.clockCarry, 0, MINUTE_MS) && experience.clockCarry < MINUTE_MS && [1, 2, 4].includes(Number(experience.resumeSpeed)) && typeof experience.resumeSpeed === 'number', 'calendar')
  invariant(experience.trackedQuest === null || typeof experience.trackedQuest === 'string' && questIds.has(experience.trackedQuest), 'quests')
  const tutorial = experience.tutorial
  invariant(object(tutorial) && ['active', 'complete', 'skipped'].includes(String(tutorial.status)) && whole(tutorial.step, 0, 10) && valuesFit(tutorial.baseline, value => whole(value)), 'tutorial')
  const notices = experience.notices
  invariant(Array.isArray(notices) && notices.length <= 72 && notices.every(notice => object(notice)
    && whole(notice.day, 1) && whole(notice.minute, 0, 1440)
    && ['migration', 'stage', 'quest', 'ready', 'ripe', 'supplies', 'finance', 'event', 'research', 'appointment', 'regional', 'construction'].includes(String(notice.kind))
    && (notice.subject === undefined || typeof notice.subject === 'string' && notice.subject.length <= 48)
    && (notice.amount === undefined || whole(notice.amount))), 'notices')
  const map = version < 3 ? { worldVersion: 1, worldType: 'valley', pins: [] } : state
  invariant((map.worldVersion === 1 || map.worldVersion === 2 || map.worldVersion === 3 || map.worldVersion === 4 || map.worldVersion === 5 || map.worldVersion === 6 || map.worldVersion === 7) && worldTypes.some(type => type === map.worldType)
    && Array.isArray(map.pins) && map.pins.length <= 24 && map.pins.every(pin => position(pin)), 'exploration')
  const marketStock = state.marketStock ?? {}
  invariant(resourceMap(marketStock) && Object.entries(marketStock as object).every(([id, count]) => itemIds.has(id) && whole(count, 0, 100)), 'marketStock')
  const residents = structuredClone(state.residents ?? {})
  invariant(object(residents) && Object.entries(residents).every(([id, person]) => npcIds.has(id)
    && position(person, true) && ['up', 'down', 'left', 'right'].includes(String(person.direction))
    && (person.profession === null || professions.some(role => role === person.profession))
    && (person.workplace === null || typeof person.workplace === 'string' && buildingIds.has(person.workplace))
    && (person.shopping===undefined||whole(person.shopping))
    && (person.life===undefined||object(person.life)&&whole(person.life.health,0,100)&&whole(person.life.day)
      &&whole(person.life.spent)&&['heated','fed','winter'].every(k=>typeof (person.life as Record<string,unknown>)[k]==='boolean'))
    && activities.some(activity => activity === person.activity) && finite(person.hunger, 0, 100)
    && finite(person.fatigue, 0, 100) && finite(person.satisfaction, 0, 100) && resourceMap(person.cargo)
    && Object.keys(person.cargo as object).every(item => itemIds.has(item)) && whole(person.lastWork) && whole(person.lastMeal) && whole(person.lastShop) && (person.training === undefined || whole(person.training, 0, 3)) && (person.produced === undefined || resourceMap(person.produced))
    && (person.paidShift===undefined||whole(person.paidShift,0,WAGE_MINUTES))
    && (person.account === undefined || object(person.account) && whole(person.account.savings) && whole(person.account.workedMinutes, 0, 1440)
      && whole(person.account.lastWage)
      && (person.account.lateDays===undefined||whole(person.account.lateDays))
      && (person.account.roleDebt===undefined||valuesFit(person.account.roleDebt,n=>whole(n)))
      && (person.account.shiftRoles===undefined||valuesFit(person.account.shiftRoles,r=>typeof r==='string'))
      && [person.account.sources,person.account.arrears,person.account.fractions].every(map=>map===undefined || object(map) && Object.entries(map).every(([k,v])=>/^(public|public:.+|legacy|escrow|site:.+)$/.test(k) && whole(v)))
      && (person.account.fractions===undefined || object(person.account.fractions) && Object.values(person.account.fractions).every(v=>whole(v,0,WAGE_MINUTES-1)))
      && [person.account.lastSettlement,person.account.moved].every(n=>n===undefined||whole(n))
      && (person.account.history===undefined || Array.isArray(person.account.history) && person.account.history.length<=12 && person.account.history.every(row=>object(row)&&whole(row.day)&&whole(row.amount,-1e9)&&['resale','ticket','food','goods','purchase','commission','refund','wage'].includes(String(row.kind)))) && whole(person.account.lifetimeWages)
      && (person.account.wageUnits === undefined || whole(person.account.wageUnits, 0, WAGE_MINUTES * 65)))
    && (person.idleDays===undefined||whole(person.idleDays,0,1000000))
    && (person.previousJobs===undefined||Array.isArray(person.previousJobs)&&person.previousJobs.length<=6&&person.previousJobs.every(j=>object(j)&&whole(j.day,1,1000000)&&professions.includes(j.role as typeof professions[number])))
    && (person.career === undefined || object(person.career) && whole(person.career.reviewed, 0, 1000000)
      && whole(person.career.changed, 0, 1000000) && careerReasons.includes(person.career.reason as CareerReason))
    && (person.manualJob === undefined || typeof person.manualJob === 'boolean') && (person.workExperience === undefined || whole(person.workExperience, 0, 100000))
    && (person.labor === undefined || object(person.labor) && typeof person.labor.target === 'string' && person.labor.target.length <= 220
      && (person.labor.managedMinutes === undefined || whole(person.labor.managedMinutes, 0, 120))
      && whole(person.labor.points, 0, 1_000_000) && whole(person.labor.stretch, 0, 1440)
      && (person.labor.restUntil === undefined || whole(person.labor.restUntil, 0, 2e9)))), 'residents')
  const research = state.research ?? initialResearch()
  invariant(object(research) && whole(research.points, 0, 10000) && Array.isArray(research.unlocked) && Array.isArray(research.queue) && research.queue.length <= 3
    && [...research.unlocked, ...research.queue].every(id => !!technology(id))
    && new Set([...research.unlocked, ...research.queue]).size === research.unlocked.length + research.queue.length
    && whole(research.elapsed, 0, Math.max(0, (technology(research.queue[0])?.minutes ?? 1) - 1)), 'research')
  const rank = state.rank ?? 0, region = state.region ?? {}
  invariant(whole(rank, 0, 5), 'research')
  invariant(object(region) && Object.entries(region).every(([id, data]) => settlements.some(town => town.id === id)
    && object(data) && whole(data.relation, 0, 100) && whole(data.shipments, 0, 1000000)
    && whole(data.day, 1, Number(state.day)) && whole(data.received, 0, 60) && whole(data.sent, 0, 60)
    && whole(data.aid, 0, Number(state.day)) && whole(data.festival, 0, Number(state.day)) && whole(data.study, 0, Number(state.day))
    && (data.contract === undefined || object(data.contract) && whole(data.contract.period, 0, Math.floor((Number(state.day) - 1) / 5)) && typeof data.contract.delivered === 'boolean')), 'regional')
  const regional = regionalSave(state, Number(version) < 4, itemIds)
  invariant(regional, msg('alpha.saveInvalid'))
  const zones = version < 5 ? legacyZones({ ...state, content } as unknown as GameState) : state.zones
  invariant(validZones(zones), msg('district.invalidSave'))
  const biggestZone = Math.max(0, ...zones.map(zone => zone.id))
  const zoneSerial = version < 5 ? biggestZone + 1 : state.zoneSerial
  const zoneOverlay = version < 5 ? true : state.zoneOverlay
  invariant(whole(zoneSerial, biggestZone + 1) && typeof zoneOverlay === 'boolean', msg('district.invalidSave'))
  const homes = state.homes ?? {}
  const autoManage = state.autoManage ?? false
  invariant(typeof autoManage === 'boolean', 'statistics')
  const residentSerial = state.residentSerial ?? 1
  invariant(object(homes) && Object.keys(homes).length <= ROSTER_LIMIT && Object.values(homes).every(uid => typeof uid === 'string') && whole(residentSerial, 1), msg('housing.invalid'))
  if(state.realm!==undefined||state.rail!==undefined){
    const r=state.realm,rail=state.rail
    invariant(object(r)&&object(rail)&&Array.isArray(r.places)&&r.places.length<=64&&Array.isArray(r.locals)&&r.locals.length<=2200&&Array.isArray(r.lots)&&r.lots.length<=MAP_SIZE**2,'state')
    invariant(r.households===undefined || valuesFit(r.households,ids=>Array.isArray(ids)&&ids.length<=4&&ids.every(id=>npcIds.has(id))), 'residents')
    const places=new Set<string>()
    for(const p of r.places){
      invariant(object(p)&&position(p)&&typeof p.id==='string'&&/^[a-z][a-z0-9-]{0,31}$/.test(p.id)&&!places.has(p.id)&&typeof p.name==='string'&&(p.station===undefined||typeof p.station==='string'&&buildingIds.has(p.station)),'state')
      places.add(p.id)
    }
    invariant(places.has(String(r.office))&&(r.transfer===undefined||object(r.transfer)&&places.has(String(r.transfer.target))&&r.transfer.rank===2&&typeof r.transfer.reached==='boolean'),'state')
    for(const b of r.lots){
      invariant(object(b)&&position(b)&&typeof b.kind==='string'&&typeof b.uid==='string'&&!buildingIds.has(b.uid)&&whole(b.level,1,3),'building')
      const d=buildingDefs.get(b.kind)
      invariant(d&&b.x+d.width<=MAP_SIZE&&b.y+d.height<=MAP_SIZE,'footprint')
      buildingIds.add(b.uid)
      for(let x=b.x;x<b.x+d.width;x++)for(let y=b.y;y<b.y+d.height;y++){
        invariant(!occupied.has(key(x,y)),'overlap');occupied.add(key(x,y))
      }
    }
    const cargo=(data:unknown)=>resourceMap(data)&&Object.keys(data as object).every(k=>['wood','stone','food'].includes(k))
    invariant(Array.isArray(rail.lines)&&rail.lines.length<=128&&whole(rail.next,1)&&valuesFit(rail.stores,cargo)&&whole(rail.income)&&whole(rail.expenses)&&whole(rail.freight),'state')
    invariant(rail.ledgers===undefined||valuesFit(rail.ledgers,row=>object(row)&&whole(row.expenses)&&whole(row.tickets)), 'state')
    const ids=new Set<number>()
    for(const l of rail.lines){
      invariant(object(l)&&whole(l.id,1,rail.next-1)&&!ids.has(l.id)&&Array.isArray(l.stops)&&l.stops.length>=2&&l.stops.every((k:unknown)=>r.places instanceof Array&&r.places.some(p=>p.station&&p.id===k))
        &&new Set(l.stops).size===l.stops.length&&typeof l.paused==='boolean'&&typeof l.assigned==='boolean'
        &&whole(l.index,0,l.stops.length-1)&&(l.direction===1||l.direction===-1)&&l.stops[l.index+l.direction]
        &&whole(l.interval,5,720)&&finite(l.wait,0,720)&&finite(l.speed,0,2)&&Array.isArray(l.path)&&l.path.length<=MAP_SIZE**2
        &&l.path.every((p,i,a)=>position(p)&&(!i||Math.abs(p.x-a[i-1].x)+Math.abs(p.y-a[i-1].y)===1))
        &&finite(l.distance,0,Math.max(0,l.path.length-1))&&cargo(l.cargo)&&whole(l.passengers,0,12)&&whole(l.tickets)&&whole(l.expenses)
        &&(l.riders===undefined||Array.isArray(l.riders)&&l.riders.every(id=>npcIds.has(id))),'state')
      ids.add(l.id)
    }
    invariant(rail.aboard===undefined||whole(rail.aboard,1)&&ids.has(rail.aboard),'state')
    for(const person of Object.values(residents)){
      if(!object(person))continue
      const a=person.posting
      invariant(person.origin===undefined||places.has(String(person.origin)),'residents')
      invariant(a===undefined||object(a)&&[a.origin,a.work,a.living].every(k=>places.has(String(k)))&&whole(a.day,1)&&typeof a.bed==='string'&&typeof a.role==='string'&&['working','travelling','returning'].includes(String(a.status)),'residents')
      invariant(person.visit===undefined||object(person.visit)&&position(person.visit,true)&&whole(person.visit.until),'residents')
      const j=person.journey
      invariant(j===undefined||object(j)&&typeof j.aboard==='boolean'&&typeof j.from==='string'&&places.has(j.from)&&whole(j.line,1)&&(!j.aboard||ids.has(j.line)), 'residents')
      invariant(person.householdSize===undefined||whole(person.householdSize,1,100),'residents')
    }
    for(const n of r.locals)invariant(object(n)&&position(n,true)&&typeof n.id==='string'&&places.has(String(n.place))&&whole(n.wallet)&&Array.isArray(n.path)&&n.path.every(p=>position(p,true))&&(n.ride===undefined||ids.has(Number(n.ride))),'state')
  }
  const restored = { ...state, ...experience, ...regional, zones, zoneSerial, zoneOverlay, content: { ...content }, residents, marketStock, research, rank, region,
    worldVersion: map.worldVersion, worldType: map.worldType, pins: map.pins, equippedTool: tool, homes, residentSerial, autoManage } as unknown as GameState
  // Preserve v0.4.4 shortage notices emitted during the midnight settlement.
  restored.weather = precipitation(restored.day, restored.weather)
  restored.notices = restored.notices.map(n => n.minute === 1440 ? { ...n, day: n.day + 1, minute: 0 } : n)
  if (restored.buildings.some(b => b.bridge)) {
    const world = worldFor(restored.seed, restored.worldVersion, restored.worldType, !!restored.village)
    expandWorld(world,restored)
    for (const b of restored.buildings) if (b.bridge) {
      for (let i = -1; i <= b.bridge.length; i++) {
        const x = b.x + (b.bridge.axis === 'x' ? i : 0), y = b.y + (b.bridge.axis === 'y' ? i : 0)
        invariant(x >= 0 && x < MAP_SIZE && y >= 0 && y < MAP_SIZE &&
          (getTile(world, x, y) === 'water') === (i >= 0 && i < b.bridge.length), 'bridge')
      }
    }
  }
  for (const resident of Object.values(restored.residents)) {
    resident.account ??= newAccount()
    if (version < 11 && resident.account.workedMinutes) resident.account.wageUnits ??= legacyWageUnits(resident.account)
  }
  if (version < 9) for (const resident of Object.values(restored.residents)) if (resident.profession && resident.manualJob === undefined) resident.manualJob = true
  if (version < 8) addResidents(restored, Math.max(0, restored.population - restored.content.npcs.length))
  restored.population = restored.content.npcs.length
  rehouse(restored)
  return { version: SAVE_VERSION, schemaVersion, ...(input.test ? { test: true as const } : {}), state: restored, savedAt: input.savedAt }
}

export function encodeSave(state: GameState, test = false): SavedGame {
  return { version: SAVE_VERSION, schemaVersion:SCHEMA_VERSION, ...(test ? { test: true } : {}), savedAt: Date.now(), state: structuredClone(state) }
}

export interface SaveRepository {
  list(): Promise<SlotInfo[]>
  read(slot: Slot): Promise<SavedGame | undefined>
  write(slot: Slot, save: SavedGame): Promise<void>
  remove(slot: Slot): Promise<void>
}

// Any future transport can implement this interface using the same versioned documents.
export class IndexedSaveRepository implements SaveRepository {
  constructor(private database = 'pixel-city-life', private test = false) {}
  private check(save: SavedGame) {
    invariant((save.test === true) === this.test, msg('dev.saveIsolation'))
    return save
  }
  private open() {
    return new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.database, 1)
      request.onupgradeneeded = () => request.result.createObjectStore('slots', { keyPath: 'slot' })
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new LocalizedError(msg('save.error.dbOpen')))
      request.onblocked = () => reject(new LocalizedError(msg('save.error.dbBlocked')))
    })
  }
  private async run<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
    const db = await this.open()
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction('slots', mode)
        const request = operation(tx.objectStore('slots'))
        tx.oncomplete = () => resolve(request.result)
        tx.onabort = tx.onerror = () => reject(tx.error ?? request.error ?? new LocalizedError(msg('save.error.dbRequest')))
      })
    } finally { db.close() }
  }
  async list() {
    const saves: SaveRow[] = await this.run('readonly', store => store.getAll(IDBKeyRange.bound(SLOTS[0],SLOTS[SLOTS.length-1])))
    return SLOTS.map((slot): SlotInfo => {
      const row = saves.find(entry => entry.slot === slot)
      if (!row) return { slot }
      try {
        const save = this.check(validateSave(row))
        return { slot, name: save.state.name, day: save.state.day, savedAt: save.savedAt }
      } catch (error) { return { slot, error: errorText(error, 'save.unreadable') } }
    })
  }
  async read(slot: Slot) {
    const row = await this.run('readonly', store => store.get(slot))
    if(!row)return undefined
    this.check(row)
    if(!needsMigration(row))return this.check(decodeSave(row))
    const db=await this.open()
    try{
      await backup(db,'slots',slot,row)
      const save=this.check(decodeSave(row))
      await commitMigration(db,'slots',slot,row,{...save})
      return save
    }finally{db.close()}
  }
  async migrationBackup(slot:Slot){
    const db=await this.open()
    try{return await latestBackup(db,'slots',slot) as SaveRow|undefined}
    finally{db.close()}
  }
  async prepareImport(slot:Slot,input:unknown){
    invariant(object(input)&&(input.test===true)===this.test,msg('dev.saveIsolation'))
    if(needsMigration(input)){
      const db=await this.open()
      try{await backup(db,'slots','import-'+slot,input)}finally{db.close()}
    }
    return this.check(decodeSave(input))
  }
  async write(slot: Slot, save: SavedGame) {
    this.check(save)
    await this.run('readwrite', store => store.put({ ...save, slot }))
  }
  async remove(slot: Slot) {
    await this.run('readwrite', store => store.delete(slot))
  }
}

export function downloadJSON(filename: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
