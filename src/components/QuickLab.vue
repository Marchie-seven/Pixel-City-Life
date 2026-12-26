<script setup lang="ts">
import {lab,templates} from '../game/systems/frontierLab'
import { computed, onMounted, ref, watch } from 'vue'
import { useSession } from '../stores/session'
import { t, contentT, gameClock } from '../i18n'
import { debugRates, debugRules, effectiveSpeed } from '../game/systems/debugRules'
import { scenario, scenarios, scenarioSeed, stepMinute, unlockPolicy, type Scenario } from '../game/systems/scenarios'
import { policies, type Policy } from '../game/systems/governance'
import { prosperity } from '../game/systems/prosperity'
import { titles, leadership } from '../game/systems/leadership'
import { dailyRate } from '../game/systems/residentEconomy'
import { requirements, STAGE_LIMITS } from '../game/systems/stageProgress'
import { downloadJSON, encodeSave } from '../services/saves'
import { snapshots } from '../services/testSnapshots'
import type { Outcome } from '../types/game'
import QuestDetails from './QuestDetails.vue'

const props = defineProps<{tick:number; stats:Record<string,string|number>}>()
const emit = defineEmits<{action:[value:Outcome]}>()
const game = useSession()
const s = computed(() => game.state)
const preset = ref<Scenario>('village'), seed = ref(scenarioSeed)
const name = ref(''), selected = ref(''), names = ref<string[]>([])
const busy = ref(false), status = ref(''), score = ref(99), policy = ref<Policy>('paving')
const page = ref(0), expanded = ref(false)
const report = computed(() => { void props.tick; return prosperity(s.value, game.valley.transport) })
const office = computed(() => { void props.tick; return leadership(s.value, game.valley.transport) })
const sites = computed(() => { void props.tick; return new Map(s.value.buildings.map(b=>[b.uid,b])) })
function building(id?:string|null) {
  const b = sites.value.get(id??'')
  return b ? b.name || contentT(s.value.content,'buildings',b.kind,'name')+' '+b.x+','+b.y : '—'
}
async function refresh() {
  names.value = (await snapshots(s.value,'list')).names
  if(!names.value.includes(selected.value)) selected.value=names.value[0]??''
}
async function run(task:()=>void|Promise<void>) {
  if(busy.value || !game.testing) return
  busy.value=true
  status.value=''
  try { await new Promise<void>(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));if(game.testing)await task(); status.value='dev.updated' }
  catch(error) { console.warn('Scenario load failed',error);status.value='lab.failed' }
  finally { busy.value=false }
}
function restore(input?:ReturnType<typeof encodeSave>) {
  const result = game.restoreTest(input)
  if(!result.ok) throw Error()
  emit('action',result)
}
async function create(input=game.exportSave()) {
  const key=name.value.trim()
  await snapshots(s.value,'create',key,input)
  selected.value=key; name.value=''
  await refresh()
}
async function read() { return (await snapshots(s.value,'read',selected.value)).archive! }
function importFile(e:Event) {
  const input=e.target as HTMLInputElement, file=input.files?.[0]
  input.value=''
  if(file) void run(async()=>{
    if(file.size>32*1024*1024) throw Error()
    await create(JSON.parse(await file.text()))
  })
}
function speed(rate:number) {
  const rules=debugRules(s.value)!
  if(rate>0) rules.rate=debugRates.find(n=>n===rate)
  game.valley.setSpeed(rate===0?0:1)
  game.dirty()
}
function override(reset:boolean) {
  if(!reset && (!Number.isInteger(score.value)||score.value<0||score.value>100)) { status.value='dev.invalid'; return }
  status.value='dev.updated'
  debugRules(s.value)!.score=reset?undefined:score.value
  game.refresh()
}
function grant() {
  unlockPolicy(s.value,policy.value)
  game.valley.refresh()
  game.dirty()
}
watch(()=>game.epoch,()=>{page.value=0})
onMounted(()=>void refresh().catch(()=>{status.value='lab.failed'}))
</script>
<template>
  <section class="dev-page quick-lab">
    <dl class="dev-stats"><div v-for="key in ['fps','npcs','buildings','logic','paths','searches']" :key="key"><dt>{{ t('dev.metric.'+key) }}</dt><dd>{{ stats[key] }}</dd></div></dl>
    <div class="button-row">
      <strong>{{ t('dev.day') }} {{ s.day }} · {{ gameClock(s.minute) }} · {{ effectiveSpeed(s) }}×</strong>
      <button class="button" @click="speed(s.speed?0:-1)">{{ t(s.speed?'lab.pause':'lab.resume') }}</button>
      <button class="button" @click="stepMinute(game.valley);game.dirty()">{{ t('lab.step') }}</button>
      <button v-for="rate in [1,...debugRates]" :key="rate" class="button" @click="speed(rate)">{{rate}}×</button>
    </div>
    <p>{{ t('lab.hint') }}</p>
    <p v-if="busy" role="status">正在准备测试场景…</p>
    <fieldset :disabled="busy || game.switchingTest">
      <div class="dev-row">
        <button class="button" v-for="(title,id) in templates" :key="id" @click="run(()=>restore(encodeSave(lab(id),true)))">{{title}}</button>
        <button class="button" v-for="p in s.realm?.places" :key="p.id" :disabled="!!s.rail?.aboard" @click="Object.assign(s.player,{x:p.x+.5,y:p.y+.5});game.dirty()">定位 {{p.name}}</button>
        <select v-model="preset" :aria-label="t('lab.load')"><option v-for="(cfg,id) in scenarios" :key="id" :value="id">{{t('lab.'+id)}} · {{cfg.people}}</option></select>
        <label>{{t('lab.seed')}}<input v-model="seed" maxlength="80"></label>
        <button class="button primary" @click="run(()=>restore(encodeSave(preset==='town'?lab('town',seed):scenario(preset,seed),true)))">{{t('lab.load')}}</button>
        <button class="button" @click="run(()=>restore())">{{t('lab.restore')}}</button>
      </div>
      <div class="dev-row">
        <label>{{t('lab.name')}}<input v-model="name" maxlength="48"></label>
        <button class="button" :disabled="!name.trim()" @click="run(()=>create())">{{t('lab.create')}}</button>
        <label>{{t('lab.import')}}<input type="file" accept=".json" :disabled="!name.trim()" @change="importFile"></label>
      </div>
      <div v-if="names.length" class="dev-row">
        <select v-model="selected" :aria-label="t('lab.name')"><option v-for="key in names" :key="key">{{key}}</option></select>
        <button class="button" @click="run(async()=>restore(await read()))">{{t('lab.open')}}</button>
        <button class="button" @click="run(async()=>downloadJSON('pcl-lab.json',await read()))">{{t('lab.export')}}</button>
        <button class="button danger" @click="run(async()=>{await snapshots(s,'remove',selected);await refresh()})">{{t('lab.remove')}}</button>
      </div>
      <p role="status" v-if="status">{{t(status)}}</p>
    </fieldset>
    <div class="dev-row">
      <label>{{t('lab.score',{actual:report.actual,score:report.score})}}<input v-model.number="score" type="number" min="0" max="100"></label>
      <button class="button" @click="override(false)">{{t('lab.apply')}}</button>
      <button class="button" @click="override(true)">{{t('lab.clear')}}</button>
      <select v-model="policy" :aria-label="t('alpha.policies')"><option v-for="p in policies" :key="p.id" :value="p.id">{{t('alpha.policy.'+p.id)}}</option></select>
      <button class="button" @click="grant">{{t('lab.grant')}}</button>
    </div>
    <details @toggle="expanded=($event.target as HTMLDetailsElement).open"><summary>{{t('lab.gates')}}</summary>
      <template v-if="expanded">
        <p>{{t('living.rank.'+office.active.id)}} · {{office.milestones.map(m=>t('living.rankGoal.'+m.key)+' '+m.current+'/'+m.target).join(' · ')}}</p>
        <p v-for="(r,i) in requirements" :key="r.quest">{{t('stage.'+(i+1))}} · {{STAGE_LIMITS[i]}} · {{t('living.tech.'+r.technology)}} · {{t('alpha.policy.'+r.policy)}} · {{contentT(s.content,'quests',r.quest,'name')}}</p>
        <p v-for="p in policies" :key="p.id">{{s.governance.active.includes(p.id)?'✓':'○'}} {{t('alpha.policy.'+p.id)}} · {{t('alpha.policyGate',{rank:t('living.rank.'+titles[p.rank].id),score:p.prosperity})}} · {{t('alpha.points',{points:p.cost})}} · {{p.requires.map(k=>t('alpha.policy.'+k)).join(' + ')}}</p>
        <div v-for="q in s.content.quests.filter(q=>q.type==='main')" :key="q.id">
          <strong>{{contentT(s.content,'quests',q.id,'name')}}</strong>
          <span v-if="q.after">{{t('path.prior',{name:contentT(s.content,'quests',q.after,'name')})}}</span>
          <QuestDetails :state="s" :quest="q" :tick="tick"/>
        </div>
      </template>
    </details>
    <details><summary>{{t('lab.queue')}}</summary>
      <p v-if="debugRules(s)?.pending">{{debugRules(s)?.pending?.kind}} · {{debugRules(s)?.pending?.remaining}} min</p>
      <p>{{t('living.research')}} · {{s.research.queue.map(k=>t('living.tech.'+k)).join(' → ')||'—'}}</p>
      <p v-for="b in s.buildings.filter(b=>b.construction)" :key="b.uid">{{building(b.uid)}} · {{b.construction!.progress}} / {{b.construction!.required}} · {{t('lab.direct')}} {{game.valley.residents.crewSize(b)}}</p>
    </details>
    <details><summary>{{t('lab.people')}}</summary>
      <button class="button" :disabled="!page" @click="page--">←</button> {{page+1}} / {{Math.ceil(s.population/12)}} <button class="button" :disabled="(page+1)*12>=s.population" @click="page++">→</button>
      <template v-for="npc in s.content.npcs.slice(page*12,page*12+12)" :key="npc.id">
        <p v-for="r in [s.residents[npc.id]]" :key="npc.id">
          {{contentT(s.content,'npcs',npc.id,'name')}} · {{r.profession?t('living.role.'+r.profession):'—'}} · {{building(r.workplace)}} · {{t('living.activity.'+r.activity)}} ·
          {{dailyRate(r)}} / {{r.account?.lastWage}} / {{r.account?.savings}} · {{building(s.homes[npc.id])}} · {{game.valley.actors[npc.id]?.step}} / {{game.valley.actors[npc.id]?.path.length}} · {{r.labor?.target}}
        </p>
      </template>
    </details>
  </section>
</template>
<style scoped>
fieldset { min-width: 0; border: 1px solid #c6b690; border-radius: 6px; display: grid; gap: 8px }
input[type=file] { max-width: 220px }
summary { cursor:pointer; font-weight: bold; padding-block: 6px }
details p { overflow-wrap:anywhere }
</style>
