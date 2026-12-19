import {decide,requests} from '../src/game/systems/recovery'
import {expect,it} from 'vitest'
import {createState,Valley} from '../src/game/engine'
import {GENERATOR_VERSION} from '../src/game/generation'
import {MINUTE_MS} from '../src/game/systems/clock'
import {editZone,removeZone,updateZone,zoned} from '../src/game/systems/zones'
import {decodeSave,encodeSave} from '../src/services/saves'
import {orderFeed,animalDay,fodder,moveAnimals,phase,tend} from '../src/game/systems/animals'
import {isBlocked} from '../src/game/world'
import {settle,updateBag} from '../src/game/systems/economy'
import {tagStock} from '../src/game/systems/supply'
import {assignCareers,employmentReport} from '../src/game/systems/employment'
import {settleConsumption} from '../src/game/systems/consumption'
const fresh=()=>new Valley(createState(undefined,undefined,undefined,GENERATOR_VERSION))
function barn(kind='coop'){
  const v=fresh(),s=v.state
  expect(v.placement(kind,57,59).ok).toBe(false)
  for(let y=54;y<77;y++)for(let x=50;x<77;x++){
    const zone=editZone(s,'livestock',{x:x-1,y:y-1,width:5,height:4})
    if(!zone)continue
    if(!v.placement(kind,x,y).ok){removeZone(s,zone.id);continue}
    updateZone(s,zone.id,'livestock','Pasture')
    expect(zoned(s,x,y,'livestock')).toBe(true)
    expect(v.build(kind,x,y).ok).toBe(true)
    const b=s.buildings.at(-1)!
    expect(b.construction).toBeTruthy()
    expect(s.ecology!.pens[b.uid]).toBeUndefined()
    for(let i=0;b.construction&&i<1600;i++)v.tick(5*MINUTE_MS)
    expect(b.construction).toBeUndefined()
    expect(s.ecology!.animals.filter(a=>a.pen===b.uid)).toHaveLength(4)
    return {v,s,b}
  }
  throw Error('no plot')
}
it('orders winter reserves directly once even before a shift starts',()=>{
  const {s,b}=barn()
  s.day=84
  s.bag={wheat:65}
  s.logistics.provenance={}
  tagStock(s,'cooperative',{wheat:20})
  const buyer=s.units!['site:'+b.uid],seller=s.units!['site:cooperative'],pen=s.ecology!.pens[b.uid]
  const cash=buyer.balance,sales=seller.balance,before=pen.feed
  orderFeed(s)
  const amount=pen.feed-before
  expect(amount).toBeGreaterThanOrEqual(20)
  expect(seller.balance-sales).toBe(20)
  expect(buyer.balance).toBe(cash-amount)
  expect(s.bag.wheat).toBe(65-amount)
  orderFeed(s)
  expect(pen.feed).toBe(before+amount)
  expect(buyer.balance).toBe(cash-amount)
})
it('sells real food and winter fuel once, protects savings and recovers after shortage',()=>{
  const s=fresh().state
  s.day=85
  s.bag={milk:4,wood:2}
  for(const p of Object.values(s.residents))p.account!.savings=30
  tagStock(s,'cooperative',{milk:4})
  settle(s)
  expect(s.bag.milk??0).toBe(0)
  expect(s.bag.wood??0).toBe(0)
  expect(s.counters.spending).toBe(Object.keys(s.residents).length*3)
  expect(s.units!['site:cooperative'].balance).toBe(Object.keys(s.residents).length*2)
  expect(s.residents.mira.account!.savings).toBe(27)
  settleConsumption(s,4)
  expect(s.residents.mira.account!.savings).toBe(27)
  s.day++;settle(s)
  expect(s.residents.mira.life).toMatchObject({fed:false,heated:false,health:91})
  s.day=113;s.bag.food=4;settle(s)
  expect(s.residents.mira.life).toMatchObject({fed:true,winter:false,health:96})
})
it('migrates an archive without fauna or livestock definitions once',()=>{
  const old=structuredClone(encodeSave(fresh().state))
  delete old.state.ecology
  old.state.content.buildings=old.state.content.buildings.filter(b=>b.id!=='coop')
  for(const key in old.state.content.translations?.['zh-CN'])if(key.startsWith('buildings.coop.'))delete old.state.content.translations!['zh-CN']![key]
  const v=new Valley(decodeSave(old).state)
  expect(v.state.content.buildings.filter(b=>b.id==='coop')).toHaveLength(1)
  expect(v.state.ecology!.animals.length).toBeGreaterThan(20)
  expect(new Valley(decodeSave(encodeSave(v.state)).state).state.ecology).toEqual(v.state.ecology)
})
it('keeps wild animals on land and simulates two years of aging, young and seasonal activity',()=>{
  const v=fresh(),s=v.state,e=s.ecology!,moves=[0,0]
  let young=false
  for(let day=1;day<=224;day++){
    s.day=day
    for(let i=0;i<32;i++){s.minute=i;moveAnimals(s,v.world)}
    for(const a of e.animals){
      if(a.moved && a.moved>=day*1440)moves[Number((day-1)%112>=84)]++
      if(isBlocked(v.world,s,a.x,a.y))throw Error('invalid animal tile')
      if(phase(a)==='young')young=true
    }
    animalDay(s,v.world)
    expect(e.animals.length).toBeLessThanOrEqual(96)
  }
  console.log('wild',e.animals.length,moves,[...new Set(e.animals.map(a=>a.species))])
  expect(moves[1]/56).toBeLessThan(moves[0]/168)
  expect(young).toBe(true)
  expect(new Set(e.animals.map(a=>a.species)).size).toBe(3)
})
it('commissions a coop, hires through normal payroll and feeds the flock',()=>{
  const {v,s,b}=barn()
  s.autoManage=true
  for(let i=0;i<1500&&!s.ecology!.pens[b.uid].cared;i++)v.tick(5*MINUTE_MS)
  expect(Object.values(s.residents).some(p=>p.profession==='herder'&&p.workplace===b.uid)).toBe(true)
  const pen=s.ecology!.pens[b.uid]
  expect(pen.consumed).toBeGreaterThan(0)
  expect(s.bag.egg).toBeGreaterThan(0)
  const prior=JSON.stringify([s.bag,s.units])
  tend(s,b)
  expect(JSON.stringify([s.bag,s.units])).toEqual(prior)
  const spent=pen.spent
  v.nextDay()
  expect(s.units!['site:'+b.uid].wages).toBeGreaterThan(0)
  expect(s.ledger.at(-1)!.production!.industries[b.uid].expenses).toBe(3+spent)
  expect(decodeSave(encodeSave(s)).state.ecology).toEqual(s.ecology)
},30000)
it.each([['cowshed','milk'],['fold','wool'],['pigsty','pork']])('feeds and collects %s with real inventory and finite stock', (kind,product)=>{
  const {v,s,b}=barn(kind),e=s.ecology!,pen=e.pens[b.uid]
  for(let i=0;i<50&&!s.bag[product];i++){
    if(i) s.day++
    const inventory=()=>fodder.reduce((n,id)=>n+(s.bag[id]??0),0)
    const before=inventory(), cash=s.units!['site:'+b.uid].balance
    const count=e.animals.filter(a=>a.pen===b.uid).length
    tend(s,b)
    expect(before-inventory()).toBe(pen.spent)
    expect(cash-s.units!['site:'+b.uid].balance).toBe(pen.spent)
    if(s.bag.pork)expect(e.animals.filter(a=>a.pen===b.uid)).toHaveLength(count-1)
    animalDay(s,v.world)
  }
  expect(s.bag[product]).toBeGreaterThan(0)
  for(const item of fodder)updateBag(s,{[item]:-(s.bag[item]??0)})
  for(let i=0;i<8;i++){s.day++;tend(s,b);animalDay(s,v.world)}
  expect(pen.short).toBe(true)
  expect(e.animals.some(a=>a.pen===b.uid&&a.health<100)).toBe(true)
},15000)
it('keeps actual accounts, seasonal hiring and animal stocks consistent over a working year',()=>{
  const {v,s,b}=barn()
  s.autoManage=true
  const demand=new Set<number>()
  const records=[]
  let meals=0, wages=0, feed=0, sales=0, born=0
  const baselines=s.ecology!.serial
  for(let i=0;i<119;i++){
    const start=s.day, key='site:'+b.uid
    const balance=s.units![key].balance
    while(s.day===start)v.tick(5*MINUTE_MS)
    const unit=s.units![key],pen=s.ecology!.pens[b.uid]
    const head=s.ecology!.animals.filter(a=>a.pen===b.uid).length
    const jobs=employmentReport(v).sites.get(b.uid)!
    expect(jobs.needed).toBe(Math.ceil(head/4))
    demand.add(jobs.needed)
    expect(new Set(pen.crew).size).toBe(pen.crew?.length??0)
    expect(unit.balance).toBe(balance+unit.transfer-unit.wages-pen.lastCost-(unit.maintenance??0))
    expect(unit.balance).toBeGreaterThanOrEqual(0)
    expect(Object.values(s.bag).every(n=>n>=0)).toBe(true)
    expect(Object.values(s.residents).every(p=>p.account!.savings>=0)).toBe(true)
    meals+=s.ledger.at(-1)!.production!.consumed.egg??0
    wages+=unit.wages;feed+=pen.lastUsed;sales+=unit.income
    born+=s.ecology!.animals.filter(a=>a.pen===b.uid&&a.age===0&&a.id>baselines).length
    if(start%28===0||i===118){
      records.push({start,pop:s.population,gold:s.gold,food:s.bag.food??0,herd:s.ecology!.animals.filter(a=>a.pen===b.uid).length,cash:unit.balance,debt:unit.debt,farmers:Object.values(s.residents).filter(p=>p.profession==='farmer').length})
      expect(decodeSave(encodeSave(s)).state.ecology).toEqual(s.ecology)
    }
  }
  console.log(JSON.stringify({records,meals,wages,feed,sales,born}))
  expect(records.at(-1)!.herd).toBeGreaterThanOrEqual(2)
  expect(demand.has(1)&&demand.has(2)).toBe(true)
  expect(Math.min(meals,wages,feed,sales,born)).toBeGreaterThan(0)
},60000)

