export const locales = ['zh-CN', 'en-US'] as const
export type Locale = typeof locales[number]

export const contentCategories = ['buildings', 'items', 'crops', 'npcs', 'stories', 'quests', 'events'] as const
export type ContentCategory = typeof contentCategories[number]
export type ContentTranslations = Partial<Record<Locale, Record<string, string>>>

export interface ContentLabel {
  category: ContentCategory
  id: string
  path: string
  fallback?: string
}
export interface Message {
  key: string
  params?: Record<string, DisplayText | number | (DisplayText | number)[]>
}
export type DisplayText = string | ContentLabel | Message

export const msg = (key: string, params?: Message['params']): Message => ({ key, params })
export const label = (category: ContentCategory, id: string, path: string, fallback?: string): ContentLabel => ({ category, id, path, fallback })
export const labelKey = (category: ContentCategory, id: string, path: string) => [category, id, path].join('.')
export const isLocale = (value: unknown): value is Locale => locales.some(locale => locale === value)

export class LocalizedError extends Error {
  constructor(readonly detail: Message) { super(detail.key) }
}
export const errorText = (error: unknown, fallback: string): Message => error instanceof LocalizedError ? error.detail : msg(fallback)

