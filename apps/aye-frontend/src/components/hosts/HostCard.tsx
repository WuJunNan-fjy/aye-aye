import { Link } from 'react-router-dom'
import { Dropdown } from 'antd'
import { AyeIcon } from '@/components/AyeIcon'
import { Pencil, Trash2 } from 'lucide-react'
import type { Host } from '@/api/hostApi'
import type { HostMetricsLatest } from '@/api/hostMetricsApi'
import { hostStatusLabels, openHostConnections } from '@/lib/hostConnections'
import { formatDateTime, formatRelativeTime, formatUptime } from '@/lib/time'
import { Sparkline } from './Sparkline'

/** SSH 连接状态与资源采样分开呈现。断开连接后仍可查看最后一次采样。 */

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
        <AyeIcon name="more" size={17} />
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
  const shortcuts = <div className="host-shortcuts" onClick={e => e.stopPropagation()}>
    {connected ? <>
      <Link className="ag-icon-btn" title="终端" aria-label={host.name + ' 终端'} to={'/hosts/' + host.id + '?tab=terminal'}><AyeIcon name="terminal" size={16} /></Link>
      <Link className="ag-icon-btn" title="文件管理" aria-label={host.name + ' 文件管理'} to={'/hosts/' + host.id + '?tab=files'}><AyeIcon name="folder" size={16} /></Link>
    </> : <button type="button" className="ag-link" disabled={status === 'connecting'}
      onClick={() => openHostConnections(host.id)}>{status === 'connecting' ? '连接中' : '连接主机'}</button>}
    <MoreMenu name={host.name} onEdit={onEdit} onRemove={onRemove} />
  </div>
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
        {shortcuts}
      </article>
    )
  }

  return (
    <article className="ag-hcard" onClick={onOpen}>
      <div className="ag-hcard-top">
        <div className="host-symbol" data-connected={connected}><AyeIcon name="server" size={20} /></div>
        <div className="ag-hcard-title">
          <button type="button" title={host.name} className="ag-hcard-name" onClick={(e) => { e.stopPropagation(); onOpen() }}>
            {host.name}
          </button>
          <span title={address} className="ag-screen-id">{address}</span>
        </div>
        <span className={`ag-badge is-${status}`}>{hostStatusLabels[status]}</span>
      </div>
      {metrics ? <div className="host-vitals" data-connected={connected}>
        <div className="host-system">
          <span title={os}>{os}</span>
          <span title={'系统负载 ' + load}>运行 {uptime}</span>
        </div>
        <div className="host-sample">
          <div>CPU<b>{metrics.cpu == null ? '—' : Math.round(metrics.cpu) + '%'}</b></div>
          <div>内存<b>{metrics.mem == null ? '—' : Math.round(metrics.mem) + '%'}</b></div>
          <div className="host-trend">
            <Sparkline values={metrics.spark} off={!connected} />
          </div>
        </div>
        <div className="host-system">
          <span title="1 分钟、5 分钟和 15 分钟平均负载">负载 {load}</span>
          <span title={formatDateTime(metrics.ts)}>{formatRelativeTime(metrics.ts)}采样</span>
        </div>
      </div> : <div className="ag-screen-placeholder">
        <AyeIcon name="server" size={20} />{connected ? '等待首次采样' : '连接主机后可查看资源用量'}
      </div>}
      <div className="ag-hcard-meta">
        <span>{last}</span>
        {shortcuts}
      </div>
    </article>
  )
}