it('moves an unlocked idle farmer to an vacant job in winter and fills a spring vacancy',()=>{
  const v=fresh(),s=v.state
  for(const id of Object.keys(s.residents))v.residents.assign(id,null,null)
  const person=s.residents.mira
  person.manualJob=false
  v.residents.automaticAssign('mira','farmer','cooperative')
  expect(person.profession).toBe('farmer')
  s.autoManage=true;s.day=85
  assignCareers(v)
  expect(person.profession).toBeTruthy()
  expect(person.profession).not.toBe('farmer')
  expect(person.seasonalFarm).toBe('cooperative')
  const spring=s.residents.nora
  spring.manualJob=false
  s.day=113
  assignCareers(v)
  expect(person.profession).toBe('farmer')
  expect(person.workplace).toBe('cooperative')
  expect(person.seasonalFarm).toBeUndefined()
})
it('credits farm feed sales exactly once alongside payroll',()=>{
  const {s,b}=barn()
  const pen=s.ecology!.pens[b.uid]
  if(!s.units?.['site:cooperative'])throw Error('missing supplier')
  const supplier=s.units['site:cooperative']
  const before=supplier.balance
  updateBag(s,{wheat:8},'production','cooperative')
  tagStock(s,'cooperative',{wheat:8})
  tend(s,b)
  expect(pen.spent).toBeGreaterThan(0)
  expect(supplier.balance).toBe(before+pen.spent)
  expect(s.bag.wheat).toBe(8-pen.spent)
  expect(s.production.industries.cooperative.direct).toBe(pen.spent)
  settle(s)
  expect(supplier.balance).toBe(before+pen.spent+supplier.transfer-supplier.wages)
})

