import type { GameState } from '../../types/game'
import { money, updateBag } from './economy'
import { post, reserve } from './residentEconomy'
import { recordNotice } from './notices'

// The forecast already withdraws one ration per three people. Bill served
// households once. A basic ration remains accessible to penniless newcomers.
export function settleConsumption(state:GameState, available:number) {
  const c=state.counters
  if(c.consumptionDay===state.day) return
  c.consumptionDay=state.day
  c.spending=c.shortages=c.subsidized=0
  const people=Object.entries(state.residents)
  const committed=state.buildings.reduce((n,b)=>n+(b.construction?.prepaid?0:b.construction?.materials.wood??0),0)
  let fuel=Math.max(0,(state.bag.wood??0)-committed), used=0
  for(let i=0;i<people.length;i++){
    const [id,p]=people[(state.day*17+i)%people.length]
    const a=p.account!
    const price=a.lastWage>=35?3:2
    let missing=i>=available*3
    if(!missing){
      if(a.savings>=price && state.gold+c.spending+price<=1e9){
        post(a,state.day,'food',-price)
        c.spending+=price
      } else c.subsidized++
    }
    // Stagger purchases of household fuel. Keep public works materials aside.
    const period=!state.homes[id]?7:a.lastWage>=35?10:14
    if((state.day+(state.day*17+i)%people.length)%period===0 && a.savings>=reserve(p)+4 && state.gold+c.spending+4<=1e9){
      if(fuel>0){
        fuel--; used++
        post(a,state.day,'goods',-4)
        c.spending+=4
      } else missing=true
    }
    if(missing){ c.shortages++; p.satisfaction=Math.max(0,p.satisfaction-5) }
  }
  if(used) updateBag(state,{wood:-used},'usage',undefined,0,true)
  money(state,c.spending,true)
  c.spending+=c.shopToday??0
  c.shopToday=0
  if(c.shortages) recordNotice(state,'supplies',{subject:'households',amount:c.shortages})
}
