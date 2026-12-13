import {addResidents} from '../src/game/systems/population'
import {it,expect} from 'vitest'
import {Valley} from '../src/game/engine'
import {scenario} from '../src/game/systems/scenarios'
import {autonomousDay} from '../src/game/systems/automation'
import {editZone} from '../src/game/systems/zones'
import {settleWages,creditLabor} from '../src/game/systems/residentEconomy'
import {hiringPlan,total} from '../src/game/systems/payroll'
import {industryDay} from '../src/game/systems/production'
import {decodeSave,encodeSave} from '../src/services/saves'
import {MINUTE_MS} from '../src/game/systems/clock'

it('reserves public housing only with public funds, land and a real crew',()=>{
  const s=scenario('shortage'),v=new Valley(s)
  const home=s.buildings.find(b=>b.uid==='homestead')!
  const area={x:home.x-2,y:home.y,width:2,height:2}
  expect(editZone(s,'publicHousing',area)).toBeTruthy()
  const gold=s.gold, savings=s.residents.nora.account!.savings
  autonomousDay(v)
  const b=s.buildings.find(b=>b.x===area.x&&b.y===area.y)!
  expect(b.construction?.progress).toBe(0)
  expect(b.owner).toBeUndefined()
  expect(s.gold).toBe(gold-480)
  expect(s.residents.nora.account!.savings).toBe(savings)
  autonomousDay(v)
  expect(s.gold).toBe(gold-480)
  const restored=decodeSave(encodeSave(s,true)).state
  autonomousDay(new Valley(restored))
  expect(restored.gold).toBe(gold-480)
  expect(restored.buildings.filter(site=>site.uid===b.uid)).toHaveLength(1)
  v.setSpeed(1)
  for(let i=0;i<4320&&b.construction;i++)v.tick(MINUTE_MS)
  expect(b.construction).toBeUndefined()
  expect(decodeSave(encodeSave(s,true)).state.zones.some(z=>z.kind==='publicHousing')).toBe(true)
})
it('protects private zones from public builds and preserves reserves',()=>{
  const s=scenario('commission'),v=new Valley(s)
  const a=s.zones.find(z=>z.kind==='housing'&&z.bounds.some(r=>r.x===s.buildings[0].x-2))!
  const pos=a.bounds[0]
  expect(v.build('cottage',pos.x,pos.y).ok).toBe(false)
  const buyer=s.residents.nora.account!
  const savings=buyer.savings
  const gold=s.gold
  autonomousDay(v)
  expect(s.gold).toBe(gold)
  const order=s.buildings.find(b=>b.owner==='nora')!.construction!
  expect(order.prepaid).toBe(true)
  const paid=order.paid+Object.entries(order.materials).reduce((sum,[id,n])=>sum+n*order.materialEscrow![id],0)
  expect(savings-buyer.savings).toBe(paid)
  const restored=decodeSave(encodeSave(s,true)).state
  autonomousDay(new Valley(restored))
  expect(restored.residents.nora.account!.savings).toBe(savings-paid)
  expect(restored.gold).toBe(gold)
  expect(restored.buildings.filter(b=>b.owner==='nora')).toHaveLength(1)
})
it('blocks unfunded hiring and pays old claims ahead of fresh claims without counting them twice',()=>{
  const s=scenario('start'),m=s.residents.mira,n=s.residents.nora
  const site=s.buildings.find(b=>b.uid==='cooperative')!
  const key='site:'+site.uid
  const gold=s.gold
  creditLabor(m,360)
  industryDay(s,site.uid).income=10
  settleWages(s,0)
  expect(s.units![key]).toMatchObject({debt:12,history:12,wages:8})
  expect(hiringPlan(s).available(site,'farmer')).toBe(0)
  s.day++
  n.profession='farmer';n.workplace=site.uid
  creditLabor(n,360)
  industryDay(s,site.uid).income=15
  settleWages(s,0)
  expect(m.account!.lastWage).toBe(12)
  expect(n.account!.lastWage).toBe(0)
  expect(s.units![key]).toMatchObject({debt:20,history:32})
  s.day++
  industryDay(s,site.uid).income=100
  settleWages(s,0)
  expect(s.units![key]).toMatchObject({debt:0,history:32})
  expect(gold-s.gold).toBe(m.account!.savings+n.account!.savings+s.units![key].balance)
  s.gold=1
  expect(hiringPlan(s).available(site,'builder')).toBe(0)
})
it('runs 90 days of real work on default funds and reconciles payroll and arrears',()=>{
  const s=scenario('jobs'),v=new Valley(s)
  v.setSpeed(1)
  let history=0
  for(let d=1;d<=90;d++){
    const day=s.day
    while(s.day===day)v.tick(MINUTE_MS*5)
    const people=Object.values(s.residents)
    const units=Object.values(s.units!)
    const owed=people.reduce((a,p)=>a+total(p.account?.arrears),0)
    expect(owed).toBe(units.reduce((a,u)=>a+u.debt,0))
    const cumulative=units.reduce((a,u)=>a+u.history,0)
    expect(cumulative).toBeGreaterThanOrEqual(history)
    history=cumulative
    expect(people.every(p=>p.account!.savings>=0)).toBe(true)
    expect(units.every(u=>u.balance>=0)).toBe(true)
    if([1,7,15,30,60,90].includes(d))console.log(JSON.stringify({d,gold:s.gold,funds:units.reduce((a,u)=>a+u.balance,0),workers:people.filter(p=>p.profession).length,pop:s.population,owed,history,public:s.units?.public?.debt??0}))
  }
  expect(decodeSave(encodeSave(s,true)).state.units).toEqual(s.units)
},90000)

