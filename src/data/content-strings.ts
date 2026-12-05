import { contentCategories, labelKey, type ContentCategory } from '../types/localization'
import type { Content } from '../types/game'

export function textFields(category: ContentCategory, entry: unknown): Record<string, string> {
  if (entry === null || typeof entry !== 'object') return {}
  const row = entry as Record<string, unknown>
  const fields: Record<string, string> = {}
  const add = (key: string, value: unknown) => { if (typeof value === 'string') fields[key] = value }
  const simple = {
    buildings: ['name', 'description'], items: ['name', 'description'], crops: ['name'],
    npcs: ['name', 'job', 'personality', 'bio'], stories: [], quests: ['name', 'description'], events: ['name', 'description'],
  }
  for (const key of simple[category]) add(key, row[key])
  if (category === 'stories') {
    if (Array.isArray(row.lines)) row.lines.forEach((line, index) => add('lines.' + index, line))
    if (row.followUp && typeof row.followUp === 'object' && 'line' in row.followUp) add('followUp.line', row.followUp.line)
  }
  if ((category === 'stories' || category === 'events') && Array.isArray(row.choices)) {
    row.choices.forEach((option, index) => {
      add('choices.' + index + '.text', option?.text)
      add('choices.' + index + '.reply', option?.reply)
    })
  }
  if (category === 'quests' && Array.isArray(row.objectives)) row.objectives.forEach((objective, index) => add('objectives.' + index + '.text', objective?.text))
  return fields
}

export function contentStrings(content: Content) {
  const strings = new Map<string, string>()
  for (const category of contentCategories) for (const entry of content[category]) {
    for (const [path, text] of Object.entries(textFields(category, entry))) strings.set(labelKey(category, entry.id, path), text)
  }
  return strings
}

