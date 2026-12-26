import {widening} from './widening'
import type { Building, BuildingDef, GameState, Outcome, Point, Resources } from '../../types/game'
import { label, msg } from '../../types/localization'
import type { Valley } from '../engine'
import { buildingAt, getTile, inBounds, key, propAt, constructionObstacle } from '../world'
import { clearLand, clearingMessage, clearingQuote, timberRecovery } from './landClearing'
import { canSow } from './fieldClimate'
import { debugEnabled, stock } from './debugRules'
import { buildCostCheck, findBuilding, money, removeResources, updateBag, upgradeQuote } from './economy'
import { createConstruction } from './construction'
import { crossings, timberDeck } from './bridges'
import { count } from './narrative'

export type PlanMode = 'road' | 'till' | 'plant'
export const PLAN_LIMIT = 96
export const TILL_LIMIT = 1024
export const planResult = (ok: boolean, code: string): Outcome => ({ ok, text: msg('alpha.' + code) })
export function pathSegment(from: Point, to: Point) {
  let { x, y } = from
  const dx = Math.abs(to.x - x), dy = Math.abs(to.y - y)
  const stepX = Math.sign(to.x - x), stepY = Math.sign(to.y - y)
  const cells: Point[] = [{ x, y }]
  let a = 0, b = 0
  while ((x !== to.x || y !== to.y) && cells.length < PLAN_LIMIT + 1) {
    if (x !== to.x && (y === to.y || (a + .5) * dy <= (b + .5) * dx)) { x += stepX; a++ }
    else { y += stepY; b++ }
    cells.push({ x, y })
  }
  return cells
}
export function straightSpan(origin:Point,end:Point){
  const horizontal=Math.abs(end.x-origin.x)>=Math.abs(end.y-origin.y)
  return pathSegment(origin,horizontal?{x:end.x,y:origin.y}:{x:origin.x,y:end.y})
}
export interface Stroke {axis?:'x'|'y';anchor?:number}
export function drawRoad(path:Point[],target:Point,stroke:Stroke,keys:{shiftKey?:boolean;altKey?:boolean}){
  if(!path.length)return [target]
  if(keys.altKey || !keys.shiftKey){delete stroke.axis;delete stroke.anchor}
  if(keys.altKey)return traceRoad(path,target)
  const start=path[stroke.anchor??path.length-1]
  const dx=Math.abs(target.x-start.x),dy=Math.abs(target.y-start.y)
  if(keys.shiftKey && !stroke.axis && dx+dy){
    stroke.axis=dx>=dy?'x':'y'
    stroke.anchor=path.length-1
  }
  if(stroke.axis){
    const result=traceRoad(path.slice(0,stroke.anchor!+1),stroke.axis==='x'?{x:target.x,y:start.y}:{x:start.x,y:target.y})
    if(result.length<=stroke.anchor!){delete stroke.anchor;delete stroke.axis}
    return result
  }
  // One-cell pointer jitter along an established straight run.
  const prev=path.at(-2)
  if(prev && dy===1 && dx && prev.y===start.y)target={x:target.x,y:start.y}
  else if(prev && dx===1 && dy && prev.x===start.x)target={x:start.x,y:target.y}
  return traceRoad(path,target)
}
export function traceRoad(path: Point[], target: Point): Point[] {
  const match = (point: Point) => point.x === target.x && point.y === target.y
  const previous = path.findIndex(match)
  if (previous >= 0) return path.slice(0, previous + 1)
  const next = path.slice()
  for (const cell of pathSegment(path[path.length - 1], target).slice(1)) {
    const visited = next.findIndex(point => point.x === cell.x && point.y === cell.y)
    if (visited >= 0) next.length = visited + 1
    else if (next.length <= PLAN_LIMIT) next.push(cell)
    else break
  }
  return next
}
export function rectangle(from: Point, to: Point, limit = PLAN_LIMIT) {
  const cells: Point[] = []
  for (let y = Math.min(from.y, to.y); y <= Math.max(from.y, to.y); y++)
    for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x++) {
      cells.push({ x, y })
      if (cells.length > limit) return cells
    }
  return cells
}
function add(target: Resources, source: Resources, multiplier = 1) {
  for (const [item, quantity] of Object.entries(source)) target[item] = (target[item] ?? 0) + quantity * multiplier
}
export function quotePlan(valley: Valley, mode: PlanMode, selection: Point[], kind = 'road', commissioned = false) {
  const { state, world } = valley
  const rail=mode==='road'&&kind==='rail'
  const deck=rail?{price:210,materials:{wood:6,stone:8},minutes:220}:timberDeck
  const wide=mode==='road' && /^(road|town-lamps|brick-road|stone-road):([23])$/.exec(kind)
  const width=wide?Number(wide[2]):mode!=='road'?1:kind==='dirt-3'?3:kind==='dirt-2'?2:1
  const spine=selection
  if(width>1){
    kind=wide?wide[1]:'road'
    const lanes=width===3?[widening(valley,spine,-1,true),widening(valley,spine,1,true)]:[widening(valley,spine,1,true)]
    selection=[...spine,...lanes.flatMap(l=>l.cells)]
  }
  const lane=mode==='road'&&kind.startsWith('wide-')?widening(valley,selection,kind==='wide-right'?1:-1):undefined
  if(lane){kind='road';selection=lane.cells}
  const bridgeOnly=mode==='road'&&kind==='timber-deck'
  if(bridgeOnly)kind='road'
  const cells = [...new Map(selection.map(point => [key(point.x, point.y), point])).values()]
  const materials: Resources = {}
  const def = mode === 'road' ? findBuilding(state, kind) : undefined
  const staged = !!def && !debugEnabled(state, 'instantBuild')
  const crop = mode === 'plant' ? state.content.crops.find(entry => entry.id === state.selectedCrop) : undefined
  const bridges = crossings(valley, !lane && def?.art === 'road' && def.width === 1 && def.height === 1 ? (width>1?spine:cells) : [])
  const invalid: Point[] = [...bridges.invalid,...(lane?.invalid??[])]
  if(width>1)for(const p of cells){
    if(getTile(world,p.x,p.y)==='water'&&!bridges.water.has(key(p.x,p.y))&&!buildingAt(state,p.x,p.y)?.bridge)invalid.push(p)
  }
  if(bridgeOnly){
    const straight=cells.length?straightSpan(cells[0],cells[cells.length-1]):[]
    if(!bridges.spans.size||straight.length!==cells.length||cells.some((p,i)=>p.x!==straight[i].x||p.y!==straight[i].y))invalid.push(...cells)
  }
  const skipped = new Set<string>()
  let failure: Outcome | undefined = invalid.length ? { ok: false, text: msg(lane?'ops.bad':bridgeOnly?'fish.crossing':'projects.banks') } : undefined
  for (const point of cells) {
    const { x, y } = point
    if (mode === 'road') {
      const existing = buildingAt(state, x, y)
      const tile = getTile(world, x, y)
      if (tile === 'water' && !existing && (bridges.water.has(key(x, y)) || invalid.includes(point))) continue
      if(rail){
        if(existing?.kind==='rail'||existing?.kind==='town-rail-track'||existing?.kind==='town-rail-end'){skipped.add(key(x,y));continue}
        if(existing?.bridge || tile==='bridge'){
          invalid.push(point)
          failure ??= {ok:false,text:'公路桥不能直接铺轨，请另选两岸建设铁路桥'}
          continue
        }
        if(!existing&&tile==='road'||existing&&!existing.construction&&!existing.bridge&&findBuilding(state,existing.kind)?.art==='road')continue
      }
      if (existing?.bridge || tile === 'bridge' || existing?.kind === kind || kind !== 'stone-road' && tile === 'road' || existing && !existing.construction && findBuilding(state,existing.kind)?.art==='road' && !(kind==='stone-road'&&existing.kind==='road')) {
        skipped.add(key(x, y)); continue
      }
      const check = def?.art === 'road' && def.width === 1 && def.height === 1 ? valley.placement(lane?.surface.get(key(x,y))??kind, x, y, true) : planResult(false, 'planInvalid')
      if (!check.ok) { invalid.push(point); failure ??= check }
    } else {
      const plot = state.plots[key(x, y)]
      const prop = propAt(world, state, x, y)
      if (!inBounds(x, y) || !['grass', 'soil', 'forest'].includes(getTile(world, x, y)) || buildingAt(state, x, y) || prop && constructionObstacle(prop.kind)
        || (mode === 'till' ? !!plot : !plot || !!plot.crop)) invalid.push(point)
    }
  }
  for (const { x, y } of invalid) skipped.add(key(x, y))
  const effective = cells.filter(p => !skipped.has(key(p.x, p.y)))
  const clearing = mode === 'plant' ? { vegetation: [], wood: 0 } : clearingQuote(world, state, effective)
  const bridgeLength = effective.filter(p=>bridges.water.has(key(p.x,p.y))).length
  const land = effective.length - bridgeLength
  let cost = def && !debugEnabled(state, 'freeBuild') ? def.price * land + bridgeLength * deck.price : 0
  if (def && !debugEnabled(state, 'freeBuild')) { add(materials, def.materials, land); if (bridgeLength) add(materials, deck.materials, bridgeLength) }
  if(lane&&!debugEnabled(state,'freeBuild')){
    cost=0
    for(const k of Object.keys(materials))delete materials[k]
    for(const p of effective){
      const tile=findBuilding(state,lane.surface.get(key(p.x,p.y))!)!
      cost+=tile.price;add(materials,tile.materials,1)
    }
  }
  if (crop) materials[crop.seed] = effective.length
  const energy = mode === 'till' && !debugEnabled(state, 'energy') ? effective.length * 3 : 0
  const limit = mode === 'till' ? TILL_LIMIT : PLAN_LIMIT*width
  let outcome = planResult(true, 'planReady')
  if (cells.length > limit) outcome = { ok: false, text: msg('clearing.planLimit', { limit }) }
  else if (failure) outcome = failure
  else if (invalid.length && mode === 'plant') outcome = planResult(false, 'planInvalid')
  else if (!cells.length) outcome = planResult(false, 'planEmpty')
  else if (!effective.length) outcome = { ok: false, text: msg(mode === 'road' ? 'district.roadAlready' : 'clearing.noSoil') }
  else if (mode === 'plant' && (!crop || !canSow(crop, state.day))) outcome = planResult(false, 'planSeason')
  else if (state.player.energy < energy) outcome = { ok: false, text: msg('clearing.stamina', { energy }) }
  else if (mode === 'road') outcome = buildCostCheck(state, cost, staged ? {} : materials)
  else if (Object.entries(materials).some(([id, amount]) => stock(state, id) < amount)) outcome = { ok: false, text: msg('feedback.moreSeeds') }
  const recovery = timberRecovery(state, clearing.wood, staged ? {} : materials)
  return { surfaceKind:kind, width, lane, bridges, bridgeLength, staged, effective, invalid, cost, materials, energy, outcome, crop, clearing, recovery }
}
export function applyPlan(valley: Valley, mode: PlanMode, points: Point[], kind = 'road', commissioned = false) {
  const quote = quotePlan(valley, mode, points, kind, commissioned)
  if (!quote.outcome.ok) return quote.outcome
  kind=quote.surfaceKind
  const deck=kind==='rail'?{price:210,materials:{wood:6,stone:8},minutes:220}:timberDeck
  const state = valley.state
  money(state, -quote.cost)
  if (!quote.staged) removeResources(state, quote.materials)
  state.player.energy -= quote.energy
  const recovery = clearLand(state, quote.clearing)
  const oldRoads = new Set<string>()
  if (mode === 'road' && kind === 'stone-road') {
    const paving = new Set(quote.effective.map(p => key(p.x, p.y)))
    state.buildings = state.buildings.filter(b => {
      const coordinate = key(b.x, b.y)
      if (b.kind !== 'road' || !paving.has(coordinate)) return true
      oldRoads.add(coordinate)
      return false
    })
  }
  for (const p of quote.effective) {
    const id = key(p.x, p.y)
    if (mode === 'road') {
      kind=quote.lane?.surface.get(id)??kind
      const def = findBuilding(state, kind)!
      if (quote.bridges.water.has(id)) {
        const bridge = quote.bridges.spans.get(id)
        if (!bridge) continue
        const free = debugEnabled(state, 'freeBuild')
        const materials: Resources = {}
        if (!free) add(materials, deck.materials, bridge.length)
        const construction = quote.staged ? { progress: 0, required: deck.minutes * bridge.length * 100,
          paid: free || debugEnabled(state, 'gold') ? 0 : deck.price * bridge.length, materials } : undefined
        state.buildings.push({ x: p.x, y: p.y, bridge, uid: 'build-' + state.serial++, kind: kind==='rail'?'rail':'road', level: 1, condition: construction ? 0 : 100, construction })
        if (!construction) count(state, 'build', 1, 'road')
        continue
      }
      const construction = quote.staged ? { ...createConstruction(def, debugEnabled(state, 'freeBuild'), debugEnabled(state, 'gold') || debugEnabled(state, 'freeBuild') ? 0 : def.price), ...(oldRoads.has(id) ? { overRoad: true as const } : {}) } : undefined
      const under=kind==='rail'?buildingAt(state,p.x,p.y):undefined
      if(under){
        if(state.realm&&!state.buildings.includes(under))state.realm.lots=state.realm.lots.filter(b=>b!==under)
        state.buildings=state.buildings.filter(b=>b!==under)
      }
      state.buildings.push({ ...p,...(under?{under}:{}), ...(quote.lane||quote.width>1?{widened:true}:{}), uid: 'build-' + state.serial++, kind, level: 1, condition: construction ? 0 : 100, ...(construction ? { construction } : {}) })
      if (!construction) count(state, 'build', 1, kind)
    } else if (mode === 'till') {
      state.plots[id] = { ...p, growth: 0, watered: state.weather === 'Rain', planted: state.day }
      count(state, 'till')
    } else if (quote.crop) {
      const crop = quote.crop
      Object.assign(state.plots[id], { crop: crop.id, cultivated: true, growth: debugEnabled(state, 'instantCrops') ? crop.days : 0, planted: state.day })
      count(state, 'plant', 1, crop.id)
    }
  }
  valley.refresh()
  if (mode === 'road') valley.residents.rebuild()
  const confirmation = mode === 'till' && quote.invalid.length
    ? msg('clearing.tilledPartial', { count: quote.effective.length, skipped: quote.invalid.length })
    : msg('alpha.planApplied', { count: quote.effective.length })
  return { ok: true, text: clearingMessage(confirmation, recovery) }
}

