import {skiff,jetty} from '../art/fishing'
import {landing} from '../systems/fishing'
import {marine} from '../../data/fishing'
import {isPen} from '../../data/husbandry'
import {COLOR_STEPS} from '../systems/calendar'
import { faunaSprite } from '../art/fauna'
import { phase,stepFraction } from '../systems/animals'
import Phaser from 'phaser'
import type { DisplayText } from '../../types/localization'
import type { Interaction, Point, Quality, Tool } from '../../types/game'
import { edgeMarker, questBadges, trackedTargets, type EdgeMarker, type QuestBadges, type QuestMarker } from '../systems/questGuide'
import { drawCarts } from './CartLayer'
import { zoneEdges } from '../art/districtMap'
import { gradeColor, type Zone } from '../systems/zones'
import { footprint, type Orientation } from '../footprint'
import { straightSpan, drawRoad, type Stroke, rectangle, PLAN_LIMIT, TILL_LIMIT, type PlanMode } from '../systems/planning'
import { drawQuestMarks } from './questMarks'
import { debugRules, developerBuild } from '../systems/debugRules'
import { drawDebugOverlay } from './debugOverlay'
import { MINUTE_MS } from '../systems/clock'
import { drawToolEffect, dusk, lanternTexture, paintAmbience } from './ambience'
import type { Valley } from '../engine'
import { actorSprite, buildingSprite, cropSprite, propSprite } from '../art/sprites'
import { actorArtKey } from '../art/actors'
import { roadSprite } from '../art/roads'
import {drawTrain,railTile} from '../art/locomotive'
import {track} from '../systems/rail'
import { buildingAt, roadCorners, roadMask, roadType } from '../world'
import { landscapePhase } from '../systems/calendar'
import { recolor } from '../art/seasons'
import { CHUNK, terrainChunk } from '../art/terrain'
import { findBuilding } from '../systems/economy'
import { getTile, key, WORLD_SIZE as MAP_SIZE, noise, propAt, treeProp, TILE_SIZE, type Prop } from '../world'

export interface Mode { tool: Tool; building: string; commissioned?: boolean; orientation: Orientation; manage: boolean; zoom: number; suspended: boolean; livePanel?: boolean; planning?: PlanMode; bridgeOnly?: boolean; quality: Quality }
export interface SceneHooks {
  valley: Valley
  mode: () => Mode
  input: () => Point
  use: (point: Point) => void
  cancel: () => void
  plan: (points: Point[]) => void
  selection: () => { points: Point[]; valid: boolean; invalid: Point[] }
  zoom: (direction: number) => void
  view: (near: Interaction | undefined, frame: number, markers: QuestMarker[], direction?: EdgeMarker, elapsed?: number) => void
  translate: (value: DisplayText) => string
  language: () => string
}

type Sprite = Phaser.GameObjects.Image
export class ValleyScene extends Phaser.Scene {
  private terrain = new Map<string, Sprite>()
  // Retain a small return path. Each seasonal tile sheet owns two pixel buffers.
  private idleTerrain = new Set<string>()
  private landscape = new Map<string, Sprite>()
  private wildlife=new Map<number,Sprite>()
  private actors = new Map<string, Sprite>()
  private water: Point[] = []
  private roofs = new Map<number, Sprite[]>()
  private canopies: { image: Sprite; alpha: number }[] = []
  private swaying: { image: Sprite; phase: number; strength: number }[] = []
  private lamps: Sprite[] = []
  private lampPoints: Point[] = []
  private climate!: Phaser.GameObjects.Graphics
  private toolEffects!: Phaser.GameObjects.Graphics
  private cursor!: Phaser.GameObjects.Graphics
  private debugLayer?: Phaser.GameObjects.Graphics
  private questLayer!: Phaser.GameObjects.Graphics
  private routeLayer!: Phaser.GameObjects.Graphics
  private zoning!: Phaser.GameObjects.Graphics
  private drawnZones?: Zone[]
  private fishingLayer!: Phaser.GameObjects.Graphics
  private trains!: Phaser.GameObjects.Graphics
  private cartLayer!: Phaser.GameObjects.Graphics
  private drawnPlan?: { points: Point[]; valid: boolean; invalid: Point[] }
  private drag?: Stroke & { origin: Point; last: Point; cells: Point[]; mode: PlanMode }
  private drawnRoute?: Point[]
  private markers: QuestMarker[] = []
  private badges: QuestBadges = {}
  private ghost?: Sprite
  private buildHint?: Phaser.GameObjects.Text
  private buildHintKey = ''
  private player!: Sprite
  private lastCell = ''
  private lastRevision = -1
  private lastLandscape = -100
  private lastFastDraw = -Infinity
  private lastOverlay = -1
  private lastView = 0
  private stillSince = 0
  private lastPointer?: Point
  private ready = false
  private recentAction?: Valley['action']
  private actionStarted = 0
  constructor(private hooks: SceneHooks) { super('valley') }

