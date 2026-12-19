import type {Building,BuildingDef,GameState} from '../../types/game'
import {isPen,ranches} from '../../data/husbandry'
import {fishery} from '../../data/fishing'
import {empty} from './payroll'
import {money,updateBag} from './economy'
import {industryDay} from './production'
import {suppliers} from './supply'

// Existing sectors use their own production adapters. A recipe runs only on worker ticks.
export function operation(def?:BuildingDef){
  if(!def)return
  if(isPen(def.id))return {role:'herder',capital:60,scale:false} as const
  if(fishery(def.id))return {role:'fisher',capital:80,scale:false} as const
  if(def.id==='farm')return {role:'farmer',capital:0,scale:true} as const
  if(def.operation==='recipe')return {role:'artisan',capital:Math.min(150,Math.floor(def.price*.2)),scale:true} as const
}
export const careSize=4
export function capacity(def:BuildingDef,level:number){
  if(isPen(def.id))return Math.ceil(ranches[def.id].capacity/careSize)
  return def.jobs*(operation(def)?.scale===false?1:level)
}
export function demand(def:BuildingDef,limit:number,resources:number){
  switch(operation(def)?.role){
    case 'herder':return Math.min(limit,Math.ceil(resources/careSize))
    case 'fisher':return Math.min(limit,Math.ceil(resources/16))
    default:return limit
  }
}
export function operating(b:Building){
  return !b.construction&&b.condition>0&&!b.suspended
}

// One treasury-backed advance per physical site. Migrated dormant sites
// can receive one recovery advance, never a daily refill.
export function openUnits(s:GameState){
  const definitions=new Map(s.content.buildings.map(d=>[d.id,d]))
  for(const b of s.buildings){
    if(!operating(b))continue
    const config=operation(definitions.get(b.kind))
    if(!config?.capital)continue
    const u=(s.units??={})['site:'+b.uid]??=empty()
    if(u.capital!==undefined||u.loan)continue
    if(u.balance>=config.capital/2||u.debt||u.history||u.wages||u.income)continue
    const advance=config.capital-u.balance
    if(s.gold<advance+100)continue
    money(s,-advance,true)
    u.capital=advance
    u.balance+=advance
    u.pendingCapital=advance
  }
}

// A delivery is billed once. A unit using its own stock owes nothing to itself.
export function purchase(s:GameState,site:string,item:string,n:number,supplier?:string){
  const buyer=s.units?.['site:'+site]
  const seller=supplier&&s.units?.['site:'+supplier]
  if(!buyer||!Number.isSafeInteger(n)||n<=0||n>(s.bag[item]??0))return false
  const lots=s.logistics.provenance[item]
  const own=site===supplier
  if(!own&&(buyer.balance<n||(seller?seller.balance:s.gold)+n>1e9))return false
  if(supplier){
    if(!seller||!lots||!(lots[supplier]>=n))return false
    lots[supplier]-=n
    if(!lots[supplier])delete lots[supplier]
  }else if(s.bag[item]-Object.values(lots??{}).reduce((a,b)=>a+b,0)<n)return false
  updateBag(s,{[item]:-n},'usage',site,0,true)
  if(own)return true
  buyer.balance-=n
  const row=industryDay(s,site)
  row.purchases=(row.purchases??0)+n
  if(seller&&supplier){
    seller.balance+=n
    const sales=industryDay(s,supplier)
    sales.direct=(sales.direct??0)+n
  }else money(s,n,true)
  return true
}
export function recipeOrder(s:GameState,b:Building,d:BuildingDef,commit=false){
  const buyer=s.units?.['site:'+b.uid]
  if(!buyer||!operating(b))return false
  const orders:{item:string;id?:string;qty:number}[]=[]
  const invoices=new Map<string|undefined,number>()
  let cost=0
  for(const [item,n] of Object.entries(d.input)){
    if((s.bag[item]??0)<n)return false
    const counts=new Map<string|undefined,number>()
    for(const id of suppliers(s,item,n))counts.set(id,(counts.get(id)??0)+1)
    for(const [id,qty] of counts){
      orders.push({item,id,qty})
      if(id===b.uid)continue
      invoices.set(id,(invoices.get(id)??0)+qty)
      cost+=qty
    }
  }
  if(cost>buyer.balance-buyer.debt)return false
  for(const [id,n] of invoices){
    const cash=id?s.units?.['site:'+id]?.balance:s.gold
    if(cash===undefined||cash+n>1e9)return false
  }
  if(commit)for(const {item,id,qty} of orders)purchase(s,b.uid,item,qty,id)
  return true
}
