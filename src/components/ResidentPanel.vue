<script setup lang="ts">
import { housingTier } from '../game/systems/automation'
import { seasonOf, DAYS_PER_SEASON } from '../game/systems/calendar'
import { dailyRations } from '../game/systems/economy'
import { computed, ref, watch } from 'vue'
import { contentT, gameClock, gold, n, t } from '../i18n'
import type { Outcome } from '../types/game'
import type { Valley } from '../game/engine'
import { WORK_RULES, WORK_SHIFT } from '../game/systems/workRules'
import { careerReasons } from '../game/systems/career'
import { personalPreference } from '../game/systems/employment'
import { findBuilding } from '../game/systems/economy'
import { housingNeed, dailyRate, reserve } from '../game/systems/residentEconomy'
import { rawWorksite } from '../game/systems/worksites'
import { jobSites, professions, vacancies, type Profession } from '../game/systems/residents'
const props = defineProps<{ valley: Valley; tick: number; initialSite?: string }>()
const emit = defineEmits<{ action: [result: Outcome]; locate: []; worksite: [id: string] }>()
const state = computed(() => { void props.tick; return props.valley.state })
const placeName=(id:string)=>state.value.realm?.places.find(p=>p.id===id)?.name??id
const selection = ref<string[]>([])
const query = ref(''), page = ref(1), pageSize = 30
const allResidents = computed(() => { void props.tick; return props.valley.state.content.npcs })
const roster = computed(() => {
  const term = query.value.trim().toLowerCase()
  return term ? allResidents.value.filter(person => contentT(state.value.content, 'npcs', person.id, 'name').toLowerCase().includes(term)) : allResidents.value
})
const pageCount = computed(() => Math.max(1, Math.ceil(roster.value.length / pageSize)))
const pageResidents = computed(() => roster.value.slice((page.value - 1) * pageSize, page.value * pageSize))
watch(query, () => { page.value = 1 })
watch(pageCount, max => { page.value = Math.min(max, page.value) })
const selected = ref(props.valley.state.content.npcs[0]?.id ?? '')
const npc = computed(() => state.value.content.npcs.find(npc => npc.id === selected.value))
const farmOverview = computed(() => { void props.tick; return props.valley.residents.farms.overview() })
const resident = computed(() => { void props.tick; return state.value.residents[selected.value] })
const preference = computed(() => { void props.tick; return personalPreference(state.value, selected.value) })
const choiceReason = computed(() => {
  void props.tick
  const person = resident.value
  if (person?.manualJob) return 'manual'
  const reason = person?.career?.reason
  return reason && reason !== 'manual' && careerReasons.includes(reason) ? reason : person?.profession ? 'existing' : state.value.autoManage ? 'review' : 'paused'
})
const currentAction = computed(() => { void props.tick; return props.valley.actors[selected.value]?.tool })
const workplace = computed(() => { void props.tick; return state.value.buildings.find(building => building.uid === resident.value?.workplace) })
const workIssueKey = computed(() => {
  void props.tick
  const person = resident.value
  if (!person?.profession) return
  const farm = person.profession === 'farmer' ? props.valley.residents.farms.issue(selected.value) : undefined
  if (farm && (person.activity === 'waiting' || farm === 'storage')) return 'farmWork.issue.' + farm
  if (person.activity === 'work' && workplace.value) {
    const blocker = props.valley.transport.productionBlocker(workplace.value)
    return blocker ? 'workStatus.' + blocker : undefined
  }
  if (person.activity === 'waiting-input') return workplace.value && rawWorksite(workplace.value.kind) ? 'phase.bufferFull' : 'workStatus.materials'
  if (person.activity !== 'waiting') return
  if (person.profession === 'logger' || person.profession === 'miner') return 'phase.' + (props.valley.residents.gatheringIssues.get(selected.value) ?? 'unavailable')
  if (person.profession === 'hauler') return 'workStatus.noCargo'
  return 'farmWork.issue.idle'
})
const assignmentTarget = computed(() => { void props.tick; return props.valley.actors[selected.value]?.path.at(-1) })
const home = computed(() => { void props.tick; return props.valley.residents.home(selected.value) })
const residence = computed(() => { void props.tick; return state.value.buildings.find(building => building.uid === state.value.homes[selected.value]) })
const role = ref<Profession | ''>('')
const siteId = ref('')
const sites = computed(() => { void props.tick; return role.value ? jobSites(state.value, role.value) : [] })
const taskProgress = computed(() => {
  void props.tick
  const person = resident.value
  if (!person?.profession || !person.labor || !['work', 'commute', 'waiting-input'].includes(person.activity)) return 0
  return Math.floor(person.labor.points / WORK_RULES[person.profession].minutes)
})
watch(selected, () => {
  const site = props.initialSite && state.value.buildings.find(building => building.uid === props.initialSite)
  role.value = site ? (findBuilding(state.value, site.kind)?.art === 'road' ? 'road-worker' : 'builder') : resident.value?.profession ?? ''
  siteId.value = props.initialSite ?? resident.value?.workplace ?? ''
}, { immediate: true })
const restriction=computed(()=>{
  void props.tick
  const site=sites.value.find(b=>b.uid===siteId.value)
  const ids=selection.value.length?selection.value:[selected.value]
  if(!role.value||!site||ids.every(id=>state.value.residents[id]?.workplace===site.uid&&state.value.residents[id]?.profession===role.value))return
  const check=props.valley.residents.inspect(site,role.value,ids)
  return check.reason??(check.standby?'standby':undefined)
})
function assign() { emit('action', props.valley.residents.assignBatch(selection.value.length ? selection.value : [selected.value], role.value || null, siteId.value || null)) }
</script>
<template>
  <div class="resident-panel">
    <p>{{ t('living.residentsLead') }}</p>
    <div v-if="farmOverview.valid" class="migration-facts farm-overview">
      <p>{{ t('farmWork.overview', { planted: n(farmOverview.valid - farmOverview.open), total: n(farmOverview.valid), workers: n(farmOverview.workers) }) }}</p>
      <p v-if="seasonOf(state.day) === 'Autumn'">{{ t('farmWork.reserve', { stock: n(state.bag.food ?? 0), target: n(dailyRations(state.population) * DAYS_PER_SEASON) }) }}</p>
      <p v-if="!farmOverview.workers">{{ t('farmWork.noWorkers') }}</p>
      <p v-if="farmOverview.issue">{{ t('farmWork.issue.' + farmOverview.issue) }}</p>
      <p v-else-if="farmOverview.open && farmOverview.workers">{{ t('farmWork.expandCrew') }}</p>
    </div>
    <div v-if="state.population > pageSize" class="button-row"><input v-model="query" :aria-label="t('phase.searchResidents')" :placeholder="t('phase.searchResidents')" /><button class="button" :disabled="page <= 1" @click="page--">{{ t('phase.prev') }}</button><span>{{ t('phase.page', { page, total: pageCount }) }}</span><button class="button" :disabled="page >= pageCount" @click="page++">{{ t('phase.next') }}</button></div>
    <div class="resident-grid">
      <div class="resident-list">
        <div v-for="person of pageResidents" :key="person.id" class="resident-choice">
        <input v-model="selection" type="checkbox" :aria-label="t('alpha.selectResident', { name: contentT(state.content, 'npcs', person.id, 'name') })" :value="person.id" />
        <button class="button" :class="{ primary: selected === person.id }" @click="selected = person.id">
          <i :style="{ background: person.color }" /><span>{{ contentT(state.content, 'npcs', person.id, 'name') }}</span>
          <small>{{ t('living.activity.' + state.residents[person.id]?.activity) }}</small>
        </button>
        </div>
      </div>
      <section v-if="npc && resident" class="resident-detail">
        <h3>{{ contentT(state.content, 'npcs', npc.id, 'name') }}</h3>
        <small>{{ contentT(state.content, 'npcs', npc.id, 'job') }} · {{ t('living.activity.' + resident.activity) }}</small>
        <p>{{ contentT(state.content, 'npcs', npc.id, 'bio') }}</p>
        <p v-if="resident.profession && workplace">{{ t('dev.assignedWork', { role: t('living.role.' + resident.profession), place: workplace.name || contentT(state.content, 'buildings', workplace.kind, 'name') }) }}</p>
        <p v-if="taskProgress">{{ t('worksite.task', { percent: taskProgress }) }}</p>
        <p v-if="currentAction">{{ t('dev.currentAction', { action: t('tool.' + currentAction) }) }}</p>
        <div class="resident-needs">
          <label v-for="metric of (['hunger', 'fatigue', 'satisfaction'] as const)" :key="metric">
            {{ t('living.' + metric) }} <meter :value="resident[metric]" min="0" max="100" /> {{ n(Math.round(resident[metric])) }}%
          </label>
        </div>
        <p class="resident-housing"><strong>{{ t('housing.residence') }}</strong> · {{ residence ? contentT(state.content, 'buildings', residence.kind, 'name') : t('housing.unhousedStatus') }} <span v-if="residence">· {{ t('housing.housedStatus') }}</span></p>
        <p>{{ t('living.home', { x: Math.floor(resident.x), y: Math.floor(resident.y) }) }} <span v-if="home"> · {{ t('living.homeAddress', { x: Math.floor(home.x), y: Math.floor(home.y) }) }}</span> · {{ t('living.shift', { start: gameClock(WORK_SHIFT.start), end: gameClock(WORK_SHIFT.end) }) }}</p>
        <p v-if="workIssueKey" class="work-issue">{{ t(workIssueKey) }}</p>
        <p v-if="resident.posting">外派 · {{placeName(resident.posting.origin)}} → {{placeName(resident.posting.work)}} · {{t('living.role.'+resident.posting.role)}} · 第 {{resident.posting.day}} 天起 · 常住 {{placeName(resident.posting.living)}} · {{resident.posting.status==='working'?'在岗':resident.posting.status==='returning'?'返乡中':'赴岗中'}}</p>
        <p v-if="resident.journey">列车 #{{resident.journey.line}} · {{placeName(resident.journey.from)}}站 · {{resident.journey.aboard?'乘车中':resident.activity==='waiting'?'候车中':'正在前往车站'}}</p>
        <p v-if="assignmentTarget && resident.activity !== 'sleep'">{{ t('dev.destination', { x: Math.floor(assignmentTarget.x), y: Math.floor(assignmentTarget.y) }) }}</p>
        <p v-if="Object.keys(resident.cargo).length">{{ t('living.cargo') }} · <span v-for="(quantity, id) of resident.cargo" :key="id">{{ n(quantity) }} × {{ contentT(state.content, 'items', id, 'name') }} </span></p>
        <dl class="migration-facts"><div><dt>{{ t('v041.savings') }}</dt><dd>{{ gold(resident.account?.savings ?? 0) }}</dd></div><div><dt>{{ t('v041.lastWage') }}</dt><dd>{{ gold(resident.account?.lastWage ?? 0) }}</dd></div><div><dt>{{ t('v041.wagesTotal') }}</dt><dd>{{ gold(resident.account?.lifetimeWages ?? 0) }}</dd></div><div><dt>{{ t('v041.housingDemand') }}</dt><dd>{{ t('v041.need.' + housingNeed(state, npc.id)) }} · 家庭 {{resident.householdSize??1}} 人 · {{housingTier(state,npc.id)==='large'?'大型住宅':'小型住宅'}}</dd></div></dl>
        <details class="worksite-card">
          <summary>{{ t('house.book',{level:resident.training??0,reserve:gold(reserve(resident))}) }}</summary>
          <p>{{ t('house.title') }} · {{ state.buildings.filter(b=>b.owner===selected && (!b.construction || b.construction.upgradeTo)).map(b=>contentT(state.content,'buildings',b.kind,'name')+' ('+b.x+', '+b.y+')').join(', ') || '—' }}</p>
          <p v-if="resident.life">{{t('life.health')}} {{resident.life.health}} · {{t(resident.life.fed?'life.full':'life.empty')}} · {{t(resident.life.winter?(resident.life.heated?'life.warm':'life.chill'):'life.mild')}} · {{t('life.spent')}} {{gold(resident.life.spent)}}</p>
          <p>{{ t('house.owed') }} · {{ gold(Object.values(resident.account?.arrears??{}).reduce((a,b)=>a+b,0)) }}</p>
          <p v-for="(row,i) in resident.account?.history?.slice().reverse()" :key="i">{{ t('house.day',{day:row.day}) }} · {{ row.kind==='resale'?'售房':row.kind==='ticket'?'车票':t('house.'+row.kind) }} · {{ row.amount>0?'+':'−' }}{{ gold(Math.abs(row.amount)) }}</p>
        </details>
        <section class="worksite-card career-profile">
          <strong>{{ t('v042.careerProfile') }}</strong>
          <p>{{ t('v042.traits.' + preference.traits.type) }} · {{ t('v042.prefers', { role: t('living.role.' + preference.role) }) }}</p>
          <div class="resident-needs"><label v-for="trait in (['wealth', 'ambition', 'leisure', 'tolerance'] as const)" :key="trait">
            {{ t('v042.trait.' + trait) }} <meter :value="preference.traits[trait]" min="0" max="100" /> {{ n(preference.traits[trait]) }}
          </label></div>
          <p v-if="resident.paidShift!==undefined">{{ t('finance.shift',{minutes:resident.paidShift}) }}</p>
          <p v-if="resident.profession">{{ t('v042.dailyRate', { wage: gold(dailyRate(resident)) }) }}</p>
          <p>{{ t('v042.reason.' + choiceReason) }}</p>
          <p>{{t('ops.idle',{days:resident.idleDays??0})}} · {{t('ops.'+(resident.manualJob?'locked':!state.autoManage?'off':!resident.profession||(resident.idleDays??0)>=10?'seeking':resident.idleDays?'short':'regular'))}}</p>
          <details v-if="resident.previousJobs?.length"><summary>{{t('ops.history')}}</summary>
            <p v-for="(job,i) in resident.previousJobs" :key="i">{{t('ops.until',{day:job.day})}} · {{t('living.role.'+job.role)}}</p>
          </details>
        </section>
        <label class="checkline"><input type="checkbox" :checked="resident.manualJob" @change="resident.manualJob = !resident.manualJob; emit('action', { ok: true, text: '' })" /> {{ t('phase.manual') }}</label>
        <label>{{ t('living.profession') }}<select v-model="role" @change="siteId = ''">
          <option value="">{{ t('living.unassignedRole') }}</option>
          <option v-for="profession of professions" :key="profession" :value="profession">{{ t('living.role.' + profession) }}</option>
        </select></label>
        <label v-if="role">{{ t('living.workplace') }}<select v-model="siteId">
          <option value="">{{ t(sites.length ? 'living.chooseSite' : 'living.noSites') }}</option>
          <option v-for="site of sites" :key="site.uid" :value="site.uid" :disabled="!vacancies(state, site, npc.id, role) || (site.condition <= 0 && !site.construction)">
            {{ site.name || contentT(state.content, 'buildings', site.kind, 'name') }} ({{ site.x }}, {{ site.y }}) · {{ t('living.slots', { count: vacancies(state, site, npc.id, role) }) }} <template v-if="site.construction"> · {{ t('worksite.site') }}</template>
          </option>
        </select></label>
        <button v-if="siteId" class="button" @click="emit('worksite', siteId)">{{ t('phase.viewWorksite') }}</button>
        <p v-if="restriction">{{t('v042.reason.'+restriction)}}</p>
        <p v-if="role">{{ t(role === 'builder' && sites.some(site => site.uid === siteId && site.construction) ? 'worksite.builder' : 'living.work.' + role) }}</p>
        <p>{{ t('alpha.training', { level: resident.training ?? 0 }) }} · {{ t('alpha.selected', { count: selection.length || 1 }) }}</p>
        <p v-if="resident.produced">{{ t('alpha.totalOutput') }} · <span v-for="(amount, id) of resident.produced" :key="id">{{ n(amount) }} × {{ contentT(state.content, 'items', id, 'name') }} </span></p>
        <div class="button-row">
          <button class="button primary" :disabled="!!role && !siteId" @click="assign">{{ t('living.applyJob') }}</button>
          <button class="button" @click="emit('action', valley.residents.train(selection.length ? selection : [selected]))">{{ t('alpha.trainAction') }}</button>
          <button class="button" @click="valley.guide(resident); emit('locate')">{{ t('living.findResident') }}</button>
        </div>
      </section>
    </div>
  </div>
</template>

