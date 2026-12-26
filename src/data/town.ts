import type { BuildingDef, Content } from '../types/game'
import { labelKey } from '../types/localization'

// The office gate is shared. Later streets require increasing prosperity.
function plan(id:string, name:string, zh:string, description:string, hint:string,
  spec: Pick<BuildingDef,'art'|'width'|'height'|'price'|'materials'|'upkeep'> & Partial<BuildingDef>) {
  const def:BuildingDef = {id,name,description,stage:2,office:2,amenity:0,jobs:0,housing:0,
    revenue:0,input:{},output:{},...spec}
  return {def,zh,hint}
}
// Fixed scenery with saved footprints, installed only when a new town is founded.
export function installStation(content:Content){
  const parts=[
    plan('town-rail-station','Elm Bay Station','榆湾火车站','The platform is accessible on both sides. Check the station timetable.','沿站房两侧可上站台。可管理列车与运输线路。',
      {art:'park',width:5,height:3,price:1800,materials:{},upkeep:0}),
    plan('town-rail-platform','Platform','站台','Keep clear of the platform edge.','请站在站台边线内。',
      {art:'park',width:5,height:2,walkable:true,price:250,materials:{},upkeep:0}),
    plan('town-rail-track','Railway','铁轨','Track bed reserved for the railway.','铁路路基，请勿穿行。',
      {art:'park',width:5,height:1,price:200,materials:{},upkeep:0}),
    plan('town-rail-end','Buffer stop','轨道止冲挡','Eastern end of the track by the lake.','湖岸侧的轨道尽头。',
      {art:'park',width:5,height:1,price:200,materials:{},upkeep:0}),
    plan('town-rail-signal','Semaphore','臂板信号机','Stop signal at the end of the platform.','站台边的信号机显示停车信号。',
      {art:'park',width:1,height:1,price:90,materials:{},upkeep:0})
  ]
  const zh={...content.translations?.['zh-CN']}
  for(const {def,zh:name,hint} of parts){
    if(content.buildings.some(b=>b.id===def.id))continue
    content.buildings.push(def)
    zh[labelKey('buildings',def.id,'name')]=name
    zh[labelKey('buildings',def.id,'description')]=hint
  }
  content.translations={...content.translations,'zh-CN':zh}
}

export const townPlans = [
  plan('town-terrace','Gabled row houses','红瓦联排屋','Eight beds per level. Can be listed for sale.','每级容纳 8 人，可挂牌出售。',
    {art:'cottage',width:5,height:5,price:1220,materials:{wood:18,stone:12,brick:4},upkeep:19,housing:8,amenity:2}),
  plan('town-grocer','Corner grocer','街角杂货铺','Trade here. Three jobs in a commercial zone.','可交易，商业区内提供 3 个岗位。',
    {art:'market',width:4,height:4,price:1120,materials:{wood:16,stone:10,brick:5},upkeep:24,jobs:3,revenue:98,amenity:3}),
  plan('town-lamps','Lantern walk','街灯步道','Drag to lay a lit pedestrian route. Lamps follow the curb.','拖动铺设，沿路缘间隔设置夜灯。',
    {art:'road',width:1,height:1,price:85,materials:{wood:1,stone:2,brick:1},upkeep:1,walkable:true}),
  plan('brick-road','Brick avenue','砖石路','Fast brick paving for busy streets.','适合繁忙街区的快速路面。',
    {art:'road',width:1,height:1,price:62,materials:{stone:1,brick:2},upkeep:0,walkable:true}),
  plan('town-council','Council clock hall','钟楼镇公所','Exchange six rations for civic aid once a week.','每七天可用 6 份口粮申请一次补助，与其他大厅共用。',
    {art:'hall',width:5,height:5,price:2480,materials:{wood:24,stone:35,brick:16},upkeep:46,amenity:12,prosperity:32}),
  plan('town-infirmary','Neighbourhood infirmary','社区医馆','Spend 55 coins to restore 60 energy once a day.','每天可花费 55 金币恢复 60 点体力。',
    {art:'clinic',width:5,height:5,jobs:3,price:1590,materials:{wood:16,stone:22,brick:8},upkeep:31,amenity:9,prosperity:32}),
  plan('town-depot','Street freight depot','街道货运站','A road freight stop with 220 storage per level and hauler jobs.','接入道路货运，每级增加 220 仓容，提供运输岗位。',
    {art:'warehouse',width:5,height:4,price:1550,materials:{wood:24,stone:20,brick:6},upkeep:30,jobs:3,revenue:90,prosperity:32}),
  plan('town-flats','Water tank apartments','水塔公寓','Sixteen beds per level. Can be listed for sale.','每级容纳 16 人，可挂牌出售。',
    {art:'apartment',width:5,height:5,price:1850,materials:{wood:18,stone:24,brick:12},upkeep:53,housing:16,amenity:4,prosperity:45}),
  plan('town-arcade','Market arcade','拱廊百货','Trade here. Six jobs in a commercial zone.','可交易，商业区内提供 6 个岗位。',
    {art:'market',width:5,height:4,price:2370,materials:{wood:24,stone:28,brick:16},upkeep:52,jobs:6,revenue:192,amenity:6,prosperity:45}),
  plan('town-academy','Town academy','城镇学堂','Six teaching and research jobs in an industrial zone.','在工业区内提供 6 个教师与研究员共享岗位。',
    {art:'school',width:5,height:5,price:2210,materials:{wood:30,stone:24,brick:14},upkeep:42,jobs:6,amenity:10,prosperity:45,technology:'education'}),
  plan('town-timber','Steam sawmill','蒸汽锯木厂','Saw two logs into two lumber.','工匠采购 2 木材，加工为 2 木板。需工业区及道路。',
    {art:'workshop',width:5,height:5,price:1260,materials:{wood:22,stone:14,brick:6},jobs:2,upkeep:15,operation:'recipe',requiresRoad:true,batchMinutes:185,input:{wood:2},output:{lumber:2}}),
  plan('town-kiln','Brick kiln','砖瓦厂','Fire stone and wood into bricks.','工匠用 2 石料和 1 木材烧制 2 砖料。需工业区及道路。',
    {art:'workshop',width:5,height:5,price:1340,materials:{wood:14,stone:26},jobs:2,upkeep:17,operation:'recipe',requiresRoad:true,batchMinutes:185,input:{stone:2,wood:1},output:{brick:2}}),
  plan('town-masonry','Stone works','石材加工厂','Cut two stone into two dressed blocks.','工匠将 2 石料切成 2 块精石出售。需工业区及道路。',
    {art:'workshop',width:5,height:5,price:1190,materials:{wood:14,stone:24},jobs:2,upkeep:15,operation:'recipe',requiresRoad:true,batchMinutes:185,input:{stone:2},output:{'cut-stone':2}}),
  plan('town-tools','Tool makers','小型制造工坊','Make training kits from lumber and bricks.','工匠用 1 木板和 2 砖料制作 1 工具套件。需工业区及道路。',
    {art:'workshop',width:5,height:5,price:1450,materials:{wood:18,stone:18,brick:8},jobs:2,upkeep:12,operation:'recipe',requiresRoad:true,batchMinutes:150,input:{lumber:1,brick:2},output:{'tool-kit':1}}),
]

