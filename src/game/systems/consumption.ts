import type { GameState } from '../../types/game'
import { updateBag } from './economy'
import { post, reserve } from './residentEconomy'
import { recordNotice } from './notices'
import { seasonOf } from './calendar'
import { fuel, retail, suppliers } from './supply'

export interface Living { health:number; fed:boolean; heated:boolean; winter:boolean; spent:number; day:number }
export const livingRate = (life?:Living)=>life ? .6+.004*life.health : 1

// The forecast withdraws the food. Each ration serves at most three residents.
export function settleConsumption(state:GameState, available:number, sellers:(string|undefined)[] = []) {
  const c=state.counters
  if(c.consumptionDay===state.day) return
  c.consumptionDay=state.day
  c.spending=c.shortages=c.subsidized=c.cold=c.hungry=c.heating=0
  c.meals=Math.min(state.population,available*3)
  c.rations=Math.ceil(c.meals/3)
  c.mealCosts=0
  const people=Object.entries(state.residents)
  const committed=state.buildings.reduce((n,b)=>n+(b.construction?.prepaid?0:b.construction?.materials.wood??0),0)
  const wood=Math.max(0,(state.bag[fuel.item]??0)-committed)
  const winter=seasonOf(state.day)==='Winter'
  const sources=suppliers(state,fuel.item,Math.min(wood,people.length))
  const wool=suppliers(state,'wool',Math.min(people.length,state.bag.wool??0))
  let textiles=0
  let used=0
  const receipts=new Map<string|undefined,number>()
  for(let i=0;i<people.length;i++){
    const [id,p]=people[(state.day*17+i)%people.length]
    const a=p.account!
    const fed=i<available*3
    const heated=!winter || i<wood*fuel.peoplePerUnit
    let spent=0
    function buy(kind:'food'|'goods',price:number,seller?:string){
      if(a.savings<price || state.gold+c.spending+price>1e9){ c.subsidized++;return }
      post(a,state.day,kind,-price)
      if(kind==='food')c.mealCosts+=price
      spent+=price
      c.spending+=price
      receipts.set(seller,(receipts.get(seller)??0)+price)
    }
    if(fed){
      const seller=sellers[Math.floor(i/3)]
      const premium=seller&&state.ecology?.pens[seller]&&a.savings>=reserve(p)+3
      buy('food',premium||a.lastWage>=35?3:2,seller)
    }
    else c.hungry++
    if(winter){
      if(heated){
        const index=Math.floor(i/fuel.peoplePerUnit)
        used=index+1
        buy('goods',1,sources[index])
      }else c.cold++
    }else{
      const period=!state.homes[id]?7:a.lastWage>=35?10:14
      if((state.day+(state.day*17+i)%people.length)%period===0 && a.savings>=reserve(p)+4){
        if(textiles<wool.length)buy('goods',4,wool[textiles++])
        else if(used<wood)buy('goods',4,sources[used++])
      }
    }
    const loss=Number(!fed)*6+Number(!heated)*3
    const health=Math.min(100,Math.max(0,(p.life?.health??100)+(loss?-loss:5)))
    if(loss){c.shortages++;p.satisfaction=Math.max(0,p.satisfaction-loss)}
    else if((p.life?.health??100)<100)p.satisfaction=Math.min(100,p.satisfaction+4)
    p.life={health,fed,heated,winter,spent:spent+(p.shopping??0),day:state.day}
    p.shopping=0
  }
  if(textiles)updateBag(state,{wool:-textiles},'usage',undefined,0,true)
  if(used)updateBag(state,{[fuel.item]:-used},'usage',undefined,0,true)
  c.heating=winter?used:0
  for(const [uid,value] of receipts)retail(state,uid,value)
  c.spending+=c.shopToday??0
  c.shopToday=0
  if(c.shortages)recordNotice(state,'supplies',{subject:'households',amount:c.shortages})
}
