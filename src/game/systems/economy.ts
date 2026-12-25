import {ages as livestockAges} from './animals'
import {serviceLoan} from './loans'
import {capacity as jobCapacity,operation} from './operations'
import { isPen } from '../../data/husbandry'
import { rationPlan, tagStock } from './supply'
import { openFields } from './fieldClimate'
import { breakthrough, populationLimit, STAGE_LIMITS } from './stageProgress'
import { migrationCapacity } from './migration'
import { addResidents, removeResidents, rosterSlots } from './population'
import { settleConsumption } from './consumption'
import { settleWages } from './residentEconomy'
import { rehouse } from './housing'
import { prosperity } from './prosperity'
import type { Building, BuildingDef, GameState, Outcome, Resources } from '../../types/game'
import { label, msg } from '../../types/localization'
import { managedIndustries } from '../../data/regional-content'
import { activePolicy, policyUpkeep } from './governance'
import { allocateInventory, emptyProduction, industryDay, logFlow, type Flow } from './production'
import { debugEnabled, debugRules, stock, unlimitedItem } from './debugRules'

export const stages = STAGE_LIMITS.map((cap, stage) => ({ population: stage === 0 ? 1 : STAGE_LIMITS[stage - 1], cap }))
export function findBuilding(state: GameState, kind: string) { return state.content.buildings.find(def => def.id === kind) }
export function byCount(resources: Resources) { return Object.values(resources).reduce((sum, n) => sum + n, 0) }
export function updateBag(state: Pick<GameState, 'bag'> & Partial<Pick<GameState, 'production'>>, changes: Resources, flow: Flow = 'usage', source?: string, unitPrice = 0, ignoreWaiver = false) {
  for (const [id, amount] of Object.entries(changes)) {
    if (amount < 0 && !ignoreWaiver && unlimitedItem(state, id)) continue
    const before = state.bag[id] ?? 0
    state.bag[id] = Math.max(0, Math.min(1e9, before + amount))
    if (state.production) {
      const difference = state.bag[id] - before
      if (difference < 0) allocateInventory(state as GameState, id, before, -difference, unitPrice)
      logFlow(state as GameState, id, difference, flow, source)
    }
    if (state.bag[id] === 0) delete state.bag[id]
  }
}
export function removeResources(state: Pick<GameState, 'bag'> & Partial<Pick<GameState, 'production'>>, resources: Resources, source?: string) {
  updateBag(state, Object.fromEntries(Object.entries(resources).map(([id, amount]) => [id, -amount])), 'usage', source)
}
export function money(state: GameState, delta: number, actual = false) {
  if (delta < 0 && !actual && debugEnabled(state, 'gold')) return
  const applied = Math.min(1e9 - state.gold, Math.max(-state.gold, Math.trunc(delta)))
  state.gold += applied
  if (applied > 0) state.dayIncome = Math.min(1e9, state.dayIncome + applied)
  else state.dayExpenses = Math.min(1e9, state.dayExpenses - applied)
}
export function cityStats(state: GameState) {
  let housing = 0, jobs = 0, amenities = 0, operating = 0, upkeep = 0, revenue = 0, power = 0
  for (const building of state.buildings) {
    const def = findBuilding(state, building.kind)
    if (!def || building.construction && !building.construction.upgradeTo) continue
    housing += def.housing * building.level
    jobs += jobCapacity(def,building.level)
    amenities += def.amenity * building.level * building.condition / 100
    if (def.art !== 'road' && !building.kind.startsWith('town-rail-')) operating++
    upkeep += def.upkeep * building.level
    if (building.kind === 'windmill') power += Math.floor(12 * building.level * building.condition / 100)
    revenue += def.revenue * building.level * building.condition / 100
  }
  const employed = Math.min(state.population, jobs)
  return { housing, jobs, amenities, operating, upkeep: Math.max(0, upkeep - power) + policyUpkeep(state), revenue: Math.round(revenue), employed, employment: state.population ? Math.round(employed / state.population * 100) : 0 }
}
export function storage(state: GameState) {
  if (debugRules(state)) return Number.POSITIVE_INFINITY
  return 280 + state.buildings.filter(b => !b.construction && findBuilding(state, b.kind)?.art === 'warehouse').reduce((sum, b) => sum + b.level * (b.kind==='fish-store'?100:220), 0)
}
export function storageSpace(state: GameState, used = byCount(state.bag)) {
  return Math.max(0, storage(state) - used)
}
const spend = (state: GameState, price: number, materials: Resources) => {
  money(state, -price)
  removeResources(state, materials)
}
export function costCheck(state: GameState, price: number, materials: Resources): Outcome {
  if (state.gold < price && !debugEnabled(state, 'gold')) return { ok: false, text: msg('feedback.needGold', { price: msg('ui.gold', { count: price }) }) }
  const missing = Object.entries(materials).filter(([id, amount]) => stock(state, id) < amount)
  return missing.length
    ? { ok: false, text: msg('feedback.needMaterials', { materials: missing.map(([id, amount]) => msg('ui.amount', { count: amount, name: label('items', id, 'name', state.content.items.find(item => item.id === id)?.name ?? id) })) }) }
    : { ok: true, text: '' }
}
export function buildCostCheck(state: GameState, price: number, materials: Resources): Outcome {
  return debugEnabled(state, 'freeBuild') ? { ok: true, text: '' } : costCheck(state, price, materials)
}
export function buildCharge(state: GameState, def: BuildingDef) { if (!debugEnabled(state, 'freeBuild')) spend(state, def.price, def.materials) }
export function upgradeQuote(def: BuildingDef, level: number) {
  return { price: Math.round(def.price * (.6 + level * .15)), materials: Object.fromEntries(Object.entries(def.materials).map(([id, count]) => [id, Math.ceil(count * (.5 + level * .3))])) }
}
export function upgrade(state: GameState, building: Building): Outcome {
  const def = findBuilding(state, building.kind)
  if (!def || building.construction || def.art === 'road' || building.level >= 3) return { ok: false, text: msg('feedback.upgradeLimit') }
  const cost = upgradeQuote(def, building.level)
  const check = buildCostCheck(state, cost.price, cost.materials)
  if (!check.ok) return check
  if (!debugEnabled(state, 'freeBuild')) spend(state, cost.price, cost.materials)
  building.level++
  building.condition = 100
  return { ok: true, text: msg('feedback.upgraded', { building: label('buildings', def.id, 'name'), level: building.level }) }
}
export function prices(state: GameState, id: string) {
  const item = state.content.items.find(entry => entry.id === id)
  if (!item) return { buy: 0, sell: 0 }
  const event = state.priceEffects.filter(entry => entry.expires > state.day).reduce((_, entry) => entry.multiplier, 1)
  const demand = id === 'food' || id === 'bread' ? state.population * .22 : 2 + state.stage
  const traded = (state.production.imports[id] ?? 0) - (state.production.exports[id] ?? 0)
  const produced = state.ledger.at(-1)?.production?.produced[id] ?? 0
  const pressure = Math.max(.72, Math.min(1.4, 1 + (demand + traded - produced) * .006 - Math.min(80, (state.bag[id] ?? 0) + stockOnHand(state, id)) * .003))
  // Purchases and sales share a stable spread even when the next unit moves the price.
  const buy = item.buy ? Math.max(2, Math.round(item.buy * event * pressure)) : 0
  const sell = item.sell ? Math.max(1, Math.round(item.sell * event * pressure * (activePolicy(state, 'trade') ? 1.1 : 1))) : 0
  return { buy, sell: buy ? Math.min(sell, Math.floor(buy * .69), Math.max(1, Math.floor(item.buy * event * .7))) : sell }
}
export const MAX_ORDER = 100
export function stockOnHand(state: GameState, id: string) {
  const item = state.content.items.find(entry => entry.id === id)
  if (!item) return 0
  const supplied = item.buy ? (id.endsWith('-seed') ? 80 : item.buy <= 25 ? 65 : 35) : 0
  return state.marketStock[id] ?? supplied
}
export function maxTrade(state: GameState, id: string, direction: 'buy' | 'sell') {
  const price = prices(state, id)[direction]
  if (price <= 0) return 0
  return Math.max(0, Math.min(MAX_ORDER, direction === 'buy'
    ? Math.min(stockOnHand(state, id), storageSpace(state), 1e9 - (state.bag[id] ?? 0), debugEnabled(state, 'gold') ? MAX_ORDER : Math.floor(state.gold / price))
    : Math.min(stock(state, id), Math.floor((1_000_000_000 - state.gold) / price))))
}
export function trade(state: GameState, id: string, quantity: number, direction: 'buy' | 'sell'): Outcome {
  const price = prices(state, id)[direction]
  if ((direction !== 'buy' && direction !== 'sell') || !price || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ORDER) return { ok: false, text: msg('feedback.itemUnavailable') }
  const available = stockOnHand(state, id)
  if (direction === 'buy') {
    if (quantity > available) return { ok: false, text: msg('living.marketEmpty') }
    if (quantity > Math.min(storageSpace(state), 1e9 - (state.bag[id] ?? 0))) return { ok: false, text: msg('feedback.storageFull') }
    if (state.gold < price * quantity && !debugEnabled(state, 'gold')) return { ok: false, text: msg('feedback.notEnoughGold') }
    money(state, -price * quantity)
    updateBag(state, { [id]: quantity }, 'trade')
    state.marketStock[id] = available - quantity
  } else {
    if (stock(state, id) < quantity) return { ok: false, text: msg('feedback.notEnoughToSell') }
    if (1_000_000_000 - state.gold < price * quantity) return { ok: false, text: msg('living.treasuryFull') }
    money(state, price * quantity)
    updateBag(state, { [id]: -quantity }, 'trade', undefined, price)
    state.marketStock[id] = Math.min(MAX_ORDER, available + quantity)
  }
  return { ok: true, text: msg(direction === 'buy' ? 'feedback.bought' : 'feedback.sold', { quantity, item: label('items', id, 'name') }) }
}
export function promotion(state: GameState) {
  if (breakthrough(state).next?.eligible) {
    state.stage++
    return state.stage
  }
}
export const MIGRATION_SATISFACTION = 62