// Existing sites keep their exact grid, including rotated lots and scaffolding.
const oldSizes:Record<string,string>={'town-terrace':'3x2','town-grocer':'2x2','town-council':'4x3','town-academy':'4x3','town-flats':'3x3','town-arcade':'4x2','town-infirmary':'3x2','town-depot':'3x2','town-lamps':'2x1'}
const firstTownSizes:Record<string,string>={"town-terrace":"4x3","town-grocer":"3x3","town-council":"5x4","town-infirmary":"4x3","town-depot":"4x3","town-flats":"4x4","town-arcade":"5x3","town-academy":"5x4","town-timber":"4x3","town-kiln":"4x3","town-masonry":"4x3","town-tools":"4x3"}
export function withTown(base:Content, sites:unknown[]=[]):Content {
  const buildings=[...base.buildings]
  const zh={...base.translations?.['zh-CN']}
  const items=[...base.items]
  if(items.length<240 && !items.some(i=>i.id==='cut-stone')){
    items.push({id:'cut-stone',name:'Dressed stone',description:'Shaped blocks for trade.',art:'stone',buy:0,sell:24})
    zh[labelKey('items','cut-stone','name')]='精石'
    zh[labelKey('items','cut-stone','description')]='由石材加工厂切割成型，可供出售。'
  }
  for(const entry of townPlans){
    const {def}=entry
    const index=buildings.findIndex(d=>d.id===def.id)
    const old=buildings[index]
    const previous=old && firstTownSizes[def.id]===old.width+'x'+old.height
    if(old&&old.name===def.name&&def.id==='town-flats'&&old.price===2640){
      buildings[index]={...old,price:def.price,materials:{...def.materials}}
    }
    if(old && (previous || oldSizes[def.id]===old.width+'x'+old.height) && old.name===def.name && buildings.length<240){
      const alias=(previous?'compact-town-v2-':'compact-')+def.id
      if(buildings.some(d=>d.id===alias))continue
      const existing=sites.filter((b):b is {kind:string}=>!!b&&typeof b==='object'&&'kind' in b&&b.kind===def.id)
      if(existing.length){
        buildings.push({...old,id:alias,jobs:def.art==='clinic'?def.jobs:old.jobs})
        for(const b of existing)b.kind=alias
        for(const field of ['name','description']){
          const text=zh[labelKey('buildings',def.id,field)]
          if(text)zh[labelKey('buildings',alias,field)]=text
        }
      }
      buildings[index]=def.art==='road'?structuredClone(def):{...old,width:def.width,height:def.height,jobs:def.art==='clinic'?def.jobs:old.jobs}
      if(def.art==='road')zh[labelKey('buildings',def.id,'description')]=entry.hint
    }
    if(buildings.length>=240 || buildings.some(b=>b.id===def.id)) continue
    if(Object.keys({...def.materials,...def.input,...def.output}).some(id=>!items.some(item=>item.id===id))) continue
    buildings.push(structuredClone(def))
    zh[labelKey('buildings',def.id,'name')]=entry.zh
    zh[labelKey('buildings',def.id,'description')]=entry.hint
  }
  return {...base,items,buildings,translations:{...base.translations,'zh-CN':zh}}
}
