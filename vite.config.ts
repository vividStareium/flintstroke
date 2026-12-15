import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: {target:'es2023',chunkSizeWarningLimit: 4500,
    rolldownOptions:{input:{main:'index.html',tutorial:'tutorial.html'}}},
  worker: {format: 'es'},
})
