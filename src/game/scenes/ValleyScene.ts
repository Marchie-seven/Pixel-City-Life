import Phaser from 'phaser'
import type { DisplayText } from '../../types/localization'
import type { Interaction, Point, Tool } from '../../types/game'
import type { Valley } from '../engine'
import { actorSprite, buildingSprite, cropSprite, propSprite } from '../art/sprites'
import { CHUNK, terrainChunk } from '../art/terrain'
import { findBuilding } from '../systems/economy'
import { getTile, key, MAP_SIZE, noise, propAt, TILE_SIZE, type Prop } from '../world'

export interface Mode { tool: Tool; building: string; manage: boolean; zoom: number; suspended: boolean }
export interface SceneHooks {
  valley: Valley
  mode: () => Mode
  input: () => Point
  use: (point: Point) => void
  zoom: (direction: number) => void
  view: (near: Interaction | undefined, frame: number) => void
  translate: (value: DisplayText) => string
  language: () => string
}

type Sprite = Phaser.GameObjects.Image
export class ValleyScene extends Phaser.Scene {
  private terrain = new Map<string, Sprite>()
  private landscape = new Map<string, Sprite>()
  private actors = new Map<string, Sprite>()
  private water: Point[] = []
  private climate!: Phaser.GameObjects.Graphics
  private cursor!: Phaser.GameObjects.Graphics
  private ghost?: Sprite
  private buildHint?: Phaser.GameObjects.Text
  private buildHintKey = ''
  private player!: Sprite
  private lastCell = ''
  private lastRevision = -1
  private lastOverlay = -1
  private lastView = 0
  private lastPointer?: Point
  private ready = false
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
    this.cursor = this.add.graphics().setDepth(11001)
    this.input.on('pointermove', this.movePointer, this)
    this.input.on('pointerdown', this.clickPointer, this)
    this.input.on('wheel', this.wheel, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointermove', this.movePointer, this)
      this.input.off('pointerdown', this.clickPointer, this)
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
    const input = mode.suspended || mode.building || mode.manage ? { x: 0, y: 0 } : this.hooks.input()
    valley.move(input.x, input.y, delta)
    if (!mode.suspended) valley.tick(delta)
    const player = valley.state.player
    this.player.setPosition(Math.round(player.x * TILE_SIZE), Math.round(player.y * TILE_SIZE))
      .setTexture(this.actorTexture(player.direction, valley.moving ? Math.floor(time / 113) % 4 : 0, '#748f91', true))
      .setDepth(this.player.y + .3)
    const zoom = this.scaledZoom()
    if (this.cameras.main.zoom !== zoom) {
      this.cameras.main.setZoom(zoom)
      this.lastCell = ''
    }
    this.syncWorld()
    this.drawActors(time)
    if (time - this.lastOverlay > 75) { this.drawClimate(time); this.lastOverlay = time }
    this.drawCursor(mode)
    if (time - this.lastView > 160) {
      this.hooks.view(valley.near(), this.game.loop.actualFps)
      this.lastView = time
    }
  }
  private scaledZoom() {
    return this.hooks.mode().zoom * Math.min(2.35, Math.max(1.25, this.scale.width / 430))
  }
  private texture(id: string, create: () => HTMLCanvasElement) {
    if (!this.textures.exists(id)) this.textures.addCanvas(id, create())
    return id
  }
  private actorTexture(direction: Parameters<typeof actorSprite>[0], step: number, shirt: string, player = false) {
    return this.texture('actor-' + direction + '-' + step + '-' + shirt + '-' + player, () => actorSprite(direction, step, shirt, player))
  }
  private movePointer(pointer: Phaser.Input.Pointer) {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
    this.lastPointer = { x: Math.floor(point.x / TILE_SIZE), y: Math.floor(point.y / TILE_SIZE) }
  }
  private clickPointer(pointer: Phaser.Input.Pointer) {
    if (pointer.button !== 0 || this.hooks.mode().suspended) return
    this.movePointer(pointer)
    if (this.lastPointer) this.hooks.use(this.lastPointer)
  }
  private wheel(_pointer: Phaser.Input.Pointer, _objects: Phaser.GameObjects.GameObject[], _dx: number, dy: number) {
    this.hooks.zoom(dy < 0 ? 1 : -1)
  }
  private syncWorld() {
    const { world, state, revision } = this.hooks.valley
    const camera = this.cameras.main
    const width = Math.ceil(this.scale.width / camera.zoom / 2 / TILE_SIZE) + 7
    const height = Math.ceil(this.scale.height / camera.zoom / 2 / TILE_SIZE) + 7
    const ox = Math.floor(state.player.x / 3) * 3, oy = Math.floor(state.player.y / 3) * 3
    const cell = key(ox, oy) + ':' + width + ':' + height
    if (revision === this.lastRevision && cell === this.lastCell) return
    this.lastCell = cell
    this.lastRevision = revision
    const fromX = Math.max(0, ox - width), fromY = Math.max(0, oy - height)
    const toX = Math.min(MAP_SIZE - 1, ox + width), toY = Math.min(MAP_SIZE - 1, oy + height)
    const ground = new Set<string>()
    for (let cy = Math.floor(fromY / CHUNK); cy <= Math.floor(toY / CHUNK); cy++)
      for (let cx = Math.floor(fromX / CHUNK); cx <= Math.floor(toX / CHUNK); cx++) {
        const id = 'ground-' + key(cx, cy)
        ground.add(id)
        if (!this.terrain.has(id)) {
          const texture = this.texture(id, () => terrainChunk(world, cx, cy))
          this.terrain.set(id, this.add.image(cx * CHUNK * TILE_SIZE, cy * CHUNK * TILE_SIZE, texture).setOrigin(0).setDepth(-100))
        }
      }
    for (const [id, image] of this.terrain) if (!ground.has(id)) { image.destroy(); this.terrain.delete(id) }
    const placed = new Set<string>()
    const place = (id: string, texture: string, x: number, y: number, depth: number, anchor = .9) => {
      placed.add(id)
      let image = this.landscape.get(id)
      if (!image) {
        image = this.add.image(x, y, texture).setOrigin(.5, anchor)
        this.landscape.set(id, image)
      }
      image.setTexture(texture).setPosition(x, y).setDepth(depth)
    }
    this.water = []
    const buildings = new Set<string>()
    for (const b of state.buildings) {
      const def = findBuilding(state, b.kind)
      if (!def || b.x + def.width < fromX || b.y + def.height < fromY || b.x > toX || b.y > toY) continue
      const texture = this.texture('building-' + def.art + '-' + def.width + '-' + def.height + '-' + b.level, () => buildingSprite(def.art, def.width, def.height, b.level))
      const y = (b.y + def.height) * TILE_SIZE
      const isPath = def.art === 'road'
      place('b-' + b.uid, texture, (b.x + def.width / 2) * TILE_SIZE, y - (isPath ? 0 : 1), def.walkable ? -20 : y, isPath ? .77 : .94)
      for (let py = b.y; py < b.y + def.height; py++) for (let px = b.x; px < b.x + def.width; px++) buildings.add(key(px, py))
    }
    for (let y = fromY; y <= toY; y++) for (let x = fromX; x <= toX; x++) {
      const coordinate = key(x, y)
      if (getTile(world, x, y) === 'water' && noise(x, y, world.seed) > .58) this.water.push({ x, y })
      if (buildings.has(coordinate)) continue
      const plot = state.plots[coordinate]
      if (plot) {
        const crop = state.content.crops.find(def => def.id === plot.crop)
        const stage = crop ? Math.min(4, Math.floor(plot.growth / crop.days * 4) + (plot.growth === 0 ? 1 : 0)) : 0
        const color = crop?.color ?? '#c7a174'
        const texture = this.texture('crop-' + color + '-' + stage + '-' + plot.watered, () => cropSprite(color, stage / 4, plot.watered))
        place('crop-' + coordinate, texture, (x + .5) * TILE_SIZE, (y + 1) * TILE_SIZE, -30, 1)
      }
      const source = world.props.get(coordinate)
      const current = source && propAt(world, state, x, y)
      const prop: Prop | undefined = current || (source && !current && ['pine', 'oak'].includes(source.kind) ? { ...source, kind: 'stump' } : undefined)
      if (!prop || plot) continue
      const texture = this.texture('prop-' + prop.kind + '-' + prop.variant, () => propSprite(prop.kind, prop.variant))
      const yPx = Math.round((y + .85) * TILE_SIZE)
      place('prop-' + coordinate, texture, (x + .5) * TILE_SIZE, yPx, ['flowers', 'grass', 'lilies'].includes(prop.kind) ? -5 : yPx)
    }
    for (const [id, image] of this.landscape) if (!placed.has(id)) { image.destroy(); this.landscape.delete(id) }
  }
  private drawActors(time: number) {
    const { state, actors } = this.hooks.valley
    const known = new Set<string>()
    for (const npc of state.content.npcs) {
      const actor = actors[npc.id]
      if (!actor || Math.abs(actor.x - state.player.x) > 30 || Math.abs(actor.y - state.player.y) > 25) continue
      known.add(npc.id)
      const texture = this.actorTexture(actor.direction, actor.walking ? Math.floor(time / 142) % 4 : 0, npc.color)
      let image = this.actors.get(npc.id)
      if (!image) { image = this.add.image(0, 0, texture).setOrigin(.5, .88); this.actors.set(npc.id, image) }
      image.setTexture(texture).setPosition(Math.round(actor.x * TILE_SIZE), Math.round(actor.y * TILE_SIZE)).setDepth(image.y)
    }
    for (const [id, image] of this.actors) if (!known.has(id)) { image.destroy(); this.actors.delete(id) }
  }
  private drawClimate(time: number) {
    const { state, world } = this.hooks.valley
    const g = this.climate
    const camera = this.cameras.main
    const { x, y, width, height } = camera.worldView
    g.clear()
    for (const point of this.water) {
      const phase = noise(point.x + 72, point.y, world.seed)
      const frame = (Math.floor(time / 210 + phase * 12) % 8)
      if (frame > 4) continue
      g.fillStyle(0xd8e6bc, .13 + (frame === 2 ? .21 : .04))
      g.fillRect(point.x * 16 + 2 + frame, point.y * 16 + 4 + Math.floor(phase * 8), 3 + frame, 1)
    }
    const minute = state.minute
    const night = minute < 390 ? .37 : minute > 1130 ? Math.min(.39, (minute - 1130) / 320) : Math.max(0, (510 - minute) / 500) * .28
    if (state.weather !== 'Clear' || night > .015) {
      g.fillStyle(state.weather === 'Snow' ? 0xe2e9d7 : night > .04 ? 0x333852 : 0x596f70, night + (state.weather === 'Clear' ? 0 : .12))
      g.fillRect(x - 10, y - 10, width + 20, height + 20)
    }
    if (state.weather === 'Rain' || state.weather === 'Snow') {
      const rain = state.weather === 'Rain'
      const speed = rain ? .18 : .025
      g.fillStyle(rain ? 0xcfe5dd : 0xffffed, rain ? .48 : .72)
      for (let i = 0; i < (rain ? 91 : 55); i++) {
        const wx = x + ((i * 73 + time * speed * (rain ? -.18 : .22) + width * 1000) % width)
        const wy = y + ((i * 89 + time * speed * (1 + (i % 5) * .1)) % height)
        g.fillRect(wx | 0, wy | 0, 1, rain ? 4 : 1 + i % 2)
      }
    }
  }
  private drawCursor(mode: Mode) {
    this.cursor.clear()
    this.ghost?.setVisible(false)
    this.buildHint?.setVisible(false)
    if (mode.suspended || (!mode.building && !mode.manage && mode.tool === 'hand')) return
    const point = this.lastPointer ?? this.hooks.valley.faceTile()
    const def = findBuilding(this.hooks.valley.state, mode.building)
    const { x, y } = point
    const w = def?.width ?? 1, h = def?.height ?? 1
    const placement = def && this.hooks.valley.placement(def.id, x, y)
    const valid = placement?.ok ?? true
    const color = valid ? 0xece6ab : 0xdf9178
    this.cursor.fillStyle(color, .21).fillRect(x * 16, y * 16, w * 16, h * 16)
    this.cursor.lineStyle(1, color, .95).strokeRect(x * 16, y * 16, w * 16, h * 16)
    if (def) {
      const sprite = this.texture('ghost-' + def.id, () => buildingSprite(def.art, def.width, def.height))
      this.ghost ??= this.add.image(0, 0, sprite).setOrigin(.5, .94).setDepth(11002)
      this.ghost.setTexture(sprite).setVisible(true).setPosition((x + w / 2) * 16, (y + h) * 16 - 1).setAlpha(.56)
    }
    if (placement && !placement.ok && this.lastPointer) {
      this.buildHint ??= this.add.text(0, 0, '', {
        fontFamily: '"Segoe UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif', fontSize: '13px', color: '#f7eddb',
        backgroundColor: '#49372e', padding: { x: 8, y: 5 }, wordWrap: { width: 235 },
      }).setOrigin(.5, 1).setDepth(11003)
      const cacheKey = this.hooks.language() + JSON.stringify(placement.text)
      if (cacheKey !== this.buildHintKey) {
        this.buildHint.setText(this.hooks.translate(placement.text))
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

