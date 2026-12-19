import type {Content,BuildingDef} from '../types/game'
import {labelKey} from '../types/localization'

export const fishery=(kind:string)=>kind==='fisher-hut'||kind==='fish-pier'
export const marine=(kind:string)=>fishery(kind)||kind==='fish-store'
export function withFishing(base:Content):Content{
  const buildings=[...base.buildings],items=[...base.items]
  const zh={...base.translations?.['zh-CN']}
  const defs:[string,string,string,number,number,number,number][]=[
    ['fisher-hut','Fishing cottage','渔民小屋',310,12,3,1],
    ['fish-pier','Fishing pier','小型捕鱼码头',580,22,7,2],
    ['fish-store','Fish storehouse','鱼类储藏室',390,16,6,0]
  ]
  for(const [id,name,label,price,wood,stone,jobs] of defs){
    if(buildings.some(b=>b.id===id)||buildings.length>=240)continue
    const def:BuildingDef={id,name,price,jobs,description:jobs?'Keep a walkable path to fishing waters. Pier 2 steps, cottage 5.':'Adds 100 storage slots and receives catches.',
      width:2,height:2,materials:{wood,stone},art:jobs?'farm':'warehouse',revenue:0,upkeep:jobs?4:2,stage:0,housing:0,amenity:0,input:{},output:{}}
    buildings.push(def)
    zh[labelKey('buildings',id,'name')]=label
    zh[labelKey('buildings',id,'description')]=jobs?'建在陆地，留出通往渔业区水边的岸地。码头最多走 2 格，小屋 5 格。':'接收渔获，每级增加 100 格共享仓储。'
  }
  if(!items.some(i=>i.id==='fish')&&items.length<240){
    items.push({id:'fish',name:'Fresh fish',description:'A fresh catch for local meals.',buy:15,sell:6,art:'food'})
    zh['items.fish.name']='鲜鱼'
    zh['items.fish.description']='渔民送回的鲜鱼，可供居民食用。'
  }
  return {...base,items,buildings,translations:{...base.translations,'zh-CN':zh}}
}