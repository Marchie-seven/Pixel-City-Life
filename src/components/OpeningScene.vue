<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { t } from '../i18n'
import { IntroArt, introFrame, INTRO_LENGTH } from '../game/art/intro'
const props = defineProps<{ name: string; volume: number }>()
const emit = defineEmits<{ done: [] }>()
const canvas = ref<HTMLCanvasElement>()
const focus = ref<HTMLButtonElement>()
const music = new Audio(import.meta.env.BASE_URL + 'assets/valley-theme.wav')
const shot = ref(0)
const chapter = ref(false)
let frame = 0
let start = 0
const artist = new IntroArt()
function animate(now: number) {
  start ||= now
  const elapsed = now - start
  const g = canvas.value?.getContext('2d')
  if (g) artist.draw(g, elapsed)
  shot.value = introFrame(elapsed).index
  chapter.value = elapsed >= 35400
  if (elapsed >= INTRO_LENGTH) emit('done')
  else frame = requestAnimationFrame(animate)
}
onMounted(() => { focus.value?.focus(); music.volume = props.volume; music.playbackRate = .86; void music.play().catch(() => {}); frame = requestAnimationFrame(animate) })
onUnmounted(() => { cancelAnimationFrame(frame); music.pause() })
</script>
<template>
  <Teleport to="body">
    <div class="opening-frame" role="dialog" aria-modal="true" :aria-label="t('alpha.intro')">
      <div class="opening-film">
        <canvas ref="canvas" width="448" height="220" aria-hidden="true"></canvas>
        <div v-if="chapter" class="opening-chapter"><h2>{{ t('alpha.chapter') }}</h2><p>{{ t('alpha.beginning') }}</p></div>
        <div :style="{ visibility: chapter ? 'hidden' : 'visible' }" :key="shot" class="opening-caption"><strong>{{ t('alpha.sceneTitle.' + shot) }}</strong><p>{{ t('alpha.sceneLine.' + shot, { village: props.name }) }}</p></div>
      </div>
      <div class="opening-controls"><span>{{ t('alpha.sceneProgress', { count: shot + 1 }) }}</span><div class="button-row"><button class="button" @click="music.paused ? music.play().catch(() => {}) : music.pause()">{{ t('alpha.soundtrack') }}</button><button ref="focus" class="button" @click="emit('done')">{{ t('alpha.skip') }}</button></div></div>
    </div>
  </Teleport>
</template>
