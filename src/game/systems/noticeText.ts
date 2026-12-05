import type { TownNotice } from '../../types/game'
import { label, msg } from '../../types/localization'

export function noticeText(notice: TownNotice) {
  const { kind, subject, amount } = notice
  if (kind === 'stage') return msg('notice.stage', { stage: msg('stage.' + amount) })
  if (kind === 'event' && subject) return msg('notice.event', { name: label('events', subject, 'name', undefined) })
  if ((kind === 'quest' || kind === 'ready') && subject) return msg('notice.' + kind, { name: label('quests', subject, 'name') })
  if (kind === 'ripe' && subject) return msg('notice.ripe', { name: label('crops', subject, 'name'), count: amount ?? 1 })
  if (kind === 'supplies') return msg('notice.' + (subject === 'food' || subject === 'workshops' ? subject : 'supplies'), { count: amount ?? 1 })
  if (kind === 'finance') return subject === 'deficit' ? msg('notice.deficit', { amount: msg('ui.gold', { count: amount ?? 0 }) }) : msg('notice.unpaid')
  return msg('notice.migration', { count: amount ?? 1 })
}
