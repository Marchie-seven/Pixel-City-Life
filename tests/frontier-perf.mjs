import {chromium} from '@playwright/test'
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:1440,height:900}})
 p.on('pageerror',console.error)
 p.on('console',e=>{if(['error'].includes(e.type())) console.log(e.text().slice(0,300))})
 p.on('response',r=>{if(r.status()>=400)console.log(r.url(),r.status())})
 await p.goto(process.env.PCL_URL??'http://127.0.0.1:5173/')
 await p.waitForSelector('.world-canvas canvas',{timeout:12000}).catch(async e=>{console.log((await p.locator('body').innerText()).slice(0,400));throw e})
 if(process.env.PCL_PROFILE)await p.evaluate(()=>window.profile=true)
 console.log(await p.evaluate(async id=>{
 const g=(await import('/src/stores/session.ts')).useSession()
 const {scenario}=await import('/src/game/systems/scenarios.ts')
 const {encodeSave}=await import('/src/services/saves.ts')
 g.intro=false;await g.enterTest(true)
 const size=Number(id)
 if(size)id='combined'
 const s=['stress','economy100','economy500'].includes(id)?scenario(id):(await import('/src/game/systems/frontierLab.ts')).lab(id==='center'?'combined':id)
 if(size)(await import('/src/game/systems/population.ts')).removeResidents(s,s.population-size,true)
 if(!g.restoreTest(encodeSave(s,true)).ok)throw Error('restore')
 if(id==='center')Object.assign(g.state.player,{x:175.5,y:65.5})
 const slow=[]
 for(const [obj,methods] of [[g.valley,['tick','refresh','near']],[g.valley.residents,['walk','update']],[g.valley.navigation,['route','canReach']],[g.valley.transport,['connections','step']]]){
   if(!window.profile)break
   for(const name of methods){
     const original=obj[name]
     obj[name]=function(...args){
       const start=performance.now(),out=original.apply(this,args),ms=performance.now()-start
       if(ms>18)slow.push([name,g.state.minute,Math.round(ms)])
       return out
     }
   }
 }
 g.valley.setSpeed(1)
 await new Promise(r=>setTimeout(r,2500))
 slow.length=0
 const times={},calls={}
 for(const [obj,methods] of [[g.valley,['tick','refresh','near']],[g.valley.residents,['walk','update']],[g.valley.navigation,['route','canReach']],[g.valley.transport,['connections','step']]])for(const name of methods){
 const orig=obj[name];if(typeof orig!=='function')continue
 times[name]=calls[name]=0
 obj[name]=function(...args){const t=performance.now(),out=orig.apply(this,args);times[name]+=performance.now()-t;calls[name]++;return out}
 }
 const ticks=g.valley.timings.updates, start=performance.now(),frames=[]
 let prev=start
 while(prev-start<10000){await new Promise(requestAnimationFrame);const t=performance.now();frames.push(t-prev);prev=t}
 return {id,times,calls,slow:slow.slice(-15),longest:Math.max(...frames),tickFPS:(g.valley.timings.updates-ticks)*1000/(prev-start),locals:g.state.realm?.locals.length,pop:g.state.population,buildings:g.state.buildings.length,minute:g.state.minute,lines:g.state.rail?.lines.length,fps:frames.length*1000/(prev-start),p95:frames.sort((a,b)=>a-b)[Math.floor(.95*frames.length)]}
 },process.argv[2]||'stress'))
}finally{await b.close()}