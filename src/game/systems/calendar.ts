import type { GameState, Season, Weather } from '../../types/game'
import { hash, noise } from '../world'

export const SEASONS: Season[] = ['Spring', 'Summer', 'Autumn', 'Winter']
export const DAYS_PER_SEASON = 28
export const SEASON_LENGTH = DAYS_PER_SEASON * SEASONS.length
export const seasonOf = (day: number) => SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length]
export const dayOfSeason = (day: number) => (day - 1) % DAYS_PER_SEASON + 1
export const yearOf = (day: number) => Math.floor((day - 1) / SEASON_LENGTH) + 1
// Date and fractional day are authoritative, including in saves predating visual seasons.
export const TRANSITION_DAYS = 4
export const COLOR_STEPS = 16
export function seasonProgress(day: number, minute: number) {
  return (dayOfSeason(day) - 1 + minute / 1440) / DAYS_PER_SEASON
}
export function landscapePhase(day: number, minute: number) {
  const elapsed = seasonProgress(day, minute) * DAYS_PER_SEASON
  const blend = Math.max(0, Math.min(1, 1 - (DAYS_PER_SEASON - elapsed) / TRANSITION_DAYS))
  return (SEASONS.indexOf(seasonOf(day)) * COLOR_STEPS + Math.round(blend * COLOR_STEPS)) % (SEASONS.length * COLOR_STEPS)
}
// Optional future simulation modifiers. Existing planting calendars are independent.
export interface SeasonalEffects {
  harvestFactor(season: Season): number
  heatingDemand(season: Season): number
}
export function forecast(seed: string, day: number): Weather {
  if (day === 1) return 'Clear'
  const roll = noise(day, 23, hash(seed))
  if (roll < .2) return precipitation(day, 'Rain')
  return roll < .43 ? 'Cloudy' : 'Clear'
}
export function precipitation(day: number, weather: Weather): Weather {
  if (weather !== 'Rain' && weather !== 'Snow') return weather
  return seasonOf(day) === 'Winter' ? 'Snow' : 'Rain'
}
export function climateWaters(state: GameState) {
  state.weather = precipitation(state.day, state.weather)
  if (state.weather === 'Rain') for (const plot of Object.values(state.plots)) plot.watered = true
}

