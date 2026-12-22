import 'fake-indexeddb/auto'
import {expect,it,vi} from 'vitest'
import {decodeSave,encodeSave,IndexedSaveRepository,SCHEMA_VERSION} from '../src/services/saves'
import {scenario} from '../src/game/systems/scenarios'
import {takeOffice} from '../src/game/systems/settlement'
import {stationOrigin} from '../src/game/systems/station'
import {createConstruction} from '../src/game/systems/construction'
import {buildingAt,roadType} from '../src/game/world'
import {Valley} from '../src/game/engine'
import {snapshots} from '../src/services/testSnapshots'
import {attachDebugRules} from '../src/game/systems/debugRules'
import {commitMigration} from '../src/services/migrationBackup'
import * as persistence from '../src/services/migrationBackup'

function preRail(test=false){
  const a=scenario('office')
  a.rank=2;a.departing=true
  const doc=encodeSave(takeOffice(a),test)
  Reflect.deleteProperty(doc,'schemaVersion')
  const s=doc.state,origin=stationOrigin(s)
  s.buildings=s.buildings.filter(b=>b.y>=origin.y+8)
  s.content.buildings=s.content.buildings.filter(d=>!d.id.startsWith('town-rail-'))
  for(const dict of Object.values(s.content.translations??{}))
    for(const key of Object.keys(dict))if(key.includes('town-rail-'))delete dict[key]
  delete s.clearedVegetation
  const home=s.buildings.find(b=>b.kind==='town-terrace')!
  home.owner=Object.keys(s.homes).find(id=>s.homes[id]===home.uid)!
  const d=s.content.buildings.find(b=>b.id==='cottage')!
  s.buildings.push({uid:'paid-site',kind:d.id,x:94,y:90,level:1,condition:0,
    construction:{...createConstruction(d,false,256),progress:345}})
  return doc
}