  create() {
    const { valley } = this.hooks
    const camera = this.cameras.main
    camera.setBackgroundColor('#8eaf68')
    camera.setBounds(0, 0, MAP_SIZE * TILE_SIZE, MAP_SIZE * TILE_SIZE)
    camera.roundPixels = true
    this.player = this.add.image(valley.state.player.x * TILE_SIZE, valley.state.player.y * TILE_SIZE,
      this.actorTexture(valley.state.player.direction, 0, '#748f91', true)).setOrigin(.5, .88)
    camera.setZoom(this.scaledZoom())
    camera.centerOn(this.player.x, this.player.y)
    camera.startFollow(this.player, true, .13, .13)
    this.climate = this.add.graphics().setDepth(11000)
    this.toolEffects = this.add.graphics().setDepth(11002)
    this.cursor = this.add.graphics().setDepth(11001)
    this.questLayer = this.add.graphics().setDepth(11004)
    if (developerBuild) this.debugLayer = this.add.graphics().setDepth(10999)
    this.routeLayer = this.add.graphics().setDepth(10)
    this.zoning = this.add.graphics().setDepth(-26)
    this.fishingLayer=this.add.graphics().setDepth(10995)
    this.trains=this.add.graphics().setDepth(10995)
    this.cartLayer = this.add.graphics().setDepth(10996)
    this.input.mouse?.disableContextMenu()
    this.input.on('pointermove', this.movePointer, this)
    this.input.on('pointerdown', this.clickPointer, this)
    this.input.on('pointerup', this.releasePointer, this)
    this.input.on('pointerupoutside', this.cancelPointer, this)
    this.input.on('wheel', this.wheel, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointermove', this.movePointer, this)
      this.input.off('pointerdown', this.clickPointer, this)
      this.input.off('pointerup', this.releasePointer, this)
      this.input.off('pointerupoutside', this.cancelPointer, this)
      this.input.off('wheel', this.wheel, this)
    })
    this.ready = true
    this.syncWorld()
  }
  update(time: number, elapsed: number) {
    if (!this.ready) return
    const delta = Math.min(elapsed, 40)
    const mode = this.hooks.mode()
    const { valley } = this.hooks
    const input = mode.suspended || mode.building || mode.manage || mode.planning ? { x: 0, y: 0 } : this.hooks.input()
    valley.move(input.x, input.y, delta)
    if (!mode.suspended || mode.livePanel) valley.tick(delta)
    // Limit background drawing behind the lab, never skip simulation minutes.
    if (developerBuild && mode.suspended && mode.livePanel && (debugRules(valley.state)?.rate ?? 0) >= 10) {
      if (time - this.lastFastDraw < 65) return
      this.lastFastDraw = time
    }
    const player = valley.state.player
    // Pixel rounding can strand a slow follow several pixels off centre.
    // Let the camera ease in, then settle at the same coordinates from either side.
    if(this.player.x!==Math.round(player.x*TILE_SIZE)||this.player.y!==Math.round(player.y*TILE_SIZE))this.stillSince=time
    else if(time-this.stillSince>550 && Number.isFinite(this.stillSince)){
      this.cameras.main.centerOn(this.player.x,this.player.y)
      this.stillSince=Infinity
    }
    const rail = valley.state.rail
    // A reservation is not a moving train. Keep the player visible on the platform.
    const riding = rail?.aboard && rail.lines.some(line => line.id === rail.aboard && line.path.length > 0)
    this.player.setVisible(!riding).setAlpha(1).setPosition(Math.round(player.x * TILE_SIZE), Math.round(player.y * TILE_SIZE))
      .setTexture(this.actorTexture(player.direction, valley.moving ? Math.floor(time / 108) % 4 : time % 4200 < 115 ? 4 : 0, '#748f91', true))
      .setDepth(10997)
    const zoom = this.scaledZoom()
    const camera = this.cameras.main
    if (camera.zoom !== zoom) camera.setZoom(Math.abs(camera.zoom - zoom) < .01 ? zoom : Phaser.Math.Linear(camera.zoom, zoom, .22))
    this.syncWorld(time)
    this.drawZones()
    if (!mode.planning || mode.suspended) this.drag = undefined
    drawCarts(this.cartLayer, valley, camera.worldView)
    if (valley.route !== this.drawnRoute) {
      this.drawnRoute = valley.route
      this.routeLayer.clear().fillStyle(0xffedb5, .85)
      for (const point of valley.route) this.routeLayer.fillRect(point.x * TILE_SIZE - 2, point.y * TILE_SIZE - 2, 4, 4)
    }
    const simulationTime = (valley.state.day * 1440 + valley.state.minute) * MINUTE_MS + valley.state.clockCarry
    drawTrain(this.trains,valley,camera.worldView,simulationTime)
    this.drawActors(simulationTime)
    this.drawWildlife(simulationTime)
    if (time - this.lastOverlay > (valley.state.population >= 50 ? 125 : 70)) {
      this.revealPeople(camera.worldView)
      if (this.debugLayer && debugRules(valley.state)) drawDebugOverlay(this.debugLayer, valley, camera.worldView)
      paintAmbience(this.climate, camera.worldView, valley.state, time, valley.world.seed, mode.quality, this.water)
      this.lightWindows(time, mode.quality)
      for (const { image, phase, strength } of this.swaying) image.setAngle(mode.quality === 'detailed' ? Math.sin(time / 850 + phase) * strength : 0)
      this.lastOverlay = time
    }
    this.animateTool(time, mode.quality)
    this.drawCursor(mode)
    if (time - this.lastView > 160) {
      this.markers = trackedTargets(valley.state, valley.world, valley.actors)
      this.badges = questBadges(valley.state)
      this.hooks.view(valley.near(), this.game.loop.actualFps, this.markers, edgeMarker(this.markers, player, this.cameras.main.worldView), elapsed)
      this.lastView = time
    }
    drawQuestMarks(this.questLayer, this.markers, this.badges, valley.actors, this.cameras.main.worldView, time)
  }
  private drawZones() {
    const { zones, zoneOverlay } = this.hooks.valley.state
    const next = zoneOverlay ? zones : undefined
    if (next === this.drawnZones) return
    this.drawnZones = next
    this.zoning.clear()
    for (const zone of next ?? []) {
      this.zoning.fillStyle(Number.parseInt(gradeColor(zone).slice(1), 16), .65)
      for (const { x, y, edge } of zoneEdges(zone)) {
        this.zoning.fillRect(x * TILE_SIZE + (edge === 1 ? TILE_SIZE - 1 : 0), y * TILE_SIZE + (edge === 2 ? TILE_SIZE - 1 : 0), edge % 2 ? 1 : TILE_SIZE, edge % 2 ? TILE_SIZE : 1)
      }
    }
  }
  private scaledZoom() {
    return this.hooks.mode().zoom * Math.min(2.35, Math.max(1.25, this.scale.width / 430))
  }
  private texture(id: string, create: () => HTMLCanvasElement) {
    if (!this.textures.exists(id)) this.textures.addCanvas(id, create())
    return id
  }
  private actorTexture(direction: Parameters<typeof actorSprite>[0], step: number, shirt: string, player = false, id = '') {
    return this.texture('actor-' + direction + '-' + step + '-' + shirt + '-' + player + '-' + actorArtKey(id), () => actorSprite(direction, step, shirt, player, id))
  }
  private movePointer(pointer: Phaser.Input.Pointer) {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
    this.lastPointer = { x: Math.floor(point.x / TILE_SIZE), y: Math.floor(point.y / TILE_SIZE) }
    const drag = this.drag
    if (!drag || this.hooks.mode().planning !== drag.mode || !pointer.isDown || (drag.last.x === this.lastPointer.x && drag.last.y === this.lastPointer.y)) return
    if (drag.mode === 'road') drag.cells = this.hooks.mode().bridgeOnly ? straightSpan(drag.origin,this.lastPointer) : drawRoad(drag.cells,this.lastPointer,drag,pointer.event as MouseEvent)
    else drag.cells = rectangle(drag.origin, this.lastPointer, drag.mode === 'till' ? TILL_LIMIT : PLAN_LIMIT)
    drag.last = this.lastPointer
    this.hooks.plan(drag.cells)
  }
  private clickPointer(pointer: Phaser.Input.Pointer) {
    const modeNow = this.hooks.mode()
    if (modeNow.suspended) return
    if (pointer.button === 2) {
      if (modeNow.building || modeNow.manage || modeNow.planning) { this.drag = undefined; this.hooks.cancel() }
      return
    }
    if (pointer.button !== 0) return
    this.movePointer(pointer)
    if (!this.lastPointer) return
    const mode = this.hooks.mode().planning
    if (mode) {
      this.drag = { origin: this.lastPointer, last: this.lastPointer, cells: [this.lastPointer], mode }
      this.hooks.plan(this.drag.cells)
    } else this.hooks.use(this.lastPointer)
  }
  private releasePointer() { this.drag = undefined }
  private cancelPointer() {
    if (!this.drag) return
    this.drag = undefined
    this.hooks.plan([])
  }
  private wheel(_pointer: Phaser.Input.Pointer, _objects: Phaser.GameObjects.GameObject[], _dx: number, dy: number) {
    if(this.hooks.mode().suspended)return
    this.hooks.zoom(dy < 0 ? 1 : -1)
  }
  private paintSeason(id: string, phase: number, canopy = false) {
    const texture = this.textures.get(id) as Phaser.Textures.CanvasTexture
    if (recolor(texture.canvas, phase, canopy)) texture.refresh()
  }
  private syncWorld(time = 0) {
    const { world, state, revision } = this.hooks.valley
    const camera = this.cameras.main
    const width = Math.ceil(this.scale.width / camera.zoom / 2 / TILE_SIZE) + 7
    const height = Math.ceil(this.scale.height / camera.zoom / 2 / TILE_SIZE) + 7
    // The camera stops following at a world edge and lags during travel.
    // Cull around the clamped viewport, with a small halo for roofs and motion.
    const axis = (scroll:number, pixels:number, player:number) => {
      const span = pixels / camera.zoom / TILE_SIZE
      const half = Math.min(MAP_SIZE,span)/2
      const current = (scroll + pixels/2) / TILE_SIZE
      const center = Math.abs(player-current)>half+4 ? player : current
      return Math.floor(Phaser.Math.Clamp(center,half,MAP_SIZE-half)/3)*3
    }
    if (Math.abs(state.player.x*TILE_SIZE-camera.scrollX-camera.width/2)>camera.width/camera.zoom/2+64 ||
        Math.abs(state.player.y*TILE_SIZE-camera.scrollY-camera.height/2)>camera.height/camera.zoom/2+64)
      camera.centerOn(state.player.x*TILE_SIZE,state.player.y*TILE_SIZE)
    const ox=axis(camera.scrollX,camera.width,state.player.x), oy=axis(camera.scrollY,camera.height,state.player.y)
    const phase = landscapePhase(state.day, state.minute)
    const cell = phase + ':' + key(ox, oy) + ':' + width + ':' + height
    if (cell === this.lastCell && (revision === this.lastRevision || state.population >= 50 && time - this.lastLandscape < 95)) return
    this.lastLandscape = time
    this.lastCell = cell
    this.lastRevision = revision
    const fromX = Math.max(0, ox - width), fromY = Math.max(0, oy - height)
    const toX = Math.min(MAP_SIZE - 1, ox + width), toY = Math.min(MAP_SIZE - 1, oy + height)
    const ground = new Set<string>()
    for (let cy = Math.floor(fromY / CHUNK); cy <= Math.floor(toY / CHUNK); cy++)
      for (let cx = Math.floor(fromX / CHUNK); cx <= Math.floor(toX / CHUNK); cx++) {
        const id = 'ground-' + key(cx, cy)
        ground.add(id)
        this.idleTerrain.delete(id)
        if (!this.terrain.has(id)) {
          const texture = this.texture(id, () => terrainChunk(world, cx, cy))
          this.terrain.set(id, this.add.image(cx * CHUNK * TILE_SIZE, cy * CHUNK * TILE_SIZE, texture).setOrigin(0).setDepth(-100))
        }
        this.paintSeason(id, phase)
      }
    for (const [id, image] of this.terrain) if (!ground.has(id)) {
      image.destroy()
      this.terrain.delete(id)
      this.idleTerrain.add(id)
    }
    while (this.idleTerrain.size > 32) {
      const id = this.idleTerrain.values().next().value!
      this.idleTerrain.delete(id)
      this.textures.remove(id)
    }
    const placed = new Set<string>()
    const place = (id: string, texture: string, x: number, y: number, depth: number, anchor = .9) => {
      placed.add(id)
      let image = this.landscape.get(id)
      if (!image) {
        image = this.add.image(x, y, texture).setOrigin(.5, anchor)
        this.landscape.set(id, image)
      }
      image.setTexture(texture).setOrigin(.5,anchor).setPosition(x, y).setDepth(depth)
      return image
    }
    this.water = []
    this.swaying = []
    this.roofs.clear()
    this.canopies = []
    this.lampPoints = []
    const buildings = new Set<string>()
    const moorings=new Set<string>()
    for (const b of state.realm?[...state.realm.lots,...state.buildings]:state.buildings) {
      if (b.x > toX || b.y > toY) continue
      const def = findBuilding(state, b.kind)
      if (!def) continue
      const { width, height } = footprint(def, b.orientation)
      if (b.x + width < fromX || b.y + height < fromY || b.x > toX || b.y > toY) continue
      const snow=b.kind.startsWith("town-")||marine(b.kind)||isPen(b.kind)?Math.round(Math.max(0,1-Math.abs(phase/COLOR_STEPS-3))*4)/4:0
      if(b.kind==='fish-pier'&&!b.construction){
        const cast=landing(state,world,b)?.water
        const free=(p:Point)=>getTile(world,p.x,p.y)==='water'&&!buildingAt(state,p.x,p.y)&&!moorings.has(key(p.x,p.y))
        const sides=[[0,1],[-1,0],[1,0],[0,-1]]
        for(const [dx,dy] of sides){
          const x=b.x+(dx<0?-1:dx>0?2:0),y=b.y+(dy<0?-1:dy>0?2:1)
          if(!free({x,y})||!free({x:x+dx,y:y+dy}))continue
          const point={x:x+dx,y:y+dy}
          if(cast&&point.x===cast.x&&point.y===cast.y)continue
          moorings.add(key(x,y));moorings.add(key(point.x,point.y))
          place('quay-'+b.uid,this.texture('wooden-jetty',jetty),x*16+8,y*16+8,-43,.5).setAngle(Math.atan2(dy,dx)*180/Math.PI)
          const image=place('skiff-'+b.uid,this.texture('moored-skiff',skiff),point.x*16+8,point.y*16+15,-42,1)
          this.swaying.push({image,phase:b.x,strength:3})
          break
        }
      }
      const texture = this.texture('building-' + snow + '-' + def.id + '-' + def.art + '-' + width + '-' + height + '-' + b.level + '-' + (b.orientation ?? 0), () => buildingSprite(def.art, width, height, b.level, def.id, b.orientation,snow))
      const y = (b.y + height) * TILE_SIZE
      const isPath = def.art === 'road'
      const verge=isPath?roadMask(world,state,b.x,b.y):0
      const alongX=(verge&10)===10 && !(verge&1)
      const alongY=(verge&5)===5 && !(verge&8)
      const edgeLamp=b.kind==='town-lamps' && (alongX && b.x%5===0 || alongY && b.y%5===0)
      if (isPath && !b.construction && (edgeLamp || (verge===10||verge===5) && b.kind === 'stone-road' && (b.x + b.y) % 4 === 0)) {
        const postX=(b.x+(alongX?.5:.125))*TILE_SIZE
        const postY=y-(alongX?14:8)
        const neighbor=buildingAt(state,b.x-(alongX?0:1),b.y-(alongX?1:0))
        const plan=neighbor && findBuilding(state,neighbor.kind)
        const size=plan && footprint(plan,neighbor?.orientation)
        const atDoor=neighbor && size && Math.abs(alongX?b.x+.5-neighbor.x-size.width/2:b.y+.5-neighbor.y-size.height/2)<1
        if(!atDoor){
          const lamp = this.texture('road-post', () => {
            const image = document.createElement('canvas'); image.width = 9; image.height = 26
            const g = image.getContext('2d')!
            g.fillStyle = '#333d43'; g.fillRect(3, 0, 3, 26); g.fillRect(1, 3, 7, 8)
            g.fillRect(0, 3, 9, 1); g.fillRect(2, 2, 5, 1); g.fillRect(1, 24, 7, 2); g.fillRect(2, 21, 5, 3)
            g.fillStyle = '#8b8973'; g.fillRect(3, 12, 1, 10)
            g.fillStyle = '#dfab56'; g.fillRect(2, 5, 5, 5); g.fillRect(2, 12, 5, 1)
            g.fillStyle = '#fff2b2'; g.fillRect(3, 5, 3, 4)
            return image
          })
          place('lamp-' + b.uid, lamp, postX, postY, postY+1, 1)
          this.lampPoints.push({ x: postX, y: postY-19 })
        }
      }
      const sprite = b.construction ? this.texture('scaffold-' + width + ':' + height, () => this.scaffold(width, height)) : texture
      if (isPath && b.construction && !b.bridge) place('roadwork-' + b.uid, sprite, (b.x + .5) * TILE_SIZE, y - 1, -43, 1)
      if (!isPath) {
        const image = place('b-' + b.uid, sprite, (b.x + width / 2) * TILE_SIZE, y - 1, def.walkable && !b.construction ? -20 : y, .94)
        // Index visible roof overhangs by column. Never fade the whole facade.
        if (!def.walkable) for(let lane=b.x-1;lane<=b.x+width;lane++){
          const roofs=this.roofs.get(lane)??[]
          roofs.push(image)
          this.roofs.set(lane,roofs)
        }
      }

      if (!b.construction && !['road', 'park', 'farm'].includes(def.art)) {
        this.lampPoints.push({ x: (b.x + .63) * TILE_SIZE, y: y - 11 }, { x: (b.x + width - .63) * TILE_SIZE, y: y - 11 })
      }
      for (let py = b.y; py < b.y + height; py++) for (let px = b.x; px < b.x + width; px++) buildings.add(key(px, py))
    }
    for (let y = fromY; y <= toY; y++) for (let x = fromX; x <= toX; x++) {
      const coordinate = key(x, y)
      const road = roadType(world, state, x, y)
      const rail=buildingAt(state,x,y)
      if(rail?.kind==='rail'&&!rail.construction){
        const mask=(track(state,x-1,y)?1:0)|(track(state,x+1,y)?2:0)|(track(state,x,y-1)?4:0)|(track(state,x,y+1)?8:0)
        const texture=this.texture('rail-'+mask+'-'+!!road+'-'+!!rail.bridge,()=>railTile(mask,!!road,!!rail.bridge))
        place('track-'+coordinate,texture,x*16+8,y*16+16,-40,1)
      }
      if (road) {
        const mask = roadMask(world, state, x, y)
        const corners = roadCorners(world, state, x, y, mask)
        const texture = this.texture('road-tile-' + road + '-' + mask + '-' + corners, () => roadSprite(road, mask, corners))
        place('road-' + coordinate, texture, (x + .5) * TILE_SIZE, (y + 1) * TILE_SIZE, -65, 1)
      }
      if (!road && getTile(world, x, y) === 'water' && buildingAt(state, x, y)?.bridge) {
        place('deck-' + coordinate, this.texture('deck-frame', () => this.scaffold(1, 1)), (x + .5) * TILE_SIZE, (y + 1) * TILE_SIZE - 1, -43, 1)
      }
      if (!road && getTile(world, x, y) === 'water' && noise(x, y, world.seed) > .58) this.water.push({ x, y })
      if (buildings.has(coordinate)) continue
      const plot = state.plots[coordinate]
      if (plot) {
        const crop = state.content.crops.find(def => def.id === plot.crop)
        const stage = crop ? Math.min(4, Math.floor(plot.growth / crop.days * 4) + (plot.growth === 0 ? 1 : 0)) : 0
        const color = crop?.color ?? '#c7a174'
        const texture = this.texture('crop-' + color + '-' + stage + '-' + plot.watered, () => cropSprite(color, stage / 4, plot.watered))
        place('crop-' + coordinate, texture, (x + .5) * TILE_SIZE, (y + 1) * TILE_SIZE, -30, 1)
      }
      const source = state.clearedVegetation?.[coordinate] ? undefined : world.props.get(coordinate)
      const current = source && propAt(world, state, x, y)
      const prop: Prop | undefined = current || (source && !current && treeProp(source.kind) ? { ...source, kind: 'stump' } : undefined)
      if (!prop || plot) continue
      const texture = this.texture('prop-' + prop.kind + '-' + prop.variant + '-' + (prop.mineral ?? ''), () => propSprite(prop.kind, prop.variant, prop.mineral))
      if (treeProp(prop.kind) || ['flowers', 'grass', 'berry','reeds'].includes(prop.kind)) this.paintSeason(texture, phase, true)
      const yPx = Math.round((y + .85) * TILE_SIZE)
      const image = place('prop-' + coordinate, texture, (x + .5) * TILE_SIZE, yPx, ['flowers', 'grass', 'lilies'].includes(prop.kind) ? -5 : yPx)
      const coversConstruction = treeProp(prop.kind) && [y - 2, y - 1, y].some(behind => [x - 1, x, x + 1].some(column => {
        const tile = getTile(world, column, behind)
        return buildings.has(key(column, behind)) || tile === 'road' || tile === 'bridge'
      }))
      if (treeProp(prop.kind)) this.canopies.push({ image, alpha: coversConstruction ? .64 : 1 })
      else image.setAlpha(1)
      if (['pine', 'oak', 'flowers', 'reeds', 'grass'].includes(prop.kind)) this.swaying.push({ image, phase: noise(x, y, world.seed) * 7, strength: ['pine', 'oak'].includes(prop.kind) ? 1.5 : 3.4 })
    }
    for (const [id, image] of this.landscape) if (!placed.has(id)) { image.destroy(); this.landscape.delete(id) }
  }
  private scaffold(width: number, height: number) {
    const canvas = document.createElement('canvas')
    canvas.width = width * TILE_SIZE + 10; canvas.height = height * TILE_SIZE + 15
    const g = canvas.getContext('2d')!, base = canvas.height - 3, right = canvas.width - 5
    g.fillStyle = '#725740'; g.fillRect(5, base - height * 10, right - 5, height * 10)
    g.fillStyle = '#b79561'; g.fillRect(7, base - height * 10 + 2, right - 9, height * 10 - 4)
    for (let x = 6; x < right; x += 13) {
      g.fillStyle = '#644d39'; g.fillRect(x, base - 23, 3, 22)
      g.fillStyle = '#d5b17a'; g.fillRect(x + 1, base - 23, 1, 21)
    }
    g.fillStyle = '#e7c389'; g.fillRect(5, base - 19, right - 5, 3); g.fillRect(5, base - 7, right - 5, 2)
    g.fillStyle = '#f2cf76'
    for (let x = 8; x < right - 3; x += 10) g.fillRect(x, base - 5, 5, 3)
    return canvas
  }
  private drawWildlife(time:number){
    const view=this.cameras.main.worldView
    for(const sprite of this.wildlife.values())sprite.visible=false
    for(const a of this.hooks.valley.state.ecology?.animals??[]){
      if(a.x*16<view.left-32||a.y*16<view.top-32||a.x*16>view.right+24||a.y*16>view.bottom+24)continue
      const t=stepFraction(a,time/MINUTE_MS)
      const x=a.x+(1-t)*((a.from?.x??a.x)-a.x),y=a.y+(1-t)*((a.from?.y??a.y)-a.y)
      const frame=t<1?Math.floor(t*6)%2:a.activity==='graze'&&(time+a.id*170)%1600<900?2:0
      const tex=this.texture('fauna-'+a.species+frame,()=>faunaSprite(a.species,frame))
      let image=this.wildlife.get(a.id)
      if(!image){image=this.add.image(0,0,tex).setOrigin(.5,.9);this.wildlife.set(a.id,image)}
      if(image.texture.key!==tex)image.setTexture(tex)
      const scale=phase(a)==='young' ? .57 : .85
      image.setVisible(true).setScale(scale,scale*(a.activity==='rest' ? .83 : 1)).setFlipX((a.from?.x??a.x)>a.x)
        .setPosition(Math.round((x+.5)*16),Math.round((y+.82)*16)).setDepth((y+.55)*16)
    }
    for(const [id,sprite] of this.wildlife)if(!sprite.visible){sprite.destroy();this.wildlife.delete(id)}
  }
  private actorDepth(x:number,y:number){
    // Crossing pedestrians must stay distinguishable from passengers.
    if(track(this.hooks.valley.state,Math.floor(x/TILE_SIZE),Math.floor(y/TILE_SIZE)))return 10996+y/10000
    const roofs=this.roofs.get(Math.floor(x/TILE_SIZE))
    if(roofs)for(const roof of roofs){
      if(y<=roof.depth && y+3>=roof.y-roof.height*roof.originY && Math.abs(x-roof.x)<roof.width/2+6)
        return 7000+y*.5
    }
    return y
  }
  private drawActors(time: number) {
    const gear=this.fishingLayer.clear()
    let crowded=false
    const { actors } = this.hooks.valley
    const known = new Set<string>()
    const view = this.cameras.main.worldView
    for (const npc of this.hooks.valley.residents.nearby((view.left - 32) / TILE_SIZE, (view.top - 36) / TILE_SIZE, (view.right + 32) / TILE_SIZE, (view.bottom + 36) / TILE_SIZE)) {
      const actor = actors[npc.id]
      if (this.hooks.valley.state.residents[npc.id]?.journey?.aboard || !actor || actor.x * TILE_SIZE < view.left - 32 || actor.x * TILE_SIZE > view.right + 32
        || actor.y * TILE_SIZE < view.top - 36 || actor.y * TILE_SIZE > view.bottom + 36) continue
      known.add(npc.id)
      const frame = actor.tool ? 1 + Math.floor(time / 160) % 3 : actor.walking ? Math.floor(time / 136) % 4 : (time + npc.id.charCodeAt(0) * 13) % 4400 < 110 ? 4 : 0
      const texture = this.actorTexture(actor.direction, frame, npc.color, false, npc.id)
      let image = this.actors.get(npc.id)
      if (!image) { image = this.add.image(0, 0, texture).setOrigin(.5, .88); this.actors.set(npc.id, image) }
      if (image.texture.key !== texture) image.setTexture(texture)
      const x = Math.round(actor.x * TILE_SIZE), y = Math.round(actor.y * TILE_SIZE)
      if (image.x !== x || image.y !== y) image.setPosition(x, y)
      if(Math.abs(x-this.player.x)<12&&Math.abs(y-this.player.y)<18)crowded=true
      const depth=this.actorDepth(x,y)
      if(image.depth!==depth)image.setDepth(depth)
      if(image.alpha!==1)image.setAlpha(1)
      const p=this.hooks.valley.state.residents[npc.id]
      if(p?.profession==='fisher'&&p.activity==='work'&&p.cast){
        const fx=p.cast.x*16+8,fy=p.cast.y*16+8
        const swing=Math.round(2*Math.sin(time/340+npc.id.length))
        const tipX=Math.round(x+(fx-x)*.72),tipY=y-15+swing
        gear.lineStyle(2,0x734722).lineBetween(x,y-6,tipX,tipY)
        gear.lineStyle(1,0xffebbc).lineBetween(tipX,tipY,fx,fy+swing)
        gear.fillStyle(0xe7613a).fillRect(fx-1,fy+swing-2,3,3)
        gear.lineStyle(1,0xaeebf1).strokeEllipse(fx,fy+swing+1,9+swing,3)
      }
      if(p?.cargo.fish){
        gear.fillStyle(0x854e2c).fillRect(x-9,y-9,9,7)
        gear.fillStyle(0xffcf7b).fillRect(x-9,y-7,9,1)
        gear.fillStyle(0xaaf4fa).fillRect(x-8,y-11,6,3).fillRect(x-3,y-12,2,5)
      }
    }
    if(crowded && this.player.visible){
      const {x,y}=this.player
      gear.lineStyle(2,0x483032,.9).strokeEllipse(x,y+2,16,5)
      gear.lineStyle(1,0xffeb9b).strokeEllipse(x,y+2,16,5)
      gear.fillStyle(0xffdf71).fillTriangle(x-4,y-24,x+4,y-24,x,y-20)
    }
    for(const n of this.hooks.valley.state.realm?.locals??[]){
      if(n.ride||n.x*16<view.left-16||n.x*16>view.right+16||n.y*16<view.top-8||n.y*16>view.bottom+29)continue
      const tex=this.actorTexture('down',n.path.length?Math.floor(time/140)%4:0,['#668880','#ba674f','#6480a1','#9673a7','#927153','#9eaf68'][Number(n.id.split('-').at(-1))%6],false,n.id)
      let image=this.actors.get(n.id)
      if(!image){image=this.add.image(0,0,tex).setOrigin(.5,.88);this.actors.set(n.id,image)}
      image.setTexture(tex).setPosition(n.x*16,n.y*16).setDepth(this.actorDepth(n.x*16,n.y*16))
      known.add(n.id)
    }
    for (const [id, image] of this.actors) if (!known.has(id)) { image.destroy(); this.actors.delete(id) }
  }
  private revealPeople(view: Phaser.Geom.Rectangle) {
    const lanes = new Map<number, Sprite[]>()
    for (const person of [this.player, ...this.actors.values()]) {
      const lane = Math.floor(person.x / TILE_SIZE)
      const occupants = lanes.get(lane) ?? []
      occupants.push(person); lanes.set(lane, occupants)
    }
    for (const { image, alpha } of this.canopies) {
      if (image.x < view.left - 40 || image.x > view.right + 40 || image.y < view.top - 40 || image.y > view.bottom + 64) continue
      const reach = image.width / 2 + 4
      let obscures = false
      for (let lane = Math.floor((image.x - reach) / TILE_SIZE); !obscures && lane <= Math.floor((image.x + reach) / TILE_SIZE); lane++) {
        obscures = lanes.get(lane)?.some(person => person.y <= image.depth && Math.abs(person.x - image.x) <= reach
          && person.y >= image.y - image.height * .8) ?? false
      }
      const target = obscures ? .27 : alpha
      image.setAlpha(Math.abs(image.alpha - target) < .015 ? target : Phaser.Math.Linear(image.alpha, target, .35))
    }
  }
  private lightWindows(time: number, quality: Quality) {
    const night = dusk(this.hooks.valley.state.minute)
    const visible = night > .09 ? this.lampPoints.slice(0, quality === 'detailed' ? 42 : 16) : []
    const texture = this.texture('evening-lantern', lanternTexture)
    for (const [index, point] of visible.entries()) {
      this.lamps[index] ??= this.add.image(0, 0, texture).setDepth(11001).setBlendMode(Phaser.BlendModes.ADD)
      this.lamps[index].setPosition(point.x, point.y).setAlpha(night * (1.62 + Math.sin(time / 530 + index) * .13)).setVisible(true)
    }
    for (let index = visible.length; index < this.lamps.length; index++) this.lamps[index].setVisible(false)
  }
  private animateTool(time: number, quality: Quality) {
    const current = this.hooks.valley.action
    this.toolEffects.clear()
    if (!current) return
    if (current !== this.recentAction) { this.recentAction = current; this.actionStarted = time }
    const phase = (time - this.actionStarted) / 590
    if (phase < 1) drawToolEffect(this.toolEffects, this.hooks.valley.state.player, current, phase, quality)
  }
  private drawCursor(mode: Mode) {
    this.ghost?.setVisible(false)
    this.buildHint?.setVisible(false)
    if (mode.planning && !mode.suspended) {
      const selection = this.hooks.selection()
      if (selection.points === this.drawnPlan?.points && selection.invalid === this.drawnPlan.invalid && selection.valid === this.drawnPlan.valid) return
      this.drawnPlan = selection
      this.cursor.clear()
      const bad = new Set(selection.invalid.map(point => key(point.x, point.y)))
      for (const point of selection.points) {
        const x = point.x * TILE_SIZE, y = point.y * TILE_SIZE
        const blocked = bad.has(key(point.x, point.y))
        const color = blocked ? 0xf09b85 : mode.planning === 'road' && getTile(this.hooks.valley.world, point.x, point.y) === 'water' ? 0x56e6ff : mode.planning === 'till' || selection.valid || bad.size ? 0xc6e699 : 0xf4cc82
        this.cursor.fillStyle(color, .34).fillRect(x, y, TILE_SIZE, TILE_SIZE)
        this.cursor.lineStyle(1, color, .9).strokeRect(x, y, TILE_SIZE, TILE_SIZE)
        if (blocked) {
          this.cursor.lineBetween(x + 4, y + 4, x + 12, y + 12)
          this.cursor.lineBetween(x + 12, y + 4, x + 4, y + 12)
        }
      }
      return
    }
    this.drawnPlan = undefined
    this.cursor.clear()
    if (mode.suspended || (!mode.building && !mode.manage && mode.tool === 'hand')) return
    const point = this.lastPointer ?? this.hooks.valley.faceTile()
    const def = findBuilding(this.hooks.valley.state, mode.building)
    const { x, y } = point
    const { width: w, height: h } = def ? footprint(def, mode.orientation) : { width: 1, height: 1 }
    const check = def && this.hooks.valley.placement(def.id, x, y, false, mode.orientation, mode.commissioned)
    const valid = check?.ok ?? true
    const color = valid ? 0xece6ab : 0xdf9178
    this.cursor.fillStyle(color, .21).fillRect(x * 16, y * 16, w * 16, h * 16)
    this.cursor.lineStyle(1, color, .95).strokeRect(x * 16, y * 16, w * 16, h * 16)
    if (def) {
      const sprite = this.texture('ghost-' + def.id + '-' + mode.orientation, () => buildingSprite(def.art, w, h, 1, def.id, mode.orientation))
      this.ghost ??= this.add.image(0, 0, sprite).setOrigin(.5, .94).setDepth(11002)
      this.ghost.setTexture(sprite).setVisible(true).setPosition((x + w / 2) * 16, (y + h) * 16 - 1).setAlpha(.56)
    }
    if (check && !check.ok && this.lastPointer) {
      this.buildHint ??= this.add.text(0, 0, '', {
        fontFamily: '"Segoe UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif', fontSize: '13px', color: '#f7eddb',
        backgroundColor: '#49372e', padding: { x: 8, y: 5 }, wordWrap: { width: 235 },
      }).setOrigin(.5, 1).setDepth(11003)
      const cacheKey = this.hooks.language() + JSON.stringify(check.text)
      if (cacheKey !== this.buildHintKey) {
        this.buildHint.setText(this.hooks.translate(check.text))
        this.buildHintKey = cacheKey
      }
      const camera = this.cameras.main
      this.buildHint.setScale(1 / camera.zoom)
      const margin = (this.buildHint.displayWidth / 2) + 5
      const left = camera.worldView.left + margin, right = camera.worldView.right - margin
      const bottom = camera.worldView.top + this.buildHint.displayHeight + 5
      this.buildHint.setPosition(Phaser.Math.Clamp((x + w / 2) * 16, left, right), Math.max(y * 16 - 4, bottom)).setVisible(true)
    }
  }
}
