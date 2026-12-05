import type { GameState, Season, Weather } from '../../types/game'
import { hash, noise } from '../world'

export const SEASONS: Season[] = ['Spring', 'Summer', 'Autumn', 'Winter']
export const DAYS_PER_SEASON = 28
export const SEASON_LENGTH = DAYS_PER_SEASON * SEASONS.length
export const seasonOf = (day: number) => SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length]
export const dayOfSeason = (day: number) => (day - 1) % DAYS_PER_SEASON + 1
export const yearOf = (day: number) => Math.floor((day - 1) / SEASON_LENGTH) + 1
export function forecast(seed: string, day: number): Weather {
  if (day === 1) return 'Clear'
  const roll = noise(day, 23, hash(seed))
  if (roll < .2) return seasonOf(day) === 'Winter' ? 'Snow' : 'Rain'
  return roll < .43 ? 'Cloudy' : 'Clear'
}
export function climateWaters(state: GameState) {
  if (state.weather === 'Rain') for (const plot of Object.values(state.plots)) plot.watered = true
}

