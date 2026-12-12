import type { Building, GameState, Resources } from '../../types/game'
import type { Resident } from './residents'
import { professionTerms, WAGE_MINUTES } from './career'
import { money, prices, updateBag } from './economy'

export interface PersonalAccount {
  savings: number
  workedMinutes: number
  lastWage: number
  lifetimeWages: number
  wageUnits?: number
}

export const newAccount = (): PersonalAccount => ({ savings: 0, workedMinutes: 0, lastWage: 0, lifetimeWages: 0 })

export function creditLabor(person: Resident, minutes: number) {
  if (!person.profession || minutes <= 0) return
  person.workExperience = Math.min(100000, (person.workExperience ?? 0) + minutes)
  const account = person.account ??= newAccount()
  const time = Math.max(0, Math.min(minutes, WAGE_MINUTES - account.workedMinutes))
  account.wageUnits = (account.wageUnits ?? legacyWageUnits(account)) + time * professionTerms[person.profession].wage
  account.workedMinutes += time
}

export const legacyWageUnits = (account: PersonalAccount) => Math.min(48, Math.floor(account.workedMinutes / 8)) * WAGE_MINUTES

export function settleWages(state: GameState, netRevenue: number) {
  const accounts = Object.values(state.residents).map(person => person.account ??= newAccount())
  const claims = accounts.map(account => Math.min(Math.floor((account.wageUnits ?? legacyWageUnits(account)) / WAGE_MINUTES), 1e9 - account.savings))
  const total = claims.reduce((sum, amount) => sum + amount, 0)
  // Preserve a buffer on lean days. Only split the portion above 20 more generously.
  const surplus = Math.max(0, Math.floor(netRevenue))
  const budget = Math.floor((35 * Math.min(20, surplus) + 70 * Math.max(0, surplus - 20)) / 100)
  let remaining = Math.min(state.gold, total, budget)
  let outstanding = total
  let paid = 0
  for (let offset = 0; offset < accounts.length; offset++) {
    const index = (offset + (state.day - 1) * 37) % accounts.length
    const account = accounts[index], claim = claims[index]
    const wage = outstanding ? Math.floor(claim * remaining / outstanding) : 0
    account.lastWage = wage
    account.workedMinutes = 0
    account.wageUnits = 0
    account.savings += wage
    account.lifetimeWages = Math.min(1e9, account.lifetimeWages + wage)
    outstanding -= claim
    remaining -= wage
    paid += wage
  }
  money(state, -paid, true)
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
  if (!account || !quote.stocked || account.savings < quote.total) return false
  account.savings -= quote.total
  // Hold the quoted rates so refunds are independent of future price movements.
  updateBag(state, Object.fromEntries(Object.entries(materials).map(([item, n]) => [item, -n])), 'trade', undefined, 0, true)
  return quote.rates
}

// Public listings transfer title; other tenants keep their occupied beds.
export function listingPrice(state: GameState, house: Building) {
  const def = state.content.buildings.find(b => b.id === house.kind)
  if (!def?.housing || house.original || house.owner || house.construction || house.condition < 50) return 0
  return Math.max(1, Math.round(privateQuote(state, def.price, def.materials).total *
    (1 + .55 * (house.level - 1)) * (.5 + house.condition / 200)))
}

export function purchase(state: GameState, id: string, house: Building) {
  const price = listingPrice(state, house), account = state.residents[id]?.account
  if (!house.forSale || !price || !account || account.savings < price || !state.buildings.includes(house) ||
    state.buildings.some(b => b.owner === id) || state.gold + price > 1e9) return false
  const beds = state.content.buildings.find(b => b.id === house.kind)!.housing * house.level
  if (state.homes[id] !== house.uid && Object.values(state.homes).filter(uid => uid === house.uid).length >= beds) return false
  account.savings -= price
  money(state, price)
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
