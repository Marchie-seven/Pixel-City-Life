import { reserve } from '../src/game/systems/residentEconomy'
import { describe, it, expect } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { GENERATOR_VERSION } from '../src/game/generation'
import { MINUTE_MS } from '../src/game/systems/clock'
import { autonomousDay } from '../src/game/systems/automation'
import { listingPrice, purchase } from '../src/game/systems/residentEconomy'
import { attachDebugRules, detachDebugRules } from '../src/game/systems/debugRules'
import { editZone } from '../src/game/systems/zones'
import { applyPlan, quotePlan, pathSegment } from '../src/game/systems/planning'
import { buildingAt, isBlocked, roadType, MAP_SIZE } from '../src/game/world'
import { decodeSave, encodeSave } from '../src/services/saves'
import { homeCapacity } from '../src/game/systems/housing'

function fresh() { return new Valley(createState(undefined, undefined, undefined, GENERATOR_VERSION)) }
function run(v: Valley, minutes: number) { for (let i = 0; i < minutes; i++) v.tick(MINUTE_MS) }

describe('v0.4.3 commissions', () => {
  it('boots staffed and charges a public project once even if the old toggle is false', () => {
    const v = fresh(), s = v.state
    const gold = s.gold
    expect(v.build('cottage', 57, 59, 0, false).ok).toBe(true)
    const site = s.buildings.at(-1)!
    const afterClearing = s.bag.wood
    expect(homeCapacity(s, site)).toBe(0)
    expect(s.gold).toBe(gold - 480)
    v.setSpeed(0); run(v, 100)
    expect(site.construction?.progress).toBe(0)
    v.setSpeed(1); run(v, 500)
    expect(homeCapacity(s, site)).toBe(4)
    expect(s.bag.wood).toBe(afterClearing - 12)
    expect(s.dayExpenses).toBe(480)
    v.nextDay()
    expect(s.residents.theo.account!.savings).toBeGreaterThan(0)
  })
  it('protects listings, tenants and money across purchase and reload', () => {
    const v = fresh(), s = v.state
    const full = s.buildings.find(b => b.uid === 'village-lodge')!
    full.forSale = true
    s.residents.mira.account!.savings = 5000
    expect(purchase(s, 'mira', full)).toBe(false)
    full.forSale = false
    const a = s.residents.mira.account!, house = s.buildings.find(b => b.uid === 'riverside')!
    const price = listingPrice(s, house), gold = s.gold
    house.forSale = true
    a.savings = price + reserve(s.residents.mira) - 1
    s.autoManage = true
    autonomousDay(v)
    expect(house.owner).toBeUndefined()
    a.savings++
    autonomousDay(v)
    expect(house.owner).toBe('mira')
    expect(a.savings).toBe(reserve(s.residents.mira))
    expect(s.gold).toBe(gold + price)
    expect(purchase(s, 'theo', house)).toBe(false)
    expect(decodeSave(encodeSave(s)).state.homes.mira).toBe(house.uid)
    const combined = s.gold + a.savings
    expect(v.manage(house.uid, 'remove').ok).toBe(true)
    expect(s.gold + a.savings).toBe(combined)
  })
  it('requires a residential lot, reserves funds once and refunds an unstarted private order', () => {
    const v = fresh(), s = v.state
    s.autoManage = true
    s.residents.nora.account!.savings = 1200
    autonomousDay(v)
    expect(s.buildings.some(b => b.owner)).toBe(false)
    expect(editZone(s, 'housing', { x: 57, y: 59, width: 2, height: 2 })).toBeTruthy()
    autonomousDay(v)
    const b = s.buildings.find(b => b.owner === 'nora')!
    expect(b.construction?.prepaid).toBe(true)
    const savings = s.residents.nora.account!.savings
    expect(savings).toBeLessThan(1200)
    autonomousDay(v)
    expect(s.residents.nora.account!.savings).toBe(savings)
    expect(v.build('cottage', b.x, b.y).ok).toBe(false)
    expect(v.manage(b.uid, 'remove').ok).toBe(true)
    expect(s.residents.nora.account!.savings).toBe(1200)
    expect(s.bag.wood).toBe(64)
    expect(buildingAt(s, b.x, b.y)).toBeUndefined()
  })
  it('returns only unused private materials at the original price, once', () => {
    const v = fresh(), s = v.state
    const buyer = s.residents.nora.account!
    buyer.savings = 1500
    s.autoManage = true
    editZone(s,'housing',{x:57,y:59,width:2,height:2})
    autonomousDay(v)
    const house = s.buildings.find(b => b.owner === 'nora')!
    const project = house.construction!
    run(v,100)
    expect(project.progress).toBeGreaterThan(0)
    expect(project.progress).toBeLessThan(project.required)
    const used = Math.ceil(project.progress * 4 / project.required) * 3
    const spent = Math.ceil(project.paid * project.progress / project.required)
    const rate = project.materialEscrow!.wood
    s.priceEffects.push({ multiplier: 2, expires: 4 })
    expect(v.manage(house.uid,'remove').ok).toBe(true)
    expect(s.bag.wood).toBe(64 - used)
    expect(buyer.savings).toBe(1500 - spent - used * rate)
    expect(v.manage(house.uid,'remove').ok).toBe(false)
  })
  it('builds a continuous deck from the reachable bank and invalidates routes after removal', () => {
    const v = fresh(), s = v.state
    v.world.props.clear()
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 76; x <= 80; x++)
      v.world.tiles[y * MAP_SIZE + x] = x === 76 || x === 80 ? 'grass' : 'water'
    v.navigation.invalidate()
    const a = { x: 76, y: 62 }, b = { x: 80, y: 62 }, path = pathSegment(b, a)
    expect(quotePlan(v, 'road', path.slice(1)).outcome.ok).toBe(false)
    expect(quotePlan(v, 'road', path).cost).toBe(292)
    expect(applyPlan(v, 'road', path).ok).toBe(true)
    const deck = buildingAt(s, 79, 62)!
    expect(deck.bridge?.length).toBe(3)
    expect(v.navigation.canReach(a, b)).toBe(false)
    expect(isBlocked(v.world, s, 78, 62)).toBe(true)
    run(v, 1600)
    expect(deck.construction).toBeUndefined()
    expect(roadType(v.world, s, 78, 62)).toBe('bridge')
    expect(v.navigation.route(a, b)).toHaveLength(5)
    // Give a west-bank builder a real east-bank order and follow the actor.
    for (let y=63;y<=64;y++) for(let x=81;x<=82;x++) v.world.tiles[y*MAP_SIZE+x]='grass'
    expect(v.build('cottage', 81, 63).ok).toBe(true)
    const job = s.buildings.at(-1)!
    expect(v.residents.assign('theo', 'builder', job.uid).ok).toBe(true)
    let crossed = false
    for (let i = 0; i < 1600 && !crossed; i++) {
      v.tick(MINUTE_MS)
      if (Math.floor(v.actors.theo.x) === 78 && Math.floor(v.actors.theo.y) === 62) crossed = true
    }
    expect(crossed).toBe(true)
    expect(v.manage(deck.uid, 'remove').ok).toBe(true)
    expect(isBlocked(v.world, s, Math.floor(v.actors.theo.x), Math.floor(v.actors.theo.y))).toBe(false)
    expect(v.navigation.canReach(a, b)).toBe(false)
  })
  it('only allows instant placement during an explicit developer override', () => {
    const v = fresh()
    attachDebugRules(v.state).switches.instantBuild = true
    expect(v.build('cottage', 57, 59).ok).toBe(true)
    expect(v.state.buildings.at(-1)?.construction).toBeUndefined()
    detachDebugRules(v.state)
    expect(v.manage('homestead', 'upgrade').ok).toBe(true)
    expect(v.state.buildings[0].construction?.upgradeTo).toBe(2)
    expect(decodeSave(encodeSave(v.state)).state.buildings[0].level).toBe(1)
  })
})
