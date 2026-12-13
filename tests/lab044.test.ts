import 'fake-indexeddb/auto'
import { expect, it, describe } from 'vitest'
import { Valley } from '../src/game/engine'
import { MINUTE_MS } from '../src/game/systems/clock'
import { scenario, scenarios, scenarioSeed, stepMinute, unlockPolicy, type Scenario } from '../src/game/systems/scenarios'
import { attachDebugRules, debugRates, resetDebugRules } from '../src/game/systems/debugRules'
import { decodeSave, encodeSave } from '../src/services/saves'
import { snapshots, validateSnapshot } from '../src/services/testSnapshots'
import { prosperity } from '../src/game/systems/prosperity'
import { appoint, leadership } from '../src/game/systems/leadership'
import { regionalTrade } from '../src/game/systems/region'
import { policyGaps, policies, setPolicy } from '../src/game/systems/governance'
import { claim } from '../src/game/systems/narrative'
import { DeveloperTools } from '../src/game/systems/developer'

describe('fixed-seed simulation lab', () => {
  for (const id of Object.keys(scenarios) as Scenario[]) it('round trips '+id, () => {
    const start = performance.now()
    const s = decodeSave(encodeSave(scenario(id,scenarioSeed),true)).state
    const v = new Valley(s)
    const loaded = performance.now()-start
    expect(Object.keys(v.actors)).toHaveLength(scenarios[id].people)
    expect(Object.keys(s.homes)).toHaveLength(s.population)
    const workers = Object.values(s.residents).filter(r=>r.workplace)
    expect(workers.length).toBeGreaterThanOrEqual(id==='shortage'?5:s.population*.5)
    expect(workers.every(r=>s.buildings.some(b=>b.uid===r.workplace))).toBe(true)
    expect(v.transport.connections().some(c=>c.route)).toBe(true)
    const samples:number[]=[]
    const initialMinute=s.minute
    v.setSpeed(1)
    for(let i=0;i<180;i++){
      const a=performance.now()
      v.tick(MINUTE_MS)
      samples.push(performance.now()-a)
    }
    samples.sort((a,b)=>a-b)
    console.log(JSON.stringify({seed:s.seed,id,pop:s.population,workers:workers.length,buildings:s.buildings.length,
      loadMs:Math.round(loaded),p95ms:+samples[170].toFixed(2),maxMs:+samples[179].toFixed(2),searches:v.navigation.searches}))
    expect(s.minute).toBe(initialMinute+180)
    if(id.startsWith('economy')){
      const before=s.gold
      const begin=performance.now()
      v.nextDay()
      const elapsed=performance.now()-begin
      const residents=Object.values(s.residents)
      const paid=residents.reduce((sum,p)=>sum+p.account!.lastWage,0)
      expect(paid).toBeGreaterThan(0)
      expect(paid).toBe(s.counters.sitePay+s.counters.publicPay+s.counters.privatePay)
      expect(residents.every(p=>p.account!.savings>=0)).toBe(true)
      expect(s.counters.spending).toBeGreaterThan(0)
      console.log(JSON.stringify({id,before,after:s.gold,paid,spending:s.counters.spending,settlementMs:+elapsed.toFixed(2)}))
    }
  },30000)

  it('reproduces boundaries using normal actions without developer grants',()=>{
    const s=scenario('score99')
    expect(prosperity(s).score).toBe(99)
    expect(setPolicy(s,'paving',prosperity(s).score).ok).toBe(true)
    expect(prosperity(s).score).toBe(100)
    const m=scenario('office')
    expect(leadership(m).milestones.filter(g=>!g.met).map(g=>g.key)).toEqual(['trade'])
    expect(appoint(m).ok).toBe(false)
    expect(regionalTrade(m,'alder','export',1).ok).toBe(true)
    expect(appoint(m).ok).toBe(true)
    const p=scenario('paving')
    const def=policies.find(x=>x.id==='paving')!
    expect(policyGaps(p,def,prosperity(p).score)).toEqual({rank:false,score:false,requires:[],points:1})
    expect(setPolicy(p,'paving',prosperity(p).score).ok).toBe(false)
    const v=new Valley(p)
    while(!p.quests['daily-market'] && p.day<95){v.setSpeed(1);v.nextDay()}
    expect(v.exchange('stone',3,'sell').ok).toBe(true)
    expect(claim(p,'daily-market').ok).toBe(true)
    expect(setPolicy(p,'paving',prosperity(p).score).ok).toBe(true)
  })

  it('isolates named data, rejects normal input and protects duplicates',async()=>{
    const s=scenario('office')
    await expect(snapshots(s,'list')).rejects.toThrow()
    expect(()=>validateSnapshot(encodeSave(s))).toThrow()
    const rules=attachDebugRules(s)
    const record=encodeSave(s,true)
    await snapshots(s,'create','original',record)
    await expect(snapshots(s,'create','original',record)).rejects.toBeDefined()
    rules.score=11
    expect(prosperity(s).score).toBe(11)
    unlockPolicy(s,'regional')
    expect(s.governance.active).toContain('paving')
    resetDebugRules(s)
    expect(prosperity(s).score).toBe(prosperity(s).actual)
    const original=(await snapshots(s,'read','original')).archive!
    expect(original.state.governance.active).not.toContain('regional')
    await snapshots(s,'remove','original')
    expect((await snapshots(s,'list')).names).toEqual([])
  })

  it('pauses, steps over midnight once and resumes at every test speed',()=>{
    for(const rate of debugRates){
      const s=scenario('start'),v=new Valley(s)
      const rules=attachDebugRules(s)
      rules.rate=rate
      v.tick(1000)
      expect(s.minute).toBe(480)
      const tool=new DeveloperTools(v)
      expect(tool.calendar(1,1439,'Clear').ok).toBe(true)
      stepMinute(v)
      expect([s.day,s.minute,s.speed,rules.rate]).toEqual([2,0,0,rate])
      expect(s.ledger).toHaveLength(1)
      v.setSpeed(1)
      v.tick(MINUTE_MS/rate)
      expect(s.minute).toBe(1)
    }
  })

  it('replays the same day at normal and 100x with identical events and cash flow',()=>{
    function replay(fast:boolean) {
      const s=scenario('start'), v=new Valley(s)
      if(fast) attachDebugRules(s).rate=100
      v.setSpeed(1)
      for(let n=0;n<1440;n++) v.tick(fast?MINUTE_MS/100:MINUTE_MS)
      return [s.day,s.minute,s.ledger,s.activeEvents,s.bag,s.research,s.gold,s.population,Object.values(s.residents).map(p=>p.account),s.counters]
    }
    expect(replay(true)).toEqual(replay(false))
  })

  it('resizes real rosters atomically and protects story characters',()=>{
    const s=scenario('start'), v=new Valley(s)
    attachDebugRules(s)
    const dev=new DeveloperTools(v)
    expect(dev.stat('population',50).ok).toBe(true)
    expect(Object.keys(v.actors)).toHaveLength(50)
    expect(dev.stat('population',2).ok).toBe(false)
    expect(s.population).toBe(50)
    expect(dev.stat('population',10).ok).toBe(true)
    expect(Object.keys(v.actors)).toHaveLength(10)
  })

  it('runs unattended with balanced books and repeatable settlement results',()=>{
    function simulate(){
      const s=scenario('start'),v=new Valley(s)
      v.setSpeed(1)
      for(let i=0;i<14*1440;i++) v.tick(MINUTE_MS)
      expect(s.ledger.map(r=>r.day)).toEqual(Array.from({length:14},(_,i)=>i+1))
      let balance=5000
      for(const entry of s.ledger){
        balance+=entry.income-entry.expenses
        expect(entry.gold).toBe(balance)
      }
      expect(s.population).toBe(Object.keys(s.residents).length)
      expect(s.population).toBeGreaterThan(10)
      expect(s.ledger.some(d=>d.production?.produced.food)).toBe(true)
      expect(Object.values(s.bag).every(n=>n>=0)).toBe(true)
      return [s.population,s.bag,s.gold,s.activeEvents,s.weather]
    }
    expect(simulate()).toEqual(simulate())
  },60000)
})
