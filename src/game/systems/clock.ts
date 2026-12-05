import type { GameState, Speed } from '../../types/game'

export const MINUTE_MS = 235

export function setClockSpeed(state: GameState, speed: Speed) {
  if (speed) state.resumeSpeed = speed
  state.speed = speed
}

export function advanceClock(state: GameState, realMs: number, minute: () => void, advanceActors: (gameMs: number) => void) {
  if (!state.speed || !Number.isFinite(realMs) || realMs <= 0) return false
  let remaining = realMs * state.speed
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
  }
  return changed
}
