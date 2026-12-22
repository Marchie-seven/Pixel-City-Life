import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './',
  plugins: [vue()],
  build: {
    chunkSizeWarningLimit: 1550,
    rollupOptions: { input: ['index.html','mayor.html','city.html'], output: { manualChunks(id) {
      if (id.includes('/node_modules/phaser/')) return 'phaser'
    } } },
  },
})
