<script setup lang="ts">
import {census} from '../game/systems/districtLabor'
import {ref,onMounted} from 'vue'
import {actorSprite} from '../game/art/sprites'
import type {GameState} from '../types/game'
const props=defineProps<{state:GameState}>()
defineEmits<{map:[];leave:[]}>()
const room=ref<HTMLCanvasElement>()
const name=props.state.realm?.places.find(p=>p.id===props.state.realm?.office)?.name
onMounted(()=>{
 const g=room.value!.getContext('2d')!
 g.imageSmoothingEnabled=false
 const box=(c:string,x:number,y:number,w:number,h:number)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
 const trim=(x:number,y:number,w:number,h:number)=>{
   box('#382d32',x,y,w,h);box('#ab7045',x+1,y+1,w-2,h-2);box('#f1bb70',x+1,y+1,w-2,1)
   box('#714638',x+3,y+3,w-6,h-6)
 }
 box('#302e32',0,0,300,154)
 box('#d5b27f',6,5,288,64)
 for(let i=0;i<24;i++)box('#c5a06d',6+i*12,5,1,64)
 for(let j=0;j<10;j++)for(let i=-1;i<8;i++){
   const x=6+i*38+(j%2)*19,y=68+j*9
   box(['#936041','#ac734a','#a36a48'][(i+1+j*5)%3],x,y,37,8);box('#c58a59',x,y,37,1)
 }
 for(const x of [0,294])box('#433636',x,0,6,154)
 trim(5,58,290,11)
 for(const x of [70,204]){
   trim(x,11,27,41)
   box('#89bdc5',x+3,14,21,34);box('#f8dda0',x+3,31,21,17)
   for(let j=0;j<6;j++)box('#78915e',x+3+j*3,40-j%3*3,5,8+j%3*3)
   box('#724337',x+12,13,3,36);box('#724337',x+2,30,23,2)
   for(const dx of [-3,23]){box('#813e39',x+dx,8,7,46);box('#b45942',x+dx,9,3,42);box('#efc46e',x+dx,36,7,3)}
 }
 for(const x of [16,247]){
   trim(x,14,37,59)
   for(let j=0;j<3;j++){
     for(let k=0;k<7;k++){
       const y=31+j*15,h=8+(k+j*2)%5
       box(['#a7463e','#436159','#fcce87','#598697'][(j+k)%4],x+5+k*4,y-h,3,h)
       box('#ead199',x+5+k*4,y-4,3,1)
     }
     box('#d09554',x+3,31+j*15,31,2)
   }
   trim(x+3,63,31,8);box('#ecc073',x+16,66,5,2)
 }
 trim(111,9,78,43);box('#daba80',115,13,70,35)
 for(let i=0;i<34;i++){
   box('#74915e',119+i*2,22+Math.round(5*Math.sin(i*.31)),2,12+i%4)
   box('#6e9da3',117+i*2,30+Math.round(6*Math.cos(i*.22)),2,3)
 }
 for(const x of [126,163,173])box('#a54735',x,x%7+23,4,4)
 box('#723735',83,80,134,61);box('#cc9356',85,82,130,57);box('#973e34',87,84,126,53)
 for(let i=0;i<14;i++)box('#f1ba6e',90+9*i,135,4,2)
 trim(133,56,34,32);box('#275556',137,60,26,19)
 trim(101,78,98,24);trim(97,70,106,17)
 for(const x of [106,165]){trim(x,87,29,12);box('#e9bc6e',x+12,91,5,2)}
 box('#fae7ae',138,74,26,10);box('#89845c',143,76,13,1);box('#89845c',143,79,17,1)
 box('#504139',114,72,9,6);box('#f1bd58',117,58,3,16);box('#427468',110,58,17,8);box('#ffe4a2',110,65,17,2)
 for(const x of [46,250]){
   trim(x-5,104,12,14)
   for(let i=0;i<11;i++)box(i%2?'#6a9853':'#34644c',x+Math.round(Math.sin(i*2)*9)-3,83+i*2,8,6)
 }
 g.drawImage(actorSprite('up',0,'#748f91',true),139,103)
 box('#402e29',127,145,46,9);box('#efd5a1',128,146,44,2)
})
</script>
<template>
<section class="chamber">
<h3>{{name}} · 镇长办公室</h3>
<small v-for="row in census(state).filter(p=>p.id===state.realm?.office||p.out||p.incoming)" :key="row.id">{{row.name}} · 户籍 {{row.registered}} · 常住 {{row.present}} · 外派 {{row.out}} · 外来在岗 {{row.incoming}}</small>
<div class="room">
<canvas width="300" height="154" ref="room" aria-label="钟楼办公室，桌前是行政地图，下方是出口"/>
<button class="button primary desk" @click="$emit('map')">行政全图</button>
<button class="button exit" @click="$emit('leave')">离开办公室</button>
</div>
<p>财政 {{state.gold.toLocaleString()}} 金币　·　在建 {{state.buildings.filter(b=>b.construction).length}} 项　·　按 Esc 返回</p>
</section>
</template>
<style scoped>
.chamber{text-align:center}.room{position:relative;margin:12px 0}
canvas{display:block;width:100%;image-rendering:pixelated}
.room button{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;border:2px solid #efcd8c;box-shadow:0 3px #36282b88}
.desk{top:28%}.exit{bottom:0}
</style>