export type BuildingBulk = 'upgrade' | 'repair' | 'remove'
export const repairCost = (def: BuildingDef, building: Building) => Math.max(8, Math.ceil(def.price * (100 - building.condition) / 340))
export function buildingBatch(state: GameState, ids: string[], action: BuildingBulk) {
  const selected = new Set(ids)
  const targets = state.buildings.flatMap(b => {
    if (!selected.has(b.uid)) return []
    const def = findBuilding(state, b.kind)
    if (!def || action!=='repair' && (b.seller || b.owner && state.buildings.some(site=>site.construction?.replaces===b.uid)) || b.construction && action !== 'remove' || (action === 'upgrade' ? !!b.owner || b.level >= 3 || def.art === 'road' : action === 'repair' ? b.condition >= 100 : b.original || state.units?.['site:'+b.uid]?.loan?.remaining)) return []
    return [{ b, def }]
  })
  const materials: Resources = {}
  let cost = 0
  if (!debugEnabled(state, 'freeBuild')) for (const { b, def } of targets) {
    if (action === 'upgrade') { const quote = upgradeQuote(def, b.level); cost += quote.price; add(materials, quote.materials) }
    else if (action === 'repair') cost += repairCost(def, b)
  }
  return { targets, cost, materials, skipped: selected.size - targets.length,
    outcome: targets.length ? buildCostCheck(state, cost, materials) : planResult(false, 'planEmpty') }
}
export function applyBuildingBatch(valley: Valley, ids: string[], action: BuildingBulk) {
  const quote = buildingBatch(valley.state, ids, action)
  if (!quote.outcome.ok) return quote.outcome
  for (const { b } of quote.targets) valley.manage(b.uid, action, true)
  valley.refresh()
  valley.residents.rebuild()
  return { ok: true, text: msg('alpha.planApplied', { count: quote.targets.length }) }
}
export function materialLabels(state: GameState, materials: Resources) {
  return Object.entries(materials).map(([id, count]) => msg('ui.amount', { count, name: label('items', id, 'name', state.content.items.find(i => i.id === id)?.name) }))
}
