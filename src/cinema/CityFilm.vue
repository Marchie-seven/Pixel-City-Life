<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { Pause, Play, RotateCcw, Maximize, Minimize, SkipForward, Volume2, VolumeX, X } from 'lucide-vue-next'
import type { Valley } from '../game/engine'
import { H,W,chapterAt,chapters,clamp,clock,dialogue,duration,pulse } from './script'
import { Scenes } from './scenes'
import { CityWorld } from './world'
import { Soundtrack } from './score'
import type { Settings } from '../types/game'

const props=defineProps<{valley:Valley, mode:'standalone'|'story'|'preview',english?:boolean,sample?:boolean,settings?:Settings}>()
const emit=defineEmits<{done:[]}>()
const choose=(zh:string,en:string)=>props.english?en:zh
const ui=ref<HTMLElement>(),stage=ref<HTMLDivElement>(),sprites=ref<HTMLCanvasElement>()
const audible=ref(true),level=ref(100)
const started=ref(false),running=ref(false),ready=ref(false),failed=ref(false),full=ref(false),time=ref(0)
const browse=props.mode!=='story',solo=props.mode==='standalone'
const chapter=computed(()=>chapterAt(time.value))
const subtitle=computed(()=>dialogue(time.value,props.valley.state.name,!!props.english))
const title=computed(()=>choose('从小镇迈向城市','From Town to City'))
const end=computed(()=>time.value>=duration)
let world:CityWorld|undefined,scenes:Scenes|undefined,g:CanvasRenderingContext2D
let handle=0,base=0,closed=false
let music:Soundtrack|undefined
let resizeObserver:ResizeObserver|undefined
function startAudio(){
  if(!audible.value||typeof AudioContext==='undefined')return
  try{
    music??=new Soundtrack(props.settings)
    music.resume()
  }catch{audible.value=false}
}
function sound(){
  audible.value=!audible.value
  if(audible.value&&running.value)startAudio()
  else music?.silence()
}
function volume(event:Event){
  const next=(event.target as HTMLInputElement).valueAsNumber
  if(next>0)level.value=next
  if((next>0)!==audible.value)sound()
}

