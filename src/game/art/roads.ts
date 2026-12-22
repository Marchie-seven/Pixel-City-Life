import { canvas, rect } from './pixels'
import type { roadType } from '../world'

export function roadSprite(kind: NonNullable<ReturnType<typeof roadType>>, mask: number, corners: number) {
  const tile = canvas(16, 16)
  const g = tile.getContext('2d')!
  const palette = kind === 'brick' ? ['#824d3e','#c97955','#e7ac7d'] : kind === 'lit' ? ['#5b6564','#c7b598','#f7deb0'] : kind === 'paved' ? ['#6d695d', '#a49e8f', '#c5bbaa'] : kind === 'bridge' ? ['#6d5140', '#b4905f', '#d5b582'] : ['#ad9164', '#d3b681', '#e2c58f']
  const inRoad = (x: number, y: number) => (x >= 3 && x <= 12 && y >= 3 && y <= 12)
    || !!(mask & 1) && x >= 3 && x <= 12 && y < 3 || !!(mask & 2) && x > 12 && y >= 3 && y <= 12
    || !!(mask & 4) && x >= 3 && x <= 12 && y > 12 || !!(mask & 8) && x < 3 && y >= 3 && y <= 12
    || !!(corners & 1) && x < 3 && y < 3 || !!(corners & 2) && x > 12 && y < 3
    || !!(corners & 4) && x > 12 && y > 12 || !!(corners & 8) && x < 3 && y > 12
  const alongY = !!(mask & 5) && !(mask & 10)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!inRoad(x, y)) continue
    const shoulder = x > 0 && !inRoad(x - 1, y) || x < 15 && !inRoad(x + 1, y)
      || y > 0 && !inRoad(x, y - 1) || y < 15 && !inRoad(x, y + 1)
    const seam = kind==='brick' ? y%3===0 || (x+Math.floor(y/3)*3)%6===0
      : kind==='lit' ? (x+y)%6===0 || (x-y)%6===0 : kind === 'paved' ? (y % 4 === 0 || (x + (y >= 8 ? 2 : 0)) % 5 === 0)
      : kind === 'bridge' ? (alongY ? y : x) % 4 === 0 : (x * 11 + y * 7) % 23 === 0
    rect(g, palette[shoulder ? 0 : seam ? 2 : 1], x, y, 1, 1)
  }
  if(kind==='dirt'){
    // Broken wheel ruts stop at junctions and taper into the verge.
    for(let i=1;i<15;i++){
      if(i%7===2)continue
      for(const n of [5,10]){
        if((mask&10)===10&&!(mask&5))rect(g,i%3?'#cda977':'#dabd88',i,n,1,1)
        if((mask&5)===5&&!(mask&10))rect(g,i%3?'#cda977':'#dabd88',n,i,1,1)
      }
    }
    for(const [x,y] of [[4,8],[11,5],[8,12]])if(inRoad(x,y)){
      rect(g,'#b6996c',x,y,2,1);rect(g,'#ecd29e',x,y-1,1,1)
    }
  }
  if(kind==='bridge'&&(mask===5||mask===10)){
    for(const edge of [3,12]){
      const plank=(i:number,n:number,color:string)=>rect(g,color,alongY?edge:i,alongY?i:edge,alongY?1:n,alongY?n:1)
      plank(0,16,'#714731')
      for(const i of [1,9]){plank(i,3,'#d29752');plank(i,1,'#ffe0a0')}
    }
  }
  return tile
}
