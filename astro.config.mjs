// @ts-check
import svelte from '@astrojs/svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://ramarket.pages.dev',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  i18n: {
    defaultLocale: 'zh-Hant',
    locales: ['zh-Hant', 'ja', 'en'],
    routing: { prefixDefaultLocale: false },
  },
  integrations: [svelte()],
  vite: {
    plugins: [tailwindcss()],
    build: { assetsInlineLimit: 0, sourcemap: false },
  },
  devToolbar: { enabled: false },
});
