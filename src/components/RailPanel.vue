<script setup lang="ts">
import {computed,ref} from 'vue'
import type {Valley} from '../game/engine'
import {byCount} from '../game/systems/economy'
import {intervalFor,retireLine,track,returnCargo,unloadStation,connection,disembark,blocked,board,connected,createLine,docked,freight,nearby,station,fareQueue,type Line} from '../game/systems/rail'
const props=defineProps<{v:Valley;uid:string;tick:number}>()
const emit=defineEmits<{change:[];close:[]}>()
const s=props.v.state,r=s.rail!,places=s.realm!.places.filter(p=>p.station)
const here=places.find(p=>p.station===props.uid)!
const name=(id:string)=>places.find(p=>p.id===id)?.name
const inventory=(data:Record<string,number>={})=>'木材 '+(data.wood??0)+' · 石材 '+(data.stone??0)+' · 口粮 '+(data.food??0)
const removing=ref(false)
function removeStation(){
 if(!removing.value){removing.value=true;return}
 const result=props.v.manage(props.uid,'remove')
 if(result.ok){change();emit('close')}
 else change('请先撤销关联线路、取回货物并结清贷款')
}
const id=here.id,start=ref(id),end=ref(places.find(p=>p.id!==id)?.id),via=ref(''),interval=ref(20),info=ref(''),version=ref(0)
const boards=computed(()=>{
 void props.tick;void version.value
 return r.lines.map(l=>{
  const next=l.stops[l.index+l.direction],at=l.stops[l.index]
  const gap=l.stops.findIndex((key,i)=>i>0&&!connection(props.v,l.stops[i-1],key).length)
  const lost=l.path.find(p=>!track(s,p.x,p.y))
  const reason=lost?'轨道中断 · 请修复 ('+lost.x+', '+lost.y+')':gap>0?
    '未连通 · '+name(l.stops[gap-1])+' 至 '+name(l.stops[gap]):blocked(props.v,l)
  const status=!l.assigned?'未分配':l.paused?'暂停运营':reason?'待放行':l.path.length?'行驶中':'停靠中'
  const progress=l.path.length?Math.round(100*l.distance/(l.path.length-1)):0
  const remaining=Math.ceil(l.path.length-1-l.distance)
  const schedule=!l.assigned||l.paused?status:reason||(docked(l,id)?Math.ceil(l.wait)+' 分钟后发往 '+name(next):
     l.path.length&&next===id?'从 '+name(at)+' 驶来 · 距本站 '+remaining+' 格':!l.path.length?'停靠 '+name(at):name(at)+' → '+name(next))
  return {l,reason,status,at,next,progress,schedule,serves:l.stops.includes(id)}
 }).sort((a,b)=>Number(b.serves)-Number(a.serves))
})
const local=computed(()=>boards.value.filter(b=>b.serves))
function load(l:Line,item:string){
 if(!l.assigned)return change('请先分配列车')
 if(r.aboard)return change('请先下车再装货')
 if(byCount(l.cargo)+10>60)return change('本车货舱已满')
 change(freight(s,l,item)?'已装车，到达下一站后自动卸货':'仓库库存不足 10 单位或列车已经发车')
}
function change(message=''){version.value++;info.value=message;emit('change')}
function add(){
 const l=createLine(props.v,[start.value,via.value,end.value!].filter(Boolean),interval.value)
 change(l?'已分配蒸汽列车 '+l.id:'请检查站点和间隔')
}
function remove(l:Line){
 if(l.retire){delete l.retire;return change('已取消到站删除')}
 if(!retireLine(s,l))return change('请先下车')
 change(l.retire?'到站卸客卸货后自动删除，停运线路需恢复通行':'线路已删除，未发货物退回车站')
}
function editInterval(l:Line,e:Event){
 const input=e.target as HTMLInputElement
 const ok=intervalFor(l,input.valueAsNumber)
 input.value=String(l.interval)
 change(ok?'已更新停站间隔':'请输入 5 至 720 的整数')
}
function applyAll(){
 if(!intervalFor(r.lines[0],interval.value))return change('请输入 5 至 720 的整数')
 for(const l of r.lines.slice(1))intervalFor(l,interval.value)
 change('已统一调整全部线路')
}
function ride(l:Line){
 if(board(props.v,l)){change();emit('close')}
 else change('请到站房附近，确认列车可发车且有足够资金')
}
</script>
<template>
<section class="rail-panel" :data-update="tick+version">
<header>
 <div><small>{{here.town?'城镇':'村庄'}} · 接轨点 {{station(s,id)?.x}}, {{station(s,id)?.y}}</small>
 <h3>{{here.name}}站</h3></div>
 <b>{{!station(s,id)?'车站停用':!local.length?'尚未开线':local.some(b=>b.l.assigned&&!b.l.paused&&!b.reason)?'运营中':'暂无可运行班次'}}</b>
