import type { Content, BuildingDef } from '../types/game'
import { labelKey } from '../types/localization'

export const ranches = {
  coop: { species:'chicken', product:'egg', meat:'chicken-meat', capacity:12, name:'Hen house', zh:'鸡舍', price:420, wood:14, stone:3 },
  cowshed: { species:'cow', product:'milk', meat:'beef', capacity:8, name:'Dairy barn', zh:'牛棚', price:840, wood:26, stone:9 },
  fold: { species:'sheep', product:'wool', meat:'mutton', capacity:10, name:'Sheepfold', zh:'羊圈', price:560, wood:18, stone:5 },
  pigsty: { species:'pig', product:'', meat:'pork', capacity:10, name:'Pigsty', zh:'猪圈', price:520, wood:16, stone:6 }
} as const
export type PenKind=keyof typeof ranches
export function isPen(kind:string):kind is PenKind {return Object.hasOwn(ranches,kind)}
export function withHusbandry(content:Content):Content {
  const buildings=[...content.buildings],items=[...content.items]
  const zh={...content.translations?.['zh-CN']}
  for(const [id,r] of Object.entries(ranches)){
    const existing=buildings.find(b=>b.id===id)
    const jobs=Math.ceil(r.capacity/4)
    if(existing){if(existing.jobs===1)existing.jobs=jobs;continue}
    if(buildings.length>=240)continue
    const building:BuildingDef={id,name:r.name,description:'Place in a livestock zone beside a road. Leave four pasture tiles. Includes four animals.',art:'farm',
      width:3,height:2,price:r.price,materials:{wood:r.wood,stone:r.stone},jobs,revenue:0,upkeep:3,stage:0,housing:0,amenity:0,input:{},output:{}}
    buildings.push(building)
    zh[labelKey('buildings',id,'name')]=r.zh
    zh[labelKey('buildings',id,'description')]='在畜牧区内临路建设，周围留四格草地。含四只种畜，容量 '+r.capacity+'。'
  }
  for(const [id,name,label] of [['egg','Egg','鸡蛋'],['milk','Milk','牛奶'],['wool','Wool','羊毛'],['chicken-meat','Chicken','鸡肉'],['beef','Beef','牛肉'],['mutton','Mutton','羊肉'],['pork','Pork','猪肉']]){
    if(items.some(i=>i.id===id)||items.length>=240)continue
    items.push({id,name,description:'Livestock produce',art:id==='wool'?'wood':'food',sell:5,buy:14})
    zh[labelKey('items',id,'name')]=label
    zh[labelKey('items',id,'description')]='畜牧产品'
  }
  return {...content,items,buildings,translations:{...content.translations,'zh-CN':zh}}
}