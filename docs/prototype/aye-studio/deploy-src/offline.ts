// These fixtures replace the network, host stores and IndexedDB at build time.
// Edited covers and manually added sites live only for this preview session.
export const studio = (window.frameElement as any).studio
const memory = studio.memory
const now = memory.started ??= Date.now()
const delay = () => new Promise(resolve => setTimeout(resolve, 160))
export const hosts = studio.hosts ?? ['prod-web-01', 'staging-02', 'dev-box'].map((name, i) => {
  const state = studio.hosts?.find(h => h.name === name)
  return {
    id: i + 1, name, address: '192.0.2.' + (10 + i),
    online: state?.online ?? (i === 0), cpu: state?.cpu ?? [24, 13, 8][i],
    mem: state?.mem ?? [56, 38, 24][i], age: state?.age ?? [0, 42, 180][i],
  }
})
const hostState = {
  currentHostId: hosts.find(h => h.name === studio.hostName)?.id ?? 1,
  hosts,
  serverStates: Object.fromEntries(hosts.map(h => [h.id, { status: h.online ? 'connected' : 'disconnected' }])),
  loadHosts: delay,
  selectHost(id: number) { hostState.currentHostId = id },
}
export const currentHostId = () => hostState.currentHostId
export const useHostStore = select => select(hostState)

const metrics = {
  byHost: Object.fromEntries(hosts.map(({ id, age, cpu, mem }) => [id, {
    ts: now - age * 60000, cpu, mem,
    spark: [16, 28, 16, 32, 13, 22, 21, 19, 28, 10, 12, 11, 13, 15, 9, cpu],
  }])),
  unsupported: false,
  load: delay,
}
export const useHostMetricsStore = select => select(metrics)

const projects = ['个人博客', '工作室官网', '文档中心', '图床服务', 'API 网关', '项目演示站']
const slugs = ['blog', 'studio', 'docs', 'img', 'api', 'demo']
const records = memory.profiles ??= projects.map((name, i) => ({
  id: String(i + 1), name, hostId: i % 3 + 1,
  scene: i + 6, url: 'https://' + slugs[i] + '.example.com/',
  pinned: i === 0, cover: '', savedAt: now - 4500000 * i,
}))
export const loadProfiles = async () => [...records]
export async function removeProfile(id: string) {
  const index = records.findIndex(record => record.id === id)
  if (index !== -1) records.splice(index, 1)
}
export async function saveProfile(record) {
  await removeProfile(record.id)
  records.push(record)
}

export const deployStages = [
  { id: 'select', title: '选择项目' }, { id: 'detect', title: '识别项目' },
  { id: 'prepare', title: '准备环境' }, { id: 'build', title: '构建打包' },
  { id: 'confirm', title: '确认产物' }, { id: 'upload', title: '上传服务器' },
  { id: 'verify', title: '启动与验证' },
]
const workspaces = projects.map((title, i) => ({
  title, id: i + 1, source: i % 2 ? 'git' : 'local', canonical_path: 'D:/projects/' + slugs[i],
  last_used_at: now - i * 23400000,
}))
export const listWorkspaces = async () => [...workspaces]
export const createWorkspace = async ({ path }) => ({
  id: 88, title: path.split('/').pop(), canonical_path: path, source: 'local',
})
export async function cloneGitWorkspace(url: string) {
  // Only derive a local demo name. Never contact a server or retain the URL.
  const name = url.trim().replace(/\/$/, '').split(/[/:]/).pop()?.replace(/\.git$/, '')
  if (!name) throw Error('请输入项目仓库地址')
  await delay()
  return { id: 89, title: name, canonical_path: 'D:/projects/' + name, source: 'git' }
}
export const bindWorkspace = delay
export const unbindWorkspace = delay

function makeRun(i: number, age: number) {
  const id = i + 1 + (3 - age) * 6
  const workspace = workspaces[i]
  const updatedAt = now - 480000 - i * 7210000 - age * 86400000
  const failed = (i === 4 && age === 0) || (i === 0 && age === 2)
  const summaries = [
    '已选择项目 ' + workspace.title, '检测到 Node.js 项目', '依赖安装完成',
    '构建完成，输出目录为 dist/', '已确认上传产物', '文件已上传至目标主机',
    failed ? '应用未在规定时间内返回响应' : '服务已启动，HTTP 200',
  ]
  const stages = Object.fromEntries(deployStages.map(({ id }, index) => [
    id, {
      ts: updatedAt - (6 - index) * 10000,
      summary: summaries[index],
      command: id === 'build' ? 'pnpm build' : undefined,
      status: failed && id === 'verify' ? 'failed' : 'done',
    },
  ]))
  return {
    id, stages, project: projects[i], workspaceId: i + 1, hostId: i % 3 + 1,
    sessionId: 'deploy-' + id, hasSession: true, active: false, currentStage: 'verify',
    artifact: { localPath: 'dist/' + slugs[i] + '.zip', size: 12058600 + 165024 * i },
    remoteAppDir: '/srv/www/' + slugs[i], remotePid: failed ? null : 2000 + i,
    createdAt: updatedAt - 63000, updatedAt,
  }
}
export const runs = projects.flatMap((_, i) => [0, 1, 2, 3].map(age => makeRun(i, age)))
export const listDeployRuns = async () => { await delay(); return [...runs] }
