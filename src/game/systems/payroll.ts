import {fishery} from '../../data/fishing'
import {isPen} from '../../data/husbandry'
import {openFields} from './fieldClimate'
import type { Building, GameState, Resources } from '../../types/game'
import type { Profession, Resident } from './residents'
import { professionTerms, WAGE_MINUTES } from './career'
import { money } from './economy'
import { newAccount, post, type PersonalAccount } from './residentEconomy'

export interface Unit {
  rejectedDay?:number
  loan?:import('./loans').WorkingLoan
  capital?:number; pendingCapital?:number; maintenance?:number;
  balance:number; income:number; wages:number; startup:number; history:number; days:number
  average:number; debt:number; transfer:number
}
export const empty=():Unit=>({balance:0,income:0,wages:0,startup:0,history:0,days:0,average:0,debt:0,transfer:0})
export const payer=(role:Profession,uid:string)=>['builder','road-worker','teacher','researcher','doctor'].includes(role)?'public':'site:'+uid
// Shared hiring budget, separate claims for each school and infirmary.
export const claimKey=(role:Profession,uid:string)=>uid && ['teacher','researcher','doctor'].includes(role)?'public:'+uid:payer(role,uid)
export const rate=(p:Resident,role:Profession)=>Math.round(professionTerms[role].wage*(1+.1*(p.training??0)))
export const total=(row?:Resources)=>Object.values(row??{}).reduce((a,b)=>a+b,0)
const startupLimit=(price:number)=>Math.min(150,Math.floor(price*.17))
// Reserve existing salaries before evaluating applicants, including batch assignments.
export function hiringPlan(s:GameState,except=new Set<string>()){
  const defs=new Map(s.content.buildings.map(d=>[d.id,d]))
  const used=new Map<string,number>(), debt=new Map<string,number>()
  const reserve=(p:Resident,role:Profession,site:string,sign=1)=>{
    const key=payer(role,site)
    used.set(key,(used.get(key)??0)+sign*rate(p,role))
  }
  for(const [id,p] of Object.entries(s.residents)){
    if(!except.has(id)&&p.profession&&p.workplace) reserve(p,p.profession,p.workplace)
    for(const [k,v] of Object.entries(p.account?.arrears??{})) debt.set(k.startsWith('public:')?'public':k,(debt.get(k.startsWith('public:')?'public':k)??0)+v)
  }
  const totalBudget=(b:Building,role:Profession)=>{
    const k=payer(role,b.uid), u=s.units?.[k]
    if(debt.get(k)) return 0
    const committed=used.get(k)??0
    if(k==='public') return Math.max(0,Math.floor(s.gold/3))
    const def=defs.get(b.kind)
    const forecast=Math.floor((def?.revenue??0)*b.level*b.condition*.0085)
    if((role==='fisher'||role==='herder'||def?.operation==='recipe')&&!u)return 0
    if((role==='fisher'||def?.operation==='recipe')&&u){
      return Math.max(0,u.balance-(def?.upkeep??0)*b.level)
    }
    if(role==='herder'&&u){
      // One daily care round, budgeted with a safety margin for illness and feed.
      return Math.max(0,(u.balance-4)*3)
    }
    const initial=!u?.days && s.gold>=500 ? startupLimit(def?.price??0) : 0
    const income=role==='farmer'&&!committed&&openFields(s.day)?Math.max(forecast,Math.floor((u?.average??0)*.85)):u?.days?Math.floor(u.average*.85):forecast
    return Math.max(0,income+Math.floor((u?.balance??0)/2)+initial)
  }
  const available=(b:Building,role:Profession)=>Math.max(0,totalBudget(b,role)-(used.get(payer(role,b.uid))??0))
  return {reserve,available,totalBudget}
}

