import type { DeployRun } from '@/api/deployApi'
import type { Host } from '@/api/hostApi'

export const statusNames = {
  done: '已部署', running: '部署中', failed: '部署失败', pending: '未完成', manual: '已收录',
}

export type SiteStatus = keyof typeof statusNames

export interface SiteProfile {
  id: string
  name: string
  url: string
  cover: string
  scene?: number
  pinned?: boolean
  note?: string
  hostId: number
  savedAt: number
}

export interface Site {
  id: string
  name: string
  url: string
  cover: string
  scene?: number
  pinned?: boolean
  note?: string
  hostId: number
  host?: Host
  status: SiteStatus
  updatedAt: number
  runs: DeployRun[]
}

export function runStatus(run: DeployRun): SiteStatus {
  const stage = run.stages[run.currentStage]
  if (stage?.status === 'failed') return 'failed'
  if (run.currentStage === 'verify' && stage?.status === 'done') return 'done'
  return run.active ? 'running' : 'pending'
}

/** 不把未确认主机的记录合并，也不把同一项目在不同远端目录的实例合并。 */
export function collectSites(runs: DeployRun[], profiles: SiteProfile[], hosts: Host[]): Site[] {
  const groups = new Map<string, DeployRun[]>()
  for (const run of runs) {
    const key = run.hostId && run.remoteAppDir
      ? [run.workspaceId, run.hostId, run.remoteAppDir.replace(/\/+$/, '')].join(':')
      : String(run.id)
    const group = groups.get(key) ?? []
    group.push(run)
    groups.set(key, group)
  }
  const sites: Site[] = []
  const byId = new Map(profiles.map(profile => [profile.id, profile]))
  const targets = new Map(hosts.map(host => [host.id, host]))
  for (const history of groups.values()) {
    history.sort((a, b) => b.updatedAt - a.updatedAt || b.id - a.id)
    const latest = history[0]
    // 站点路由沿用最初的记录 ID，部署过程从待选主机变成已上传时仍能定位。
    const id = String(history.reduce((first, r) => Math.min(first, r.id), latest.id))
    // 正在部署时用户可能已编辑过该轮记录。确认目标、合并到已有站点后，保留最近一次编辑。
    const profile = history.reduce<SiteProfile | undefined>((current, run) => {
      const candidate = byId.get(String(run.id))
      return candidate && (!current || candidate.savedAt > current.savedAt) ? candidate : current
    }, undefined)
    sites.push({
      id, name: profile?.name || latest.project || '项目 #' + latest.workspaceId,
      pinned: profile?.pinned, note: profile?.note, scene: profile?.scene,
      cover: profile?.cover ?? '', url: profile?.url ?? '', hostId: latest.hostId,
      host: targets.get(latest.hostId), status: runStatus(latest),
      updatedAt: latest.updatedAt, runs: history,
    })
  }
  for (const profile of profiles) {
    if (!profile.id.startsWith('local-')) continue
    sites.push({ ...profile, status: 'manual', host: targets.get(profile.hostId), updatedAt: profile.savedAt, runs: [] })
  }
  return sites.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt)
}

/** 只引用失败阶段的摘要，不把部署命令、完整日志或本地目录带进草稿。 */
export function diagnosisDraft(name: string, run: DeployRun, stage: string): string {
  const summary = run.stages[run.currentStage]?.summary?.trim()
  const excerpt = summary && summary.length > 500 ? summary.slice(0, 500) + '…' : summary
  return [
    '请帮我排查「' + name + '」部署 #' + run.id + ' 在「' + stage + '」阶段失败的原因。',
    excerpt && '错误摘要（仅作参考）' + JSON.stringify(excerpt),
    '请先分析原因，给出验证步骤和修复建议，不要执行变更或重新部署。',
  ].filter(Boolean).join('\n')
}

export function deploymentStats(runs: DeployRun[]) {
  const successful = runs.filter(run => runStatus(run) === 'done')
  const failed = runs.filter(run => runStatus(run) === 'failed')
  const finished = successful.length + failed.length
  return {
    successful: successful.length,
    failed: failed.length,
    rate: finished ? Math.round(successful.length / finished * 100) + '%' : '—',
  }
}

export function durationLabel(run: DeployRun) {
  const status = runStatus(run)
  if (status !== 'done' && status !== 'failed') return null
  const seconds = Math.round((run.updatedAt - run.createdAt) / 1000)
  if (!Number.isFinite(seconds) || seconds < 0) return null
  if (seconds === 0) return '不到 1 秒'
  return seconds < 60 ? seconds + ' 秒' : Math.floor(seconds / 60) + ' 分 ' + seconds % 60 + ' 秒'
}

export function siteAddress(value: string): string {
  if (!/^https?:\/\/[^/\\\s]/i.test(value) || /[\r\n\t]/.test(value)) {
    throw new Error('请填写完整的 HTTP 或 HTTPS 地址')
  }
  const url = new URL(value)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('请输入不含账号和密码的 HTTP 或 HTTPS 地址')
  }
  return url.href
}

export function hostLabel(site: Site): string {
  return site.host?.name || (site.hostId ? '主机 #' + site.hostId : '未关联主机')
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 ** 2).toFixed(2) + ' MB'
}
