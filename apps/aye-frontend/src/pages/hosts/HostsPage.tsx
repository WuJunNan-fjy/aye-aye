import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { message, Modal } from 'antd'
import { LayoutGrid, List, Plus, Search } from 'lucide-react'
import type { Host } from '@/api/hostApi'
import observabilityApi from '@/api/observabilityApi'
import HostFormModal from '@/components/servers/HostFormModal'
import { HostCard, type HostStatus, type HostsView } from '@/components/hosts/HostCard'
import { useHostStore } from '@/store/useHostStore'
import { useHostMetricsStore } from '@/store/useHostMetricsStore'

/**
 * 我的主机 —— 它能操作的主机都在这里。
 * 列表卡片：状态屏（系统 / 运行时长 / 负载 + CPU 走势）+ 名称、状态、最后操作。
 * 支持搜索、按状态筛选、卡片 / 列表切换、添加主机。
 */

type StatusFilter = 'all' | 'connected' | 'disconnected'

export default function HostsPage() {
  const navigate = useNavigate()
  const hosts = useHostStore((s) => s.hosts)
  const serverStates = useHostStore((s) => s.serverStates)
  const loadHosts = useHostStore((s) => s.loadHosts)
  const removeHost = useHostStore((s) => s.removeHost)
  const metrics = useHostMetricsStore((s) => s.byHost)
  const metricsUnsupported = useHostMetricsStore((s) => s.unsupported)
  const loadMetrics = useHostMetricsStore((s) => s.load)

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [view, setView] = useState<HostsView>('grid')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Host | null>(null)
  /** hostId → 最近一次操作时间（来自操作记录）。 */
  const [lastOps, setLastOps] = useState<Record<number, number>>({})

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      setLoadError('')
      try {
        await loadHosts()
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : String(e))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [loadHosts])

  // 指标：进页面取一次，之后每 30 秒刷新（只读后端已经采好的样本）。
  useEffect(() => {
    if (metricsUnsupported) return
    void loadMetrics()
    const timer = window.setInterval(() => { void loadMetrics() }, 30_000)
    return () => window.clearInterval(timer)
  }, [loadMetrics, metricsUnsupported])

  // 最后操作：取最近一批操作记录，按主机归并出各自最新的一条。
  useEffect(() => {
    let cancelled = false
    void observabilityApi.activity({ limit: 200 })
      .then((r) => {
        if (cancelled) return
        const map: Record<number, number> = {}
        for (const row of r.rows ?? []) {
          if (row.hostId == null) continue
          if (map[row.hostId] === undefined || row.tsMs > map[row.hostId]) map[row.hostId] = row.tsMs
        }
        setLastOps(map)
      })
      .catch(() => { /* 没有操作记录时按「还没有操作」显示 */ })
    return () => { cancelled = true }
  }, [])

  const statusOf = (id: number): HostStatus => serverStates[id]?.status ?? 'disconnected'

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return hosts.filter((host) => {
      if (host.id == null) return false
      const connected = statusOf(host.id) === 'connected'
      if (status === 'connected' && !connected) return false
      if (status === 'disconnected' && connected) return false
      if (q === '') return true
      return host.name.toLowerCase().includes(q)
        || host.address.toLowerCase().includes(q)
        || host.username.toLowerCase().includes(q)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hosts, serverStates, query, status])

  const confirmRemove = (host: Host): void => {
    const id = host.id
    if (id == null) return
    Modal.confirm({
      title: `移除主机「${host.name}」？`,
      content: '移除后将立即中断与这台主机的连接，且无法恢复；历史会话仍保留。',
      okText: '移除主机',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await removeHost(id)
          message.success(`已移除「${host.name}」`)
        } catch (e) {
          message.error(`移除失败：${e instanceof Error ? e.message : String(e)}`)
          throw e
        }
      },
    })
  }

  return (
    <div className="ag-hostview">
      <div className="ag-page">
        <header className="ag-phead">
          <div>
            <h1>我的主机</h1>
            <p>它能操作的主机都在这里</p>
          </div>
          <div className="ag-phead-tools">
            <div className="ag-seg" role="group" aria-label="视图">
              <button
                type="button"
                className={view === 'grid' ? 'is-on' : undefined}
                aria-pressed={view === 'grid'}
                title="卡片"
                aria-label="卡片视图"
                onClick={() => setView('grid')}
              >
                <LayoutGrid size={15} strokeWidth={1.7} />
              </button>
              <button
                type="button"
                className={view === 'list' ? 'is-on' : undefined}
                aria-pressed={view === 'list'}
                title="列表"
                aria-label="列表视图"
                onClick={() => setView('list')}
              >
                <List size={15} strokeWidth={1.7} />
              </button>
            </div>
            <label className="ag-search">
              <Search size={14} strokeWidth={1.7} aria-hidden="true" />
              <input
                value={query}
                placeholder="搜索主机名称或地址"
                aria-label="搜索主机名称或地址"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              className="ag-select"
              value={status}
              aria-label="按状态筛选"
              onChange={(e) => setStatus(e.target.value as StatusFilter)}
            >
              <option value="all">全部状态</option>
              <option value="connected">已连接</option>
              <option value="disconnected">未连接</option>
            </select>
            <button
              type="button"
              className="ag-btn ag-btn-primary"
              onClick={() => { setEditing(null); setFormOpen(true) }}
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
              添加主机
            </button>
          </div>
        </header>

        {loadError !== '' && <div className="ag-error">主机列表加载失败：{loadError}</div>}

        {loading && hosts.length === 0 ? (
          <div className="ag-empty">正在读取主机列表…</div>
        ) : visible.length === 0 ? (
          <div className="ag-empty">
            {hosts.length === 0 ? '还没有主机。点「添加主机」把第一台交给它。' : '没有匹配的主机。'}
          </div>
        ) : (
          <div className={view === 'list' ? 'ag-hosts is-list' : 'ag-hosts'}>
            {visible.map((host) => {
              const id = host.id as number
              return (
                <HostCard
                  key={id}
                  host={host}
                  status={statusOf(id)}
                  metrics={metrics[id]}
                  lastOpAt={lastOps[id] ?? null}
                  view={view}
                  onOpen={() => navigate(`/hosts/${id}`)}
                  onEdit={() => { setEditing(host); setFormOpen(true) }}
                  onRemove={() => confirmRemove(host)}
                />
              )
            })}
          </div>
        )}
      </div>

      <HostFormModal
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
      />
    </div>
  )
}