type Claim={a:PersonalAccount; amount:number; role:string}
// Set tomorrow's staffed minutes without changing already accrued wages.
export function scheduleShifts(s:GameState){
  const groups=new Map<string,Resident[]>()
  for(const p of Object.values(s.residents)){
    delete p.paidShift
    if(!p.profession||!p.workplace) continue
    const key=payer(p.profession,p.workplace)
    const list=groups.get(key)??[]
    list.push(p);groups.set(key,list)
  }
  for(const [key,staff] of groups){
    const u=s.units?.[key]
    const serviceDebt=key==='public'?Object.entries(s.units??{}).reduce((n,[id,unit])=>n+(id.startsWith('public:')?unit.debt:0),0):0
    if(!u?.days && key!=='public')continue
    const debt=(u?.debt??0)+serviceDebt
    const full=staff.reduce((n,p)=>n+rate(p,p.profession!),0)
    const income=key==='public'?Math.floor(s.gold/3):Math.floor(.85*Math.min(u!.income,u!.average))+u!.balance
    if(!s.autoManage && !debt || income>=full+debt)continue
    // Units awaiting their first sale can fulfil a production cycle. Existing
    // debt suspends further unfunded work until inventory earns cash.
    if(!income && !debt)continue
    const minutes=Math.max(0,Math.floor((income-debt)*WAGE_MINUTES/full)-8)
    for(const p of staff)p.paidShift=minutes
  }
}

