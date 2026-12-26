import type { GameState, NPCDef, Point } from '../../types/game'
import { labelKey } from '../../types/localization'
import { villagePoint } from '../generation'
import { hash, WORLD_SIZE as MAP_SIZE, START } from '../world'

export const ROSTER_LIMIT = 2200
export const MAX_TEST_POPULATION = 2000
const newPrefix = 'pcl-resident-'
const testPrefix = 'pcl-test-resident-'
const storyId = 'pcl-newcomer-story'
const first = ['Avery', 'Robin', 'Linden', 'Ellis', 'Rory', 'Rowan', 'Wren', 'Sage', 'Casey', 'Kit', 'Emery', 'Arden', 'Quinn', 'Hollis', 'Blair', 'Ash']
const firstZh = ['艾弗里', '罗宾', '林登', '埃利斯', '罗里', '罗温', '雷恩', '塞奇', '凯西', '基特', '埃默里', '阿登', '奎因', '霍利斯', '布莱尔', '阿什']
const family = ['Brook', 'Vale', 'Fern', 'Reed', 'Birch', 'Pike', 'Lark', 'Alder', 'Moss', 'Sedge', 'Hale', 'Mallow', 'Glen', 'Thorne', 'Lake', 'Field']
const familyZh = ['布鲁克', '维尔', '弗恩', '里德', '伯奇', '派克', '拉克', '奥尔德', '莫斯', '塞奇', '黑尔', '马洛', '格伦', '索恩', '莱克', '菲尔德']
first.push('Briar', 'Cedar', 'Dara', 'Eden', 'Flora', 'Greer', 'Hazel', 'Iona', 'Jules', 'Keir', 'Luma', 'Maren', 'Nell', 'Orla', 'Perrin', 'Reese', 'Silas', 'Tamsin', 'Una', 'Vesper', 'Willow', 'Yara', 'Zephyr', 'Auden')
firstZh.push('布莱娅', '雪松', '达拉', '伊登', '芙萝拉', '格里尔', '海泽尔', '艾奥娜', '朱尔斯', '基尔', '露玛', '玛伦', '内尔', '奥拉', '佩林', '里斯', '赛拉斯', '塔姆辛', '尤娜', '维斯珀', '薇洛', '雅拉', '泽弗', '奥登')
family.push('Aster', 'Banks', 'Bramble', 'Chase', 'Clay', 'Dale', 'Dove', 'Dunn', 'Elder', 'Fallow', 'Finch', 'Ford', 'Frost', 'Gale', 'Grove', 'Heath', 'Heron', 'Hill', 'Holt', 'Knoll', 'Lane', 'Loom', 'March', 'Meadow', 'North', 'Oakes', 'Orchard', 'Page', 'Peak', 'Penn', 'Quill', 'Rook', 'Rush', 'Shaw', 'Spring', 'Swift', 'Tern', 'Vine', 'West', 'Woods')
familyZh.push('阿斯特', '班克斯', '布兰布尔', '蔡斯', '克莱', '戴尔', '多芙', '邓恩', '埃尔德', '法洛', '芬奇', '福德', '弗罗斯特', '盖尔', '格罗夫', '希思', '赫伦', '希尔', '霍尔特', '诺尔', '莱恩', '卢姆', '马奇', '梅多', '诺斯', '奥克斯', '奥查德', '佩奇', '皮克', '佩恩', '奎尔', '鲁克', '拉什', '肖', '斯普林', '斯威夫特', '特恩', '瓦因', '韦斯特', '伍兹')
const colors = ['#9f7765', '#657f95', '#ac825c', '#758c68', '#ae7988', '#929462', '#84639d', '#477e76', '#ac694c', '#6979a0', '#829756', '#9a6e9d', '#a78255', '#3e8285']

