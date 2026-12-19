<script setup lang="ts">
import { computed } from 'vue'
import type { Valley } from '../game/engine'
import { employmentReport } from '../game/systems/employment'
import { professionTerms } from '../game/systems/career'
import { homeValue, listingPrice } from '../game/systems/residentEconomy'
import { housingSummary, homeCapacity } from '../game/systems/housing'
import { gold, n, t, contentT } from '../i18n'

const props = defineProps<{ valley: Valley; tick:number }>()
const emit = defineEmits<{ residents: [] }>()
const report = computed(() => { void props.tick; return employmentReport(props.valley) })
const finances=computed(()=>{
  const s=props.valley.state, c=s.counters
  const capacity=housingSummary(s).total
  const homes=s.buildings.filter(b=>homeCapacity(s,b))
  const occupied=new Set(Object.values(s.homes))
  const people=Object.values(s.residents)
  const average=homes.reduce((n,b)=>n+homeValue(s,b,capacity),0)/Math.max(1,homes.length)
  const stats={
    unemployed:n(report.value.total-report.value.active),
    balance:gold(people.reduce((n,p)=>n+(p.account?.savings??0),0)),
    owed:gold(people.reduce((n,p)=>n+Object.values(p.account?.arrears??{}).reduce((a,b)=>a+b,0),0)),
    payroll:gold((c.publicPay??0)+(c.sitePay??0)+(c.privatePay??0)),
    publicPay:gold(c.publicPay??0), sitePay:gold(c.sitePay??0), privatePay:gold(c.privatePay??0),
    spending:gold(c.spending??0), average:gold(Math.round(average)), vacant:n(homes.filter(b=>!occupied.has(b.uid)).length),
    sales:n(c.homeSales??0), receipts:gold(c.saleRevenue??0), orders:n(s.buildings.filter(b=>b.owner&&b.construction).length)
  }
  const offers=homes.filter(b=>b.forSale).map(b=>({b,price:listingPrice(s,b,capacity)})).filter(o=>o.price)
  return {stats,offers}
})
</script>

<template>
  <div class="employment-panel">
    <div class="subheading">
      <h3>{{ t('v042.employmentRate', { rate: n(report.total ? Math.round(report.active * 100 / report.total) : 0) }) }}</h3>
      <button class="button" @click="emit('residents')">{{ t('living.residents') }}</button>
    </div>
    <p>{{ t('v042.employmentSummary', { working: n(report.active), total: n(report.total) }) }}</p>
    <p>{{ t('v042.wageSource') }}</p>
    <details class="worksite-card" open>
      <summary>{{t('house.overview')}}</summary>
      <dl class="migration-facts"><div v-for="(value,key) in finances.stats" :key="key"><dt>{{t('house.'+key)}}</dt><dd>{{value}}</dd></div></dl>
      <p v-for="{b,price} in finances.offers" :key="b.uid">{{t('house.offer')}} · {{contentT(valley.state.content,'buildings',b.kind,'name')}} ({{b.x}}, {{b.y}}) · {{gold(price)}}</p>
    </details>
    <p>{{t('v042.slotHelp')}}</p>
    <div class="industry-table" style="overflow-x:auto"><table>
      <thead><tr>
        <th scope="col">{{ t('living.profession') }}</th>
        <th scope="col">{{ t('v042.wageColumn') }}</th>
        <th scope="col">{{ t('v042.workers') }}</th>
        <th scope="col">{{ t('v042.capacity') }}</th>
        <th scope="col">{{t('finance.needed')}}</th>
        <th scope="col">{{t('finance.capacity')}}</th>
        <th scope="col">{{ t('v042.vacancies') }}</th>
      </tr></thead>
      <tbody><tr v-for="row in report.byRole" :key="row.role">
        <th scope="row">{{ t('living.role.' + row.role) }}</th>
        <td>{{ gold(professionTerms[row.role].wage) }}</td>
        <td>{{ n(row.workers) }}</td>
        <td>{{ n(row.capacity) }}</td>
        <td>{{n(row.needed)}}</td>
        <td>{{n(row.affordable)}}</td>
        <td>{{ n(row.vacancies) }}</td>
      </tr></tbody>
    </table></div>
    <details class="worksite-card"><summary>{{t('v042.restrictions')}}</summary>
      <template v-for="row in report.byRole" :key="row.role">
        <p v-for="[key,count] of row.limited" :key="key">{{t('living.role.'+row.role)}} × {{count}} · {{t(key==='full'?'v042.lowDemand':'v042.reason.'+key)}}</p>
      </template>
    </details>
    <p>{{ t('v042.sharedJobs') }}</p>
    <section v-if="report.reasons.length" class="worksite-card">
      <h3>{{ t('v042.unemployment') }}</h3>
      <ul><li v-for="[reason, count] in report.reasons" :key="reason">{{ t('v042.reason.' + reason) }} · {{ n(count) }}</li></ul>
    </section>
  </div>
</template>
