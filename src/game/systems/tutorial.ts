import type { GameState, TutorialState } from '../../types/game'

export const tutorialSteps = [
  { id: 'walk', metric: 'movedCells', count: 3 },
  { id: 'talk', metric: 'talked', count: 1 },
  { id: 'gather', metric: 'gather', count: 3 },
  { id: 'till', metric: 'till', count: 1 },
  { id: 'plant', metric: 'plant', count: 1 },
  { id: 'water', metric: 'water', count: 1 },
  { id: 'harvest', metric: 'harvest', count: 1 },
  { id: 'sell', metric: 'sold', count: 1 },
  { id: 'build', metric: 'build', count: 1 },
  { id: 'town', metric: 'townViewed', count: 1 },
] as const

export function startTutorial(state: Pick<GameState, 'counters'>, status: TutorialState['status'] = 'active'): TutorialState {
  return { status, step: 0, baseline: Object.fromEntries(tutorialSteps.map(({ metric }) => [metric, state.counters[metric] ?? 0])) }
}

export function advanceTutorial(state: GameState) {
  const tutorial = state.tutorial
  if (tutorial.status !== 'active') return
  while (tutorial.step < tutorialSteps.length) {
    const { metric, count } = tutorialSteps[tutorial.step]
    if ((state.counters[metric] ?? 0) - (tutorial.baseline[metric] ?? 0) < count) break
    tutorial.step++
  }
  if (tutorial.step === tutorialSteps.length) tutorial.status = 'complete'
}
