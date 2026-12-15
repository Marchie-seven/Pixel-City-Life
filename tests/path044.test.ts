import { describe, it, expect } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { appointNew } from '../src/stores/session'
import { GENERATOR_VERSION } from '../src/game/generation'
import { decodeSave, encodeSave } from '../src/services/saves'
import { policies, policyGaps, setPolicy } from '../src/game/systems/governance'
import { titles, leadership, appoint } from '../src/game/systems/leadership'
import { prosperity } from '../src/game/systems/prosperity'
import { requirements, STAGE_LIMITS } from '../src/game/systems/stageProgress'
import { claim, needsStudy } from '../src/game/systems/narrative'
import { cityStats, findBuilding, trade, upgradeQuote } from '../src/game/systems/economy'
import { regionalTrade } from '../src/game/systems/region'
import { technologies, queueResearch, researchMinute, type Technology } from '../src/game/systems/research'
import { advanceConstruction } from '../src/game/systems/construction'
import type { Building } from '../src/types/game'

const fresh = () => appointNew(createState(undefined, undefined, undefined, GENERATOR_VERSION))
describe('development path', () => {
  it('has no cycles through offices, policies, tech, population caps or main quest construction', () => {
    const s = fresh()
    const graph = new Map<string, string[]>([['stage0', []], ['rank1', []]])
    const quests = s.content.quests.filter(q => q.type === 'main')
    const cap = (n: number) => 'stage' + STAGE_LIMITS.findIndex(limit => limit >= n)
    for (const p of policies) graph.set('policy'+p.id, ['rank'+p.rank, ...p.requires.map(r => 'policy'+r)])
    for (const t of technologies) graph.set('tech'+t.id, t.requires.map(r => 'tech'+r))
    requirements.forEach((r,i) => graph.set('stage'+(i+1), ['stage'+i, 'quest'+r.quest, 'tech'+r.technology, 'policy'+r.policy]))
    titles.forEach((r,i) => {
      if (i > 1) graph.set('rank'+i, ['rank'+(i-1), cap(r.population), 'stage'+r.stage, ...quests.slice(0,r.quests).map(q => 'quest'+q.id)])
    })
    for (const q of quests) {
      const deps = q.after ? ['quest'+q.after] : []
      for (const o of q.objectives) {
        if (o.metric === 'population') deps.push(cap(o.count))
        if (o.metric !== 'build') continue
        const def = findBuilding(s,o.target!)!
        deps.push('stage'+def.stage)
        if (def.office) deps.push('rank'+def.office)
        if (def.technology) deps.push('tech'+def.technology)
      }
      graph.set('quest'+q.id, deps)
    }
    const done = new Set<string>()
    function visit(id: string, path: string[]) {
      if (done.has(id)) return
      if (!graph.has(id) || path.includes(id)) throw Error([...path,id].join(' -> '))
      graph.get(id)!.forEach(dep => visit(dep,[...path,id]))
      done.add(id)
    }
    for (const id of graph.keys()) visit(id,[])
  })

  it('lists simultaneous barriers and does not consume points or promote early', () => {
    const s = fresh()
    expect(policyGaps(s,policies.find(p=>p.id==='paving')!,12)).toEqual({rank:true,score:true,points:1,requires:['trade']})
    expect(setPolicy(s,'paving',12).ok).toBe(false)
    expect(appoint(s).ok).toBe(false)
    expect(s.governance.points).toBe(3)
  })

  it('isolates a 99/100 score to the two active policies without rounding it up', () => {
    // Saturate the other seven factors in a formula fixture, independent of the campaign below.
    const s = fresh()
    s.population=20
    s.gold=20000
    s.bag.food=120
    s.production.produced.food=45
    s.research.unlocked=technologies.map(t=>t.id)
    s.governance.roadLinks=8
    for(let i=0;i<7;i++) s.buildings.push({...s.buildings[1],uid:'shop'+i})
    s.governance.active=['irrigation','trade']
    expect(prosperity(s).score).toBe(99)
    expect(prosperity(s).weakest.map(m=>m.id)).toEqual(['policy'])
    expect(setPolicy(s,'paving',99).ok).toBe(false)
    s.governance.active.push('schools')
    expect(prosperity(s).score).toBe(100)
    expect(prosperity(s).weakest).toEqual([])
  })

  it('restores a missing active chapter on load without replaying rewards', () => {
    const s = fresh()
    delete s.quests.roots
    const v = new Valley(decodeSave(encodeSave(s)).state)
    expect(v.state.quests.roots.status).toBe('active')
    expect(v.state.gold).toBe(s.gold)
  })

  it('earns all six chapters from a normal start through settlements, contracting and trade', () => {
    const s = fresh(), v = new Valley(s)
    const score = () => prosperity(s,v.transport).score
    const finish = (id:string) => {
      expect(claim(s,id).ok,id).toBe(true)
      v.refresh()
    }
    const day = () => {
      if (s.day > 900) throw Error(JSON.stringify([s.day,s.gold,s.population,s.bag,cityStats(s)]))
      v.nextDay()
      if ((s.bag.food ?? 0)>Math.max(65,s.population*.6)) trade(s,'food',30,'sell')
    }
    const study = (id: Technology) => {
      expect(queueResearch(s,id).ok,id).toBe(true)
      for(let i=0;i<400 && s.research.queue.length;i++) researchMinute(s)
      expect(s.research.unlocked).toContain(id)
    }
    // Simulate the work contribution in shifts. Construction charges real stock by phase.
    let slot=0
    function order(kind:string, prior?: Building) {
      const def = findBuilding(s,kind)!
      const cost = prior ? upgradeQuote(def,prior.level) : def
      while(s.gold < cost.price+1100) day()
      // Fuel can be consumed while waiting for stone deliveries. Buy it last,
      // immediately before commissioning, so construction can reserve it.
      for(const [id,qty] of Object.entries(cost.materials).sort(([a],[b])=>Number(a==='wood')-Number(b==='wood'))) {
        while((s.bag[id]??0)<qty && !trade(s,id,qty-(s.bag[id]??0),'buy').ok) day()
      }
      if (prior) expect(v.manage(prior.uid,'upgrade').ok).toBe(true)
      else {
        let placed=false
        while(slot<900 && !placed){
          const i=slot++
          const x=4+4*(i%30), y=4+4*Math.floor(i/30)
          if(v.placement(kind,x,y).ok) placed=v.build(kind,x,y).ok
        }
        expect(placed,kind).toBe(true)
      }
      const b=prior ?? s.buildings.at(-1)!
      while(b.construction){
        if(advanceConstruction(s,b,45000)==='materials') throw Error(kind)
        day()
      }
      return b
    }
    const beds: { x:number; y:number }[]=[]
    for(let y=61;y<=65;y++) for(let x=61;x<=65 && beds.length<3;x++){
      if(v.useTool('hoe',{x,y}).ok){
        beds.push({x,y})
        expect(v.useTool('seeds',{x,y}).ok).toBe(true)
      }
    }
    finish('roots')
    for(let i=0;i<3;i++){
      for(const p of beds) v.useTool('water',p)
      day()
    }
    for(const p of beds) expect(v.useTool('sickle',p).ok).toBe(true)
    finish('basket')
    study('construction'); study('transport'); study('industry')
    expect(setPolicy(s,'irrigation',score()).ok).toBe(true)
    order('cottage')
    finish('welcome')
    v.meet('jun')
    for(let i=0;i<250;i++) v.move(-1,0,50)
    for(let i=0;i<250;i++) v.move(0,1,50)
    finish('crossing')
    study('commerce')
    expect(regionalTrade(s,'alder','export',15).ok).toBe(true)
    order('market')
    expect(appoint(s,v.transport).ok).toBe(false)
    expect(setPolicy(s,'trade',score()).ok).toBe(true)
    function grow(target:number) {
      while(s.population<target){
        const stats=cityStats(s)
        if(stats.jobs<=s.population) order(stats.jobs%8?'market':'farm')
        else if(stats.housing<=s.population) order(s.stage>=2?'apartment':'cottage')
        else if((s.bag.food??0)<s.population/3+5) order('farm')
        else day()
      }
    }
    grow(50)
    expect(s.stage).toBe(0)
    expect(needsStudy(s)).toBe(true)
    for(let round=0;round<2;round++){
      while (!s.quests['daily-market']) day()
      expect(v.exchange('stone',3,'buy').ok).toBe(true)
      finish('daily-market')
      expect(claim(s,'daily-market').ok).toBe(false)
      day()
    }
    expect(needsStudy(s)).toBe(false)
    study('agriculture')
    v.refresh()
    expect(s.stage).toBe(1)
    expect(appoint(s,v.transport).ok).toBe(false)
    order('warehouse')
    grow(200)
    expect(s.stage).toBe(2)
    expect(appoint(s,v.transport).ok,JSON.stringify(leadership(s,v.transport))).toBe(true)
    expect(setPolicy(s,'schools',score()).ok).toBe(true)
    day(); day()
    study('education')
    order('school')
    finish('charter')
    expect(setPolicy(s,'paving',score()).ok).toBe(true)
    for(const b of s.buildings.filter(b=>b.kind==='cottage').slice(0,8)) order('cottage',b)
    grow(500)
    expect(s.stage).toBe(3)
    expect(regionalTrade(s,'alder','import',20).ok).toBe(true)
    expect(appoint(s,v.transport).ok, JSON.stringify(leadership(s,v.transport))).toBe(true)
    expect(setPolicy(s,'welfare',score()).ok).toBe(true)
    study('services')
    order('clinic')
    finish('district-charter')
    expect(s.content.quests.filter(q=>q.type==='main' && s.quests[q.id]?.status==='complete')).toHaveLength(6)
  },90000)
})
