import type { Building, BuildingDef } from '../types/game'

export type Orientation = 0 | 1 | 2 | 3
export const rotate = (current: Orientation): Orientation => current === 3 ? 0 : (current + 1) as Orientation

export function footprint(def: Pick<BuildingDef, 'height' | 'width'>, orientation: Orientation = 0) {
  return orientation % 2 ? { width: def.height, height: def.width } : { width: def.width, height: def.height }
}

export function entrance(building: Pick<Building, 'x' | 'y' | 'orientation'>, def: BuildingDef) {
  const { x, y, orientation = 0 } = building
  const { width, height } = footprint(def, orientation)
  if (orientation === 1) return { x: x + .25, y: y + height / 2 }
  if (orientation === 2) return { x: x + width / 2, y: y + .25 }
  if (orientation === 3) return { x: x + width - .25, y: y + height / 2 }
  return { x: x + width / 2, y: y + height - .25 }
}