// The council uses the same forecast the midnight settlement applies.
export const dailyRations = (population: number) => Math.max(1, Math.ceil(population / 3))
export function forecastTown(state: GameState) {
  const stats = cityStats(state)
  const foodRequired = dailyRations(state.population)
  const diet=rationPlan(state,foodRequired)
  const availableFood=diet.available
  const fed = availableFood >= foodRequired
  const inventory = { bag: { ...state.bag } }
  for(const [id,n] of Object.entries(diet.taken))updateBag(inventory,{[id]:-n})
  const staffing = stats.jobs ? .4 + .6 * stats.employed / stats.jobs : .4
  const capacity = storage(state)
  // Keep part of the store available for the next collection round.
  // Otherwise the nightly farm refill takes every slot freed by dinner.
  const activePens=new Set(state.ecology?.animals.flatMap(a=>a.pen?[a.pen]:[]))
  const collectionRoom=Math.min(Math.floor(capacity/10),activePens.size*6+state.buildings.filter(b=>operation(findBuilding(state,b.kind))?.role==='fisher'&&!b.construction).length*5)
  let sales = 0
  let idle = 0
  const operations: { exportFood?:number; staffed?:boolean; source: string; input: Resources; output: Resources; income: number; expenses: number }[] = []
  // Base farm contracts use the existing village staffing pool. Individual
  // field work (seed, tending and harvest) is accounted for separately.
  const contractPrice=prices(state,'food').sell
  let farmCrews=stats.employed
  const artisanSites = new Set(Object.values(state.residents).filter(person => person.profession === 'artisan').map(person => person.workplace))
  for (const building of state.buildings) {
    const def = findBuilding(state, building.kind)
    if (!def || building.condition <= 0 || building.construction && !building.construction.upgradeTo) continue
    if (managedIndustries.has(building.kind)) continue
    // The farmstead's field provisions and receipts pause together. Stored goods remain usable.
    if (building.suspended||def.operation==='recipe'||operation(def)?.role==='fisher'||isPen(building.kind) || building.kind === 'farm' && (!openFields(state.day)||farmCrews--<=0)) {
      operations.push({ staffed: true, source: building.uid, input: {}, output: {}, income: 0, expenses: def.upkeep * building.level })
      continue
    }
    const staffedIndustry = building.kind === 'sawmill' || building.kind === 'forge' || artisanSites.has(building.uid)
    if (staffedIndustry) {
      const earnings = def.revenue * building.level * building.condition / 100
      sales += earnings
      operations.push({staffed:true,source:building.uid,input:{},output:{},income:Math.round(earnings*staffing),expenses:def.upkeep*building.level})
      continue
    }
    const input = Object.fromEntries(Object.entries(def.input).map(([id, count]) => [id, count * building.level]))
    if (!Object.entries(input).every(([id, count]) => stock(state, id, inventory.bag) >= count)) { idle++; continue }
    const debits = Object.fromEntries(Object.entries(input).filter(([id]) => !unlimitedItem(state, id)))
    const output = Object.fromEntries(Object.entries(def.output).map(([id, count]) => [id, Math.floor(count * building.level * building.condition / 100)]))
    let exportFood=0
    if(building.kind==='farm' && output.food){
      // Split the actual harvest before storage. The local reserve is never sold twice.
      exportFood=Math.floor(output.food/3)
      output.food=Math.min(output.food-exportFood,Math.max(0,capacity-collectionRoom-byCount(inventory.bag)))
    }
    if (byCount(output) && byCount(inventory.bag) + byCount(output) - byCount(debits) > capacity) continue
    removeResources(inventory, debits)
    updateBag(inventory, output)
    const earnings = building.kind==='farm'?Math.min(exportFood*contractPrice,def.revenue*building.level):def.revenue * building.level * building.condition / 100
    sales += earnings
    operations.push({ exportFood, source: building.uid, input: debits, output, income: Math.round(earnings * staffing), expenses: def.upkeep * building.level })
  }
  const income = Math.round(sales * staffing + state.population * (3 + state.satisfaction / 30) + (state.flags.includes('trade-contract') ? 42 : 0))
  const paid = debugEnabled(state, 'gold') || state.gold + income >= stats.upkeep
  const target = Math.min(100, 48 + stats.amenities * 1.5 + stats.employment * .17 + (fed ? 9 : -19) + (paid ? 0 : -12) + (activePolicy(state, 'welfare') ? 9 : 0))
  const satisfaction = Math.round(Math.max(0, Math.min(100, state.satisfaction + (target - state.satisfaction) * .24)))
  const housing = Math.max(0, stats.housing - state.population)
  const jobs = Math.max(0, stats.jobs - state.population)
  const blocks: ('housing' | 'jobs' | 'food' | 'satisfaction' | 'roster' | 'populationCap')[] = []
  if (!housing) blocks.push('housing')
  if (!jobs) blocks.push('jobs')
  const prosperityScore = prosperity(state).score
  const capacityLimits = migrationCapacity(state.stage, state.population, availableFood, satisfaction, prosperityScore, debugEnabled(state, 'migration'))
  if (!fed || capacityLimits.foodCapacity < 1) blocks.push('food')
  if (satisfaction < MIGRATION_SATISFACTION) blocks.push('satisfaction')
  const slots = rosterSlots(state)
  if (!slots) blocks.push('roster')
  const roomUnderCap = Math.max(0, populationLimit(state) - state.population)
  if (!roomUnderCap) blocks.push('populationCap')
  const arrivals = blocks.length ? 0 : Math.min(housing, jobs, capacityLimits.migrationCap, capacityLimits.demand, capacityLimits.foodCapacity, slots, roomUnderCap)
  return { diet, stats, foodRequired, availableFood, fed, income, paid, satisfaction, housing, jobs, arrivals, prosperityScore, ...capacityLimits, blocks, idle, inventory: inventory.bag, operations, ration: unlimitedItem(state, 'food') ? 0 : Math.min(foodRequired, availableFood) }
}
// Offer only stored lots left after meals to the existing market. Each
// product shares a finite daily bid. Rotate suppliers to avoid FIFO starvation.
function sellSurplus(s:GameState){
  const defs=new Map(s.content.buildings.map(d=>[d.id,d]))
  const inactive=new Set(s.buildings.filter(b=>b.suspended).map(b=>b.uid))
  const producers=new Set(s.buildings.filter(b=>!b.construction&&(operation(defs.get(b.kind))?.capital||b.suspended||s.units?.['site:'+b.uid]?.loan?.remaining)).map(b=>b.uid))
  if(!producers.size)return
  for(const [item,lots] of Object.entries(s.logistics.provenance)){
    const ids=Object.keys(lots).filter(id=>producers.has(id))
    if(!ids.length)continue
    const price=prices(s,item).sell
    if(!price)continue
    let quota=Math.min(MAX_ORDER-stockOnHand(s,item),Math.max(1,Math.ceil(s.population/6)))
    for(let i=0;i<ids.length&&quota>0;i++){
      const id=ids[(s.day+i)%ids.length]
      const qty=Math.min(lots[id]-(s.units?.['site:'+id]?.loan?.remaining||inactive.has(id)?0:1),quota,s.bag[item]??0,Math.floor((1e9-s.gold)/price))
      if(qty<=0)continue
      lots[id]-=qty
      if(!lots[id])delete lots[id]
      updateBag(s,{[item]:-qty},'trade',id,0,true)
      money(s,price*qty,true)
      industryDay(s,id).income+=price*qty
      s.marketStock[item]=stockOnHand(s,item)+qty
      quota-=qty
    }
  }
}
export function settle(state: GameState) {
  const forecast = forecastTown(state)
  const quotes = Object.fromEntries(state.content.items.map(item => [item.id, prices(state, item.id)]))
  for (const [id, value] of Object.entries(state.bag)) {
    const lost = Math.max(forecast.diet.taken[id]??0,value - (forecast.inventory[id] ?? 0))
    if (lost > 0) allocateInventory(state, id, value, lost)
  }
  state.bag = forecast.inventory
  for(const [id,n] of Object.entries(forecast.diet.taken))logFlow(state,id,-n,'usage')
  for (const op of forecast.operations) {
    const record = industryDay(state, op.source)
    if(!op.staffed) { record.attempts++; record.batches++ }
    record.income = Math.min(1e9,record.income+op.income)
    record.expenses = op.expenses + (record.purchases??state.ecology?.pens[op.source]?.spent??0)
    if(op.exportFood){
      logFlow(state,'food',op.exportFood,'production',op.source)
      logFlow(state,'food',-op.exportFood,'trade',op.source)
    }
    if(op.output.food)tagStock(state,op.source,op.output)
    for (const [id, amount] of Object.entries(op.input)) logFlow(state, id, -amount, 'production', op.source)
    for (const [id, amount] of Object.entries(op.output)) logFlow(state, id, amount, 'production', op.source)
  }
  money(state, forecast.income)
  money(state, -forecast.stats.upkeep)
  sellSurplus(state)
  settleWages(state, forecast.income - forecast.stats.upkeep)
  if (!forecast.paid) for (const building of state.buildings) if (!building.construction) building.condition = Math.max(35, building.condition - 4)
  settleConsumption(state, forecast.availableFood,forecast.diet.meals)
  // Idle sites don't drain their recruitment reserve. The city carries common
  // infrastructure costs; active operators reimburse only the amount paid.
  for(const b of state.buildings){
    const d=findBuilding(state,b.kind)
    if(!d||!operation(d)?.capital||b.construction)continue
    const unit=state.units?.['site:'+b.uid]
    if(!unit)continue
    const line=industryDay(state,b.uid)
    const active=unit.wages||unit.income||line.batches||Object.keys(line.produced).length
    const charge=active?Math.min(unit.balance,d.upkeep*b.level,1e9-state.gold):0
    unit.maintenance=charge
    line.expenses=charge+(line.purchases??state.ecology?.pens[b.uid]?.spent??0)
    unit.balance-=charge
    money(state,charge,true)
  }
  for(const [key,unit] of Object.entries(state.units??{})){
    if(!unit.loan?.remaining)continue
    const pen=state.ecology?.pens[key.slice(5)]
    // Meat-only pens need to bridge the interval between batches before paying principal.
    const reserve=pen?.kind==='pigsty'?livestockAges.pig*(Math.max(5,unit.wages)+(unit.maintenance??0)+1):30
    serviceLoan(state,unit,reserve)
  }
  state.satisfaction = forecast.satisfaction
  if (forecast.arrivals) forecast.arrivals = addResidents(state, forecast.arrivals)
  else if (state.satisfaction < 35 && state.population > 2) removeResidents(state, 1)
  rehouse(state)
  const stock = Object.fromEntries([...new Set(['wood', 'stone', 'food', 'brick', ...Object.keys(state.bag), ...Object.keys(state.dayStock)])].map(id => [id, state.bag[id] ?? 0]))
  state.ledger = state.ledger.filter(row => row.day !== state.day)
  state.ledger.push({ day: state.day, income: state.dayIncome, expenses: state.dayExpenses, gold: state.gold, resources: stock, quotes, production: state.production, changes: Object.fromEntries(Object.entries(stock).map(([id, count]) => [id, count - (state.dayStock[id] ?? 0)])) })
  state.ledger = state.ledger.slice(-40)
  state.dayStock = stock
  state.production = emptyProduction()
  state.dayIncome = 0
  state.dayExpenses = 0
  return forecast
}