export function distribute(s:GameState,people:Resident[],net:number){
  const units=s.units??={}
  const pools=new Map<string,{old:Claim[];today:Claim[]}>()
  const c=s.counters
  c.publicPay=c.privatePay=c.sitePay=c.startupToday=c.retainedToday=0
  const pool=(key:string)=>{
    let p=pools.get(key)
    if(!p){p={old:[],today:[]};pools.set(key,p)}
    return p
  }
  for(const key of Object.keys(units)) pool(key)
  for(const p of people){
    const a=p.account??=newAccount()
    if(a.workedMinutes>0)p.idleDays=0
    else if(p.profession)p.idleDays=Math.min(1000000,(p.idleDays??0)+1)
    a.lastSettlement=s.day
    a.lastWage=0
    const old={...a.roleDebt}
    for(const [key,n] of Object.entries(a.arrears??{})){
      let left=n
      for(const [line,amount] of Object.entries(old)){
        if(!line.startsWith(key+'|') || !left) continue
        pool(key).old.push({a,amount:Math.min(left,amount),role:line.slice(key.length+1)})
        left-=Math.min(left,amount)
      }
      if(left) pool(key).old.push({a,amount:left,role:'legacy'})
    }
    a.arrears={};a.roleDebt={}
    for(const [key,value] of Object.entries(a.sources??{legacy:a.wageUnits??Math.min(48,Math.floor(a.workedMinutes/8))*WAGE_MINUTES})){
      const accrued=value+(a.fractions?.[key]??0)
      if(accrued%WAGE_MINUTES) (a.fractions??={})[key]=accrued%WAGE_MINUTES
      else if(a.fractions) delete a.fractions[key]
      const amount=Math.floor(accrued/WAGE_MINUTES)
      if(amount) pool(key).today.push({a,amount,role:a.shiftRoles?.[key]??p.profession??'legacy'})
    }
    a.sources=a.shiftRoles=undefined
    a.workedMinutes=a.wageUnits=0
  }
  const launch=new Set(people.filter(p=>p.manualJob||p.career?.changed).map(p=>p.workplace))
  const definitions=new Map(s.content.buildings.map(d=>[d.id,d]))
  const sites=new Map(s.buildings.map(b=>[b.uid,b]))
  for(const [id,b] of sites){
    const d=s.content.buildings.find(def=>def.id===b.kind)
    if(!b.construction&&d?.jobs&&(d.art==='school'||b.kind.endsWith('town-infirmary')))pool('public:'+id)
    else if(!b.construction&&d?.jobs&&!['school','builders-guild','roadworks'].includes(b.kind)) pool('site:'+id)
  }
  // Receipts have already entered the treasury. Transfer once to a separate
  // operating account and pay workers from that account, never from both.
  for(const [key,claims] of [...pools].sort((a,b)=>Number(!!b[1].old.length)-Number(!!a[1].old.length))){
    const site=key.startsWith('site:'), uid=key.slice(5)
    const u=units[key]??=empty()
    const prior=claims.old.reduce((n,x)=>n+x.amount,0)
    if(!u.days) u.history=prior
    const revenue=site?s.production.industries[uid]?.income??0:0
    // Feed invoices were paid directly between units, not through treasury.
    const direct=site?s.production.industries[uid]?.direct??0:0
    u.income=revenue+direct
    u.average=u.days?Math.round((u.average*2+u.income)/3):u.income
    if(direct)s.production.industries[uid].income+=direct
    u.startup=u.transfer=u.wages=u.debt=0
    if(site){
      const current=claims.today.reduce((n,x)=>n+x.amount,0)
      if(!u.days && !prior && current && sites.has(uid) && s.gold>=500 && u.capital===undefined && !u.loan && (launch.has(uid)||!revenue)){
        const price=s.content.buildings.find(d=>d.id===sites.get(uid)?.kind)?.price??0
        u.startup=Math.min(startupLimit(price),Math.max(0,current-Math.floor(revenue*.85)))
      }
      const limit=sites.get(uid)?.kind==='farm'&&(current||prior||u.days)?Math.max(0,60-u.balance):sites.has(uid)?Math.max(0,2*current-u.balance):0
      const kind=sites.get(uid)?.kind??''
      // Market exports for fisheries and pens were collected by the city at sale time.
      // Pass the actual proceeds to their owner, even on days without a wage claim.
      const due=fishery(kind)||isPen(kind)||definitions.get(kind)?.operation==='recipe'?revenue:Math.min(Math.floor(revenue*.85),prior+current+limit)
      const share=Math.max(0,Math.min(s.gold-u.startup,due,1e9-u.balance-u.startup))
      u.transfer=share+u.startup
      money(s,-u.transfer,true)
      u.balance+=u.transfer
      u.startup+=u.pendingCapital??0
      delete u.pendingCapital
      c.startupToday+=u.startup
      c.retainedToday+=share
    }
    if(!site||u.days||claims.old.length||claims.today.length) u.days++
    let cash=site?u.balance:key==='escrow'?Infinity:key==='legacy'?Math.min(s.gold,Math.max(0,Math.floor(.35*Math.min(20,net)+.7*Math.max(0,net-20)))):s.gold
    for(const group of [claims.old,claims.today]){
      let sum=group.reduce((n,x)=>n+x.amount,0)
      for(const {a,amount,role} of group){
        const pay=Math.min(1e9-a.savings-a.lastWage,amount,Math.floor(amount*Math.min(sum,cash)/sum))
        cash-=pay; sum-=amount; u.wages+=pay; a.lastWage+=pay
        const left=amount-pay
        if(left){
          u.debt+=left
          if(group===claims.today) u.history+=left
          a.arrears![key]=(a.arrears![key]??0)+left
          const line=key+'|'+role
          a.roleDebt![line]=(a.roleDebt![line]??0)+left
        }
      }
    }
    if(site){
      u.balance-=u.wages
      if(!sites.has(uid)&&u.balance){
        const refund=Math.min(1e9-s.gold,u.balance)
        money(s,refund,true);u.balance-=refund
      }
    }else if(key!=='escrow') money(s,-u.wages,true)
    c[key==='escrow'?'privatePay':site?'sitePay':'publicPay']+=u.wages
  }
  for(const p of people){
    const a=p.account!
    post(a,s.day,'wage',a.lastWage)
    a.lifetimeWages=Math.min(1e9,a.lifetimeWages+a.lastWage)
    const current=p.profession&&p.workplace?claimKey(p.profession,p.workplace):''
    a.lateDays=a.arrears?.[current]?(a.lateDays??0)+1:0
    if(total(a.arrears)) p.satisfaction=Math.max(0,p.satisfaction-Math.min(12,2+a.lateDays))
  }
}
