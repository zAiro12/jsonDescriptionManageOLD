import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/jsonDescriptionManage/' : './',
  plugins: [
    vue(),
    vueJsx(),
    vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              test: /node_modules\/(?:@codemirror\/view|@codemirror\/state|@codemirror\/commands)/,
              name: 'codemirror-core',
            },
            {
              test: /node_modules\/(?:@codemirror\/language|@codemirror\/lang-markdown|@lezer\/)/,
              name: 'codemirror-language',
            },
            {
              test: /node_modules\/(?:@codemirror\/theme-one-dark|@codemirror\/autocomplete|@codemirror\/lint)/,
              name: 'codemirror-addons',
            },
            {
              test: /node_modules\/vue-codemirror/,
              name: 'vue-codemirror',
            },
          ],
        },
      },
    },
  },
})
