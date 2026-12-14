import { afterEach, describe, expect, it } from 'vitest'
import { defaultContent } from '../src/data/content'
import { contentStrings } from '../src/data/content-strings'
import { createState, Valley } from '../src/game/engine'
import { catalogs, contentT, gameClock, locale, setLocale, t, text } from '../src/i18n'
import { chineseContent } from '../src/i18n/content-zh'
import { decodeSave, encodeSave } from '../src/services/saves'
import { validateContent } from '../src/services/content'
import { locales, msg } from '../src/types/localization'

afterEach(() => setLocale('zh-CN'))

describe('Bilingual catalogs and legacy saves', () => {
  it('defaults to simplified Chinese and supports only the two configured languages', () => {
    expect(locale.value).toBe('zh-CN')
    setLocale('fr-FR')
    expect(locale.value).toBe('zh-CN')
    setLocale('en-US')
    expect(t('stage.4')).toBe('Capital City')
    expect(gameClock(480)).toMatch(/8:00.*AM/)
    setLocale('zh-CN')
    expect(t('stage.4')).toBe('首都城市')
    expect(gameClock(480)).toMatch(/8:00/)
  })

  it('has matching message parameters and translates every authored game text field', () => {
    const source = contentStrings(defaultContent)
    const translated = { ...chineseContent, ...defaultContent.translations?.['zh-CN'] }
    expect(Object.keys(translated).sort()).toEqual([...source.keys()].sort())
    expect(Object.values(translated).every(Boolean)).toBe(true)
    for (const [key, english] of source) {
      expect(t('content.' + key, {}, { locale: 'zh-CN' }), key).toBe(translated[key])
      expect(t('content.' + key, {}, { locale: 'en-US' }), key).toBe(english)
    }
    const params = (value: string) => [...value.matchAll(/[{]([A-Za-z]+)[}]/g)].map(match => match[1]).sort()
    for (const [key, en] of Object.entries(catalogs['en-US'])) {
      const zh = catalogs['zh-CN'][key]
      expect(zh, key).toBeTruthy()
      expect(en, key).toBeTruthy()
      expect(params(zh), key).toEqual(params(en))
      for (const language of locales) {
        setLocale(language)
        const args = Object.fromEntries(params(en).map(param => [param, 'X']))
        expect(t(key, args), key).toBe(catalogs[language][key].replace(/[{][A-Za-z]+[}]/g, 'X'))
      }
    }
  })

  it('renders the same simulation result in both languages without changing its state', () => {
    const state = createState()
    const valley = new Valley(state)
    const blocked = valley.placement('cottage', -1, -1)
    const before = JSON.stringify(state)
    expect(text(blocked.text, state.content)).toContain('超出地图')
    expect(text(msg('feedback.needGold', { price: msg('ui.gold', { count: 5500 }) }))).toBe('你需要 5,500 金币。')
    setLocale('en-US')
    expect(text(blocked.text, state.content)).toContain('outside the map')
    expect(JSON.stringify(state)).toBe(before)
    expect(decodeSave(JSON.parse(JSON.stringify(encodeSave(state)))).state).toEqual(state)
    expect(state.content.translations).toEqual(defaultContent.translations)
  })

  it('supports explicit custom translations, keeps edited source text, and rejects dangling paths', () => {
    const custom = structuredClone(defaultContent)
    expect(contentT(custom, 'npcs', 'nora', 'name')).toBe('诺拉·里德')
    custom.npcs.find(npc => npc.id === 'nora')!.name = 'Nora at the Mill'
    expect(contentT(custom, 'npcs', 'nora', 'name')).toBe('Nora at the Mill')
    custom.translations = { 'zh-CN': { 'npcs.nora.name': '磨坊的诺拉' }, 'en-US': { 'npcs.nora.name': 'Nora from the Mill' } }
    expect(validateContent(custom).data).toBe(custom)
    expect(contentT(custom, 'npcs', 'nora', 'name')).toBe('磨坊的诺拉')
    setLocale('en-US')
    expect(contentT(custom, 'npcs', 'nora', 'name')).toBe('Nora from the Mill')
    custom.translations['en-US']!['npcs.nora.age'] = 'N/A'
    expect(validateContent(custom).issues[0]?.key).toBe('editor.translationField')
  })
})

