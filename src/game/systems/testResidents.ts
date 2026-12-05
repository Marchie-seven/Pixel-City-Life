import type { GameState, NPCDef } from '../../types/game'
import { labelKey } from '../../types/localization'
import { villagePoint } from '../generation'
import { MAP_SIZE, START } from '../world'

export const MAX_TEST_POPULATION = 200
const prefix = 'pcl-test-resident-'
const storyId = 'pcl-test-shift'
const colors = ['#9f7765', '#657f95', '#ac825c', '#758c68', '#ae7988', '#929462']

/** Keep the authored cast and add one assignable actor per test arrival, up to the content limit. */
export function changeTestRoster(state: GameState, delta: number) {
  if (!delta) return false
  const roster = state.content.npcs
  const authored = roster.filter(npc => !npc.id.startsWith(prefix))
  const prior = roster.filter(npc => npc.id.startsWith(prefix))
  const count = Math.max(0, Math.min(MAX_TEST_POPULATION, 240 - authored.length, prior.length + delta))
  if (prior.length === count) return false
  const kept = prior.slice(0, count)
  const center = villagePoint(state.seed, state.worldVersion, START)
  const chinese = { ...state.content.translations?.['zh-CN'] }
  for (const npc of prior.slice(count)) {
    delete state.residents[npc.id]
    delete state.friendships[npc.id]
    for (const field of ['name', 'job', 'bio', 'personality']) delete chinese[labelKey('npcs', npc.id, field)]
  }
  const within = (coordinate: number) => Math.max(1, Math.min(MAP_SIZE - 2, Math.floor(coordinate)))
  for (let index = prior.length; index < count; index++) {
    const number = index + 1
    const id = prefix + number
    const home = { x: within(center.x + index % 15 - 7), y: within(center.y + Math.floor(index / 15) - 6) }
    const npc: NPCDef = {
      id, name: 'Test Resident ' + number, job: 'New resident', bio: 'A resident available for an assigned shift.',
      personality: 'Adaptable', color: colors[index % colors.length], story: storyId, home,
      route: [home, { x: within(home.x + 2), y: within(home.y + 2) }, { x: within(home.x - 1), y: within(home.y + 3) }],
    }
    kept.push(npc)
    chinese[labelKey('npcs', id, 'name')] = '测试居民 ' + number
    chinese[labelKey('npcs', id, 'job')] = '新居民'
    chinese[labelKey('npcs', id, 'bio')] = '可以由城镇分配工作岗位的居民。'
    chinese[labelKey('npcs', id, 'personality')] = '善于适应'
  }
  if (!state.content.stories.some(story => story.id === storyId) && state.content.stories.length < 240) {
    state.content.stories.push({ id: storyId, lines: ['I can help with a shift around town.'], choices: [{ text: 'See you around.', reply: 'See you soon!' }] })
    chinese[labelKey('stories', storyId, 'lines.0')] = '城镇有空缺岗位的话，我可以来帮忙。'
    chinese[labelKey('stories', storyId, 'choices.0.text')] = '回头见。'
    chinese[labelKey('stories', storyId, 'choices.0.reply')] = '一会儿见！'
  }
  if (!state.content.stories.some(story => story.id === storyId)) {
    const fallback = state.content.stories[0]?.id
    if (!fallback) return false
    for (const npc of kept) npc.story = fallback
  }
  state.content.npcs = [...authored, ...kept]
  state.content.translations = { ...state.content.translations, 'zh-CN': chinese }
  return true
}
