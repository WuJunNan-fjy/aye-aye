import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { App, Dropdown } from 'antd'
import { ArrowLeft, Copy, RefreshCw, Rocket, Server } from 'lucide-react'
import type { ActivityRow } from '@/api/observabilityApi'
import observabilityApi from '@/api/observabilityApi'
import { grantsApi, type CommandGrant } from '@/api/grantsApi'
import { hostMetricsApi, type HostMetricsSample } from '@/api/hostMetricsApi'
import { getSettings, updateSettings } from '@/api/settingsApi'
import { hostStatusLabels, openHostConnections } from '@/lib/hostConnections'
import { RISK_TAGS } from '@/lib/riskTags'
import { useHostStore } from '@/store/useHostStore'
import { useHostMetricsStore } from '@/store/useHostMetricsStore'
import { useSessionsStore } from '@/store/useSessionsStore'
import type { HostStatus } from '@/components/hosts/HostCard'
import { HistoryTimeline } from '@/components/hosts/HistoryTimeline'
import { RecordsLink } from '@/components/layout/RecordsLink'
import { MetricsCharts } from '@/components/hosts/MetricsCharts'
import { useAiTerminalMirror } from '@/components/hosts/useAiTerminalMirror'
import ServerFileTree, { type ServerFileTreeRef } from '@/components/files/ServerFileTree'
import UploadManager from '@/components/files/UploadManager'
import SshTerminalPanel, { type SshTerminalPanelRef } from '@/components/terminal/SshTerminalPanel'

/**
 * 主机详情 —— 主机管理（护栏 / 观测数据 / 敏感操作）、操作历史、终端、文件。
 * 只写后端知道的事实：状态是「是否已建立连接」；指标来自采样；没有的字段不放开关。
 */

type Tab = 'manage' | 'history' | 'terminal' | 'files'

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'manage', label: '主机管理' },
  { id: 'history', label: '操作历史' },
  { id: 'terminal', label: '终端' },
  { id: 'files', label: '文件' },
]

type Mode = 'readonly' | 'write_confirm' | 'all_confirm'

const MODE_LABELS: Record<Mode, string> = {
  readonly: '只读',
  write_confirm: '写操作确认',
  all_confirm: '全部确认',
}

const MODE_DESC: Record<Mode, string> = {
  readonly: '只允许读取和查询；写操作会被直接拒绝。',
  write_confirm: '读操作直接执行；写操作先停下来等你确认。',
  all_confirm: '每一步操作都要你确认后才执行。',
}

const RANGE_MS = 24 * 3_600_000

function isNotFound(e: unknown): boolean {
  return axios.isAxiosError(e) && e.response?.status === 404
}


