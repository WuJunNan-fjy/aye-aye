import { Dropdown } from 'antd'
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import type { Host } from '@/api/hostApi'
import type { HostMetricsLatest } from '@/api/hostMetricsApi'
import { hostStatusLabels } from '@/lib/hostConnections'
import { formatRelativeTime, formatUptime } from '@/lib/time'
import { Sparkline } from './Sparkline'

/**
 * 主机卡片：上半是「状态屏」（系统 / 运行时长 / 负载 + CPU 走势），下半是名称、状态、最后操作。
 * 状态只写后端知道的事实：是否已建立 SSH 连接；指标是最近一次采样，没有就显示「—」。
 */

export type HostStatus = 'disconnected' | 'connecting' | 'connected' | 'error'
export type HostsView = 'grid' | 'list'

function fmtLoad(v: number): string {
  return v.toFixed(2)
}

function MoreMenu({ name, onEdit, onRemove }: { name: string; onEdit: () => void; onRemove: () => void }) {
  return (
    <Dropdown
      trigger={['click']}
      menu={{
        items: [
          { key: 'edit', label: '编辑主机', icon: <Pencil size={13} />, onClick: onEdit },
          { key: 'remove', label: '移除主机', icon: <Trash2 size={13} />, danger: true, onClick: onRemove },
        ],
      }}
    >
      <button
        type="button"
        className="ag-icon-btn"
        title="更多"
        aria-label={`${name} 的更多操作`}
        onClick={(e) => { e.stopPropagation() }}
      >
        <MoreHorizontal size={15} strokeWidth={1.7} />
      </button>
    </Dropdown>
  )
}

interface Props {
  host: Host
  status: HostStatus
  metrics?: HostMetricsLatest
  lastOpAt: number | null
  view: HostsView
  onOpen: () => void
  onEdit: () => void
  onRemove: () => void
}

export function HostCard({ host, status, metrics, lastOpAt, view, onOpen, onEdit, onRemove }: Props) {
  const connected = status === 'connected'
  const os = metrics?.os ?? '—'
  const uptime = metrics ? formatUptime(metrics.uptimeSec) : '—'
  const load = metrics && metrics.load1 !== null && metrics.load5 !== null && metrics.load15 !== null
    ? `${fmtLoad(metrics.load1)} · ${fmtLoad(metrics.load5)} · ${fmtLoad(metrics.load15)}`
    : '—'
  const last = lastOpAt !== null ? `最后操作 ${formatRelativeTime(lastOpAt)}` : '还没有操作'
  const address = `${host.username}@${host.address}:${host.port}`

  if (view === 'list') {
    return (
      <article className="ag-hrow" onClick={onOpen}>
        <div className="ag-hrow-main">
          <button type="button" className="ag-hrow-name" onClick={(e) => { e.stopPropagation(); onOpen() }}>
            {host.name}
          </button>
          <span className={`ag-badge is-${status}`}>{hostStatusLabels[status]}</span>
        </div>
        <span className="ag-lx">{address}</span>
        <span className="ag-lx">{os}</span>
        <span className="ag-lx">{last}</span>
        <MoreMenu name={host.name} onEdit={onEdit} onRemove={onRemove} />
      </article>
    )
  }

  return (
    <article className="ag-hcard" onClick={onOpen}>
      <div className={`ag-screen${connected ? '' : ' is-off'}`}>
        <div className="ag-screen-top">
          <span className="ag-dots" aria-hidden="true"><i /><i /><i /></span>
          <span className="ag-screen-id">{address}</span>
        </div>
        <div className="ag-screen-body">
          <div className="ag-screen-rows">
            <div><span>系统</span><b>{os}</b></div>
            <div><span>运行</span><b>{uptime}</b></div>
            <div><span>负载</span><b>{load}</b></div>
          </div>
          <Sparkline values={metrics?.spark ?? []} off={!connected} />
        </div>
      </div>
      <div className="ag-hcard-foot">
        <div className="ag-hcard-title">
          <button type="button" className="ag-hcard-name" onClick={(e) => { e.stopPropagation(); onOpen() }}>
            {host.name}
          </button>
          <span className={`ag-badge is-${status}`}>{hostStatusLabels[status]}</span>
        </div>
        <div className="ag-hcard-meta">
          <span>{last}</span>
          <MoreMenu name={host.name} onEdit={onEdit} onRemove={onRemove} />
        </div>
      </div>
    </article>
  )
}
