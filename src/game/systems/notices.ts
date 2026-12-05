import type { GameState, NoticeKind, TownNotice } from '../../types/game'

export function recordNotice(state: GameState, kind: NoticeKind, data: Pick<TownNotice, 'subject' | 'amount'> = {}) {
  const { day, minute } = state
  const previous = state.notices.at(-1)
  if (previous?.day === day && previous.kind === kind && previous.subject === data.subject
    && previous.amount === data.amount && minute - previous.minute < 20) return
  state.notices.push({ day, minute, kind, ...data })
  if (state.notices.length > 72) state.notices.shift()
}
