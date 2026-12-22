import type { Profession, Resident } from './residents'
import { hash } from '../world'

export const WAGE_MINUTES = 360
export const professionTerms = {
  fisher: { wage: 22, strain: 3, skill: 1 },
  herder: { wage: 21, strain: 3, skill: 1 },
  farmer: { wage: 20, strain: 3, skill: 1 },
  logger: { wage: 30, strain: 6, skill: 2 },
  'road-worker': { wage: 35, strain: 7, skill: 3 },
  miner: { wage: 45, strain: 9, skill: 4 },
  builder: { wage: 50, strain: 9, skill: 5 },
  hauler: { wage: 24, strain: 5, skill: 1 },
  merchant: { wage: 25, strain: 2, skill: 2 },
  artisan: { wage: 38, strain: 5, skill: 5 },
  doctor: { wage: 42, strain: 4, skill: 6 },
  teacher: { wage: 26, strain: 2, skill: 4 },
  researcher: { wage: 39, strain: 3, skill: 6 },
} satisfies Record<Profession, { wage: number; strain: number; skill: number }>

export const careerReasons = ['idle', 'wage', 'stability', 'skills', 'nearby', 'demand', 'manual', 'existing', 'paused', 'full', 'district', 'unreachable', 'budget','season','unavailable','qualification','road','inactive','review'] as const
export type CareerReason = typeof careerReasons[number]
export interface CareerHistory { reviewed: number; changed: number; reason: CareerReason }

export function temperament(id: string) {
  const value = hash('career:' + id)
  const type = (['ambitious', 'steady', 'leisure'] as const)[value % 3]
  const wealth = (type === 'ambitious' ? 65 : type === 'steady' ? 42 : 25) + (value >>> 4) % 26
  const ambition = (type === 'ambitious' ? 67 : type === 'steady' ? 49 : 21) + (value >>> 12) % 25
  const leisure = (type === 'leisure' ? 68 : type === 'steady' ? 39 : 18) + (value >>> 16) % 25
  const tolerance = (type === 'leisure' ? 27 : type === 'steady' ? 50 : 61) + (value >>> 24) % 26
  return { type, wealth, ambition, leisure, tolerance }
}

export function careerFit(person: Resident, traits: ReturnType<typeof temperament>, role: Profession, housingPressure: boolean) {
  const terms = professionTerms[role]
  const lowSavings = Math.max(0, 1 - (person.account?.savings ?? 0) / 600)
  const wage = terms.wage * (.08 + traits.wealth * .003 + lowSavings * .12 + (housingPressure ? .13 : 0))
  const strain = (10 - terms.strain) * (traits.leisure * .014 + person.fatigue * .009 + (100 - traits.tolerance) * .009)
  const skill = terms.skill * (traits.ambition * .012 + (person.training ?? 0) * .4)
  return { wage, strain, skill, total: wage + strain + skill }
}
