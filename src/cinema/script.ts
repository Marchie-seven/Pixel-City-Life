// Seconds measured on a single transport, shared by shots, sound and captions.
export const duration = 89
export const chapters = [
  [0, '回望小镇', 'Hometown'], [9.5, '启程', 'Departure'],
  [22, '突破维度', 'A new dimension'], [37, '城市全貌', 'The city'],
  [64, '回归平面', 'Home in pixels'], [78, '正式任命', 'Appointment'],
] as const
export const clamp = (x:number, min=0, max=1) => Math.min(max, Math.max(min, x))
export const mix = (a:number,b:number,k:number) => a+(b-a)*k
export function ease(t:number,a:number,b:number) {
  const f=clamp((t-a)/(b-a))
  return f*f*(3-2*f)
}
export const pulse=(t:number,a:number,b:number,r=.45)=>ease(t,a,a+r)*(1-ease(t,b-r,b))
export const chapterAt=(time:number)=>chapters.reduce<number>((n,[start],i)=>time>=start?i:n,0)
export function clock(t:number){
  return [Math.floor(t/60), Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
}
export function dialogue(t:number,town:string,english:boolean) {
  const lines:[number,number,string,string][]=[
    [3.6,9.2, '离开前，我想再看一眼'+town+'。', 'One more look at '+town+' before I go.'],
    [10.4,14.8,'镇长，市政厅来函。请您今天赴市里出席任命仪式。', 'A letter from City Hall. They’re expecting you at the ceremony today.'],
    [15.1,19.3,'替我照看好这里。等稻子熟了，我会回来的。','Look after the town for me. I’ll be back for the harvest.'],
    [23.3,27.2,'那条从镇口出发的路，今天要走到尽头了。', 'Today I’ll follow the road out of town all the way to the end.'],
    [40.6,44.5,'过了这座桥，就是市区了。', 'Past this bridge, we’ll be downtown.'],
    [73,77.6,'原来，城里也有这么熟悉的脚步声。','Even here, the footsteps sound familiar.'],
    [78.6,82.8,'经议会审议，现正式向您颁发市长任命书。','By a vote of the council, I present your commission as mayor.'],
    [83.1,86.6,'我会记住，每一条街上都住着怎样的人。', 'I’ll remember the people behind every door.'],
  ]
  const line=lines.find(([a,b])=>a<=t&&t<b)
  return line?{text:line[english?3:2],opacity:pulse(t,line[0],line[1],.24)}:undefined
}
// Distance runs along -Z. Reserve a full half-car plus curb clearance.
export const square={ edge:-368, fountainX:16, fountainZ:-374.35, radius:3.95 }
export const stop={ x:3.45, distance:-square.edge-2.95 }
export const arrival=68
export function roadDistance(t:number){
  const braking=2*(arrival-20-stop.distance/8)
  return t<arrival-braking ? (t-20)*8 : stop.distance-4*Math.max(0,arrival-t)**2/braking
}
export const W=768, H=372
