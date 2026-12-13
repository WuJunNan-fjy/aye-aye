import { CircleCheck, ShieldCheck, TriangleAlert } from 'lucide-react'
import { openHostConnections } from '@/lib/hostConnections'
import { hostKeyOf } from '@/lib/remoteTools'
import { useHostStore } from '@/store/useHostStore'

export type ConnectBlockKind = 'not_connected' | 'key_not_trusted'

function asText(v: unknown): string {
  if (v === undefined || v === null) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}

/** 识别连接类阻断（只匹配后端稳定中文文案，不尝试 parse 错误码）。 */
export function detectConnectBlock(record: { isError?: boolean; output?: unknown }): ConnectBlockKind | null {
  if (!record.isError) return null
  const text = asText(record.output)
  if (/密钥指纹尚未被信任|主机密钥.{0,12}(指纹|信任)/.test(text)) return 'key_not_trusted'
  if (/尚未连接|凭据不落库|请先在主机管理页连接/.test(text)) return 'not_connected'
  return null
}

export function HostConnectBlock({ kind, record, canResume = true, onResume }: {
  kind: ConnectBlockKind
  record: { input?: unknown }
  canResume?: boolean
  onResume?: () => void
}) {
  const target = hostKeyOf(record.input && typeof record.input === 'object'
    ? record.input as Record<string, unknown> : undefined)
  const host = useHostStore(s => s.hosts.find(h => target ? h.hostKey === target : h.id === s.currentHostId))
  const hostId = host?.id
  const connected = useHostStore(s => hostId !== undefined && s.serverStates[hostId]?.status === 'connected')
  const needsTrust = kind === 'key_not_trusted'

  return (
    <div className="hcb-root" data-state={connected ? 'connected' : needsTrust ? 'trust' : 'block'}>
      <div className="hcb-head">
        <span className={connected ? 'hcb-icon hcb-iconOk' : 'hcb-icon'}>
          {connected ? <CircleCheck /> : needsTrust ? <ShieldCheck /> : <TriangleAlert />}
        </span>
        <span className="hcb-title">
          {connected ? '主机已连接' : needsTrust ? '主机密钥指纹尚未信任' : '需要先连接主机'}
        </span>
      </div>
      {host && <div className="hcb-host">{host.name} · {host.username}@{host.address}:{host.port}</div>}
      <div className="hcb-desc">
        {connected ? '可以继续刚才的任务。'
          : target && !host ? '当前配置中找不到这次操作的目标主机。'
          : needsTrust ? '在主机连接中发起连接并核对指纹。' : '连接目标主机后再继续执行。'}
      </div>
      <div className="hcb-actions">
        {connected ? (
          <button type="button" className="dsh-btn dsh-btn-sm dsh-btn-primary hcb-btn"
            disabled={!canResume} title={canResume ? undefined : 'AI 正在响应中，请稍候'}
            onClick={() => onResume?.()}>继续执行</button>
        ) : (
          <button type="button" className="dsh-btn dsh-btn-sm dsh-btn-primary hcb-btn"
            onClick={() => openHostConnections(hostId)}>打开主机连接</button>
        )}
      </div>
    </div>
  )
}
