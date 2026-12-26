import { prosperity } from './prosperity'
import type { Building, BuildingDef, Point } from '../../types/game'
import type { Valley } from '../engine'
import { entrance, footprint } from '../footprint'
import { roadType, canStand, WORLD_SIZE as MAP_SIZE } from '../world'
import { housingSummary, homeCapacity, rehouse } from './housing'
import { findBuilding, upgradeQuote } from './economy'
import { assignCareers } from './employment'
import { homeGrade, zoned } from './zones'
import { privateQuote, purchase, reserve, listingPrice } from './residentEconomy'

import { temperament } from './career'

// A former builder can bid on a new commission after leaving an idle guild.
// Only the normal hiring and construction routines can staff or finish it.
function constructionPool(state:Valley['state']){
  const roster=Object.values(state.residents)
  const staff=roster.filter(p=>p.profession==='builder')
  return staff.length?staff:roster.filter(p=>!p.manualJob&&p.previousJobs?.some(job=>job.role==='builder'))
}
const trainingMinutes = [240, 600, 1200]
const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

export function autonomousDay(valley: Valley) {
  const { state, residents } = valley
  if (!state.autoManage) {
    // Private commissions use existing paid builders even under manual management.
    if(state.realm&&state.rank>=2&&state.zones.some(z=>z.kind==='housing')&&Object.values(state.residents).some(n=>n.profession==='builder'))privateHousing(valley)
    return
  }
  let seats = Math.min(8, 1 + Math.floor(state.population / 60))
  const people = Object.entries(state.residents)
  for (const [id, person] of people) {
    const required = trainingMinutes[person.training ?? 0]
    if (required && (person.workExperience ?? 0) >= required && state.gold >= 600 && residents.train([id]).ok) {
      person.workExperience = (person.workExperience ?? 0) - required
      if (--seats === 0) break
    }
  }

  if(state.zones.some(z=>z.kind==='publicHousing') && housingSummary(state).free===0 &&
      !state.buildings.some(b=>b.construction&&findBuilding(state,b.kind)?.housing)){
    const def=findBuilding(state,'cottage')
    const crews=constructionPool(state)
    if(def && crews.length && state.gold>=def.price+600 && privateQuote(state,def.price,def.materials).stocked){
      const lot=housingLot(valley,crews[0],def,crews,undefined,'publicHousing')
      if(lot) valley.build(def.id,lot.x,lot.y,0,true)
    }
  }
  privateHousing(valley)
  assignCareers(valley)
}

