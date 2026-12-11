import type { BuildingDef, Content } from '../types/game'
import { labelKey } from '../types/localization'

const station: BuildingDef = {
  id: 'roadworks', name: 'Roadworks Station', description: 'Assign road workers to build and pave commissioned routes.',
  width: 2, height: 2, stage: 0, art: 'workshop', price: 280, materials: { wood: 8, stone: 5 },
  upkeep: 6, revenue: 0, housing: 0, jobs: 4, amenity: 0, input: {}, output: {},
}

export function withRoadworks(content: Content): Content {
  if (content.buildings.length >= 240 || content.buildings.some(def => def.id === station.id)) return content
  const zh = { ...content.translations?.['zh-CN'],
    [labelKey('buildings', station.id, 'name')]: '道路工程站',
    [labelKey('buildings', station.id, 'description')]: '安排修路工完成已委托的道路铺设工程。' }
  return { ...content, buildings: [...content.buildings, station], translations: { ...content.translations, 'zh-CN': zh } }
}
