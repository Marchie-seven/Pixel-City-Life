import type {GameState} from '../../types/game'
import {ages,dailyFeed,feedTarget,fodder,phase} from './animals'
import {professionTerms,WAGE_MINUTES} from './career'
import {seasonOf} from './calendar'
import {canSow,growthRate,openFields} from './fieldClimate'
import {money} from './economy'
import {careSize,operation} from './operations'
import {empty,payer,rate} from './payroll'
import {jobSites,professions,type Profession} from './residents'
import {WORK_RULES} from './workRules'
import {suppliers} from './supply'

// Snapshot once per ledger refresh. Requote on approval, never on world ticks.
export function requests(s:GameState){
  const roles=new Map<string,Profession>()
  for(const role of professions)for(const b of jobSites(s,role)){
    if(!roles.has(b.uid)&&payer(role,b.uid)!=='public')roles.set(b.uid,role)
  }
  const payroll=new Map<string,number>(),arrears=new Map<string,number>()
  for(const p of Object.values(s.residents)){
    if(p.profession&&p.workplace&&payer(p.profession,p.workplace)!=='public')
      payroll.set(p.workplace,(payroll.get(p.workplace)??0)+rate(p,p.profession))
    for(const [key,n] of Object.entries(p.account?.arrears??{}))arrears.set(key,(arrears.get(key)??0)+n)
  }
  const result=new Map<string,Request>()
  const defs=new Map(s.content.buildings.map(d=>[d.id,d]))
  for(const b of s.buildings){
    const id=b.uid,key='site:'+id,u=s.units?.[key]??empty(),d=defs.get(b.kind),role=roles.get(id)
    if(!d?.jobs||!role||b.owner||d.housing||b.construction||!b.condition||b.suspended)continue
    const debt=Math.max(u.debt,arrears.get(key)??0)
    const pay=payroll.get(id)||professionTerms[role].wage
    const op=operation(d)
    let days=1,inputs=0,feed=0,stored=0,missing=false
    let wages=pay,reserve=op?.capital?pay:pay*2
    if(role==='herder'){
      const pen=s.ecology?.pens[id],herd=s.ecology?.animals.filter(a=>a.pen===id)??[]
      if(!pen||!herd.length)continue
      // Pork requires a replacement adult beyond the four breeding animals.
      if(b.kind==='pigsty'&&herd.filter(a=>phase(a)!=='young').length<=4){
        const young=herd.filter(a=>phase(a)==='young')
        const cooldown=herd.map(a=>a.cooldown).sort((a,b)=>a-b)[1]??0
        days=2+(young.length?Math.min(...young.map(a=>ages.pig-a.age)):ages.pig+Math.max(1,cooldown))
      }
      const daily=dailyFeed(herd.length,seasonOf(s.day)==='Winter')
      const target=Math.max(feedTarget(herd.length,s.day),days*daily)
      stored=Math.min(target,pen.feed)
      feed=target-stored
      const grain=fodder.reduce((n,k)=>n+(s.bag[k]??0),0)
      missing=pen.feed<daily&&grain-Math.ceil(s.population/3)<daily-pen.feed
      wages=Math.ceil(pay*WORK_RULES.herder.minutes/WAGE_MINUTES)*days
      // The first litter adds a second daily care round while the young mature.
      if(b.kind==='pigsty'&&days>1){
        const rounds=Math.ceil(Math.max(herd.length,careSize+1)/careSize)
        const extra=Math.max(0,rounds*professionTerms.herder.wage-pay)
        wages+=Math.ceil(extra*WORK_RULES.herder.minutes/WAGE_MINUTES*Math.min(days,ages.pig))
      }
      reserve=4+Math.ceil(pay/3)
    }else{
      if(role==='farmer'){
        const candidates=s.content.crops.filter(c=>canSow(c,s.day))
        const crop=candidates.find(c=>s.bag[c.seed])??candidates[0]
        if(!openFields(s.day)){
          if(!debt)continue
          days=0;wages=0;reserve=0
        }else if(crop){
          days=Math.ceil(crop.days/growthRate(crop,s.day))
          missing=!s.bag[crop.seed]
          wages*=days
        }
      }
      for(const [item,n] of Object.entries(d.input)){
        if((s.bag[item]??0)<n)missing=true
        if(d.operation==='recipe'){
          const own=suppliers(s,item,n).filter(source=>source===id).length
          inputs+=n-own;stored+=own
        }
      }
    }
    const upkeep=op?.capital?d.upkeep*b.level*days:0
    const gap=Math.max(0,debt+wages+inputs+feed+upkeep+reserve-u.balance)
    const loan=u.loan,active=loan?.remaining?loan:undefined
    const ceiling=Math.min(300,Math.floor(d.price/2))
    // Repayments release credit, with a separate lifetime draw cap per contract.
    const limit=Math.max(0,Math.min(ceiling-(active?.remaining??0),2*ceiling-(active?.principal??0)))
    // A capped advance must at least fund arrears and one real resumption shift.
    const floor=Math.max(1,debt+inputs+(role==='herder'?Math.ceil(pay/3)+4+Math.min(feed,3):op?.capital?pay+d.upkeep*b.level:2*pay)-u.balance)
    const amount=Math.min(gap,limit)
    const blocked=u.rejectedDay===s.day?'declined':(active?.drawn??active?.issued??loan?.lastDay??0)>=s.day?'today':
      gap>limit&&amount<floor?'ceiling':amount>s.gold?'treasury':undefined
    if(gap||missing)result.set(id,{amount,days,debt,wages,inputs,feed,upkeep,reserve,stored,balance:u.balance,gap,limit,missing,blocked})
  }
  return result
}
interface Request {
  amount:number;days:number;debt:number;wages:number;inputs:number;feed:number;upkeep:number;reserve:number
  stored:number;balance:number;gap:number;limit:number;missing:boolean;blocked?:string
}

export function decide(s:GameState,id:string,expected:number,approve:boolean){
  const r=requests(s).get(id)
  if(!r||!Number.isSafeInteger(expected)||expected<=0||!r.amount||r.amount!==expected||r.blocked==='today'||r.blocked==='declined'||approve&&r.blocked)return false
  const u=(s.units??={})['site:'+id]??=empty()
  if(!approve){u.rejectedDay=s.day;return true}
  const n=r.amount
  money(s,-n,true)
  u.balance+=n
  if(u.loan?.remaining){
    u.loan.principal+=n
    u.loan.remaining+=n
    u.loan.lastDay=u.loan.drawn=s.day
  }else u.loan={issued:s.day,principal:n,remaining:n,lastDay:s.day,payments:[]}
  return true
}
