import type { GameState, Point } from '../types/game'
import { footprint } from './footprint'
import { bridgeSize, constructionObstacle, inBounds, isBlocked, WORLD_SIZE as MAP_SIZE, roadType, type World } from './world'

const neighbors = [[0, -1], [-1, 0], [1, 0], [0, 1]]
const center = (index: number): Point => ({ x: index % MAP_SIZE + .5, y: Math.floor(index / MAP_SIZE) + .5 })
type Node = { cell: number; cost: number; estimate: number }

class Frontier {
  private nodes: Node[] = []
  push(node: Node) {
    const nodes = this.nodes
    let index = nodes.length
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (nodes[parent].estimate <= node.estimate) break
      nodes[index] = nodes[parent]
      index = parent
    }
    nodes[index] = node
  }
  pop() {
    const nodes = this.nodes, first = nodes[0], last = nodes.pop()
    if (!last || nodes.length === 0) return first
    let index = 0
    while (index * 2 + 1 < nodes.length) {
      let child = index * 2 + 1
      if (child + 1 < nodes.length && nodes[child + 1].estimate < nodes[child].estimate) child++
      if (last.estimate <= nodes[child].estimate) break
      nodes[index] = nodes[child]
      index = child
    }
    nodes[index] = last
    return first
  }
}

