// Run with Node 22 after installing dependencies in apps/aye-frontend.
// Vite only reads the app sources. Rebuild the two standalone preview assets
// with  node docs/prototype/aye-studio/deploy-src/build.mjs
import { appendFile, readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const app = resolve(here, '../../../../apps/aye-frontend')
const dependency = id => import(pathToFileURL(resolve(app, 'node_modules', id)))
const { build } = await dependency('vite/dist/node/index.js')
const { default: react } = await dependency('@vitejs/plugin-react/dist/index.js')
const entry = await readFile(resolve(app, 'src/main.tsx'), 'utf8')
const theme = entry.match(/function readComponentTheme\(\)[\s\S]+?function AntdThemeBridge[\s\S]*?\n\}/)?.[0]
if (!theme) throw Error('Check the application theme bridge in src/main.tsx')

const replaced = new Set(['@/api/deployApi', '@/store/useHostStore', '@/store/useHostMetricsStore', './siteProfiles'])
const offline = {
  name: 'aye-deployment-preview',
  enforce: 'pre',
  resolveId(id) {
    if (id === 'preview-theme') return resolve(here, 'virtual-theme.tsx').replaceAll('\\', '/')
    if (replaced.has(id)) return resolve(here, 'offline.ts').replaceAll('\\', '/')
    if (id.startsWith('@/')) return this.resolve(resolve(app, 'src', id.slice(2)).replaceAll('\\', '/'))
  },
  load(id) {
    if (id === resolve(here, 'virtual-theme.tsx').replaceAll('\\', '/')) return `
      import React, {useState,useEffect} from 'react'
      import {ConfigProvider,theme} from 'antd'
      ${theme}
      export {AntdThemeBridge}
    `
  },
  transform(src, id) {
    if (id.endsWith('/CollectionTools.tsx')) {
      return src.replace('localStorage.getItem(key)', 'window.frameElement.studio.memory.view')
        .replace('localStorage.setItem(key, next)', 'window.frameElement.studio.memory.view = next')
    }
  },
  moduleParsed({ id }) {
    if (/\/src\/(api|store)\/|\/siteProfiles\.ts$|\/node_modules\/axios\//.test(id)) {
      throw Error('Unexpected dependency in offline preview: ' + id)
    }
  },
}

const output = await build({
  configFile: false,
  root: app,
  publicDir: false,
  plugins: [offline, react()],
  resolve: { dedupe: ['react', 'react-dom', 'react-router-dom', 'antd', 'lucide-react'] },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    target: 'es2020',
    lib: { entry: resolve(here, 'preview.tsx'), name: 'AyeDeployment', formats: ['iife'], fileName: () => 'deploy-runtime.js' },
    outDir: resolve(here, '..'),
    emptyOutDir: false,
    rollupOptions: { output: { assetFileNames: 'deployment.css' } },
  },
})

// Keep the bundle portable, including the original notices of its libraries.
const chunks = [output].flat().flatMap(o => o.output).filter(o => o.type === 'chunk')
const roots = new Set()
for (const chunk of chunks) {
  for (const id of Object.keys(chunk.modules)) {
    const root = id.match(/^([^\0]*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]
    if (root) roots.add(root)
  }
}
const notices = await readFile(resolve(app, '../../THIRD_PARTY_NOTICES.md'), 'utf8')
const legal = [
  await readFile(resolve(app, '../../LICENSE'), 'utf8'),
  'DeepSeek Harness\n' + notices.split('```text')[1].split('```')[0].trim(),
]
for (const dir of [...roots].sort()) {
  const { name, version, license } = JSON.parse(await readFile(resolve(dir, 'package.json'), 'utf8'))
  const file = (await readdir(dir)).find(f => /^licen[sc]e(\.(md|txt))?$/i.test(f))
  // icons-svg is distributed by the same ant-design-icons monorepo.
  const path = file ? resolve(dir, file) : name === '@ant-design/icons-svg'
    ? resolve(app, 'node_modules/@ant-design/icons/LICENSE') : null
  if (!path) console.warn('No separate license:', name, license)
  const terms = path ? await readFile(path, 'utf8') : license
  legal.push(name + ' ' + version + '\n' + terms.trim())
}
const text = legal.join('\n\n').replaceAll('*/', '* /').replace(/\r\n/g, '\n')
await appendFile(resolve(here, '../deploy-runtime.js'), '\n/*!\n' + text + '\n*/\n')
