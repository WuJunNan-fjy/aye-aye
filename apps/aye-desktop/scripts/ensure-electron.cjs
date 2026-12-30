const { existsSync, readFileSync } = require('node:fs')
const { join } = require('node:path')
const { spawnSync } = require('node:child_process')

// pnpm 安装时 electron 的 postinstall 可能被跳过（--ignore-scripts / 构建脚本白名单 /
// GitHub 下载失败）。此时 node_modules/electron 只有 JS 壳，没有 path.txt + dist，
// electron-vite 启动会抛 "Electron uninstall"。这里在 dev/build 前自愈。
const electronDir = join(__dirname, '..', 'node_modules', 'electron')
const pathTxt = join(electronDir, 'path.txt')

let ready = false
try {
  if (existsSync(pathTxt)) {
    const binary = readFileSync(pathTxt, 'utf8').trim()
    ready = !!binary && existsSync(join(electronDir, 'dist', binary))
  }
} catch { /* 文件损坏按缺失处理 */ }

if (ready) process.exit(0)

console.log('[ensure-electron] 缺少 Electron 二进制，正在重新下载…')
const mirror = process.env.ELECTRON_MIRROR || 'https://npmmirror.com/mirrors/electron/'
const result = spawnSync(process.execPath, [join(electronDir, 'install.js')], {
  cwd: electronDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    ELECTRON_MIRROR: mirror,
    npm_config_electron_mirror: mirror,
  },
})

if (result.error || result.status !== 0) {
  console.error(
    '[ensure-electron] 下载 Electron 二进制失败。\n' +
    `  镜像：${mirror}\n` +
    '  可设置 ELECTRON_MIRROR 指向可用镜像后重试，或检查网络后重新执行 pnpm install。'
  )
  process.exit(result.status || 1)
}

console.log('[ensure-electron] Electron 二进制已就绪')
