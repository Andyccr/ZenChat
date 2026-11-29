import { copyFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const rootDir = fileURLToPath(new URL('.', import.meta.url))
const pagesBase = process.env.GITHUB_PAGES === 'true' ? '/ZenChat/' : '/'

export default defineConfig({
  root: fileURLToPath(new URL('./src', import.meta.url)),
  publicDir: fileURLToPath(new URL('./public', import.meta.url)),
  envDir: rootDir,
  base: pagesBase,
  build: {
    target: 'es2022',
    sourcemap: false,
    cssCodeSplit: false,
    modulePreload: { polyfill: false },
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
  },
  plugins: [
    {
      name: 'spa-github-pages-fallback',
      closeBundle() {
        const index = fileURLToPath(new URL('./dist/index.html', import.meta.url))
        const fallback = fileURLToPath(new URL('./dist/404.html', import.meta.url))
        if (existsSync(index)) copyFileSync(index, fallback)
      },
    },
    {
      name: 'preload-default-signal',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(_html, ctx) {
          const bundle = ctx.bundle
          if (!bundle) return
          const tags = []
          for (const item of Object.values(bundle)) {
            if (item.type !== 'chunk' || item.isEntry) continue
            const torrent = item.code.includes('torrent tracker')
            const shared = item.fileName.includes('strategy-')
            if (!torrent && !shared) continue
            tags.push({
              tag: 'link',
              attrs: {
                rel: 'modulepreload',
                crossorigin: true,
                href: `${pagesBase}${item.fileName}`,
              },
              injectTo: 'head' as const,
            })
          }
          return tags
        },
      },
    },
  ],
  test: {
    environment: 'node',
    root: rootDir,
    include: ['src/**/*.test.ts'],
  },
})
