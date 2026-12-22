import type {Settings} from '../types/game'
import {clamp, mix, pulse} from './script'

type Part='felt'|'bow'|'horn'|'bell'|'pluck'|'bass'
type Levels=Pick<Settings,'music'|'ambient'|'effects'>
const hz=(key:number)=>440*2**((key-69)/12)
type Note=[time:number,voice:Part,key:number,length:number,volume:number,pan:number]
const harmony={
  D:[38,54,57,62,64],A:[33,52,57,61,64],Bm:[35,54,59,62,66],G:[31,50,55,59,62],
  Em:[40,55,59,64,66],As:[33,52,57,62,64],F:[30,54,57,61,64],D9:[38,57,62,66,69]
}
// Original score "Post Road", D major. The opening piano figure returns in
// the brass at the river, then in celesta over the final hand-off. 6/8, 80 bpm.
function postRoad():Note[]{
  const result:Note[]=[]
  const chords:(keyof typeof harmony)[]=[
    'D','G','Bm','A','G','As', 'D','A','G','Bm','Em','A',
    'D','F','G','A','Bm','F','G','As','A','G','D','A',
    'D9','G','Bm','A','G','D','Em','As','A','F','G','A',
    'Bm','A','G','D','Em','G','As','A','D','G','Bm','F',
    'G','D','Em','A','G','As','D','A','Bm','G','D9'
  ]
  const theme=[
    [66,0,69,74,0,76],[79,0,0,78,76,74],[73,0,69,71,0,74],[76,0,0,0,0,0],
    [71,0,74,78,0,76],[74,0,69,73,0,0],[74,0,0,0,0,0],[0,0,0,0,0,0],
    [74,0,73,71,0,69],[71,0,0,74,0,66],[67,0,71,74,0,76],[73,0,0,0,0,0],
    [66,69,74,78,0,76],[73,0,69,66,0,0],[67,0,71,78,0,76],[76,0,0,73,0,0],
    [74,0,78,81,0,83],[85,0,0,81,0,76],[79,0,78,76,0,74],[76,0,0,0,0,0],
    [0,0,0,69,73,76],[83,0,81,79,0,78],[81,0,0,78,0,74],[76,0,0,0,0,0],
    [81,0,0,78,76,74],[79,0,0,83,0,0],[81,0,78,74,0,69],[76,0,0,0,0,0],
    [71,74,78,79,0,78],[76,0,74,69,0,66],[67,0,71,74,0,78],[76,0,0,74,0,0],
    [73,0,0,76,0,73],[69,0,0,73,76,78],[79,0,0,83,0,0],[81,0,0,76,0,0],
    [86,0,0,0,0,85],[81,0,0,76,0,73],[79,0,78,76,0,74],[78,0,0,81,0,0],
    [83,0,0,79,78,76],[78,0,74,71,0,69],[74,0,0,76,0,0],[73,0,0,0,0,0],
    [66,0,69,74,0,76],[79,0,0,78,76,74],[71,0,0,74,0,66],[69,0,0,0,0,0],
    [67,0,71,74,0,78],[76,0,74,69,0,0],[71,0,0,67,71,74],[73,0,0,0,0,0],
    [79,0,0,78,76,74],[76,0,0,0,0,0],[78,0,81,86,0,0],[85,0,0,81,0,0],
    [83,0,81,78,0,74],[79,0,0,76,0,0],[74,0,0,0,0,0]
  ]
  for(const [i,chord] of chords.entries()){
    const at=i*1.5+.2,n=harmony[chord],final=i===58
    const swell=pulse(i,10,47,10)+pulse(i,50,61,5)
    const len=final?1.66:1.56
    result.push([at,'bass',n[0]+(n[0]<32?12:0),len,.105+swell*.045,0])
    for(let k=1;k<4;k++)result.push([at+.017*k,'bow',n[k],len,.032+swell*.028,(k-2)*.62])
    for(let j=0;j<6;j++){
      const beat=at+j*.25
      if(!final&&(swell>.16||j%3===0))result.push([beat,'pluck',n[[1,2,3,2,4,3][j]],.45,j%3?.038:.06,j%2?.44:-.44])
      const key=theme[i][j]
      if(!key)continue
      const next=theme[i].findIndex((v,k)=>k>j&&v>0)
      const length=final?1.69:Math.min(1.5,((next===-1?6:next)-j)*.25)
      result.push([beat,'felt',key,length+.35,.125-.036*swell,-.15])
      if(swell>.26)result.push([beat,'horn',key-12,length+.12,.105*swell,.21])
      if(j===0&&(!swell||i%4===0||i>53))result.push([beat,'bell',key+12,final?1.69:1.3,.044,.32])
    }
  }
  return result.sort((a,b)=>a[0]-b[0])
}
const notes=postRoad()
const colors:Record<Part,number[]>={
  bow:[0,1,.23,.2,.1,.07,.05,.03,.02,.02], horn:[0,1,.49,.19,.105,.06,.035],
  felt:[0,1,.32,.082,.046,.012,.015],bell:[0,1,.48,0,.12,0,.04],
  bass:[0,1,.34,.14,.04],pluck:[0,1,.15,.24,.03,.04]
}
type Cue=[at:number,length:number,freq:number,end:number,volume:number,pan:number,noise?:number]
// Absolute cues prevent a seek, a pause or a window focus change from
// duplicating a door, a streetcar bell or a second layer of applause.
function sounds():Cue[]{
  const fx:Cue[]=[]
  for(const at of [1.35,2.1,5.75,6.12,9.8,14.62,25,26.32,29.8,34.2,68.2,69.6,70.1]){
    fx.push([at,.16,1840,2690,.025,Math.sin(at)*.75],[at+.175,.21,2390,1570,.032,Math.sin(at)*.75])
  }
  for(const at of [10,10.39,10.74,14.45,14.84,15.2,15.49,15.8,16.1,16.39,72.4,73.1,73.45,73.8,74.2,74.6,75.1,75.44,75.8,76.2,76.6,79,79.42,79.78]){
    fx.push([at,.13,196,85,.065,.15,1.3])
  }
  for(const at of [16.33,17.71,71.77,73.57]){
    fx.push([at,.15,185,58,.14,.3],[at,.097,1390,426,.1,.3,1.2])
  }
  for(const at of [11.66,12.67,81.26,82.16])fx.push([at,.31,4100,1250,.047,0,.9])
  for(const at of [37.12,40.4,44.72,48.5]){
    fx.push([at-.57,1.05,505,146,.16,-.76,1.35],[at-.46,.83,91,57,.047,-.73])
  }
  for(const at of [49.07,49.6,50.56])fx.push([at,1.1,983,979,.064,-.43],[at,.72,2180,2161,.024,-.43])
  fx.push([50.24,1.42,650,320,.15,.12,.85],[51.08,1,113,82,.078,.23])
  for(const at of [55,56,58.5,67.4])fx.push([at,2.18,493.8,493.3,.044,.53],[at,1.84,739.8,738,.024,.45])
  for(let i=0;i<155;i++){
    const k=Math.sin(i*91)
    fx.push([82.9+i*.032,.08,950+680*k,720,.09+.02*k,k*.72,1.2])
  }
  return fx.sort((a,b)=>a[0]-b[0])
}
const cues=sounds()
export class Soundtrack {
  private ctx:AudioContext
  private live=new Set<AudioScheduledSourceNode>()
  private waves={} as Record<Part,PeriodicWave>
  private texture:AudioBuffer
  private out:GainNode
  private score:GainNode
  private effects:GainNode
  private air:GainNode
  private motor:GainNode
  private engine:OscillatorNode
  private next=0
  private cue=0
  private previous=-1
  private levels:Levels
  constructor(levels:Levels={music:.54,effects:.53,ambient:.42}){
    this.levels=levels
    const c=this.ctx=new AudioContext()
    this.out=c.createGain()
    const limiter=c.createDynamicsCompressor()
    limiter.threshold.value=-10
    this.out.connect(limiter).connect(c.destination)
    const bus=(volume:number)=>{
      const channel=c.createGain()
      channel.gain.value=volume
      channel.connect(this.out)
      return channel
    }
    this.score=bus(levels.music)
    this.effects=bus(levels.effects)
    this.air=bus(0)
    this.motor=bus(0)
    for(const part of Object.keys(colors) as Part[]){
      const f=colors[part]
      this.waves[part]=c.createPeriodicWave(new Float32Array(f.length),Float32Array.from(f))
    }
    const impulse=c.createBuffer(2,Math.floor(c.sampleRate*1.23),c.sampleRate)
    let seed=870
    const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
    for(let i=0;i<2;i++){
      const buf=impulse.getChannelData(i)
      for(let k=0;k<buf.length;k++)buf[k]=noise()*(1-k/buf.length)**3
    }
    const hall=c.createConvolver()
    hall.buffer=impulse
    const echo=bus(.29)
    this.score.connect(hall).connect(echo)
    this.effects.connect(hall)
    this.texture=c.createBuffer(1,c.sampleRate*2,c.sampleRate)
    const random=this.texture.getChannelData(0)
    for(let k=0;k<random.length;k++)random[k]=noise()
    const wind=c.createBufferSource(),filter=c.createBiquadFilter()
    wind.buffer=this.texture;wind.loop=true
    filter.type='lowpass';filter.frequency.value=790
    wind.connect(filter).connect(this.air);wind.start()
    this.engine=c.createOscillator()
    this.engine.setPeriodicWave(c.createPeriodicWave(new Float32Array(8),new Float32Array([0,.3,.4,.16,.25,.03,.12,.08])))
    this.engine.connect(this.motor);this.engine.start()
    this.out.gain.value=0
  }
  get active(){return this.ctx.state==='running'}
  resume(){
    this.previous=-1
    void this.ctx.resume().catch(()=>{})
  }
  silence(){
    const c=this.ctx
    this.out.gain.cancelScheduledValues(c.currentTime)
    this.out.gain.setTargetAtTime(0,c.currentTime,.006)
    this.previous=-1
    for(const node of this.live)node.stop(c.currentTime+.025)
    this.live.clear()
  }
  close(){
    this.silence()
    void this.ctx.close().catch(()=>{})
  }
  private source(source:AudioScheduledSourceNode,at:number,pan:number,peak:number,length:number,attack:number,sustain:boolean,fx=false,filter?:AudioNode){
    const c=this.ctx,env=c.createGain(),balance=c.createStereoPanner()
    const stop=at+length
    balance.pan.value=pan
    if(filter)source.connect(filter).connect(env)
    else source.connect(env)
    env.connect(balance).connect(fx?this.effects:this.score)
    const gain=env.gain
    gain.setValueAtTime(.00001,at)
    gain.linearRampToValueAtTime(peak,at+Math.min(attack,length*.3))
    if(sustain)gain.linearRampToValueAtTime(.8*peak,at+length*.65)
    gain.exponentialRampToValueAtTime(.00001,stop)
    this.live.add(source)
    source.onended=()=>{source.disconnect();this.live.delete(source)}
    source.start(at);source.stop(stop+.01)
  }
  private music([time,voice,key,len,v,pan]:Note,t:number){
    const c=this.ctx,start=c.currentTime+Math.max(0,time-t)
    const sustained=['horn','bow','bass'].includes(voice),length=len+Math.min(time-t,0)
    if(length<.04)return
    for(const s of voice==='bow'?[-1,1]:[0]){
      const osc=c.createOscillator()
      osc.setPeriodicWave(this.waves[voice])
      osc.frequency.value=hz(key)
      osc.detune.value=s*5
      this.source(osc,start,pan+s*.3,v*(s?.63:1),length,voice==='bow'?.34:sustained?.086:.009,sustained)
    }
  }
  private effect([time,len,hz,to,v,pan,q]:Cue,t:number){
    const c=this.ctx,a=c.currentTime+Math.max(0,time-t)
    if(q){
      const src=c.createBufferSource(),filter=c.createBiquadFilter()
      src.buffer=this.texture
      filter.type='bandpass';filter.frequency.setValueAtTime(hz,a)
      filter.frequency.linearRampToValueAtTime(to,a+len);filter.Q.value=q
      this.source(src,a,pan,v,len,len>.6?.32:.007,false,true,filter)
    }else{
      const osc=c.createOscillator()
      osc.frequency.setValueAtTime(hz,a)
      osc.frequency.exponentialRampToValueAtTime(to,a+len)
      this.source(osc,a,pan,v,len,len>.5&&hz<120?.2:.012,false,true)
    }
  }
  tick(t:number,volume=1){
    if(!this.active)return
    const c=this.ctx
    if(this.previous<0||Math.abs(t-this.previous)>.55){
      this.silence()
      this.next=0
      while(this.next<notes.length&&notes[this.next][0]<t-1.5)this.next++
      this.cue=0
      while(this.cue<cues.length&&cues[this.cue][0]<t-.02)this.cue++
    }else if(t-this.previous<.04)return
    this.previous=t
    const motor=pulse(t,17,69,1.2)*(1-.72*pulse(t,52,67,5))
    this.out.gain.setTargetAtTime(1.25*clamp(volume)*pulse(t,-.1,89,.9),c.currentTime,.024)
    this.engine.frequency.setTargetAtTime(mix(37,74,pulse(t,17.6,68,4)) +Math.sin(t*1.67)*4,c.currentTime,.09)
    this.motor.gain.setTargetAtTime(motor*this.levels.effects*.105,c.currentTime,.05)
    this.air.gain.setTargetAtTime(this.levels.ambient*(.045+.094*motor+.07*pulse(t,36,47,3)+.17*pulse(t,82.7,88.4,1.4)),c.currentTime,.06)
    while(this.next<notes.length&&notes[this.next][0]<t+.42)this.music(notes[this.next++],t)
    while(this.cue<cues.length&&cues[this.cue][0]<t+.42)this.effect(cues[this.cue++],t)
  }
}
