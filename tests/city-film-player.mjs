// Black-box player checks. Probe the final mix and the audio clock without
// intercepting WebGL draws, faking the transport or overriding autoplay policy.
import {chromium,expect} from '@playwright/test'
import assert from 'node:assert/strict'

const url=process.env.PCL_URL??'http://127.0.0.1:4179/'
const browser=await chromium.launch({
  channel:process.env.PCL_BROWSER??(process.platform==='win32'?'chrome':undefined),
  headless:true,args:['--no-proxy-server']
})
const p=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[]
p.on('pageerror',err=>errors.push(err.message))
p.on('console',event=>{if(event.type()==='error')errors.push(event.text())})
const pos=p.locator('input.film-position'),level=p.locator('input.film-volume')
const control=title=>p.locator('.film-control button[title="'+title+'"]')
const time=async()=>Number(await pos.inputValue())
const jump=async t=>pos.fill(String(t))
const rms=()=>p.evaluate(async()=>{
  const meter=window.meters.at(-1)
  const data=new Float32Array(1024)
  let sum=0
  for(let i=0;i<15;i++){
    await new Promise(resolve=>setTimeout(resolve,15))
    meter.getFloatTimeDomainData(data)
    for(const x of data)sum+=x*x
  }
  return Math.sqrt(sum/15/data.length)
})
const contexts=()=>p.evaluate(()=>window.meters.map(m=>m.context.state))
const draggable=async(fraction,playing)=>{
  const box=await pos.boundingBox()
  const x1=box.x+8,w=box.width-16,y=box.y+box.height*.5
  await p.mouse.move(x1+w*(await time())/89,y)
  await p.mouse.down()
  await p.mouse.move(x1+w*fraction,y,{steps:10})
  const at=await time()
  assert.ok(Math.abs(at-89*fraction)<1.2,'Expected '+fraction+' of 89s, got '+at)
  await p.waitForTimeout(130)
  assert.equal(await time(),at)
  await p.mouse.up()
  if(playing)await expect.poll(time).toBeGreaterThan(at)
  else {
    await p.waitForTimeout(110)
    assert.equal(await time(),at)
  }
}
try{
  await p.addInitScript(()=>{
    window.meters=[]
    window.cues=[]
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(...args){
      if(args[0] instanceof AudioDestinationNode){
        const analyser=this.context.createAnalyser()
        connect.call(this,analyser)
        window.meters.push(analyser)
      }
      return connect.apply(this,args)
    }
    // The first frequency ramp of each door, tram and civic clock tone is
    // scheduled in Web Audio time. Map it back onto the *displayed* playhead.
    const schedule=AudioParam.prototype.setValueAtTime
    AudioParam.prototype.setValueAtTime=function(v,at){
      if([185,983,493.8].includes(v)){
        const now=window.meters.at(-1).context.currentTime
        const t=Number(document.querySelector('.film-position').value)
        window.cues.push([v,Number((t+at-now).toFixed(3))])
      }
      return schedule.call(this,v,at)
    }
  })
  await p.goto(url+'city.html')
  await expect(p.locator('.film-start')).toBeEnabled({timeout:20000})
  const chapters=p.locator('.city-film nav button')
  await expect(chapters).toHaveCount(6)
  assert.deepEqual(await contexts(),[])
  await p.locator('.film-start').click()
  await expect.poll(time).toBeGreaterThan(.8)
  assert.ok(await rms()>.001)
  await p.keyboard.press('Space')
  const frozen=await time()
  await p.waitForTimeout(180)
  assert.ok(await rms()<.00001)
  assert.equal(await time(),frozen)
  await draggable(.36,false)
  await control('播放').click()
  await draggable(.63,true)
  await expect(p.locator('.landmark')).toHaveText('文明之塔')
  await control('全屏').click()
  await expect.poll(()=>p.evaluate(()=>!!document.fullscreenElement)).toBe(true)
  await expect(p.locator('.city-3d canvas')).toBeVisible()
  await control('全屏').click()
  await expect.poll(()=>p.evaluate(()=>!!document.fullscreenElement)).toBe(false)
  const starts=[0,9.5,22,37,64,78]
  for(let i=0;i<6;i++){
    await chapters.nth(i).click()
    await expect(chapters.nth(i)).toHaveAttribute('aria-current','true')
    await expect.poll(time).toBeGreaterThan(starts[i])
    assert.ok((await time())<starts[i]+1.2)
  }
  const sample=async v=>{
    await level.fill(String(v))
    await jump(40)
    await expect.poll(time).toBeGreaterThan(40.8)
    return rms()
  }
  const loud=await sample(100),quiet=await sample(25)
  assert.ok(quiet>loud*.09&&quiet<loud*.52,'Audio gain '+loud+' -> '+quiet)
  await control('静音').click()
  await p.waitForTimeout(180)
  assert.ok(await rms()<.00001)
  await control('开启声音').click()
  await expect(level).toHaveValue('25')
  await p.waitForTimeout(190)
  assert.ok(await rms()>.001)
  await p.evaluate(()=>window.cues.length=0)
  const moments=[[15.9,17.95],[48.63,50.82],[54.45,56.34],[71.28,73.84]]
  for(const [a,b] of moments){
    await jump(a)
    await expect.poll(time,{intervals:[100]}).toBeGreaterThan(b)
  }
  const cues=await p.evaluate(()=>window.cues)
  const expected=[[185,16.33],[185,17.71],[983,49.07],[983,49.6],[983,50.56],[493.8,55],[493.8,56],[185,71.77],[185,73.57]]
  console.log('RMS 100%, 25%',loud,quiet,'door/tram/clock cues',JSON.stringify(cues))
  assert.equal(cues.length,expected.length)
  for(let i=0;i<cues.length;i++){
    assert.equal(cues[i][0],expected[i][0])
    assert.ok(Math.abs(cues[i][1]-expected[i][1])<.09,JSON.stringify(cues[i]))
  }
  await control('从头播放').click()
  assert.ok(await time()<1)
  await p.locator('.film-skip').click()
  await expect(p.locator('.film-start')).toHaveText('重新播放')
  await expect(p.locator('.city-3d canvas')).toHaveCount(0)
  await expect.poll(contexts).toEqual(['closed'])
  await p.locator('.film-start').click()
  await expect.poll(time).toBeGreaterThan(.15)
  assert.ok(await time()<1.5)
  await expect(p.locator('.city-3d canvas')).toHaveCount(1)
  await expect.poll(contexts).toEqual(['closed','running'])
  await p.keyboard.press('Escape')
  await expect.poll(contexts).toEqual(['closed','closed'])
  assert.deepEqual(errors,[])
  console.log('OK: transport, paused and live pointer seeks, six chapters, fullscreen, audio synchronization, gain, mute, restart, skip, replay and teardown')
}finally{await browser.close()}