export function housingTier(state:Valley['state'],id:string){
  const person=state.residents[id],account=person?.account
  const family=person?.householdSize??1
  return state.stage>=2&&state.rank>=2&&account&&account.savings>=1100&&
    (account.lastWage>=22||family>=3||account.savings>=1950)?'large':'small'
}
const urban=(id:string)=>homeGrade(id)>1
export function privateHousing(valley: Valley) {
  const { state } = valley
  const owned = new Map(state.buildings.filter(b => b.owner).map(b => [b.owner!, b]))
  const occupancy = new Map<string, number>()
  for (const home of Object.values(state.homes)) occupancy.set(home, (occupancy.get(home) ?? 0) + 1)
  const capacity=housingSummary(state).total
  const listings = state.buildings.filter(b => b.forSale)
    .sort((a, b) => b.level - a.level || b.condition - a.condition)
    .map(house => ({ house, price: listingPrice(state, house,capacity), full: (occupancy.get(house.uid) ?? 0) >= homeCapacity(state, house) }))
    .filter(entry => entry.price > 0)
  const pending = state.buildings.filter(b => b.owner && b.construction).length
  const byId = new Map(state.buildings.map(b => [b.uid, b]))
  const roster=Object.entries(state.residents)
  const candidates = roster.filter(([id, person],index) =>
    (roster.length<=80 || (index+state.day*80)%roster.length<80) &&
    !person.posting&&!person.journey&&!person.visit&&(person.account?.savings ?? 0) > 0 && !owned.get(id)?.construction)
    .sort(([a, x], [b, y]) => Number(!!state.homes[a]) - Number(!!state.homes[b]) || (y.account?.savings ?? 0) - (x.account?.savings ?? 0))
  // Price plans once, and scan the district only once per affordable plan per day.
  let score:number|undefined
  const plans = state.content.buildings.filter(def => !def.id.startsWith('compact-town-') && def.housing && def.stage <= state.stage
    && (def.office ?? 0) <= state.rank
    && (!def.prosperity || (score ??= prosperity(state,valley.transport).score) >= def.prosperity)
    && (!def.technology || state.research.unlocked.includes(def.technology)))
    .map(def => ({ def, quote: privateQuote(state, def.price, def.materials) }))
    .filter(p => p.quote.stocked).sort((a, b) => b.def.housing - a.def.housing)
  const tried = new Set<string>()
  const crews=constructionPool(state)
  const canCommission=pending<3 && (crews.length>0 || roster.some(([,p])=>!p.manualJob && !p.profession))
  for (const [id, person] of candidates) {
    const home = owned.get(id), current = byId.get(state.homes[id])
    const account = person.account!
    // Protect a normal day of living costs before comparing offers.
    const budget = account.savings - reserve(person)
    if (account.moved && state.day-account.moved<10) continue
    const job = byId.get(person.workplace??'')
    const commute = job && current ? distance(current,job) : Infinity
    const desire=temperament(id).wealth
    const crowded=current && (occupancy.get(current.uid)??0)>=homeCapacity(state,current)
    const stable=current && current.condition>=85 && !crowded && current.level>1
    if (stable && state.stage<2 && (desire<55 || !account.lastWage)) continue
    if (current && !person.profession && !account.lastWage && budget<1000 && !current.forSale) continue
    const large=housingTier(state,id)==='large'
    const household=person.householdSize??1
    // Grade III needs room for future expenses beyond the purchase itself.
    const established=account.lifetimeWages>=2000&&account.lastWage>=35
    const premium=budget>=(established?2800:4000)&&(household>=3||account.lastWage>=35||budget>=5100)
    const target=large ? premium?3:2 : 1
    const eligible=(kind:string)=>!state.realm||homeGrade(kind)<=target
    const prefer=(k:string)=>800-400*Math.abs(homeGrade(k)-target)
    const score=(b:Building,price:number)=>prefer(b.kind)+b.level*45+b.condition+
      Math.min(household,homeCapacity(state,b))*20-price/20-(job?distance(b,job)*2:0)
    const offers=state.realm?listings.filter(({house})=>eligible(house.kind)).sort((a,b)=>score(b.house,b.price)-score(a.house,a.price)):listings
    const options=state.realm?plans.filter(p=>eligible(p.def.id)).sort((a,b)=>prefer(b.def.id)-prefer(a.def.id)||
        (target===3&&household>=3?b.def.housing-a.def.housing:0)||a.quote.total-b.quote.total):plans
    if(home&&target>homeGrade(home.kind)&&state.realm){
      for(const {house,price,full} of offers){
        if(homeGrade(house.kind)<=homeGrade(home.kind)||full||price>budget||!valley.navigation.canReach(person,entrance(house,findBuilding(state,house.kind)!),3))continue
        // Only release the former title when the purchase settles.
        delete home.owner
        if(purchase(state,id,house)){
          home.seller=id;home.forSale=true
          rehouse(state);valley.refresh();return
        }
        home.owner=id
      }
      if(canCommission && !home.original){
        for(const {def,quote} of options){
          if(homeGrade(def.id)<=homeGrade(home.kind)||budget<quote.total||tried.has(def.id))continue
          tried.add(def.id)
          const lot=housingLot(valley,person,def,crews,job)
          if(lot && valley.build(def.id,lot.x,lot.y,0,true,id).ok)return
        }
      }
    }
    if (home) {
      if (!canCommission || home.level >= 3 || home.condition < 50) continue
      const cost = upgradeQuote(findBuilding(state, home.kind)!, home.level)
      if (budget >= privateQuote(state, cost.price, cost.materials).total && valley.commissionHomeUpgrade(home, id)) return
      continue
    }
    for (const { house, price, full } of offers) {
      if(state.realm&&large&&!urban(house.kind)&&options.some(p=>urban(p.def.id)&&p.quote.total<=budget&&state.zones.some(z=>z.kind==='housing'&&z.grade===homeGrade(p.def.id)))&&canCommission)continue
      if (full && current !== house) continue
      if (!(large&&urban(house.kind)) && job && distance(house,job)>commute+Math.floor(desire/4) && current && house.level<=current.level) continue
      if (current && state.stage<2 && (house.level < current.level || house.condition < current.condition && house.level === current.level)) continue
      if (price <= budget && valley.navigation.canReach(person, entrance(house, findBuilding(state, house.kind)!), 3)
        && purchase(state, id, house)) {
        rehouse(state)
        valley.refresh()
        return
      }
    }
    if (!canCommission || state.stage<2 && current && current.level > 1) continue
    for (const { def, quote } of options) {
      if (budget < quote.total || tried.has(def.id)) continue
      tried.add(def.id)
      const lot = housingLot(valley, person, def, crews, job)
      if (lot && valley.build(def.id, lot.x, lot.y, 0, true, id).ok) return
    }
  }
}

function housingLot(valley: Valley, resident: Point, def: BuildingDef, crews:Point[], job?:Point, district:'housing'|'publicHousing'='housing') {
  const { state, world, navigation } = valley
  const { width, height } = footprint(def)
  const lots: Point[] = []
  for (const zone of state.zones) if (zone.kind === district && (district!=='housing'||(zone.grade??1)===homeGrade(def.id))) for (const area of zone.bounds) {
    for (let x = area.x; x < area.x + area.width; x++) for (let y = area.y; y < area.y + area.height; y++) {
      if (x + width > MAP_SIZE || y + height > MAP_SIZE) continue
      // Only sort roadside candidates, not every tile of a large district.
      let adjacent = false
      for (let dx = 0; dx < width && !adjacent; dx++)
        adjacent = !!(roadType(world, state, x + dx, y - 1) || roadType(world, state, x + dx, y + height))
      for (let dy = 0; dy < height && !adjacent; dy++)
        adjacent = !!(roadType(world, state, x - 1, y + dy) || roadType(world, state, x + width, y + dy))
      if (adjacent) lots.push({ x, y })
    }
  }
  for (const lot of lots.sort((a, b) => distance(a, job??resident) - distance(b, job??resident))) {
    const { x, y } = lot
    const edges = []
    for (let dx = 0; dx < width; dx++) edges.push({ x: x + dx, y: y - 1 }, { x: x + dx, y: y + height })
    for (let dy = 0; dy < height; dy++) edges.push({ x: x - 1, y: y + dy }, { x: x + width, y: y + dy })
    if (!edges.some(p => roadType(world, state, p.x, p.y) && canStand(world, state, p.x + .5, p.y + .5)
      && navigation.canReach(resident, p) && (!crews.length || crews.some(crew=>navigation.canReach(crew,p))))) continue
    let legal = true
    for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) {
      if (!zoned(state, x + dx, y + dy, district)) legal = false
    }
    if (legal && valley.placement(def.id, x, y, true,0,true,district==='housing').ok) return lot
  }
}