export default function HostDetailPage() {
  const navigate = useNavigate()
  const { message, modal } = App.useApp()
  const { state } = useLocation()
  const hostList = '/hosts' + (state?.hostFilter ? '?' + state.hostFilter : '')
  const { hostId } = useParams<{ hostId: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const id = Number(hostId)

  const hosts = useHostStore((s) => s.hosts)
  const serverStates = useHostStore((s) => s.serverStates)
  const currentHostId = useHostStore((s) => s.currentHostId)
  const loadHosts = useHostStore((s) => s.loadHosts)
  const selectHost = useHostStore((s) => s.selectHost)
  const disconnect = useHostStore((s) => s.disconnect)
  const removeHost = useHostStore((s) => s.removeHost)
  const reconcile = useHostStore((s) => s.reconcile)
  const sessions = useSessionsStore((s) => s.sessions)
  const metrics = useHostMetricsStore((s) => s.byHost)
  const metricsUnsupported = useHostMetricsStore((s) => s.unsupported)
  const loadMetrics = useHostMetricsStore((s) => s.load)

  const [hostsLoading, setHostsLoading] = useState(hosts.length === 0)
  const [refreshing, setRefreshing] = useState(false)

  const tabParam = searchParams.get('tab')
  const tab: Tab = tabParam === 'history' || tabParam === 'terminal' || tabParam === 'files' ? tabParam : 'manage'
  const reveal = searchParams.get('reveal')
  const setTab = (next: Tab): void => {
    const params = new URLSearchParams(searchParams)
    params.set('tab', next)
    params.delete('reveal')
    setSearchParams(params, { replace: true, state })
  }

  /** 终端 / 文件页签打开过就保持挂载，切走时不丢 xterm 滚屏与文件树状态。 */
  const [mounted, setMounted] = useState<{ terminal: boolean; files: boolean }>({
    terminal: tab === 'terminal',
    files: tab === 'files',
  })
  useEffect(() => {
    if (tab === 'terminal' || tab === 'files') {
      setMounted((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }))
    }
  }, [tab])

  const [series, setSeries] = useState<HostMetricsSample[]>([])
  const [hours, setHours] = useState(24)
  const visibleSeries = useMemo(() => {
    const start = Date.now() - hours * 3_600_000
    return series.filter(sample => sample.ts >= start)
  }, [series, hours])
  const [history, setHistory] = useState<ActivityRow[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [mode, setMode] = useState<Mode>('write_confirm')
  const [modeSaving, setModeSaving] = useState(false)
  const [grants, setGrants] = useState<{ total: number; items: CommandGrant[] } | null>(null)

  const host = hosts.find((h) => h.id === id)
  const status: HostStatus = serverStates[id]?.status ?? 'disconnected'
  const isCurrent = currentHostId === id
  const latest = metrics[id] ?? null

  const panelRef = useRef<SshTerminalPanelRef | null>(null)
  const treeRef = useRef<ServerFileTreeRef | null>(null)
  useAiTerminalMirror(id, host?.hostKey, panelRef, treeRef, isCurrent && (tab === 'terminal' || tab === 'files'))

  useEffect(() => {
    if (hosts.length > 0) return
    let cancelled = false
    void (async () => {
      try {
        await loadHosts()
      } catch {
        /* 失败时按「找不到主机」呈现 */
      } finally {
        if (!cancelled) setHostsLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [hosts.length, loadHosts])

  const loadSeries = useCallback(async (): Promise<void> => {
    if (metricsUnsupported || !Number.isFinite(id)) return
    const to = Date.now()
    try {
      const r = await hostMetricsApi.series(id, to - RANGE_MS, to)
      setSeries(r.samples ?? [])
    } catch (e) {
      if (isNotFound(e)) useHostMetricsStore.setState({ unsupported: true })
    }
  }, [id, metricsUnsupported])

  const loadHistory = useCallback(async (): Promise<void> => {
    if (!Number.isFinite(id)) return
    try {
      const r = await observabilityApi.activity({ hostId: id, limit: 50 })
      setHistory(r.rows ?? [])
    } catch {
      setHistory([])
    } finally {
      setHistoryLoading(false)
    }
  }, [id])

  const loadGrants = useCallback(async (): Promise<void> => {
    if (!Number.isFinite(id)) return
    try {
      setGrants(await grantsApi.list(id))
    } catch {
      // 旧后端没有这个接口：这一行不显示。
      setGrants(null)
    }
  }, [id])

  // 指标曲线与操作历史：进页取一次，曲线每分钟刷新。
  useEffect(() => {
    const reload = () => {
      if (document.hidden) return
      void loadSeries()
      void loadMetrics()
    }
    reload()
    const timer = window.setInterval(reload, 60_000)
    document.addEventListener('visibilitychange', reload)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [loadSeries, loadMetrics])

  useEffect(() => {
    setHistoryLoading(true)
    void loadHistory()
  }, [loadHistory])

  useEffect(() => { void loadGrants() }, [loadGrants])

  useEffect(() => {
    let cancelled = false
    void getSettings()
      .then((settings) => {
        if (cancelled) return
        const saved = settings.defaultExecutionMode
        if (saved === 'readonly' || saved === 'write_confirm' || saved === 'all_confirm') setMode(saved)
      })
      .catch(() => { /* 读不到就保持默认显示 */ })
    return () => { cancelled = true }
  }, [])

  // 已连接的主机：进页立刻采一次，不用等定时采样。
  useEffect(() => {
    if (status !== 'connected' || metricsUnsupported || !Number.isFinite(id)) return
    void hostMetricsApi.sample(id)
      .then(() => Promise.all([loadSeries(), loadMetrics()]))
      .catch(() => { /* 采样失败不影响页面 */ })
  }, [id, status, metricsUnsupported, loadSeries, loadMetrics])

  // 文件页签的「定位」：从对话详情跳过来时展开到目标路径。
  useEffect(() => {
    if (tab !== 'files' || !isCurrent || reveal === null) return
    const timer = window.setTimeout(() => {
      const ok = treeRef.current?.revealFile(reveal)
      if (ok === false) message.warning('请先连接这台主机，再定位远程文件')
    }, 300)
    return () => window.clearTimeout(timer)
  }, [tab, isCurrent, reveal])

  const refresh = useCallback(async (): Promise<void> => {
    setRefreshing(true)
    try {
      await reconcile().catch(() => { /* 对账失败不阻塞其余刷新 */ })
      await Promise.all([loadSeries(), loadMetrics(), loadHistory(), loadGrants()])
    } finally {
      setRefreshing(false)
    }
  }, [reconcile, loadSeries, loadMetrics, loadHistory, loadGrants])

  const changeMode = async (next: Mode): Promise<void> => {
    if (next === mode || modeSaving) return
    setModeSaving(true)
    try {
      const settings = await updateSettings({ defaultExecutionMode: next })
      const saved = settings.defaultExecutionMode
      if (saved === 'readonly' || saved === 'write_confirm' || saved === 'all_confirm') setMode(saved)
      message.success('默认权限模式已保存')
    } catch (e) {
      message.error(`保存失败：${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setModeSaving(false)
    }
  }

  const clearGrants = async (): Promise<void> => {
    try {
      const r = await grantsApi.clear(id)
      message.success(`已清除 ${r.cleared} 条`)
      await loadGrants()
    } catch (e) {
      message.error(`清除失败：${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const handleDisconnect = async (): Promise<void> => {
    try {
      await disconnect(id)
      message.success('已断开连接')
    } catch (e) {
      message.error(`断开失败：${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const confirmRemove = (): void => {
    if (!host) return
    modal.confirm({
      title: `移除主机「${host.name}」？`,
      content: '移除后将立即中断与这台主机的连接，且无法恢复；历史会话仍保留。',
      okText: '移除主机',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await removeHost(id)
          navigate('/hosts', { replace: true })
        } catch (e) {
          message.error(`移除失败：${e instanceof Error ? e.message : String(e)}`)
          throw e
        }
      },
    })
  }

  const startNewTask = (): void => {
    selectHost(id)
    navigate('/chat?new=1')
  }

  /** 回到对话：优先回到这台主机上最近的一个会话，没有就为它新开一个。 */
  const backToChat = (): void => {
    const last = sessions.find((s) => s.hostId === id)
    if (last) navigate(`/chat/${last.id}`, { state: { targetHostId: id } })
    else startNewTask()
  }

  const copyAddress = async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text)
      message.success('已复制地址')
    } catch {
      message.error('复制失败，请手动选中复制')
    }
  }

  if (!host) {
    return (
      <div className="ag-hostview">
        <div className="ag-page">
          <div className="ag-back">
            <button type="button" className="ag-link" onClick={() => navigate(hostList)}>
              <ArrowLeft size={14} strokeWidth={1.8} aria-hidden="true" />
              返回我的主机
            </button>
          </div>
          <div className="ag-empty">
            {hostsLoading ? '正在读取主机…' : '找不到这台主机，它可能已被移除。'}
          </div>
        </div>
      </div>
    )
  }

  const address = `${host.username}@${host.address}:${host.port}`
  const gate = (
    <div className="ag-pane-gate">
      <p>终端和文件跟随当前任务主机。</p>
      <button type="button" className="ag-btn ag-btn-primary" onClick={() => selectHost(id)}>
        把「{host.name}」设为任务主机
      </button>
    </div>
  )

  return (
    <div className="ag-hostview">
      <div className="ag-page">
        <div className="ag-back">
          <button type="button" className="ag-link" onClick={() => navigate(hostList)}>
            <ArrowLeft size={14} strokeWidth={1.8} aria-hidden="true" />
            返回我的主机
          </button>
        </div>

        <header className="ag-dhead">
          <div className="ag-dthumb" aria-hidden="true"><Server size={20} strokeWidth={1.6} /></div>
          <div className="ag-dtitle">
            <h1>
              <span title={host.name}>{host.name}</span>
              <span className={`ag-badge is-${status}`}>{hostStatusLabels[status]}</span>
            </h1>
            <div className="ag-durl">
              <span>{address}</span>
              <button
                type="button"
                className="ag-icon-btn"
                title="复制地址"
                aria-label="复制地址"
                onClick={() => { void copyAddress(address) }}
              >
                <Copy size={13} strokeWidth={1.7} />
              </button>
            </div>
          </div>
          <div className="ag-dtools">
            <button
              type="button"
              className="ag-icon-btn"
              title="刷新"
              aria-label="刷新"
              onClick={() => { void refresh() }}
            >
              <RefreshCw size={15} strokeWidth={1.7} className={refreshing ? 'dsh-spin' : undefined} />
            </button>
            {status !== 'connected' && (
              <button type="button" className="ag-btn ag-btn-primary" onClick={() => openHostConnections(id)}>
                连接主机
              </button>
            )}
            <button type="button" className="ag-btn ag-btn-ghost" onClick={() => navigate('/deployments?host=' + id)}><Rocket />查看部署</button>
            <button type="button" className="ag-btn ag-btn-ghost" onClick={backToChat}>回到对话</button>
          </div>
        </header>

        <div className="ag-tabs" role="tablist">
          {TABS.map((item) => (
            <button
              type="button"
              key={item.id}
              role="tab"
              aria-selected={tab === item.id}
              className={`ag-tab${tab === item.id ? ' is-on' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'manage' && (
          <>
            <section className="ag-section">
              <div className="ag-section-head">
                <h2>观测数据</h2>
                {!metricsUnsupported && <div className="ag-seg ag-time-range" role="group" aria-label="观测时段">
                  {[1, 6, 24].map(value => <button key={value} aria-pressed={hours === value}
                    className={hours === value ? 'is-on' : ''} onClick={() => setHours(value)}>{value} 小时</button>)}
                </div>}
              </div>
              {metricsUnsupported
                ? <div className="ag-empty">当前后端不提供主机指标。</div>
                : <MetricsCharts samples={visibleSeries} latest={visibleSeries.at(-1) ?? (latest && Date.now() - latest.ts <= hours * 3_600_000 ? latest : null)} />}
            </section>

            <section className="ag-section">
              <h2>操作权限</h2>
              <div className="ag-tile">
                <div className="ag-row">
                  <div className="ag-row-text">
                    <b>权限模式</b>
                    <p>{MODE_DESC[mode]}对所有新会话生效，可在对话中临时切换。</p>
                  </div>
                  <div className="ag-row-side">
                    <span>{MODE_LABELS[mode]}</span>
                    <Dropdown
                      trigger={['click']}
                      menu={{
                        selectedKeys: [mode],
                        items: (Object.keys(MODE_LABELS) as Mode[]).map((key) => ({
                          key,
                          label: MODE_LABELS[key],
                          onClick: () => { void changeMode(key) },
                        })),
                      }}
                    >
                      <button type="button" className="ag-link" disabled={modeSaving}>更改</button>
                    </Dropdown>
                  </div>
                </div>
                <div className="ag-row">
                  <div className="ag-row-text">
                    <b>风险标签</b>
                    <p>带这些标签的命令，审批卡会标红，按钮变成「仍然执行」。</p>
                  </div>
                  <div className="ag-row-side">
                    <div className="ag-chips">
                      {RISK_TAGS.map((tag) => <span key={tag.key} className="ag-chip">{tag.label}</span>)}
                    </div>
                  </div>
                </div>
                {grants !== null && (
                  <div className="ag-row">
                    <div className="ag-row-text">
                      <b>已记住的命令</b>
                      <p>你点过「本会话记住」的命令，它不再逐条问你。</p>
                    </div>
                    <div className="ag-row-side">
                      <span>{grants.total} 条</span>
                      <button type="button" className="ag-link" disabled={grants.total === 0} onClick={() => { void clearGrants() }}>
                        全部清除
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            <section className="ag-section">
              <h2>敏感操作</h2>
              <div className="ag-tile">
                <div className="ag-row">
                  <div className="ag-row-text">
                    <b>断开连接 <em className="ag-tagline is-ok">可恢复</em></b>
                    <p>断开后它将无法再操作这台主机；已做的改动不受影响，重新连接后可继续。</p>
                  </div>
                  <div className="ag-row-side">
                    <button
                      type="button"
                      className="ag-btn ag-btn-ghost"
                      disabled={status !== 'connected'}
                      onClick={() => { void handleDisconnect() }}
                    >
                      断开连接
                    </button>
                  </div>
                </div>
                <div className="ag-row">
                  <div className="ag-row-text">
                    <b>移除主机 <em className="ag-tagline is-bad">不可恢复</em></b>
                    <p>移除后将立即中断与这台主机的连接，且无法恢复；历史会话仍保留。</p>
                  </div>
                  <div className="ag-row-side">
                    <button type="button" className="ag-btn ag-btn-bad" onClick={confirmRemove}>移除主机</button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {tab === 'history' && (
          <section className="ag-section">
            <div className="ag-section-head">
              <h2>操作历史</h2>
              <RecordsLink className="ag-link" label="查看全部操作日志" host={id}>全部日志</RecordsLink>
              <button type="button" className="ag-btn ag-btn-ghost" onClick={startNewTask}>发起新任务</button>
            </div>
            {historyLoading
              ? <div className="ag-empty">正在读取操作记录…</div>
              : history.length === 0
                ? <div className="ag-empty">这台主机还没有操作记录。</div>
                : <HistoryTimeline rows={history} onOpenSession={(sessionId) => navigate(`/chat/${sessionId}`)} />}
          </section>
        )}

        {mounted.terminal && (
          <div className="ag-term" hidden={tab !== 'terminal'}>
            <div className="ag-term-bar">
              <Server size={13} strokeWidth={1.7} aria-hidden="true" />
              <span>{address} — ssh</span>
            </div>
            <div className="ag-term-body">
              {isCurrent ? <SshTerminalPanel ref={panelRef} hideHeader /> : gate}
            </div>
          </div>
        )}

        {mounted.files && (
          <div className="ag-files" hidden={tab !== 'files'}>
            {isCurrent ? (
              <>
                <ServerFileTree ref={treeRef} />
                <UploadManager />
              </>
            ) : gate}
          </div>
        )}
      </div>
    </div>
  )
}
