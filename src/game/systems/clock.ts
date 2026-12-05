import type { GameState, Speed } from '../../types/game'
import type { DebugRate } from './debugRules'

export const MINUTE_MS = 235

export function setClockSpeed(state: GameState, speed: Speed) {
  if (speed) state.resumeSpeed = speed
  state.speed = speed
}

export function advanceClock(state: GameState, realMs: number, minute: () => void, advanceActors: (gameMs: number) => void, debugRate?: DebugRate) {
  if (!state.speed || !Number.isFinite(realMs) || realMs <= 0) return false
  const started = debugRate ? performance.now() : 0
  let remaining = debugRate ? Math.min(realMs * debugRate, MINUTE_MS * 12) : realMs * state.speed
  let changed = false
  while (remaining > 0) {
    const step = Math.min(remaining, MINUTE_MS - state.clockCarry)
    advanceActors(step)
    remaining -= step
    state.clockCarry += step
    if (state.clockCarry < MINUTE_MS) break
    state.clockCarry = 0
    minute()
    changed = true
    if (debugRate && performance.now() - started > 7) break
  }
  return changed
}
