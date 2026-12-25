import type { Building, GameState, Resources } from '../../types/game'
import type { Resident } from './residents'
import { distribute, claimKey, rate } from './payroll'
import { WAGE_MINUTES } from './career'
import { housingSummary } from './housing'
import { money, prices, updateBag } from './economy'

export type EntryKind = 'resale' | 'ticket' | 'wage' | 'food' | 'goods' | 'purchase' | 'commission' | 'refund'
export interface PersonalAccount {
  savings: number
  workedMinutes: number
  lastWage: number
  lifetimeWages: number
  wageUnits?: number
  fractions?: Resources
  sources?: Resources
  roleDebt?: Resources
  shiftRoles?: Record<string,string>
  lateDays?: number
  arrears?: Resources
  lastSettlement?: number
  moved?: number
  history?: { day:number; kind:EntryKind; amount:number }[]
}

export const newAccount = (): PersonalAccount => ({ savings: 0, workedMinutes: 0, lastWage: 0, lifetimeWages: 0 })
export function post(a: PersonalAccount, day:number, kind:EntryKind, amount:number) {
  if (!amount) return
  a.savings += amount
  a.history = [...(a.history ?? []).slice(-11), {day,kind,amount}]
}
export const dailyRate = (p:Resident) => p.profession ? rate(p,p.profession) : 0
export const reserve = (p:Resident) => Math.max(12, dailyRate(p), Math.min(65,p.account?.lastWage ?? 0))
export const legacyWageUnits = (account: PersonalAccount) => Math.min(48, Math.floor(account.workedMinutes / 8)) * WAGE_MINUTES

// Capture the payer when work happens, including shifts split between employers.
export function creditLabor(person: Resident, minutes: number, privateUnits?: number) {
  if (!person.profession || minutes <= 0) return
  person.workExperience = Math.min(100000, (person.workExperience ?? 0) + minutes)
  const a = person.account ??= newAccount()
  const time = Math.max(0, Math.min(minutes, WAGE_MINUTES - a.workedMinutes))
  if (!time) return
  const source = privateUnits !== undefined ? 'escrow' : person.workplace ? claimKey(person.profession,person.workplace) : ['teacher','researcher','doctor','builder','road-worker'].includes(person.profession)?'public':'legacy'
  ;(a.shiftRoles??={})[source]=person.profession
  const units = Math.min(time*dailyRate(person),privateUnits ?? 1e9)
  const previous = a.wageUnits ?? legacyWageUnits(a)
  a.sources ??= previous ? {legacy:previous} : {}
  a.sources[source] = (a.sources[source] ?? 0) + units
  a.wageUnits = previous + units
  a.workedMinutes += time
}

export function settleWages(state: GameState, netRevenue: number) {
  const people=Object.values(state.residents).filter(p=>p.account?.lastSettlement!==state.day)
  if(people.length) distribute(state,people,netRevenue)
}

export function materialValue(materials: Resources, rates: Resources) {
  return Object.entries(materials).reduce((sum, [item, amount]) => sum + (rates[item] ?? 0) * amount, 0)
}

export function privateQuote(state: GameState, price: number, materials: Resources) {
  const rates = Object.fromEntries(Object.keys(materials).map(item => [item, prices(state, item).buy]))
  const value = materialValue(materials, rates)
  return { total: price + value, rates, value, stocked: Object.entries(materials).every(([item, amount]) => (state.bag[item] ?? 0) >= amount) }
}

export function privatePayment(state: GameState, id: string, price: number, materials: Resources) {
  const account = state.residents[id]?.account
  const quote = privateQuote(state, price, materials)
  if (!account || !quote.stocked || account.savings < quote.total + reserve(state.residents[id])) return false
  post(account,state.day,'commission',-quote.total)
  // Hold the quoted rates so refunds are independent of future price movements.
  updateBag(state, Object.fromEntries(Object.entries(materials).map(([item, n]) => [item, -n])), 'trade', undefined, 0, true)
  return quote.rates
}

// Public listings transfer title; other tenants keep their occupied beds.
export function listingPrice(state: GameState, house: Building, capacity = housingSummary(state).total) {
  if(house.original || house.owner || house.construction || house.condition<50) return 0
  return homeValue(state,house,capacity)
}

export function homeValue(state:GameState,house:Building,capacity=housingSummary(state).total){
  const def = state.content.buildings.find(b => b.id === house.kind)
  if (!def?.housing || (house.construction && !house.construction.upgradeTo)) return 0
  const base = privateQuote(state,def.price,def.materials).total
  const demand = Math.max(-.12,Math.min(.16, (state.population / Math.max(1,capacity)-.85)*.5))
  const factor = .83 + state.stage*.035 + Math.min(.12,def.housing*.01) + demand
  return Math.round(base * (1 + .55*(house.level-1)) * (.5+house.condition/200) * factor)
}

export function purchase(state: GameState, id: string, house: Building) {
  const price = listingPrice(state, house), account = state.residents[id]?.account
  const seller = house.seller ? state.residents[house.seller]?.account : undefined
  if (house.seller && (!seller || seller===account || seller.savings+price>1e9)) return false
  if (!house.forSale || !price || !account || account.savings < price + reserve(state.residents[id]) || !state.buildings.includes(house) ||
    state.buildings.some(b => b.owner === id) || !seller && state.gold + price > 1e9) return false
  const beds = state.content.buildings.find(b => b.id === house.kind)!.housing * house.level
  if (state.homes[id] !== house.uid && Object.values(state.homes).filter(uid => uid === house.uid).length >= beds) return false
  post(account,state.day,'purchase',-price)
  account.moved=state.day
  state.counters.homeSales=(state.counters.homeSales??0)+1
  if(seller){
    post(seller,state.day,'resale',price)
    delete house.seller
  }else{
    state.counters.saleRevenue=Math.min(1e9,(state.counters.saleRevenue??0)+price)
    money(state, price)
  }
  house.owner = id
  delete house.forSale
  state.homes = { ...state.homes, [id]: house.uid }
  return true
}

export function housingNeed(state: GameState, id: string) {
  const home = state.buildings.find(building => building.uid === state.homes[id])
  if (state.buildings.some(building => building.owner === id && building.construction)) return 'building'
  if (!home) return 'unhoused'
  if (home.owner !== id) return 'ownHome'
  return home.level < 3 ? 'upgrade' : 'comfortable'
}
