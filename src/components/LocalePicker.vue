<script setup lang="ts">
import { Languages } from 'lucide-vue-next'
import { locales } from '../types/localization'
import { locale, setLocale, t } from '../i18n'
</script>

<template>
  <label class="locale-picker">
    <Languages :size="16" aria-hidden="true" />
    <select :value="locale" :aria-label="t('locale.label')" @change="setLocale(($event.target as HTMLSelectElement).value)">
      <option v-for="language in locales" :key="language" :value="language" :lang="language">{{ t('locale.' + language) }}</option>
    </select>
  </label>
</template>

