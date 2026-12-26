<script setup lang="ts">
import Phaser from 'phaser'
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { ValleyScene, type SceneHooks } from '../game/scenes/ValleyScene'
import { t } from '../i18n'

const props = defineProps<{ hooks: SceneHooks; film: boolean }>()
const mount = ref<HTMLDivElement>()
let game: Phaser.Game | undefined
let observer: ResizeObserver | undefined
onMounted(() => {
  const parent = mount.value
  if (!parent) return
  game = new Phaser.Game({
    type: Phaser.CANVAS, parent, scene: new ValleyScene(props.hooks), pixelArt: true, antialias: false,
    scale: { mode: Phaser.Scale.RESIZE, width: parent.clientWidth, height: parent.clientHeight },
    input: { keyboard: false, gamepad: false, touch: true, mouse: { preventDefaultWheel: true } },
    banner: false,
  })
  observer = new ResizeObserver(() => {
    if (parent.clientWidth && parent.clientHeight) game?.scale.resize(parent.clientWidth, parent.clientHeight)
  })
  observer.observe(parent)
})
watch(() => props.film, active => {
  if (active) game?.loop.sleep()
  else game?.loop.wake()
})
onUnmounted(() => { observer?.disconnect(); if(game){game.loop.wake();game.destroy(true);game=undefined} })
</script>

<template><div ref="mount" class="world-canvas" role="group" :aria-label="t('hud.canvas')"></div></template>

