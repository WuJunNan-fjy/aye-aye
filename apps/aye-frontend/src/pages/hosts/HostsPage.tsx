import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { App } from 'antd'
import { Plus, RefreshCw, Server } from 'lucide-react'
import { Landscape } from '@/components/layout/Landscape'
import { CollectionTools, useCollectionView } from '@/components/layout/CollectionTools'
import type { Host } from '@/api/hostApi'
import observabilityApi from '@/api/observabilityApi'
import HostFormModal from '@/components/servers/HostFormModal'
import { HostCard, type HostStatus } from '@/components/hosts/HostCard'
import { useHostStore } from '@/store/useHostStore'
import { useHostMetricsStore } from '@/store/useHostMetricsStore'

export default function HostsPage() {
  const navigate = useNavigate()
  const hosts = useHostStore((s) => s.hosts)
  const serverStates = useHostStore((s) => s.serverStates)
  const loadHosts = useHostStore((s) => s.loadHosts)
  const removeHost = useHostStore((s) => s.removeHost)
  const metrics = useHostMetricsStore((s) => s.byHost)
  const metricsUnsupported = useHostMetricsStore((s) => s.unsupported)
  const loadMetrics = useHostMetricsStore((s) => s.load)

  const { message, modal } = App.useApp()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const statusFilter = params.get('status')
  const status = statusFilter === 'connected' || statusFilter === 'disconnected' ? statusFilter : 'all'
  const filter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (!value || (key === 'status' && value === 'all')) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }
  const [view, setView] = useCollectionView('aye.hosts.view')
  const [reload, setReload] = useState(0)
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
  }, [loadHosts, reload])

  // 指标：进页面取一次，之后每 30 秒刷新（只读后端已经采好的样本）。
  useEffect(() => {
    if (metricsUnsupported) return
    void loadMetrics()
    const timer = window.setInterval(() => { void loadMetrics() }, 30_000)
    return () => window.clearInterval(timer)
  }, [loadMetrics, metricsUnsupported, reload])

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
  }, [reload])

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
    modal.confirm({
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
            <p>{hosts.length ? `${hosts.length} 台主机 · ${hosts.filter(h => h.id && statusOf(h.id) === 'connected').length} 台已连接` : '管理 SSH 连接、远程文件和主机指标'}</p>
          </div>
          <div className="ag-dtools">
            <button className="ag-icon-btn" title="刷新主机" aria-label="刷新主机" disabled={loading}
              onClick={() => { setReload(n => n + 1); void useHostStore.getState().reconcile() }}>
              <RefreshCw className={loading ? 'dsh-spin' : ''} /></button>
            {(hosts.length > 0 || loadError) && <button
              type="button"
              className="ag-btn ag-btn-primary"
              onClick={() => { setEditing(null); setFormOpen(true) }}
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
              添加主机
            </button>}
          </div>
        </header>

        {hosts.length > 0 && <CollectionTools placeholder="搜索主机名称、地址或用户名"
          query={query} onQuery={q => filter('q', q)} status={status} onStatus={s => filter('status', s)}
          view={view} onView={setView} options={{ connected: '已连接', disconnected: '未连接' }} />}
        {loadError !== '' && <div className="site-notice" role="alert">主机列表加载失败
          <button className="ag-link" onClick={() => setReload(n => n + 1)}>重试</button></div>}

        {loading && hosts.length === 0 ? (
          <div className="ag-empty">正在读取主机列表…</div>
        ) : visible.length === 0 ? (
          !loadError && <div className="collection-empty">
            {hosts.length === 0 ? <>
              <div className="ag-empty-art"><Landscape seed={2} /></div>
              <h2>添加第一台主机</h2><p>通过 SSH 连接服务器，使用终端、管理文件或部署项目。</p>
              <button className="ag-btn ag-btn-primary" onClick={() => { setEditing(null); setFormOpen(true) }}><Plus />添加主机</button>
            </> : <>
              <Server /><h2>没有匹配的主机</h2>
              <button className="ag-link" onClick={() => setParams({}, { replace: true })}>清除筛选条件</button>
            </>}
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
                  onOpen={() => navigate(`/hosts/${id}`, { state: { hostFilter: params.toString() } })}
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