async function database(name:string){
  const req=indexedDB.open(name,1)
  return new Promise<IDBDatabase>((resolve,reject)=>{
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
function get(db:IDBDatabase,slot:number){
  return new Promise<unknown>((resolve,reject)=>{
    const req=db.transaction('slots').objectStore('slots').get(slot)
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}

it.each([false,true])('backs up and upgrades a pre-rail slot exactly once, test=%s',async test=>{
  const name='migration-'+test
  const repo=new IndexedSaveRepository(name,test)
  const old=preRail(test),before=structuredClone(old)
  await repo.write(1,old)
  expect((await repo.list())[0].name).toBe(old.state.name)
  expect(await repo.migrationBackup(1)).toBeUndefined()
  const result=(await repo.read(1))!
  expect(result.schemaVersion).toBe(SCHEMA_VERSION)
  expect(await repo.migrationBackup(1)).toEqual({...before,slot:1})
  const s=result.state
  const stations=s.buildings.filter(b=>b.kind==='town-rail-station')
  expect(stations).toHaveLength(1)
  expect(s.buildings.filter(b=>b.kind==='town-rail-platform')).toHaveLength(3)
  expect(s.buildings.filter(b=>b.kind==='town-rail-track')).toHaveLength(4)
  expect(s.buildings.slice(0,before.state.buildings.length)).toEqual(before.state.buildings)
  for(const field of ['residents','gold','bag','homes','day','minute','player','units','ledger','quests','rank','village','counters','serial','logistics','production'] as const)
    expect(s[field],field).toEqual(before.state[field])
  expect(old).toEqual(before)
  const v=new Valley(structuredClone(s)),b=stations[0]
  for(const dx of [1,2])expect(roadType(v.world,v.state,b.x+dx,b.y+3)).toBeTruthy()
  expect(v.navigation.canReach(v.state.player,{x:b.x+2.5,y:b.y+3.5})).toBe(true)
  for(let i=0;i<3;i++)expect(await repo.read(1)).toEqual(result)
  const db=await database(name)
  expect(await get(db,1)).toEqual({...result,slot:1})
  expect(await repo.migrationBackup(1)).toEqual({...before,slot:1})
  db.close()
})
it('moves the complete site away from player construction, never replacing it',()=>{
  const old=preRail(),s=old.state,{x,y}=stationOrigin(s)
  const paid=s.buildings.at(-1)!
  Object.assign(paid,{x:x+15,y:y+3})
  const copy=structuredClone(old)
  const next=decodeSave(old).state
  expect(buildingAt(next,paid.x,paid.y)).toEqual(paid)
  const station=next.buildings.find(b=>b.kind==='town-rail-station')!
  expect(station).toBeDefined()
  expect([station.x,station.y]).not.toEqual([paid.x,paid.y])
  const v=new Valley(next)
  expect(v.navigation.canReach(next.player,{x:station.x+2.5,y:station.y+3.5})).toBe(true)
  expect(old).toEqual(copy)
})
it('leaves a fully reserved corridor untouched and does not retry on current saves',()=>{
  const doc=preRail(),s=doc.state
  const {x,y}=stationOrigin(s)
  s.zones.push({id:s.zoneSerial++,kind:'housing',name:'reserve',bounds:[{x:x-12,y:y-8,width:37,height:16}]})
  const result=decodeSave(doc)
  expect(result.state.buildings).toEqual(s.buildings)
  expect(result.state.content.buildings.some(d=>d.id.startsWith('town-rail-'))).toBe(false)
  result.state.zones.pop()
  expect(decodeSave(result).state.buildings).toEqual(s.buildings)
})
it('does not duplicate a station built before schemas or modify the archived village',()=>{
  const a=scenario('office')
  a.rank=2;a.departing=true
  const doc=encodeSave(takeOffice(a))
  expect(decodeSave({...doc,schemaVersion:0})).toEqual(doc)
  expect(decodeSave(doc)).toEqual(doc)
  expect(()=>decodeSave({...doc,schemaVersion:SCHEMA_VERSION+1})).toThrow()
})
it('keeps failed input intact and allows recovering the original from a committed backup',async()=>{
  const name='migration-failure',repo=new IndexedSaveRepository(name)
  const old=preRail()
  old.state.buildings.push({...old.state.buildings[0],uid:'duplicate'})
  await repo.write(1,old)
  await expect(repo.read(1)).rejects.toThrow()
  const db=await database(name)
  expect(await get(db,1)).toEqual({...old,slot:1})
  const backup=(await repo.migrationBackup(1))!
  expect(backup).toEqual({...old,slot:1})
  backup.state.buildings.pop()
  await repo.write(2,backup)
  expect((await repo.read(2))?.state.buildings.some(b=>b.kind==='town-rail-station')).toBe(true)
  expect(await get(db,1)).toEqual({...old,slot:1})
  db.close()
})
it('refuses to overwrite a concurrent save during migration',async()=>{
  const name='migration-race',repo=new IndexedSaveRepository(name)
  const old=preRail(),newer=encodeSave(scenario('office'))
  await repo.write(1,newer)
  const db=await database(name)
  await expect(commitMigration(db,'slots',1,{...old,slot:1},{...decodeSave(old)})).rejects.toThrow()
  expect(await get(db,1)).toEqual({...newer,slot:1})
  db.close()
})
it('upgrades named test snapshots without exposing backups as user snapshots',async()=>{
  const old=preRail(true),s=scenario('office')
  attachDebugRules(s)
  await snapshots(s,'create','pre-rail',old)
  const result=await snapshots(s,'read','pre-rail')
  expect(result.archive?.schemaVersion).toBe(SCHEMA_VERSION)
  expect(result.archive?.state.buildings.some(b=>b.kind==='town-rail-station')).toBe(true)
  expect((await snapshots(s,'list')).names).toEqual(['pre-rail'])
})

it.each(['backup','commitMigration'] as const)('keeps a valid source on %s failure and recovers safely',async stage=>{
  const name='migration-'+stage,repo=new IndexedSaveRepository(name)
  const old=preRail()
  await repo.write(1,old)
  const failure=vi.spyOn(persistence,stage).mockRejectedValueOnce(new Error('disk full'))
  try{await expect(repo.read(1)).rejects.toThrow('disk full')}
  finally{failure.mockRestore()}
  const db=await database(name)
  expect(await get(db,1)).toEqual({...old,slot:1})
  const backup=await repo.migrationBackup(1)
  if(stage==='commitMigration'){
    expect(backup).toEqual({...old,slot:1})
    await repo.write(3,backup!)
    expect(await repo.read(3)).toEqual(await repo.read(1))
  }else expect(backup).toBeUndefined()
  expect((await repo.read(1))?.schemaVersion).toBe(SCHEMA_VERSION)
  db.close()
})
it('archives imported data before conversion without touching destination or file',async()=>{
  const name='migration-import',repo=new IndexedSaveRepository(name)
  const old=preRail(),original=structuredClone(old)
  const converted=await repo.prepareImport(2,old)
  expect(converted.schemaVersion).toBe(SCHEMA_VERSION)
  expect(old).toEqual(original)
  const db=await database(name)
  expect(await persistence.latestBackup(db,'slots','import-2')).toEqual(original)
  expect(await get(db,2)).toBeUndefined()
  await expect(repo.prepareImport(2,preRail(true))).rejects.toThrow()
  db.close()
})
it('migrates a stored named snapshot in place and keeps its raw backup',async()=>{
  const s=scenario('office'),old=preRail(true)
  attachDebugRules(s)
  await snapshots(s,'list')
  const db=await database('pixel-city-life-lab')
  const tx=db.transaction('snapshots','readwrite')
  tx.objectStore('snapshots').put(old,'old lab')
  await new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)})
  const loaded=(await snapshots(s,'read','old lab')).archive
  expect(loaded?.schemaVersion).toBe(SCHEMA_VERSION)
  expect((await snapshots(s,'read','old lab')).archive).toEqual(loaded)
  expect(await persistence.latestBackup(db,'snapshots','old lab')).toEqual(old)
  db.close()
})

it('coalesces concurrent reads of one legacy slot and backs up one revision',async()=>{
  const name='migration-concurrent',repo=new IndexedSaveRepository(name)
  const old=preRail()
  await repo.write(1,old)
  const [first,second]=await Promise.all([repo.read(1),repo.read(1)])
  expect(first).toEqual(second)
  expect(first?.state.buildings.filter(b=>b.kind==='town-rail-station')).toHaveLength(1)
  const db=await database(name)
  const request=db.transaction('slots').objectStore('slots').count()
  const count=await new Promise<number>((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
  expect(count).toBe(2)
  db.close()
})
it('fills missing legacy accounts without touching the input or placing rails in villages',()=>{
  const doc=encodeSave(scenario('office'))
  Reflect.deleteProperty(doc,'schemaVersion')
  const id=Object.keys(doc.state.residents)[0]
  delete doc.state.residents[id].account
  const result=decodeSave(doc)
  expect(result.state.residents[id].account).toBeDefined()
  expect(doc.state.residents[id].account).toBeUndefined()
  expect(result.state.buildings).toEqual(doc.state.buildings)
})
