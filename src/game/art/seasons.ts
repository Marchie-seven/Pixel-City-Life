import { COLOR_STEPS } from '../systems/calendar'

// Preserve the original luminance steps, outlines and shadows of each sprite.
function palette(index: number, light: number, canopy: boolean) {
  switch(index) {
    case 0: return [light*.99-13, light+7, light*.57]
    case 1: return [light*.62-5, light*.86, light*.52]
    case 2: return [light*1.27, light*(canopy ? .82 : .94)-8, light*.45-11]
    default: return canopy && light<133
      ? [light*.52, light*.74, light*.79]
      : [light*.88+60, light*.75+94, light*.54+139]
  }
}

type Cache = { phase: number; source: Uint8ClampedArray; frame: ImageData }
const originals = new WeakMap<HTMLCanvasElement, Cache>()

// One immutable source and one working buffer per texture, regardless of year count.
export function recolor(canvas: HTMLCanvasElement, phase: number, canopy: boolean) {
  let cache = originals.get(canvas)
  if(cache?.phase === phase) return false
  const context = canvas.getContext('2d')!
  if(!cache) {
    const frame = context.getImageData(0,0,canvas.width,canvas.height)
    cache = {phase:-1, source:frame.data.slice(), frame}
    originals.set(canvas,cache)
  }
  const {source, frame} = cache
  const current = Math.floor(phase/COLOR_STEPS), mix = phase%COLOR_STEPS/COLOR_STEPS
  const colors: number[][] = []
  for(let i=0;i<source.length;i+=4) {
    const r=source[i], g=source[i+1], b=source[i+2]
    if(source[i+3]<190 || g<r+5 || g<b+12 || b>r+15) continue
    if(!colors[g]) {
      const a=palette(current,g,canopy), z=palette((current+1)%4,g,canopy)
      colors[g]=a.map((v,j)=>v+(z[j]-v)*mix)
    }
    const rgb=colors[g]
    frame.data[i]=rgb[0]
    frame.data[i+1]=rgb[1]
    frame.data[i+2]=rgb[2]
  }
  context.putImageData(frame,0,0)
  cache.phase=phase
  return true
}
