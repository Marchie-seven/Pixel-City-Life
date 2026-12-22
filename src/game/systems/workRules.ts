import type { Profession } from './residents'

export const WORK_SHIFT = { start: 480, end: 1050, mealStart: 720, mealEnd: 750, dispatch: 5, needs: 15 } as const
export const WORK_REST = { fatigue: 80, recoverTo: 45, minutes: 45 } as const
// Task duration, work stretch, and cargo limits are independent of game speed.
export const WORK_RULES = {
  fisher: { minutes: 84, stretch: 240, cargo: 1 },
  herder: { minutes: 75, stretch: 250, cargo: 1 },
  farmer: { minutes: 23, stretch: 270, cargo: 24 },
  logger: { minutes: 45, stretch: 270, cargo: 24 },
  miner: { minutes: 50, stretch: 270, cargo: 24 },
  'road-worker': { minutes: 30, stretch: 280, cargo: 24 },
  builder: { minutes: 35, stretch: 280, cargo: 24 },
  hauler: { minutes: 10, stretch: 270, cargo: 48 },
  merchant: { minutes: 120, stretch: 280, cargo: 24 },
  artisan: { minutes: 55, stretch: 270, cargo: 24 },
  doctor: { minutes: 60, stretch: 240, cargo: 24 },
  teacher: { minutes: 75, stretch: 280, cargo: 24 },
  researcher: { minutes: 100, stretch: 280, cargo: 24 },
} as const satisfies Record<Profession, { minutes: number; stretch: number; cargo: number }>
export const workRate = (training: number, condition: number) => (1 + training * .15) * Math.max(.4, condition / 100)
export const itemDiff = (after: Record<string, number>, before: Record<string, number>) =>
  Object.entries(after).map(([id, amount]) => [id, amount - (before[id] ?? 0)] as const).filter(([, amount]) => amount > 0)
