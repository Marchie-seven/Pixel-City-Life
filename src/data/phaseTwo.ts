import type { BuildingDef, Content, ItemDef, QuestDef } from '../types/game'
import { labelKey } from '../types/localization'

const guild: BuildingDef = { id: 'builders-guild', name: 'Builders’ Guild', description: 'Organises builders for active construction sites.',
  art: 'workshop', width: 2, height: 2, stage: 0, price: 580, materials: { wood: 15, stone: 6 },
  upkeep: 9, revenue: 0, housing: 0, jobs: 3, amenity: 0, input: {}, output: {} }
const tools: ItemDef = { id: 'tool-kit', name: 'Tool Kit', description: 'Forged fittings and lumber for training one worker without the gold fee.', art: 'brick', buy: 100, sell: 35 }
const charter: QuestDef = { id: 'district-charter', name: 'District Charter', description: 'Connect the valley’s industries and establish public health care.',
  type: 'main', after: 'charter', objectives: [{ metric: 'build', target: 'clinic', count: 1, text: 'Complete a hospital' },
    { metric: 'upgrade', count: 8, text: 'Upgrade 8 buildings' }], reward: [{ gold: 2450, flag: 'district-charter' }] }
export function withPhaseTwo(content: Content): Content {
  const addGuild = content.buildings.length < 240 && !content.buildings.some(def => def.id === guild.id)
  const addTools = content.items.length < 240 && !content.items.some(def => def.id === tools.id)
  const addQuest = content.quests.length < 240 && !content.quests.some(def => def.id === charter.id) && content.quests.some(def => def.id === 'charter')
    && content.buildings.some(def => def.id === 'clinic')
  const zh = { ...content.translations?.['zh-CN'] }
  function translate(category: 'buildings' | 'items' | 'quests', id: string, fields: Record<string, string>) {
    for (const [field, value] of Object.entries(fields)) zh[labelKey(category, id, field)] = value
  }
  if (addGuild) translate('buildings', guild.id, { name: '建筑工会', description: '组织建筑工前往正在施工的工地。' })
  if (addTools) translate('items', tools.id, { name: '工具套件', description: '供一名工人免费完成一次培训。由木板和砖料制作。' })
  if (addQuest) translate('quests', charter.id, { name: '城区宪章', description: '联通产业并建立公共医疗体系。', 'objectives.0.text': '完工一所医院', 'objectives.1.text': '升级 8 次建筑' })
  return { ...content, buildings: [...content.buildings, ...(addGuild ? [guild] : [])], items: [...content.items, ...(addTools ? [tools] : [])],
    quests: [...content.quests, ...(addQuest ? [charter] : [])], translations: { ...content.translations, 'zh-CN': zh } }
}
