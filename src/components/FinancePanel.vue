<script setup lang="ts">
import { fishery } from '../data/fishing'
import { isPen } from '../data/husbandry'
import LifeStats from './LifeStats.vue'
import { computed } from 'vue'
import type { GameState } from '../types/game'
import { contentT,gold,t } from '../i18n'
import { hiringPlan,payer,total } from '../game/systems/payroll'
import { professions,jobSites } from '../game/systems/residents'
import { professionTerms } from '../game/systems/career'
const props=defineProps<{state:GameState}>()
const report=computed(()=>{
  const s=props.state,last=s.ledger.at(-1),units=s.units??{}
  const budget=hiringPlan(s)
  const employees=new Map<string,number>()
  const debts=new Map<string,number>()
  const roles=new Map<string,number>()
  let employed=0
  for(const p of Object.values(s.residents)){
    if(p.workplace && p.profession){
      employed++
      const key=payer(p.profession,p.workplace)
      employees.set(key,(employees.get(key)??0)+1)
    }
    const a=p.account
    for(const [key,v] of Object.entries(a?.arrears??{})) debts.set(key,(debts.get(key)??0)+v)
    for(const [key,v] of Object.entries(a?.roleDebt??{})) roles.set(key,(roles.get(key)??0)+v)
    const legacy=total(a?.arrears)-total(a?.roleDebt)
    if(legacy>0) roles.set('legacy|legacy',(roles.get('legacy|legacy')??0)+legacy)
  }
  const sites=new Map(s.buildings.map(b=>['site:'+b.uid,b]))
  const options=professions.map(role=>({role,sites:new Set(jobSites(s,role).map(b=>b.uid))}))
  let funds=0,income=0,expenses=0,owed=0,history=0,publicDebt=0
  const lines:{key:string;name:string;debt:number;stats:Record<string,number>}[]=[]
  for(const key of new Set([...sites.keys(),...Object.keys(units),...debts.keys(),...employees.keys()])){
    const b=sites.get(key),u=units[key],debt=debts.get(key)??0
    const def=b&&s.content.buildings.find(d=>d.id===b.kind)
    const hired=employees.get(key)??0
    history+=Math.max(u?.history??0,debt)
    owed+=debt
    if(!key.startsWith('site:')){ if(key!=='escrow')publicDebt+=debt;continue }
    const jobs=options.filter(o=>b&&o.sites.has(b.uid)&&payer(o.role,b.uid)===key)
    if(!jobs.length&&!debt&&!u?.history&&!u?.balance&&!u?.income&&!u?.wages)continue
    const wages=u?.wages??0, receipts=u?.income??0
    const cost=(last?.production?.industries[key.slice(5)]?.expenses??0)+wages
    // Internal feed payments remain visible on both unit statements.
    const internal=last?.production?.industries[key.slice(5)]?.direct??0
    funds+=u?.balance??0;income+=receipts-internal;expenses+=cost-internal
    const name=b?(b.name||contentT(s.content,'buildings',b.kind,'name'))+' ('+b.x+', '+b.y+')':key.slice(5)
    const slots=(def?.jobs??0)*(b&&(isPen(b.kind)||fishery(b.kind))?1:b?.level??0)
    const cheapest=Math.min(...jobs.map(j=>professionTerms[j.role].wage))
    const capacity=b&&jobs.length&&!b.construction&&b.condition>0&&!debt?Math.min(slots,Math.floor(((u?.days?u.average:(def?.revenue??0)*b.level)*.85+(u?.balance??0)/2)/cheapest)):0
    const extra=b&&jobs.length?Math.min(Math.max(0,slots-hired),Math.max(...jobs.map(j=>Math.floor(budget.available(b,j.role)/professionTerms[j.role].wage)))):0
    lines.push({key,name,debt,stats:{funds:u?.balance??0,income:receipts,cost,net:receipts-cost,wages,debt,history:Math.max(u?.history??0,debt),startup:u?.startup??0,transfer:u?.transfer??0,hired,capacity,extra}})
  }
  lines.sort((a,b)=>b.debt-a.debt)
  const breakdown=[...roles].map(([key,amount])=>{
    const [id,role]=key.split('|')
    return {key,amount,name:lines.find(l=>l.key===id)?.name??t(id==='public'?'finance.public':'finance.legacy'),role:role==='legacy'?t('finance.legacy'):t('living.role.'+role)}
  })
  const treasury={cash:s.gold,income:last?.income??0,cost:last?.expenses??0,net:(last?.income??0)-(last?.expenses??0),publicDebt}
  return {treasury,city:{funds,income,cost:expenses,net:income-expenses,debt:owed,history,hired:employed,idle:s.population-employed},lines,breakdown}
})
const format=(key:string,value:number)=>['idle','hired','capacity','extra'].includes(key)?value:(value<0?'−':'')+gold(Math.abs(value))
</script>
<template>
  <section class="worksite-card finance">
    <h3>{{t('finance.title')}}</h3>
    <LifeStats :state="state" />
    <p>{{t('finance.rules')}}</p>
    <template v-for="(items,key) in {public:report.treasury,city:report.city}" :key="key">
      <strong>{{t('finance.'+key)}}</strong>
      <dl class="migration-facts"><div v-for="(v,k) in items" :key="k"><dt>{{t('finance.'+k)}}</dt><dd>{{format(k,v)}}</dd></div></dl>
    </template>
    <p v-for="line in report.breakdown" :key="line.key">{{line.name}} · {{line.role}} · {{gold(line.amount)}}</p>
    <details v-for="line in report.lines" :key="line.key">
      <summary>{{line.name}} · {{t('finance.debt')}} {{gold(line.debt)}}</summary>
      <LifeStats :state="state" :site="line.key.slice(5)" />
      <dl class="migration-facts"><div v-for="(v,k) in line.stats" :key="k"><dt>{{t('finance.'+k)}}</dt><dd>{{format(k,v)}}</dd></div></dl>
    </details>
  </section>
</template>
<style scoped>
.finance details{border-top:1px dashed #ac895d;padding:8px 0}
.finance summary{cursor:pointer;font-weight:bold}
.finance dd{overflow-wrap:anywhere}
</style>
