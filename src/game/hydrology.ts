import { getTile, key, MAP_SIZE as N, noise, riverX, type World } from './world'
import type { Point } from '../types/game'

export type Surface = 'sea' | 'river' | 'lake' | 'coast' | 'plain'
export function surfaceAt(world: World, x: number, y: number) {
  return world.surfaces?.[y*(world.size??N)+x] ?? getTile(world,x,y)
}

// Only new maps. Keep movement, road masks and construction on the original tile grid.
export function shapeWaters(world: World, center: Point, classic: boolean, lakes: number, size: number, width: number) {
  const { seed, tiles, props } = world
  const surfaces: Surface[] = []
  world.surfaces = surfaces
  const south = classic || center.y <= 64
  const east = center.x <= 64
  const phase = noise(23,17,seed)*6
  const coast = Array.from({length:N}, (_,x) => Math.round(14 + 4*Math.sin(x*.075+phase) + 2*Math.sin(x*.19+phase)))
  // A sheltered, flat stretch of shore away from the river mouth.
  const bay = east ? 32 : 96
  for(let x=bay-8;x<=bay+8;x++) coast[x] = Math.round(coast[x]+(coast[bay]-coast[x])*Math.min(1,(9-Math.abs(x-bay))/4))
  const basins = Array.from({length:lakes}, (_,i) => ({
    x: i ? 10+108*noise(i,73,seed) : bay,
    y: i ? 10+108*noise(i,79,seed) : south ? 87 : 40,
    rx: Math.max(6,size*(.6+noise(i,5,seed)*.55)),
    ry: Math.max(5,size*(.5+noise(i,8,seed)*.5))
  }))
  for(let y=0;y<N;y++) {
    const axis = classic ? riverX(y,seed) : (east ? 98 : 26) + Math.sin(y*.086+phase)*7 + Math.cos(y*.17+phase)*2
    const radius = classic ? Math.min(4.5, Math.max(0, Math.abs(y-62)-13)*.25) : 3+width*.44+Math.sin(y*.12)*.7
    for(let x=0;x<N;x++){
      const i=y*N+x, tile=tiles[i], dx=x-center.x, dy=y-center.y
      const shore=(south ? N-1-y : y)-coast[x]
      const channel=Math.abs(x-axis)-radius
      const reserve = (dx/24)**2+(dy/21)**2
      let surface: Surface | undefined
      if(shore<0) surface='sea'
      else if(channel<0 || classic && (tile==='water'||tile==='bridge') && Math.abs(x-axis)<5) surface='river'
      else if(classic && (tile==='water'||tile==='bridge')) surface='lake'
      else if(shore<2) surface='coast'
      else if(!classic && reserve>1) {
        const roughness=.1*Math.sin(.37*x+phase)*Math.cos(.32*y)
        if(basins.some(b=>((x-b.x)/b.rx)**2+((y-b.y)/b.ry)**2+roughness<1)) surface='lake'
      }
      if (Math.abs(dx+(classic ? 9 : 0))<=7 && dy>=10 && dy<=19) surface='plain'
      if(!surface) continue
      surfaces[i]=surface
      if(tile==='road'||tile==='bridge') {
        if(surface==='river'||surface==='lake') tiles[i]='bridge'
        continue
      }
      tiles[i]=surface==='plain' ? 'grass' : surface==='coast' ? 'sand' : 'water'
      if(tile!=='water' || surface==='sea') props.delete(key(x,y))
    }
  }
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){
    const i=y*N+x
    if(tiles[i]!=='forest' && tiles[i]!=='grass' || surfaces[i]) continue
    if([x>0?i-1:i,x<N-1?i+1:i,i-N,i+N].some(j=>tiles[j]==='water')){
      tiles[i]='sand'
      props.delete(key(x,y))
    }
  }
  return south
}