export class Navigation {
  private cache = new Map<string, Point[]>()
  private traversal = new Uint8Array(MAP_SIZE ** 2)
  private wide?:Set<number>
  private costs = new Float32Array(MAP_SIZE ** 2)
  private parents = new Int32Array(MAP_SIZE ** 2)
  private visited = new Uint32Array(MAP_SIZE ** 2)
  private search = 0
  private components = new Int32Array(MAP_SIZE ** 2)
  private componentCount = 0
  private indexed = false
  constructor(private world: World, private state: GameState) {}
  roadVersion = 0
  topology = 0
  get searches() { return this.search }
  cachedRoute(start: Point, end: Point, approach: number) {
    return this.cache.get([Math.floor(start.y) * MAP_SIZE + Math.floor(start.x), Math.floor(end.y) * MAP_SIZE + Math.floor(end.x), approach].join('/'))
  }
  invalidate() {
    this.topology++
    this.cache.clear()
    this.wide=undefined
    this.traversal.fill(0)
    this.indexed = false
    if (this.componentCount) this.components.fill(0)
    this.componentCount = 0
  }
  canReach(start: Point, end: Point, approach = 0) {
    const sx = Math.floor(start.x), sy = Math.floor(start.y)
    const ex = Math.floor(end.x), ey = Math.floor(end.y)
    if (!inBounds(sx, sy) || !inBounds(ex, ey)) return false
    const source = this.component(sx, sy)
    if (!source) return false
    const target = ey * MAP_SIZE + ex
    if (!isBlocked(this.world, this.state, ex, ey)) return this.components[target] === source
    for (let y = ey - approach; y <= ey + approach; y++) for (let x = ex - approach; x <= ex + approach; x++) {
      if (inBounds(x, y) && Math.abs(ex - x) + Math.abs(ey - y) <= approach && this.components[y * MAP_SIZE + x] === source) return true
    }
    return false
  }
  // Rasterise the expanded world once per topology revision. Only actual
  // obstructions and built cells need the full collision and road rules.
  private indexTerrain() {
    const {world, state, traversal} = this
    if (this.indexed || world.size !== MAP_SIZE) return
    for(let i=0;i<world.tiles.length;i++){
      const tile=world.tiles[i]
      traversal[i]=tile==='water'?3:tile==='road'||tile==='bridge'?1:2
    }
    for(const p of world.props.values()){
      if(constructionObstacle(p.kind)&&isBlocked(world,state,p.x,p.y))traversal[p.y*MAP_SIZE+p.x]=3
    }
    const defs=new Map(state.content.buildings.map(d=>[d.id,d]))
    for(const group of [state.realm?.lots??[],state.buildings])for(const b of group){
      const def=defs.get(b.kind)
      if(!def)continue
      const {width,height}=b.bridge?bridgeSize(b.bridge):footprint(def,b.orientation)
      const cost=b.bridge?roadType(world,state,b.x,b.y)?1:3:!def.walkable?3:roadType(world,state,b.x,b.y)?1:2
      for(let y=b.y;y<b.y+height;y++)traversal.fill(cost,y*MAP_SIZE+b.x,y*MAP_SIZE+b.x+width)
    }
    this.indexed=true
  }
  private component(x: number, y: number) {
    const first = y * MAP_SIZE + x
    if (this.components[first]) return this.components[first]
    if (isBlocked(this.world, this.state, x, y)) return 0
    this.indexTerrain()
    const component = ++this.componentCount
    if(this.indexed){
      // Connectivity and A* run synchronously. Reuse the A* scratch array.
      const queue=this.parents, labels=this.components, costs=this.traversal
      let last=0
      const visit=(n:number)=>{
        if(!labels[n] && costs[n]!==3){labels[n]=component;queue[last++]=n}
      }
      visit(first)
      for(let i=0;i<last;i++){
        const n=queue[i],col=n%MAP_SIZE
        if(col)visit(n-1)
        if(col+1<MAP_SIZE)visit(n+1)
        if(n>=MAP_SIZE)visit(n-MAP_SIZE)
        if(n+MAP_SIZE<labels.length)visit(n+MAP_SIZE)
      }
      return component
    }
    const frontier = [first]
    this.components[first] = component
    for (const cell of frontier) {
      const cx = cell % MAP_SIZE, cy = Math.floor(cell / MAP_SIZE)
      for (const [dx, dy] of neighbors) {
        const nx = cx + dx, ny = cy + dy, next = ny * MAP_SIZE + nx
        if (!inBounds(nx, ny) || this.components[next] || isBlocked(this.world, this.state, nx, ny)) continue
        this.components[next] = component
        frontier.push(next)
      }
    }
    return component
  }
  private travel(x: number, y: number) {
    if (!inBounds(x, y)) return 3
    if (this.state.population < 50) return isBlocked(this.world, this.state, x, y) ? 3 : roadType(this.world, this.state, x, y) ? 1 : 2
    const cell = y * MAP_SIZE + x
    return this.traversal[cell] ||= isBlocked(this.world, this.state, x, y) ? 3 : roadType(this.world, this.state, x, y) ? 1 : 2
  }
  route(start: Point, end: Point, approach = 0): Point[] {
    const sx = Math.floor(start.x), sy = Math.floor(start.y), ex = Math.floor(end.x), ey = Math.floor(end.y)
    if (!inBounds(sx, sy) || !inBounds(ex, ey)) return []
    const source = sy * MAP_SIZE + sx, target = ey * MAP_SIZE + ex
    const id = [source, target, approach].join('/')
    const cached = this.cache.get(id)
    if (cached !== undefined) return cached
    const { costs, parents, visited, world, state } = this
    // Mark the commissioned side only. At a junction a lane preference is
    // always cheaper to ignore than a long detour or a crossing through grass.
    this.wide??=new Set(state.buildings.filter(b=>b.widened&&!b.construction&&b.condition>0).map(b=>b.y*MAP_SIZE+b.x))
    const run = ++this.search
    const frontier = new Frontier()
    const distance = (x: number, y: number) => Math.abs(x - ex) + Math.abs(y - ey)
    const blockedTarget = isBlocked(world, state, ex, ey)
    const radius = blockedTarget ? approach : 0
    if (blockedTarget && !radius) return []
    frontier.push({ cell: source, cost: 0, estimate: Math.max(0, distance(sx, sy) - radius) })
    visited[source] = run
    costs[source] = 0
    parents[source] = -1
    const path: Point[] = []
    for (let node = frontier.pop(); node; node = frontier.pop()) {
      const { cell, cost } = node
      if (cost !== costs[cell]) continue
      const x = cell % MAP_SIZE, y = Math.floor(cell / MAP_SIZE)
      if (distance(x, y) <= radius) {
        for (let at = cell; at >= 0; at = parents[at]) path.push(center(at))
        path.reverse()
        break
      }
      for (const [dx, dy] of neighbors) {
        const nx = x + dx, ny = y + dy
        const travel = this.travel(nx, ny)
        if (travel === 3) continue
        const next = ny * MAP_SIZE + nx
        let score = cost + travel
        if(travel===1&&this.wide.size){
          const rx=nx-dy,ry=ny+dx,right=ry*MAP_SIZE+rx
          if((this.wide.has(next)||this.wide.has(right))&&inBounds(rx,ry)&&this.travel(rx,ry)===1)
            score+=.5
        }
        if (visited[next] === run && costs[next] <= score) continue
        visited[next] = run
        costs[next] = score
        parents[next] = cell
        frontier.push({ cell: next, cost: score, estimate: score + Math.max(0, distance(nx, ny) - radius) })
      }
    }
    if (this.cache.size >= (this.state.population >= 50 ? 2600 : 120)) this.cache.delete(this.cache.keys().next().value!)
    this.cache.set(id, path)
    return path
  }
}

