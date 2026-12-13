import { update044 } from './update044'
import { update043 } from './update043'
import { watchEffect } from 'vue'
import { createI18n } from 'vue-i18n'
import { defaultContent, DEFAULT_NAME } from '../data/content'
import { contentStrings, textFields } from '../data/content-strings'
import type { Content } from '../types/game'
import { isLocale, label, labelKey, locales, type ContentCategory, type ContentLabel, type DisplayText, type Locale } from '../types/localization'
import { chineseContent } from './content-zh'
import { messages } from './messages'
import { ui } from './ui'
import { update012 } from './update012'
import { living020 } from './living020'
import { update021 } from './update021'
import { update030 } from './update030'
import { update031 } from './update031'
import { update032 } from './update032'
import { update033 } from './update033'
import { update034 } from './update034'
import { update042Jobs } from './update042Jobs'
import { update041 } from './update041'
import { update042 } from './update042'
import { update040 } from './update040'

const preference = 'pcl-locale'
const defaultLocale: Locale = 'zh-CN'
function preferredLocale(): Locale {
  try {
    const stored = localStorage.getItem(preference)
    if (isLocale(stored)) return stored
  } catch { /* preference storage is optional */ }
  return defaultLocale
}

const rows = (ui + messages + update012 + living020 + update021 + update030 + update031 + update032 + update033 + update034 + update040 + update042 + update041 + update042Jobs + update043 + update044).trim().split('\n').filter(Boolean).map(line => line.split('|'))
export const catalogs = Object.fromEntries(locales.map((locale, index) => [
  locale, Object.fromEntries(rows.map(([key, ...values]) => [key, values[index]])),
])) as Record<Locale, Record<string, string>>

const original = contentStrings(defaultContent)
const bundledContent: Record<Locale, Iterable<[string, string]>> = {
  'en-US': original,
  'zh-CN': Object.entries({ ...chineseContent, ...defaultContent.translations?.['zh-CN'] }),
}
const packages = Object.fromEntries(locales.map(locale => [locale, {
  ...catalogs[locale],
  ...Object.fromEntries(Array.from(bundledContent[locale], ([key, value]) => ['content.' + key, value])),
}]))
export const i18n = createI18n({
  legacy: false,
  locale: preferredLocale(),
  fallbackLocale: 'en-US',
  flatJson: true,
  messages: packages,
})

export const { t, n, locale } = i18n.global
export function setLocale(value: unknown) {
  if (!isLocale(value) || locale.value === value) return
  locale.value = value
  try { localStorage.setItem(preference, value) } catch { /* live switching still works */ }
}

if (typeof document !== 'undefined') watchEffect(() => {
  document.documentElement.lang = locale.value
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'))
})

export function displayContent(content: Content, ref: ContentLabel, language = locale.value as Locale): string {
  const key = labelKey(ref.category, ref.id, ref.path)
  const entry = content[ref.category].find(item => item.id === ref.id)
  const current = textFields(ref.category, entry)[ref.path]
  const source = ref.fallback ?? current
  if (source === undefined) return ''
  // Keep archived text and edited content faithful to what the player originally wrote.
  const custom = current === source ? content.translations?.[language]?.[key] : undefined
  return custom ?? (original.get(key) === source ? t('content.' + key, {}, { locale: language }) : source)
}
export function contentT(content: Content, category: ContentCategory, id: string, path: string, fallback?: string, language?: Locale) {
  return displayContent(content, label(category, id, path, fallback), language)
}

export function text(value?: DisplayText, content = defaultContent): string {
  if (value === undefined) return ''
  if (typeof value === 'string') return value
  if ('category' in value) return displayContent(content, value)
  if (!value.params) return t(value.key)
  const format = (arg: DisplayText | number) => typeof arg === 'number' ? n(arg) : text(arg, content)
  const args = Object.fromEntries(Object.entries(value.params).map(([key, value]) => [
    key, Array.isArray(value) ? new Intl.ListFormat(locale.value).format(value.map(format)) : format(value),
  ]))
  return t(value.key, args)
}

export function settlementName(name: string) {
  return name === DEFAULT_NAME ? t('meta.valley') : name
}
export const gold = (amount: number) => t('ui.gold', { count: n(amount) })
export function gameClock(minute: number) {
  return new Intl.DateTimeFormat(locale.value, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(minute * 60_000))
}
export function saveDate(timestamp: number) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp))
}