function release(){
  cancelAnimationFrame(handle)
  running.value=false
  music?.close()
  music=undefined
  resizeObserver?.disconnect()
  world?.dispose()
  stage.value?.replaceChildren()
  world=undefined
  scenes=undefined
}
function finish(){
  if(closed)return
  time.value=duration
  release()
  if(!solo){closed=true;emit('done')}
}
function init(){
  if(world)return true
  try{
    g=sprites.value!.getContext('2d')!
    scenes=new Scenes(props.valley)
    const canvas=document.createElement('canvas')
    stage.value!.replaceChildren(canvas)
    world=new CityWorld(canvas,props.settings?.quality==='lite')
    resizeObserver=new ResizeObserver(()=>{
      if(world?.resize()&&!running.value)render(time.value)
    })
    resizeObserver.observe(stage.value!)
    scenes.prepare(g)
    world.draw(32)
    return true
  }catch(err){fault(err);return false}
}
function fault(err:unknown){
  console.error('[City film]',err)
  release()
  failed.value=true
}
function render(t:number){
  if(!world||!scenes)return
  stage.value!.style.visibility=t>=20&&t<78?'visible':'hidden'
  scenes.draw(g,t,world)
}
function advance(){
  if(!running.value||closed)return
  const t=(performance.now()-base)/1000
  if(t>=duration){finish();return}
  try{
    render(t)
    if(audible.value&&music){
      if(music.active)music.tick(t,level.value/100)
      else if(t-timeAtStart>1)audible.value=false
    }
    time.value=Math.floor(t*30)/30
    handle=requestAnimationFrame(advance)
  }catch(err){fault(err)}
}
let timeAtStart=0
function play(){
  if(closed||running.value||!ready.value)return
  if(end.value)time.value=0
  if(!init())return
  started.value=true
  running.value=true
  timeAtStart=time.value
  startAudio()
  base=performance.now()-time.value*1000
  advance()
}
function pause(){
  music?.silence()
  running.value=false
  cancelAnimationFrame(handle)
}
function toggle(){
  if(running.value)pause()
  else play()
}
function seek(t:number,autoplay=false){
  if(closed||!browse||!ready.value)return
  const resume=running.value||autoplay
  pause()
  if(t>=duration){finish();return}
  if(!init())return
  started.value=true
  time.value=clamp(t,0,duration)
  render(time.value)
  if(resume)play()
}
let resumeSeek=false
function beginSeek(e:PointerEvent){
  if(e.button!==0)return
  resumeSeek=running.value
  if(resumeSeek)pause()
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function endSeek(){
  if(resumeSeek&&!end.value&&!document.hidden)play()
  resumeSeek=false
}
function key(e:KeyboardEvent){
  if(e.ctrlKey||e.altKey||e.metaKey)return
  if(e.code==='Space'||e.code==='Escape'){
    e.preventDefault()
    e.stopImmediatePropagation()
    if(e.repeat)return
    if(e.code==='Escape')finish()
    else toggle()
  }
}
function visibility(){if(document.hidden)pause()}
function fullscreen(){full.value=!!document.fullscreenElement}
async function expand(){
  if(document.fullscreenElement)await document.exitFullscreen()
  else await ui.value?.requestFullscreen()
}
onMounted(()=>{
  ui.value?.focus({preventScroll:true})
  fullscreen()
  window.addEventListener('keydown',key,true)
  document.addEventListener('visibilitychange',visibility)
  document.addEventListener('fullscreenchange',fullscreen)
  handle=requestAnimationFrame(()=>{
    if(closed||!init())return
    render(1.45)
    ready.value=true
    if(!solo)play()
  })
})
onBeforeUnmount(()=>{
  closed=true
  release()
  window.removeEventListener('keydown',key,true)
  document.removeEventListener('visibilitychange',visibility)
  document.removeEventListener('fullscreenchange',fullscreen)
})
</script>

<template>
  <section ref="ui" tabindex="-1" class="city-film" :class="{story:!browse}" :lang="english?'en-US':'zh-CN'" role="dialog" aria-modal="true" :aria-label="title">
    <div class="film-rail">
      <header v-if="browse">
        <strong>PIXEL CITY LIFE</strong>
        <span>{{ title }}</span>
        <small>{{ sample ? choose('示例小镇','Sample town') : valley.state.name }}</small>
        <button v-if="!solo" :title="choose('关闭预览','Close preview')" @click="finish"><X/></button>
      </header>
      <div class="gate" @click="toggle">
        <div ref="stage" class="city-3d"></div>
        <canvas ref="sprites" class="city-2d" :width="W" :height="H"></canvas>
        <div class="film-tone"></div>
        <div v-if="!failed&&started&&time<3.8" class="cinema-title" :style="{opacity:pulse(time,.45,3.75,.72)}">
          <span>PIXEL CITY LIFE</span><h1>{{ title }}</h1>
        </div>
        <div v-if="started&&time>55.35&&time<60.5" class="landmark" :style="{opacity:pulse(time,55.35,60.5,.75)}">
          {{ choose('文明之塔','Tower of Civilization') }}
        </div>
        <div v-if="started&&!end&&subtitle" class="film-caption" :class="{arrival:chapter===4}" :style="{opacity:subtitle.opacity}"><span>{{ subtitle.text }}</span></div>
        <div class="film-card" v-if="failed||!started||end">
          <span>{{ failed?choose('无法启动 WebGL 2，请开启硬件加速','WebGL 2 unavailable. Enable hardware acceleration.'):end?choose('放映结束','End of preview'):'PIXEL CITY LIFE' }}</span>
          <h1>{{ title }}</h1>
          <button v-if="!failed" class="film-start" :disabled="!ready" @click.stop="play"><component :is="end?RotateCcw:Play"/>{{ !ready?choose('准备中','Preparing'):end?choose('重新播放','Replay'):choose('播放影片','Play film') }}</button>
          <button v-else-if="!solo" @click.stop="finish">{{ choose('返回','Return') }}</button>
        </div>
        <button v-else-if="!running" class="film-center" @click.stop="play" :title="choose('继续','Continue')"><Play/></button>
      </div>
      <div class="film-control">
        <button @click="toggle" :title="running?choose('暂停','Pause'):choose('播放','Play')" :disabled="failed||!ready"><component :is="running?Pause:Play"/></button>
        <button v-if="browse" @click="seek(0,true)" :title="choose('从头播放','Restart')" :disabled="failed||!ready"><RotateCcw/></button>
        <time>{{ clock(time) }}</time>
        <input v-if="browse" class="film-position" @pointerdown="beginSeek" @lostpointercapture="endSeek" :aria-label="choose('进度','Position')" type="range" min="0" :max="duration" step=".01" :value="time" :disabled="failed||!ready" @input="seek(Number(($event.target as HTMLInputElement).value))"/>
        <progress v-else :value="time" :max="duration"></progress>
        <time>{{ clock(duration) }}</time>
        <button :title="audible?choose('静音','Mute'):choose('开启声音','Enable sound')" :aria-pressed="audible" @click="sound"><component :is="audible?Volume2:VolumeX"/></button>
        <input class="film-volume" type="range" min="0" max="100" :value="audible?level:0" :title="(audible?level:0)+'%'" :aria-label="choose('影片音量','Film volume')" @input="volume"/>
        <button v-if="browse" @click="expand" :title="choose('全屏','Fullscreen')"><component :is="full?Minimize:Maximize"/></button>
        <button class="film-skip" @click="finish" :disabled="end&&solo">{{ choose('跳过','Skip') }}<SkipForward/></button>
      </div>
      <nav v-if="browse">
        <button v-for="([at,zh,en],i) in chapters" :key="at" :disabled="failed||!ready" :aria-current="chapter===i" @click="seek(at,true)">
          <b>0{{i+1}}</b>{{ english?en:zh }}
        </button>
      </nav>
    </div>
  </section>
</template>

<style scoped>
.city-film{position:fixed;inset:0;z-index:20000;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 30%,#233d40 0%,#0a171f 78%);color:#f4e9cf;overflow:hidden;isolation:isolate;outline:none;font:500 clamp(12px,1.04vw,16px)/1.45 system-ui,"Microsoft YaHei",sans-serif;--accent:#e6b96e;--quiet:#96b2ac}
.city-film *{box-sizing:border-box}
.city-film button{border:0;border-radius:3px;color:inherit;display:inline-flex;align-items:center;justify-content:center;gap:.5em;font:inherit;padding:.54em .65em;background:transparent;cursor:pointer;box-shadow:none;min-width:0;min-height:0;text-shadow:none}
.city-film button:disabled{cursor:default;opacity:.5}
.city-film button:hover:enabled,.city-film button:focus-visible{background:#2b4950;color:white;outline:1px solid #86a39a}
.city-film svg{height:1.28em;width:1.28em;flex:none;stroke-width:2}
.film-rail{width:min(96vw,calc((100dvh - 12.7em)*2.06452),1920px)}
header,.film-control,nav{display:flex;align-items:center;gap:.6em}
header{height:3.5em;gap:1.25em}
header strong,.film-card span,.cinema-title>span{font:700 .86em/1.3 ui-monospace,monospace;color:var(--accent);letter-spacing:.18em}
header span{border-left:1px solid #86958965;padding-left:1.25em;font-weight:600}
header small{margin-left:auto;color:#bfcdc6;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.gate{isolation:isolate;position:relative;overflow:hidden;cursor:pointer;aspect-ratio:768 / 372;background:#0d1a21;box-shadow:0 0 0 1px #ffde9738,0 1.25em 4em #030c1654;container-type:inline-size}
.gate :deep(canvas),.city-3d,.film-tone,.film-card,.cinema-title{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.gate :deep(canvas){display:block}
.gate .city-2d{image-rendering:pixelated}
.film-tone{background:radial-gradient(ellipse at 50% 43%,transparent 45%,#2512292b 80%,#190e2070 112%),linear-gradient(0deg,#11203447,transparent 19%)}
.landmark{position:absolute;left:5%;bottom:10%;display:flex;align-items:center;gap:.72em;color:#fff3cf;font:700 clamp(14px,1.8cqw,36px)/1.4 "Songti SC",SimSun,Georgia,serif;letter-spacing:.14em;text-shadow:0 2px 2px #192530,0 0 9px #16202f;pointer-events:none}
.landmark::before{content:'';width:2.6em;height:.24em;border-block:1px solid #ffd889;box-shadow:0 1px 2px #3c2735aa}
.film-caption{position:absolute;bottom:6%;text-align:center;width:100%;font-size:clamp(12px,1.68cqw,32px);font-weight:650;color:#fff7d8;text-shadow:0 2px 2px #150d12,0 0 5px #000;pointer-events:none;padding:0 5%}
.film-caption.arrival{top:6%;bottom:auto}
.film-caption span{background:#091a22ad;line-height:1.75;box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:.18em .8em}
.cinema-title,.film-card{display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;background:linear-gradient(90deg,#0a202b50,#07161eb0,#0a202b50);color:#fff1cb;text-shadow:0 3px 2px #27202d;gap:.9em}
.film-card{background:linear-gradient(0deg,#081c24cc,#081c2457);opacity:.98;pointer-events:auto}
.film-card h1,.cinema-title h1{font-size:4.25cqw;font-weight:800;letter-spacing:.15em;text-indent:.15em;margin:0 0 .25em;font-family:"Songti SC",SimSun,serif;color:#fff1cb}
.film-card span,.cinema-title>span{font-size:max(11px,1.1cqw);letter-spacing:.38em}
.city-film .film-start{background:#efc77d;color:#132d35;font-weight:750;padding:.78em 1.65em;box-shadow:inset 0 2px #ffebad,0 3px #895333,0 5px #08212d}
.city-film .film-start:hover:enabled{color:#172e38;background:#ffe2a7}
.city-film .film-center{position:absolute;right:1.2%;top:2.5%;font-size:1em;border:1px solid var(--accent);border-radius:50%;padding:.65em;background:#102630cc}
.film-control{margin:.5em 0 .75em;gap:.46em}
.film-control input,.film-control progress{flex:1;min-width:0;accent-color:var(--accent);cursor:pointer;height:.45em}
.film-control .film-volume{flex:0 1 5.2em;width:5.2em;margin:0 .3em 0 0}
.film-control time{font:500 .95em/1 monospace;color:#d3ded1}
.film-control .film-skip{color:#ffe2a4}
nav{display:grid;grid-template-columns:repeat(6,1fr)}
nav button{border-top:2px solid #71888850!important;border-radius:0!important;color:#b9cbc6!important}
nav button b{font:normal .9em ui-monospace,monospace;color:var(--quiet)}
nav button[aria-current=true]{border-color:var(--accent)!important;color:#ffe2aa!important;background:#fff0a80b}
.story{background:#070f16}
.story .film-rail{width:min(100vw,calc((100dvh - 4.4em)*2.06452))}
@media(max-width:740px){nav{grid-template-columns:repeat(3,1fr)}.film-rail{width:100vw}.film-control{gap:.12em}.film-control .film-volume{flex-basis:3.25em}header{padding:0 .7em}header span{display:none}}
@media(max-height:540px){header{display:none}nav{grid-template-columns:repeat(6,1fr)}.film-rail{width:min(100vw,calc((100dvh - 7.8em)*2.06452))}nav button b{display:none}.film-control{margin:.18em 0}.film-card,.cinema-title{gap:.25em}}
</style>