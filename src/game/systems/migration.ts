export function migrationCapacity(stage: number, population: number, food: number, satisfaction: number, prosperity: number, accelerated = false) {
  const ceiling = [2, 4, 6, 9, 12][stage] ?? 2
  const attractiveness = 1 + Math.floor(Math.max(0, satisfaction - 65) / 10) + Math.floor(prosperity / 24) + stage
  return { migrationCap: accelerated ? Math.max(ceiling, 10) : ceiling,
    demand: accelerated ? Math.max(attractiveness, 10) : attractiveness,
    foodCapacity: Math.max(0, Math.floor(food) * 3 - population) }
}
