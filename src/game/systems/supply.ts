import type { GameState, Resources } from '../../types/game'
import { stock, unlimitedItem } from './debugRules'
import { industryDay } from './production'
import { money } from './economy'

export const foods = ['food','wheat','turnip','carrot','bean','tomato','kale','pumpkin','bread','egg','milk','chicken-meat','beef','mutton','pork']
const fresh=new Set(['milk','egg','chicken-meat','beef','mutton','pork'])
export function hasRations(s:GameState){
  const need=Math.max(1,Math.ceil(s.population/3))
  let n=0
  for(const id of foods){
    n+=stock(s,id)
    if(n>=need)return true
  }
  return false
}
export const fuel = { item:'wood', peoplePerUnit: 6 }
export function tagStock(s:GameState, uid:string, goods:Resources) {
  for(const [id,n] of Object.entries(goods)){
    if(!n || ![...foods,'wood','wool'].includes(id))continue
    const tags=s.logistics.provenance[id]??={}
    tags[uid]=(tags[uid]??0)+n
  }
}
// Match allocateInventory's public-first FIFO order. Snapshot before removing goods.
export function suppliers(s:GameState,id:string,count:number){
  const rows=Object.entries(s.logistics.provenance[id]??{})
  const result:(string|undefined)[]=[]
  result.length=Math.min(count,Math.max(0,(s.bag[id]??0)-rows.reduce((n,[,v])=>n+v,0)))
  for(const [uid,n] of rows){
    for(let i=0;i<n && result.length<count;i++)result.push(uid)
    if(result.length===count)break
  }
  return result
}
export function rationPlan(s:GameState,required:number){
  const meals:(string|undefined)[]=[], taken:Resources={}
  const available=foods.reduce((total,id)=>total+stock(s,id),0)
  // Split demand across stocked foods instead of draining one crop first.
  const choices=foods.filter(id=>stock(s,id)>0)
  if(choices.length)choices.push(...choices.splice(0,s.day%choices.length))
  // Fresh milk, eggs and meat rotate ahead of dry goods.
  choices.sort((a,b)=>Number(fresh.has(b))-Number(fresh.has(a)))
  let left=required
  while(left&&choices.length){
    const id=choices.shift()!
    const qty=stock(s,id)-(taken[id]??0)
    const used=Math.min(Math.ceil(left/(fresh.has(id)?Math.min(2,choices.length+1):choices.length+1)),qty)
    left-=used
    if(unlimitedItem(s,id))meals.length+=used
    else {
      const offset=taken[id]??0
      taken[id]=offset+used
      meals.push(...suppliers(s,id,offset+used).slice(offset))
      if(qty>used)choices.push(id)
    }
  }
  return {available,meals,taken}
}

// Household receipts pass through the existing clearing account. Payroll has
// already closed, so remit only the new sales; never pay the previous day twice.
export function retail(s:GameState,seller:string|undefined,amount:number){
  money(s,amount,true)
  const unit=seller && s.units?.['site:'+seller]
  if(!seller || !unit || unit.balance+amount>1e9)return
  industryDay(s,seller).income+=amount
  unit.income+=amount
  unit.balance+=amount
  unit.transfer+=amount
  unit.average+=Math.round(amount/3)
  s.counters.retainedToday=(s.counters.retainedToday??0)+amount
  money(s,-amount,true)
}
