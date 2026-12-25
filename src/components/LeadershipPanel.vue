<script setup lang="ts">
import { stageLabel } from '../game/systems/leadership'
import { computed, ref } from 'vue'
import { contentT, n, t } from '../i18n'
import type { Transport } from '../game/systems/transport'
import { appoint, leadership, titles } from '../game/systems/leadership'
import type { GameState, Outcome } from '../types/game'
import {targetPlace,atOffice,checkArrival} from '../game/systems/frontier'
const props = defineProps<{ state: GameState; tick: number; transport: Transport; arrived?: boolean }>()
const emit = defineEmits<{ action: [value: Outcome]; mayor: []; depart: [] }>()
const letter = ref('')
const cityNext = computed(() => progress.value.next?.id === 'city-mayor')
function requestAppointment() {
  if (cityNext.value && !props.arrived) {
    if (progress.value.eligible) emit('depart')
    return
  }
  const s=props.state
  if(s.rank===1&&s.realm){
    if(!s.realm.transfer){
      if(!progress.value.eligible)return
      s.realm.transfer={target:'elm',rank:2,reached:false}
      checkArrival(s)
      emit('action',{ok:true,text:'任命已接受，前往榆湾镇钟楼报到'})
      return
    }
    if(!atOffice(s))return
    checkArrival(s)
  }
  const outcome = appoint(props.state, props.transport)
  if (outcome.ok) letter.value = titles[props.state.rank].id
  if(outcome.ok && props.state.rank===2 && !props.state.village) props.state.departing=true
  emit('action', outcome)
  if(outcome.ok && props.state.rank===2) emit('mayor')
}
const progress = computed(() => { void props.tick; return leadership(props.state, props.transport) })
</script>
<template>
  <div class="leadership-panel">
    <h3>{{ t('living.rank.' + progress.active.id) }}</h3>
    <p>{{ t('living.rankStory.' + progress.active.id) }}</p>
    <div v-if="letter" class="notice promotion-letter"><strong>{{ t('alpha.appointmentLetter') }}</strong><p>{{ t('alpha.promotionLine.' + letter) }}</p></div>
    <div class="notice" v-if="state.rank===1&&state.realm">
      前往城镇 · {{targetPlace(state)?.name}} · 钟楼镇公所 (175, 65)
      <p>{{state.realm.transfer ? atOffice(state)?'已到达，请办理就职':state.realm.transfer.reached?'已抵达城镇，前往钟楼南门':'步行或乘车抵达目标镇，在镇公所南门打开任职面板' : '接受调任后，前往本世界东部的钟楼报到'}}</p>
    </div>
    <template v-if="progress.next">
      <div class="subheading"><h3>{{ t('living.rank.' + progress.next.id) }}</h3><span>{{ t('living.nextRank') }}</span></div>
      <dl class="rank-goals">
        <div v-for="goal of progress.milestones" :key="goal.key">
          <dt>{{ t('living.rankGoal.' + goal.key) }}</dt>
          <dd><progress :value="Math.min(goal.current, goal.target)" :max="Math.max(1, goal.target)" /> {{ goal.key === 'stage' ? t(stageLabel(goal.current,state.rank)) : n(goal.current) }} / {{ goal.key === 'stage' ? t(stageLabel(goal.target,state.rank+1)) : n(goal.target) }} <strong v-if="goal.met" :aria-label="t('living.requirementMet')">✓</strong></dd>
        </div>
      </dl>
      <p v-if="progress.milestones.some(m => !m.met && (m.key === 'network' || m.key === 'trade'))">{{ t('path.trade') }}</p>
      <p>{{ t('living.rankStory.' + progress.next.id) }}</p>
      <p>{{ t('alpha.promotionLine.' + progress.next.id) }}</p>
      <ul v-if="state.content.buildings.some(def => def.office === state.rank + 1)"><li v-for="def of state.content.buildings.filter(def => def.office === state.rank + 1)" :key="def.id">{{ contentT(state.content, 'buildings', def.id, 'name') }}</li></ul>
      <p v-if="cityNext && progress.eligible" class="notice">{{ t(arrived ? 'living.cityReturn' : 'living.cityNotice') }}</p>
      <button v-if="cityNext && progress.eligible && !arrived" class="button primary" @click="requestAppointment">{{ t('living.toCity') }}</button>
      <button v-else class="button primary" :disabled="state.realm?.transfer ? !atOffice(state) : !progress.eligible" @click="requestAppointment">{{ state.realm?.transfer ? '办理就职' : t('living.appoint') }}</button>
    </template>
  </div>
</template>
