import type { GameState, Resources } from '../../types/game'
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
  let remaining = Math.min(state.gold, total, Math.max(0, Math.floor(netRevenue * .35)))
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

export function privateQuote(state: GameState, price: number, materials: Resources) {
  const value = Object.entries(materials).reduce((sum, [item, amount]) => sum + prices(state, item).buy * amount, 0)
  return { total: price + value, value, stocked: Object.entries(materials).every(([item, amount]) => (state.bag[item] ?? 0) >= amount) }
}

export function privatePayment(state: GameState, id: string, price: number, materials: Resources) {
  const account = state.residents[id]?.account
  const quote = privateQuote(state, price, materials)
  if (!account || !quote.stocked || account.savings < quote.total) return false
  account.savings -= quote.total
  money(state, quote.value)
  updateBag(state, Object.fromEntries(Object.entries(materials).map(([item, n]) => [item, -n])), 'trade', undefined, 0, true)
  return true
}

export function housingNeed(state: GameState, id: string) {
  const home = state.buildings.find(building => building.uid === state.homes[id])
  if (state.buildings.some(building => building.owner === id && building.construction)) return 'building'
  if (!home) return 'unhoused'
  if (home.owner !== id) return 'ownHome'
  return home.level < 3 ? 'upgrade' : 'comfortable'
}