it('restarts a pigsty with a legacy 16g loan, delivers pork and repays from sales',()=>{
  const {v,s,b}=barn('pigsty')
  const u=s.units!['site:'+b.uid]
  s.autoManage=true
  u.balance=16
  u.loan={issued:s.day,principal:16,remaining:16,lastDay:s.day,payments:[]}
  v.setSpeed(1)
  const roundTrip=()=>decodeSave(JSON.parse(JSON.stringify(encodeSave(s)))).state.units!['site:'+b.uid]
  expect(roundTrip().loan).toEqual(u.loan)
  while(s.day===u.loan.issued)v.tick(5*MINUTE_MS)
  const r=requests(s).get(b.uid)!
  expect(r.gap).toBeGreaterThan(0)
  expect(decide(s,b.uid,r.gap,false)).toBe(true)
  expect(decide(s,b.uid,r.gap,true)).toBe(false)
  expect(roundTrip().rejectedDay).toBe(s.day)
  const next=s.day+1
  while(s.day<next)v.tick(5*MINUTE_MS)
  const amount=requests(s).get(b.uid)!.gap
  const treasury=s.gold
  expect(decide(s,b.uid,amount,true)).toBe(true)
  expect(s.gold).toBe(treasury-amount)
  expect(decide(s,b.uid,amount,true)).toBe(false)
  expect(u.loan.remaining).toBe(16+amount)
  let feed=0,wages=0,sales=0,pork=0,additional=0
  for(let day=0;day<35;day++){
    const start=s.day
    while(start===s.day)v.tick(5*MINUTE_MS)
    if(!additional&&u.balance<50&&pork>0){
      const next=requests(s).get(b.uid)
      if(next?.amount&&!next.blocked&&decide(s,b.uid,next.amount,true))additional=next.amount
    }
    feed+=s.ecology!.pens[b.uid].lastCost
    wages+=u.wages;sales+=u.income
    pork+=s.ledger.at(-1)?.production?.industries[b.uid]?.produced.pork??0
  }
  console.log({amount,additional,feed,wages,sales,pork,loan:u.loan,balance:u.balance})
  expect(roundTrip().loan).toEqual(u.loan)
  expect(additional).toBeGreaterThan(0)
  expect(u.balance).toBeGreaterThan(0)
  expect(u.loan.remaining+u.loan.payments.reduce((n,p)=>n+p.amount,0)).toBe(16+amount+additional)
  expect(u.loan.remaining).toBeLessThanOrEqual(260)
  expect(Object.values(s.residents).some(p=>p.profession==='herder'&&p.workplace===b.uid)).toBe(true)
  for(const n of [feed,wages,sales,pork,u.loan.payments.length])expect(n).toBeGreaterThan(0)
},30000)