it('services legacy debt on an overstaffed 15-person roster without deleting creditors',()=>{
  const old=scenario('jobs')
  addResidents(old,5)
  new Valley(old)
  // Reconstruct an alpha.2 starting roster, before payroll constraints existed.
  const roles=[['cooperative','farmer',4],['supply','merchant',4],['village-guild','builder',3],['village-roads','road-worker',4]] as const
  let i=0
  const people=Object.values(old.residents)
  for(const [uid,role,count] of roles) for(let j=0;j<count;j++){
    const p=people[i++]
    p.profession=role; p.workplace=uid
    if(role==='farmer') p.account!.arrears={'site:cooperative':j===0?156:155}
  }
  const s=decodeSave(encodeSave(old,true)).state,v=new Valley(s)
  v.setSpeed(1)
  for(let day=0;day<=90;day++){
    const roster=Object.values(s.residents)
    const debt=roster.reduce((sum,p)=>sum+total(p.account?.arrears),0)
    const accounts=Object.values(s.units??{})
    if([0,1,7,15,30,60,90].includes(day))console.log(JSON.stringify({legacy:day,gold:s.gold,funds:accounts.reduce((a,u)=>a+u.balance,0),employed:roster.filter(p=>p.profession).length,pop:roster.length,debt,history:day?accounts.reduce((a,u)=>a+u.history,0):debt}))
    if(day===0)expect(debt).toBe(621)
    if(day===90){
      expect(debt).toBeLessThan(621)
      expect(s.units!['site:cooperative'].history).toBeGreaterThanOrEqual(621)
      break
    }
    const start=s.day
    while(s.day===start)v.tick(MINUTE_MS*5)
  }
},90000)

it('reconciles seven real settlements against the industry ledger, payroll and retained funds',()=>{
  const s=scenario('jobs'),v=new Valley(s)
  v.setSpeed(1)
  for(let day=0;day<7;day++){
    const opening=structuredClone(s.units??{})
    const start=s.day
    while(s.day===start)v.tick(MINUTE_MS)
    const closed=s.ledger.at(-1)!
    const firms=Object.entries(s.units!).filter(([k])=>k.startsWith('site:'))
    expect(firms.length).toBeGreaterThan(0)
    for(const [key,u] of firms){
      const op=closed.production!.industries[key.slice(5)]
      expect(u.income).toBe(op?.income??0)
      expect(u.balance).toBe((opening[key]?.balance??0)+u.transfer-u.wages)
      expect(u.history).toBeGreaterThanOrEqual(u.debt)
      if(key==='site:cooperative')expect(op.expenses).toBe(16)
    }
    expect(firms.reduce((n,[,u])=>n+u.wages,0)).toBe(s.counters.sitePay)
    expect(firms.reduce((n,[,u])=>n+u.transfer,0)).toBe(s.counters.startupToday+s.counters.retainedToday)
    expect(closed.gold).toBe((s.ledger.at(-2)?.gold??5000)+closed.income-closed.expenses)
  }
  const restored=decodeSave(encodeSave(s,true)).state
  expect(restored.units).toEqual(s.units)
  expect(restored.ledger).toEqual(s.ledger)
})