</header>
<div class="figures"><span>候车人数<b>{{fareQueue(s,id)}} 人</b></span><span>本站线路<b>{{local.length}} 条</b></span>
<span>本站票款<b>{{r.ledgers?.[id]?.tickets??0}} 金币</b></span><span>本站支出<b>{{r.ledgers?.[id]?.expenses??0}} 金币</b></span></div>
<p v-if="!s.speed" class="warn">游戏已暂停，恢复时间后列车继续运行。</p>
<p v-for="b in local" :key="b.l.id">#{{b.l.id}} · {{b.schedule}}</p>
<small>居民 3 金币 / 人 · 公务免票 · 发车 2 金币 / 段</small>
<strong>本站货仓 · {{inventory(r.stores[id])}}</strong>
<div v-if="nearby(s,id)" class="button-row">
<button v-for="(label,item) in {wood:'木材',stone:'石材',food:'口粮'}" :key="item" class="button" :disabled="!r.stores[id]?.[item]" @click="change(unloadStation(s,id,item)?'已入库':'无到货或仓库已满')">取 {{label}}</button>
</div>
<div class="connections">
<div v-for="p in places.filter(p=>p.id!==id)" :key="p.id">
<strong>{{p.name}}</strong><small>接轨 {{station(s,p.id)?.x}}, {{station(s,p.id)?.y}}</small>
<b :class="{warn:!connection(v,id,p.id).length}">{{connection(v,id,p.id).length?'已连通 · '+(connection(v,id,p.id).length-1)+' 格':'未连通'}}</b>
</div></div>
<button v-if="!s.buildings.find(b=>b.uid===uid)?.original" class="button danger" @click="removeStation">{{removing?'确认拆除车站':'拆除车站'}}</button>
<strong>线路管理</strong>
<div class="button-row">
<label>起点<select v-model="start"><option v-for="p in places" :key="p.id" :value="p.id">{{p.name}}</option></select></label>
<label>经停<select v-model="via"><option value="">直达</option><option v-for="p in places" :key="p.id" :value="p.id">{{p.name}}</option></select></label>
<label>终点<select v-model="end"><option v-for="p in places" :key="p.id" :value="p.id">{{p.name}}</option></select></label>
<label>停站间隔（分钟）<input v-model.number="interval" type="number" min="5" max="720"></label>
<button class="button primary" @click="add">创建线路</button>
<button v-if="r.lines.length" class="button" @click="applyAll">统一调整全部间隔</button>
</div>
<p role="status">{{info}}</p>
<p v-if="!r.lines.length">暂无班次 · 在道路蓝图中选择铺设铁路，连接两站站台北面的钢轨。</p>
<article v-for="{l,reason,status,next,at,progress,serves} in boards" :key="l.id" class="notice">
<strong>#{{l.id}} {{l.stops.map(name).join(' ↔ ')}} · {{connected(v,l)?'已连通':'未连通'}}</strong>
<p>{{serves?'本站线路':'其他线路'}} · {{status}} · {{name(at)}} → {{name(next)}} · {{l.path.length?'剩余 '+Math.ceil(l.path.length-1-l.distance)+' 格':'停站剩余 '+Math.ceil(l.wait)+' 分钟'}}</p>
<progress v-if="l.path.length" :value="progress" max="100"></progress>
<b v-if="reason" class="warn">{{reason}}</b>
<p>居民 {{l.passengers}} / 12 {{r.aboard===l.id?'· 玩家随车':''}}　货运 {{byCount(l.cargo)}} / 60　票款 {{l.tickets}}　支出 {{l.expenses}}</p>
<small>车载 · {{inventory(l.cargo)}}</small>
<div class="button-row">
<label>间隔 <input type="number" :value="l.interval" min="5" max="720" @change="editInterval(l,$event)"></label>
<button class="button" @click="l.paused=!l.paused;change()">{{l.paused?'恢复':'暂停'}}</button>
<button class="button" :disabled="!!l.path.length||r.aboard===l.id" @click="l.assigned=!l.assigned;change()">{{l.assigned?'撤下列车':'分配列车'}}</button>
<button class="button" @click="remove(l)">{{l.retire?"撤销到站删除":"删除"}}</button>
<button v-if="r.aboard===l.id&&(!l.path.length||blocked(v,l))" class="button" @click="disembark(v,l);change();emit('close')">下车</button>
<button class="button primary" v-if="!r.aboard&&docked(l,id)&&nearby(s,id)" @click="ride(l)">乘车至下一站</button>
</div>
<div v-if="docked(l,id)&&nearby(s,id)" class="button-row">
<button class="button" v-if="Object.values(l.cargo).some(Boolean)" @click="change(returnCargo(s,l)?'已退回本站货仓':'无法退货')">卸回本站</button>
<template v-for="(label,item) in {wood:'木材',stone:'石材',food:'口粮'}" :key="item">
<button class="button" @click="load(l,item)">装 {{label}} ×10</button>

</template></div>
</article>
<small>全网累计 · 票款 {{r.income}} · 货运 {{r.freight}}（自运免收） · 支出 {{r.expenses}} · 结余 {{r.income+r.freight-r.expenses}}</small>
</section>
</template>
<style scoped>
header,.figures,.connections{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
header{background:#264c43;color:#fff0c4;padding:12px 16px;border-radius:8px}
header h3,header small{color:inherit;margin:0}
.figures span,.connections div{flex:1;display:grid;gap:5px;min-width:94px;background:#e8e6d5;padding:9px;border-radius:6px;font-size:13px}
.figures b{font-size:17px}.connections div{background:#fcf5e4;border:1px solid #dfd4b8}
.rail-panel p{margin:0}.warn{color:#914428}
progress{width:100%;height:9px;accent-color:#336354}
.rail-panel .notice{border:1px solid #d8cbab;padding:12px;background:#fffaee}
.rail-panel{display:grid;gap:10px}.rail-panel label{display:grid;gap:4px}.rail-panel select,.rail-panel input{padding:6px;max-width:115px}.notice{display:grid;gap:8px}</style>
