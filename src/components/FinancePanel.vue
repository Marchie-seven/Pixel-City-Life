<script setup lang="ts">
import {employmentReport} from '../game/systems/employment'
import LifeStats from './LifeStats.vue'
import {computed} from 'vue'
import {requests,decide} from '../game/systems/recovery'
const emit=defineEmits<{changed:[]}>()
function review(id:string,n:number,approve:boolean){
  decide(props.state,id,n,approve)
  emit('changed')
}
import type { GameState } from '../types/game'
import { contentT,gold,t } from '../i18n'
import { claimKey,total } from '../game/systems/payroll'
import { professions,jobSites } from '../game/systems/residents'
import type {Valley} from '../game/engine'
const props=defineProps<{state:GameState;valley:Valley;tick:number}>()
const report=computed(()=>{
  const s=props.state,last=s.ledger.at(-1),units=s.units??{}
  void props.tick
  const hiring=employmentReport(props.valley).sites
  const employees=new Map<string,number>()
  const debts=new Map<string,number>()
  const roles=new Map<string,number>()
  let employed=0
  for(const p of Object.values(s.residents)){
    if(p.workplace && p.profession){
      employed++
      const key=claimKey(p.profession,p.workplace)
      employees.set(key,(employees.get(key)??0)+1)
    }
    const a=p.account
    for(const [key,v] of Object.entries(a?.arrears??{})) debts.set(key,(debts.get(key)??0)+v)
    for(const [key,v] of Object.entries(a?.roleDebt??{})) roles.set(key,(roles.get(key)??0)+v)
    const legacy=total(a?.arrears)-total(a?.roleDebt)
    if(legacy>0) roles.set('legacy|legacy',(roles.get('legacy|legacy')??0)+legacy)
  }
  const sites=new Map(s.buildings.map(b=>[(!b.construction && (b.kind.endsWith('town-infirmary')||s.content.buildings.find(d=>d.id===b.kind)?.art==='school')?'public:':'site:')+b.uid,b]))
  const options=professions.map(role=>({role,sites:new Set(jobSites(s,role).map(b=>b.uid))}))
  let funds=0,income=0,expenses=0,owed=0,history=0,publicDebt=0
  const lines:{issue?:string;key:string;name:string;debt:number;stats:Record<string,number>}[]=[]
  for(const key of new Set([...sites.keys(),...Object.keys(units),...debts.keys(),...employees.keys()])){
    const b=sites.get(key),u=units[key],debt=debts.get(key)??0
    const def=b&&s.content.buildings.find(d=>d.id===b.kind)
    const hired=employees.get(key)??0
    history+=Math.max(u?.history??0,debt)
    owed+=debt
    if(key.startsWith('public:')){
      publicDebt+=debt
      const uid=key.slice(7),row=last?.production?.industries[uid],position=hiring.get(uid)
      const wages=u?.wages??0,maintenance=row?.expenses??0,receipts=row?.income??0
      const cost=wages+maintenance
      const name=t('finance.public')+' · '+(b?(b.name||contentT(s.content,'buildings',b.kind,'name'))+' ('+b.x+', '+b.y+')':uid)
      lines.push({key,name,debt,stats:{cash:s.gold,income:receipts,cost,maintenance,wages,net:receipts-cost,debt,history:u?.history??0,loan:0,hired,seats:(def?.jobs??0)*(b?.level??0),capacity:position?.capacity??0,extra:position?.extra??0}})
      continue
    }
    if(!key.startsWith('site:')){ if(key!=='escrow')publicDebt+=debt;continue }
    const jobs=options.filter(o=>b&&o.sites.has(b.uid)&&claimKey(o.role,b.uid)===key)
    if(!u?.loan&&!jobs.length&&!debt&&!u?.history&&!u?.balance&&!u?.income&&!u?.wages)continue
    const wages=u?.wages??0, receipts=u?.income??0
    const cost=(last?.production?.industries[key.slice(5)]?.expenses??0)+wages
    // Internal feed payments remain visible on both unit statements.
    const internal=last?.production?.industries[key.slice(5)]?.direct??0
    funds+=u?.balance??0;income+=receipts-internal;expenses+=cost-internal
    const name=b?(b.name||contentT(s.content,'buildings',b.kind,'name'))+' ('+b.x+', '+b.y+')':key.slice(5)
    const position=b&&hiring.get(b.uid)
    const capacity=position?.capacity??0,extra=position?.extra??0
    const missing=def?.operation==='recipe' ? Object.entries(def.input)
      .filter(([item,qty])=>(s.bag[item]??0)<qty)
      .map(([item,qty])=>contentT(s.content,'items',item,'name')+' '+(s.bag[item]??0)+'/'+qty) : []
    const issue=missing.length?'本批原料不足 · '+missing.join(' · '):position?.reason&&position.reason!=='full'?t('v042.reason.'+position.reason):undefined
    lines.push({key,name,debt,issue,stats:{...(def?.operation==='recipe'?{seats:def.jobs*(b?.level??1)}:{}),loan:u?.loan?.remaining??0,funds:u?.balance??0,capital:u?.capital??0,maintenance:u?.maintenance??0,purchases:last?.production?.industries[key.slice(5)]?.purchases??0,needed:position?.needed??0,income:receipts,cost,net:receipts-cost,wages,debt,history:Math.max(u?.history??0,debt),startup:u?.startup??0,transfer:u?.transfer??0,hired,capacity,extra}})
  }
  lines.sort((a,b)=>b.debt-a.debt)
  const breakdown=[...roles].map(([key,amount])=>{
    const [id,role]=key.split('|')
    return {key,amount,name:lines.find(l=>l.key===id)?.name??t(id==='public'?'finance.public':'finance.legacy'),role:role==='legacy'?t('finance.legacy'):t('living.role.'+role)}
  })
  const treasury={cash:s.gold,income:last?.income??0,cost:last?.expenses??0,net:(last?.income??0)-(last?.expenses??0),publicDebt}
  return {requests:requests(s),treasury,city:{loan:Object.values(units).reduce((n,u)=>n+(u.loan?.remaining??0),0),funds,income,cost:expenses,net:income-expenses,debt:owed,history,hired:employed,idle:s.population-employed},lines,breakdown}
})
const format=(key:string,value:number)=>['seats','idle','hired','capacity','extra','needed'].includes(key)?value:(value<0?'−':'')+gold(Math.abs(value))
</script>
<template>
  <section class="worksite-card finance">
    <p v-if="state.rail">铁路累计 · 票款 {{state.rail.income}} · 运费 {{state.rail.freight}} · 运行支出 {{state.rail.expenses}} · 净额 {{state.rail.income+state.rail.freight-state.rail.expenses}}</p>
    <h3>{{t('finance.title')}}</h3>
    <LifeStats :tick="tick" :state="state" />
    <p>{{t('finance.rules')}}</p>
    <template v-for="(items,key) in {public:report.treasury,city:report.city}" :key="key">
      <strong>{{t('finance.'+key)}}</strong>
      <dl class="migration-facts"><div v-for="(v,k) in items" :key="k"><dt>{{t('finance.'+k)}}</dt><dd>{{format(k,v)}}</dd></div></dl>
    </template>
    <p v-for="line in report.breakdown" :key="line.key">{{line.name}} · {{line.role}} · {{gold(line.amount)}}</p>
    <details v-for="line in report.lines" :key="line.key">
      <summary>{{line.name}} <strong v-if="report.requests.get(line.key.slice(5))?.amount && !['declined','today','ceiling'].includes(report.requests.get(line.key.slice(5))?.blocked??'')"> · {{t('ops.request',{n:report.requests.get(line.key.slice(5))!.amount})}}</strong> · {{t('finance.debt')}} {{gold(line.debt)}}</summary>
      <p v-if="line.issue">{{line.issue}}</p>
      <template v-for="id in [line.key.slice(5)]" :key="id">
        <p v-if="state.units?.[line.key]?.loan">{{t('ops.contract',{day:state.units[line.key].loan!.issued,n:state.units[line.key].loan!.principal,left:state.units[line.key].loan!.remaining})}}</p>
        <details v-if="state.units?.[line.key]?.loan?.payments.length"><summary>{{t('ops.payments')}}</summary>
          <p v-for="p in state.units[line.key].loan!.payments" :key="p.day">{{t('ops.repaid',{day:p.day,n:p.amount})}}</p>
        </details>
        <template v-for="r in [report.requests.get(id)]" :key="id">
          <div v-if="r" class="worksite-card">
            <p>{{t('ops.estimate', {...r})}}</p>
            <p v-if="r.debt">{{t('ops.arrears')}}</p>
            <p v-if="r.balance<r.wages+r.debt">{{t('ops.payShort')}}</p>
            <p v-if="r.missing">{{t('ops.noInput')}}</p>
            <template v-if="r.gap">
              <p v-if="r.amount<r.gap && r.amount && r.blocked!=='ceiling'">{{t('ops.partial',{n:r.amount,left:r.gap-r.amount})}}</p>
              <p>{{t('ops.limit',{n:r.limit})}}</p>
              <p v-if="r.blocked">{{t('ops.'+r.blocked)}}</p>
              <div v-if="r.blocked!=='today'&&r.blocked!=='declined'" class="button-row">
                <button class="button primary" :disabled="!!r.blocked" @click="review(id,r.amount,true)">{{t('ops.approve')}}</button>
                <button class="button" @click="review(id,r.amount,false)">{{t('ops.reject')}}</button>
              </div>
            </template>
          </div>
        </template>
      </template>
      <LifeStats :tick="tick" :state="state" :site="line.key.slice(5)" />
      <dl class="migration-facts"><div v-for="(v,k) in line.stats" :key="k"><dt>{{t('finance.'+k)}}</dt><dd>{{format(k,v)}}</dd></div></dl>
    </details>
  </section>
</template>
<style scoped>
.finance details{border-top:1px dashed #ac895d;padding:8px 0}
.finance summary{cursor:pointer;font-weight:bold}
.finance dd{overflow-wrap:anywhere}
</style>
