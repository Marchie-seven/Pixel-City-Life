import type { GameState, NoticeKind, TownNotice } from '../../types/game'

export function recordNotice(state: GameState, kind: NoticeKind, data: Pick<TownNotice, 'subject' | 'amount'> = {}) {
  // Settlement runs before nextDay rolls the calendar forward.
  const day = state.day + (state.minute === 1440 ? 1 : 0)
  const minute = state.minute === 1440 ? 0 : state.minute
  const previous = state.notices.at(-1)
  if (previous?.day === day && previous.kind === kind && previous.subject === data.subject
    && previous.amount === data.amount && minute - previous.minute < 20) return
  state.notices.push({ day, minute, kind, ...data })
  if (state.notices.length > 72) state.notices.shift()
}