export const isNewcomer = (id: string) => id.startsWith(newPrefix) || id.startsWith(testPrefix)
export const rosterSlots = (state: GameState) => Math.max(0, ROSTER_LIMIT - state.content.npcs.length)
export function addResidents(state: GameState, amount: number, test = false, arrivalsAtOffice?: readonly string[]) {
  const count = Math.min(rosterSlots(state), Math.max(0, amount))
  if (!count) return 0
  const content = state.content
  const ids = new Set(content.npcs.map(npc => npc.id))
  const chinese = { ...content.translations?.['zh-CN'] }
  const prefix = test ? testPrefix : newPrefix
  let serial = state.residentSerial
  const center = state.realm?.places.find(p=>p.id===state.realm?.office && p.id!=='home') ?? villagePoint(state.seed, state.worldVersion, START)
  const tile = (x: number, y: number): Point => ({
    x: Math.max(1, Math.min(MAP_SIZE - 2, Math.floor(center.x) + x)),
    y: Math.max(1, Math.min(MAP_SIZE - 2, Math.floor(center.y) + y)),
  })
  let story = content.stories.find(entry => entry.id === storyId)?.id
  if (!story && content.stories.length < 240) {
    story = storyId
    content.stories = [...content.stories, { id: story, lines: ['I came along the valley road. I’m glad to be here.'], choices: [{ text: 'Welcome to the valley.', reply: 'Thank you. I hope we meet again soon.' }] }]
    chinese[labelKey('stories', story, 'lines.0')] = '我是沿着河谷小路来的，很高兴来到这里。'
    chinese[labelKey('stories', story, 'choices.0.text')] = '欢迎来到河谷。'
    chinese[labelKey('stories', story, 'choices.0.reply')] = '谢谢，希望很快再见面。'
  }
  story ??= content.stories[0]?.id
  if (!story) return 0
  const arrivals: NPCDef[] = []
  const names = new Set(content.npcs.map(npc => npc.name))
  const offset = hash(state.seed) % (first.length * family.length)
  for (let index = 0; index < count; index++) {
    while (ids.has(prefix + serial)) serial++
    const number = serial++, id = arrivalsAtOffice?.[index] ?? prefix + number
    const combination = (number * 101 + offset) % (first.length * family.length)
    const given = Math.floor(combination / family.length)
    const surname = combination % family.length
    let name = test ? 'Test Resident ' + number : first[given] + ' ' + family[surname]
    let nameZh = test ? '测试居民 ' + number : firstZh[given] + '·' + familyZh[surname]
    if (names.has(name)) { name += ' ' + number; nameZh += ' ' + number }
    names.add(name)
    const home = tile(number % 11 - 5, -1)
    const lane = Math.floor(number / 11) % 8
    arrivals.push({ id, name, job: 'New resident', personality: 'Adaptable', bio: 'A newcomer looking to make a life in the valley.',
      color: colors[hash(id) % colors.length], story, home, route: [tile(-7 + number % 7, lane - 4), home, tile(3 + number % 9, lane - 3)] })
    for (const [field, value] of Object.entries({ name: nameZh, job: '新居民', bio: '来河谷开始新生活的居民。', personality: '善于适应' })) {
      chinese[labelKey('npcs', id, field)] = value
    }
  }
  state.residentSerial = serial
  // Split each migration wave into small households without creating dependants.
  if(state.realm&&!test){
    for(let i=0; i<arrivals.length;){
      const group=arrivals.slice(i,i+1+hash(arrivals[i].id)%4)
      if(group.length>1)(state.realm.households??={})[group[0].id]=group.map(n=>n.id)
      i+=group.length
    }
  }
  content.npcs = [...content.npcs, ...arrivals]
  content.translations = { ...content.translations, 'zh-CN': chinese }
  state.population = content.npcs.length
  return arrivals.length
}

export function removeResidents(state: GameState, amount: number, test = false) {
  if (amount <= 0) return 0
  const { content } = state
  const referenced = new Set<string>()
  for (const quest of content.quests) {
    if (quest.giver) referenced.add(quest.giver)
    for (const target of quest.objectives) {
      if (target.metric === 'visit' && target.target) referenced.add(target.target)
      if (target.guide?.kind === 'npc') referenced.add(target.guide.id)
    }
  }
  const effects = [...content.quests.flatMap(quest => quest.reward), ...content.stories.flatMap(story => story.choices.flatMap(choice => choice.effects ?? [])),
    ...content.events.flatMap(event => [...(event.start ?? []), ...event.choices.flatMap(choice => choice.effects ?? [])])]
  for (const effect of effects) for (const id of Object.keys(effect.friendship ?? {})) referenced.add(id)
  const owners = new Set(state.buildings.flatMap(b => [b.owner,b.seller]).filter(Boolean))
  const gone = new Set(content.npcs.filter(({ id }) => !referenced.has(id) &&
    (test ? isNewcomer(id) : id.startsWith(newPrefix) && !state.residents[id]?.profession && !Object.keys(state.residents[id]?.cargo ?? {}).length)
    && !Object.keys(state.residents[id]?.account?.arrears??{}).length && !owners.has(id) && !state.residents[id]?.journey?.aboard&&!state.residents[id]?.posting&&!state.residents[id]?.visit)
    .slice(-amount).map(({ id }) => id))
  if (!gone.size || (test && gone.size < amount)) return 0
  content.npcs = content.npcs.filter(npc => !gone.has(npc.id))
  if(state.realm?.households)for(const [id,members] of Object.entries(state.realm.households)){
    const remaining=members.filter(id=>!gone.has(id))
    if(remaining.length<2)delete state.realm.households[id]
    else state.realm.households[id]=remaining
    for(const who of remaining)if(state.residents[who])state.residents[who].householdSize=remaining.length
  }
  for (const id of gone) {
    delete state.residents[id]
    delete state.friendships[id]
  }
  for (const locale of Object.keys(content.translations ?? {}) as ('zh-CN' | 'en-US')[]) {
    const translations = { ...content.translations?.[locale] }
    for (const id of gone) for (const field of ['name', 'job', 'bio', 'personality']) delete translations[labelKey('npcs', id, field)]
    content.translations = { ...content.translations, [locale]: translations }
  }
  state.population = content.npcs.length
  return gone.size
}
