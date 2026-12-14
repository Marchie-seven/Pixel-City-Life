import { describe, it, expect } from 'vitest'
import { Valley, createState } from '../src/game/engine'
import { DEFAULT_SEED, GENERATOR_VERSION, villagePoint, worldFor, worldTypes } from '../src/game/generation'
import { MAP_SIZE, getTile, isBlocked, key } from '../src/game/world'
import { seasonOf, DAYS_PER_SEASON, yearOf, SEASON_LENGTH, dayOfSeason, landscapePhase, seasonProgress } from '../src/game/systems/calendar'
import { MINUTE_MS } from '../src/game/systems/clock'
import { stageLabel } from '../src/game/systems/leadership'
import { encodeSave, decodeSave } from '../src/services/saves'

describe('seasonal landscape', () => {
  it('crosses all four boundaries and New Year using simulation minutes', () => {
    const v = new Valley(createState(undefined, DEFAULT_SEED, undefined, GENERATOR_VERSION))
    const s = v.state
    for (const [index,name] of ['Spring','Summer','Autumn','Winter'].entries()) {
      expect(seasonOf(s.day)).toBe(name)
      expect(dayOfSeason(s.day)).toBe(1)
      const start = landscapePhase(s.day,s.minute)
      s.day = (index+1)*DAYS_PER_SEASON
      s.minute = 1439
      expect(landscapePhase(s.day,0)).not.toBe(start)
      expect(landscapePhase(s.day,1439)).toBe(landscapePhase(s.day+1,0))
      v.setSpeed(0); v.tick(MINUTE_MS)
      expect(s.minute).toBe(1439)
      v.setSpeed(4); v.tick(MINUTE_MS/4)
      expect(seasonProgress(s.day,s.minute)).toBe(0)
      expect(yearOf(s.day)).toBe(index===3 ? 2 : 1)
    }
    expect(s.day).toBe(SEASON_LENGTH+1)
    expect(seasonOf(s.day)).toBe('Spring')
  })
  it.each([6,7] as const)('restores G%i mid-transition without rewriting terrain or data', version => {
    const v = new Valley(createState(undefined,'willow',undefined,version,'forest'))
    v.state.day=SEASON_LENGTH*2-1
    v.state.minute=813
    const saved=encodeSave(v.state)
    const copy=new Valley(decodeSave(JSON.parse(JSON.stringify(saved))).state)
    expect(copy.world).toEqual(v.world)
    expect(copy.state.buildings).toEqual(v.state.buildings)
    expect(copy.state.bag).toEqual(v.state.bag)
    expect(copy.state.minute).toBe(813)
    expect(seasonOf(copy.state.day)).toBe('Winter')
    expect(yearOf(copy.state.day)).toBe(2)
    if(version===6) expect(copy.world.surfaces).toBeUndefined()
  })
  it('normalizes legacy midnight notices and round trips an actual shortage at midnight',()=>{
    const v = new Valley(createState(undefined,DEFAULT_SEED,undefined,6))
    v.state.minute=1439
    delete v.state.bag.food
    v.tick(MINUTE_MS)
    const notice = v.state.notices.find(n=>n.subject==='households')
    expect(notice).toMatchObject({day:2,minute:0})
    const old = encodeSave(v.state)
    Object.assign(old.state.notices.find(n=>n.subject==='households')!,{day:1,minute:1440})
    expect(decodeSave(old).state.notices).toEqual(v.state.notices)
    expect(decodeSave(encodeSave(v.state)).state.notices).toEqual(v.state.notices)
  })
  it('labels shared thresholds without splitting stages',()=>{
    expect(stageLabel(4,4)).toBe('stage.governor')
    expect(stageLabel(4,3)).toBe('stage.3')
    expect([stageLabel(3,3),stageLabel(3,4),stageLabel(4,5)]).toEqual(['stage.3','stage.governor','stage.4'])
  })
})
describe('G7 coast and inland terrain',()=>{
  it('protects village routes, connected water and a clear expansion plain',()=>{
    for(const type of worldTypes) for(const seed of [DEFAULT_SEED,'shore-17','moor-3','island-907']) {
      const v = new Valley(createState(undefined,seed,undefined,GENERATOR_VERSION,type))
      const {world,state,navigation}=v
      const center = villagePoint(seed,GENERATOR_VERSION,{x:61,y:64})
      const surfaces=world.surfaces!
      for(const kind of ['sea','coast','river','lake','plain'])
        expect(surfaces.filter(s=>s===kind).length,seed+type+kind).toBeGreaterThan(32)
      const open = surfaces.flatMap((s,i)=>s==='plain' && world.tiles[i]==='grass' && !world.props.has(key(i%MAP_SIZE,Math.floor(i/MAP_SIZE))) ? [i] : [])
      expect(open.length).toBeGreaterThanOrEqual(120)
      expect(navigation.route(state.player,{x:center.x,y:center.y+12}).length).toBeGreaterThan(0)
      for(const x of [50,71]) expect(navigation.route(state.player,villagePoint(seed,7,{x,y:62})).length).toBeGreaterThan(0)
    }
  },20000)
  it('rejects buildings, single road cells and routes into open water',()=>{
    const v = new Valley(createState(undefined,DEFAULT_SEED,undefined,GENERATOR_VERSION))
    for(const kind of ['sea','lake','river']){
      const i=v.world.surfaces!.findIndex((s,i)=>s===kind && v.world.tiles[i]==='water' && i%MAP_SIZE>1 && i>MAP_SIZE*2)
      const x=i%MAP_SIZE,y=Math.floor(i/MAP_SIZE)
      expect(getTile(v.world,x,y)).toBe('water')
      expect(isBlocked(v.world,v.state,x,y)).toBe(true)
      expect(v.navigation.route(v.state.player,{x,y})).toEqual([])
      expect(v.build('cottage',x,y).ok).toBe(false)
      expect(v.build('road',x,y).ok).toBe(false)
    }
    const crossing=v.navigation.route(v.state.player,{x:84,y:62})
    expect(crossing.some(p=>getTile(v.world,Math.floor(p.x),Math.floor(p.y))==='bridge')).toBe(true)
    expect(crossing.every(p=>!isBlocked(v.world,v.state,Math.floor(p.x),Math.floor(p.y)))).toBe(true)
    expect(worldFor(DEFAULT_SEED,7,'valley').tiles).toEqual(v.world.tiles)
  })
})
