<script setup lang="ts">
import { computed } from 'vue'
import type { Valley } from '../game/engine'
import { employmentReport } from '../game/systems/employment'
import { professionTerms } from '../game/systems/career'
import { gold, n, t } from '../i18n'

const props = defineProps<{ valley: Valley }>()
const emit = defineEmits<{ residents: [] }>()
const report = computed(() => employmentReport(props.valley))
</script>

<template>
  <div class="employment-panel">
    <div class="subheading">
      <h3>{{ t('v042.employmentRate', { rate: n(report.total ? Math.round(report.active * 100 / report.total) : 0) }) }}</h3>
      <button class="button" @click="emit('residents')">{{ t('living.residents') }}</button>
    </div>
    <p>{{ t('v042.employmentSummary', { working: n(report.active), total: n(report.total) }) }}</p>
    <p>{{ t('v042.wageSource') }}</p>
    <div class="industry-table"><table>
      <thead><tr>
        <th scope="col">{{ t('living.profession') }}</th>
        <th scope="col">{{ t('v042.wageColumn') }}</th>
        <th scope="col">{{ t('v042.workers') }}</th>
        <th scope="col">{{ t('v042.capacity') }}</th>
        <th scope="col">{{ t('v042.vacancies') }}</th>
      </tr></thead>
      <tbody><tr v-for="row in report.byRole" :key="row.role">
        <th scope="row">{{ t('living.role.' + row.role) }}</th>
        <td>{{ gold(professionTerms[row.role].wage) }}</td>
        <td>{{ n(row.workers) }}</td>
        <td>{{ n(row.capacity) }}</td>
        <td>{{ n(row.vacancies) }}</td>
      </tr></tbody>
    </table></div>
    <p>{{ t('v042.sharedJobs') }}</p>
    <section v-if="report.reasons.length" class="worksite-card">
      <h3>{{ t('v042.unemployment') }}</h3>
      <ul><li v-for="[reason, count] in report.reasons" :key="reason">{{ t('v042.reason.' + reason) }} · {{ n(count) }}</li></ul>
    </section>
  </div>
</template>
