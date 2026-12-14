import type { CropDef, Season } from '../../types/game'
import { seasonOf } from './calendar'

// Crop calendars govern sowing. An established crop can finish in any warm season.
export const fieldClimate = {
  Spring: { growth: 1, yield: 1, sow: true },
  Summer: { growth: 1.5, yield: 1, sow: true },
  Autumn: { growth: 1, yield: 1.25, sow: true },
  Winter: { growth: 0, yield: 1, sow: false },
} satisfies Record<Season, { growth: number; yield: number; sow: boolean }>

// Preserve winter varieties (Snow Kale and content packs) on existing beds.
const hardy = (crop: CropDef) => crop.seasons.includes('Winter')
export function canSow(crop: CropDef, day: number) {
  const season = seasonOf(day)
  return crop.seasons.includes(season) && (fieldClimate[season].sow || hardy(crop))
}
export function growthRate(crop: CropDef, day: number) {
  const season = seasonOf(day)
  return season === 'Winter' && hardy(crop) ? 1 : fieldClimate[season].growth
}
export const openFields = (day: number) => fieldClimate[seasonOf(day)].sow
export const harvestAmount = (crop: CropDef, day: number) =>
  Math.round(crop.yield * fieldClimate[seasonOf(day)].yield)
