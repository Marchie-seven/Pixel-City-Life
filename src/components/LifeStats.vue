<script setup lang="ts">
import {computed} from 'vue'
import type {GameState,Resources} from '../types/game'
import {t,contentT} from '../i18n'
import {foods} from '../game/systems/supply'
import {ranches} from '../data/husbandry'
import {seasonOf} from '../game/systems/calendar'
const props=defineProps<{state:GameState;site?:string;tick:number}>()
const livestock=['egg','milk','wool','chicken-meat','beef','mutton','pork']
const report=computed(()=>{
  void props.tick
  const s=props.state,p=s.ledger.at(-1)?.production,c=s.counters
  const sum=(row:Resources={},ids=foods)=>ids.reduce((n,id)=>n+(row[id]??0),0)
  const pens=Object.values(s.ecology?.pens??{})
  const herd=s.ecology?.animals.filter(a=>a.pen).length??0
  const made=sum(p?.produced),used=sum(p?.consumed)
  return {stock:sum(s.bag),fish:s.bag.fish??0,caught:p?.produced.fish??0,made,rations:c.rations??0,meals:c.meals??0,mealCosts:c.mealCosts??0,used,net:made-used,imports:sum(p?.imports),exports:sum(p?.exports),delta:sum(s.ledger.at(-1)?.changes),other:sum(s.ledger.at(-1)?.changes)-(made-used-sum(p?.exports)+sum(p?.imports)),wood:s.bag.wood??0,heat:c.heating??0,
    feed:pens.reduce((n,b)=>n+b.feed,0),fed:pens.reduce((n,b)=>n+b.lastUsed,0),spent:c.spending??0,
    wild:(s.ecology?.animals.length??0)-herd,herd,products:sum(p?.produced,livestock),
    hungry:c.hungry??0,cold:c.cold??0,short:pens.filter(b=>b.short).length}
})
const pen=computed(()=>{
  void props.tick
  return props.state.ecology?.pens[props.site??'']
})
const goods=computed(()=>{
  void props.tick
  return Object.entries(props.state.logistics.provenance).filter(([,v])=>v[props.site!]).map(([id,v])=>contentT(props.state.content,'items',id,'name')+' × '+v[props.site!]).join(' · ')
})
</script>
<template>
  <details v-if="!site" open>
    <summary>{{ t('life.title') }}</summary>
    <p>{{ t(seasonOf(state.day)==='Winter'?'life.closed':'life.open') }}</p>
    <dl class="migration-facts"><div v-for="(n,id) in report" :key="id"><dt>{{t('life.'+id)}}</dt><dd :style="n&&['hungry','cold','short'].includes(id)?'color:#ac3734':''">{{n}}</dd></div></dl>
  </details>
  <template v-else>
    <p v-if="pen">{{t('life.herd')}} {{state.ecology?.animals.filter(a=>a.pen===site).length}} / {{ranches[pen.kind].capacity}} · {{t('life.feed')}} {{pen.feed}} · {{t('life.cost')}} {{pen.lastCost}} · {{t(pen.short?'life.low':pen.cared===state.day?'life.done':'life.wait')}}</p>
    <p v-if="goods">{{goods}}</p>
  </template>
</template>
