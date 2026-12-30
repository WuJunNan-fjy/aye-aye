import { Link, useNavigate } from 'react-router-dom'
import { Dropdown } from 'antd'
import { Check, Ellipsis, FolderOpen, Pencil, Power, Sparkles, SquareTerminal, Trash2 } from 'lucide-react'
import type { Host } from '@/api/hostApi'
import type { HostMetricsLatest } from '@/api/hostMetricsApi'
import { HostGlyph } from '@/components/HostGlyph'
import { useHostStore, type ServerStatus } from '@/store/useHostStore'
import { hostStatusLabels, openHostConnections } from '@/lib/hostConnections'
import { formatDateTime, formatRelativeTime, formatUptime } from '@/lib/time'
import { Sparkline } from './Sparkline'

export type HostStatus = ServerStatus

interface Props {
  host: Host
  status: HostStatus
  metrics?: HostMetricsLatest
  lastOpAt: number | null
  onOpen: () => void
  onEdit: () => void
  onRemove: () => void
}

function Stat({ label, value }: { label: string; value?: number | null }) {
  return <div><small>{label}</small><strong>{value == null ? '—' : <>{Math.round(value)}<span>%</span></>}</strong></div>
}

/** SSH 状态与最近采样分开显示，断开后仍可查阅历史样本。 */
export function HostCard({ host, status, metrics, lastOpAt, onOpen, onEdit, onRemove }: Props) {
  const navigate = useNavigate()
  const current = useHostStore(s => s.currentHostId === host.id)
  const selectHost = useHostStore(s => s.selectHost)
  const connected = status === 'connected'
  const address = host.username + '@' + host.address + ':' + host.port
  const last = lastOpAt != null ? '最后操作 ' + formatRelativeTime(lastOpAt) : ''
  const load = metrics && metrics.load1 != null && metrics.load5 != null && metrics.load15 != null
    ? '负载 ' + [metrics.load1, metrics.load5, metrics.load15].map(v => v.toFixed(2)).join(' · ') : ''
  const sample = metrics ? formatRelativeTime(metrics.ts) + '采样' : ''
  const activate = () => host.id != null && selectHost(host.id)
  const inspect = () => {
    activate()
    navigate('/chat?new=1', { state: { hostDraft: '请巡检这台主机的 CPU、内存、磁盘和主要服务，列出需要关注的问题。' } })
  }
  return (
    <article className="focus-machine" onClick={onOpen}>
      <div className="focus-machine-title">
        <HostGlyph hostId={host.id} size={35} />
        <div>
          <button type="button" title={host.name}>{host.name}</button>
          <small title={address}>{address}</small>
        </div>
        <span className={'ag-badge is-' + status}>{hostStatusLabels[status]}</span>
      </div>
      <div className="focus-machine-system">
        <span title={metrics?.os || ''}>{metrics?.os || '—'}</span>
        <span title={load}>{metrics?.uptimeSec != null ? '运行 ' + formatUptime(metrics.uptimeSec) : ''}</span>
      </div>
      <div className="focus-machine-sample">
        {metrics ? <>
          <Stat label="CPU" value={metrics.cpu} />
          <Stat label="内存" value={metrics.mem} />
          <div className="focus-machine-trend"><Sparkline values={metrics.spark} off={!connected} /></div>
        </> : <small>{connected ? '暂无采样数据' : '连接主机后可查看资源用量'}</small>}
      </div>
      <div className="focus-machine-footer" onClick={e => e.stopPropagation()}>
        {connected
          ? current ? <span className="focus-machine-target"><Check size={13} />当前主机</span>
            : <button className="ag-link" type="button" onClick={activate}>设为当前</button>
          : <button type="button" className="ag-link" disabled={status === 'connecting'}
              onClick={() => openHostConnections(host.id)}><Power size={14} />{status === 'connecting' ? '连接中' : '连接'}</button>}
        <small title={[last, load, metrics && formatDateTime(metrics.ts) + '采样'].filter(Boolean).join(' · ')}>
          {sample || last}
        </small>
        {connected && <>
          <Link className="ag-icon-btn" title="终端" aria-label={host.name + ' 终端'}
            to={'/hosts/' + host.id + '?tab=terminal'}><SquareTerminal size={16} /></Link>
          <Link className="ag-icon-btn" title="文件管理" aria-label={host.name + ' 文件管理'}
            to={'/hosts/' + host.id + '?tab=files'}><FolderOpen size={16} /></Link>
        </>}
        <Dropdown trigger={['click']} menu={{ items: [
          { key: 'inspect', label: 'AI 巡检', icon: <Sparkles size={14} />, onClick: inspect },
          { key: 'edit', label: '编辑主机', icon: <Pencil size={14} />, onClick: onEdit },
          ...(connected ? [{ key: 'connection', label: '管理连接', icon: <Power size={14} />, onClick: () => openHostConnections(host.id) }] : []),
          { key: 'remove', label: '移除主机', icon: <Trash2 size={14} />, danger: true, onClick: onRemove },
        ] }}>
          <button type="button" className="ag-icon-btn" title="更多操作" aria-label={host.name + ' 的更多操作'}>
            <Ellipsis size={17} />
          </button>
        </Dropdown>
      </div>
    </article>
  )
}
