import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Box, CircleAlert, CircleCheck, History, ScrollText, ShieldAlert, SquarePen } from 'lucide-react'
import observability, { type SessionRow, type TurnState } from '@/api/observabilityApi'
import { FocusEmpty } from '@/components/layout/FocusEmpty'
import { RecordsLink } from '@/components/layout/RecordsLink'
import { useRunningSessionIds, usePendingInteractions } from '@/store/useSessionRuntime'
import { useHostStore } from '@/store/useHostStore'
import { useSessionsStore } from '@/store/useSessionsStore'
import { formatDateTime, formatRelativeTime } from '@/lib/time'
import './focus-records.css'

const labels: Record<TurnState | 'pending' | 'unknown', string> = {
  pending: '待确认', running: '运行中', completed: '已完成', error: '失败', blocked: '已阻止',
  aborted: '已停止', interrupted: '已中断', max_tokens: '已达上限', unknown: '暂无状态',
}
const filters = [
  ['all', '全部任务', Box],
  ['pending', '待确认', ShieldAlert],
  ['completed', '已完成', CircleCheck],
] as const

/** 每条会话只展示最后一轮的状态。审批和运行中的标识由实时投影优先提供。 */
export default function FocusRecords() {
  const [filter, setFilter] = useState<(typeof filters)[number][0]>('all')
  const [rows, setRows] = useState<SessionRow[]>([])
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [revision, reload] = useState(0)
  const sessions = useSessionsStore(s => s.sessions)
  const sessionsLoading = useSessionsStore(s => s.loading)
  const sessionsLoaded = useSessionsStore(s => s.loaded)
  const loadSessions = useSessionsStore(s => s.load)
  const hosts = useHostStore(s => s.hosts)
  const pending = usePendingInteractions()
  const running = useRunningSessionIds()
  useEffect(() => { setOffset(0) }, [running.length, pending.length])
  useEffect(() => {
    let active = true
    setLoading(true)
    void observability.sessions({ limit: 100, offset }).then(result => {
      if (!active) return
      setRows(previous => [...previous.slice(0, offset), ...(result.sessions ?? [])])
      setTotal(result.total)
      setFailed(false)
    }).catch(() => { if (active) setFailed(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [offset, revision, running.length, pending.length])

  const tasks = useMemo(() => {
    const latest = new Map(rows.map(row => [row.sessionId, row]))
    const pendingIds = new Set(pending.map(entry => entry.sessionId))
    const names = new Map(hosts.map(host => [host.id, host.name]))
    return sessions.map(s => {
      const row = latest.get(s.id)
      const hostId = s.hostId ?? row?.hostId
      const state = pendingIds.has(s.id) ? 'pending'
        : running.includes(s.id) ? 'running' : row?.state ?? (s.runningTurn != null ? 'running' : 'unknown')
      return { ...s, hostId, hostName: names.get(hostId ?? undefined) ?? row?.hostName, state } as const
    }).filter(s => filter === 'all' || s.state === filter)
  }, [rows, hosts, sessions, filter, pending, running])

  const busy = loading || sessionsLoading
  const hasMore = rows.length < total && rows.length > offset
  const retry = () => {
    if (!sessionsLoaded) void loadSessions(true)
    if (failed) reload(n => n + 1)
  }
  const empty = () => {
    if (busy) return <p role="status">正在读取运行记录…</p>
    if (failed || !sessionsLoaded) return (
      <FocusEmpty icon={<CircleAlert />} title="未能读取运行记录">
        <button type="button" onClick={retry}>重新加载</button>
      </FocusEmpty>
    )
    if (!sessions.length) return (
      <FocusEmpty icon={<History />} title="还没有运行记录" detail="在对话中发起任务后，可以在这里查看进度和结果。">
        <Link to="/chat?new=1"><SquarePen />新对话</Link>
      </FocusEmpty>
    )
    return (
      <FocusEmpty icon={filter === 'pending' ? <ShieldAlert /> : <CircleCheck />}
        title={filter === 'pending' ? '没有待确认的任务' : hasMore ? '当前列表中没有已完成的任务' : '还没有已完成的任务'}>
        {filter === 'completed' && hasMore && <button type="button" onClick={() => setOffset(rows.length)}>加载更多状态</button>}
        <button type="button" className="is-secondary" onClick={() => setFilter('all')}>查看全部任务</button>
      </FocusEmpty>
    )
  }

  return <section className="focus-records-page">
    <div>
      <header>
        <h1>运行记录</h1>
        <RecordsLink className="focus-log-link" label="主机日志"><ScrollText />主机日志</RecordsLink>
      </header>
      <div className="focus-record-filters" role="group" aria-label="任务状态">
        {filters.map(([key, label, Icon]) => <button key={key} type="button" aria-pressed={key === filter}
          onClick={() => setFilter(key)}><Icon />{label}</button>)}
      </div>
      <div className="focus-record-table" aria-busy={busy}>
        <div className="focus-record-row"><span>任务</span><span>目标主机</span><span>状态</span><span>时间</span></div>
        {tasks.map(t => <Link key={t.id} className="focus-record-row" to={'/chat/' + encodeURIComponent(t.id)}
          state={{ targetHostId: t.hostId ?? 0 }}>
          <b>{t.title || '未命名会话'}</b>
          <code>{t.hostName || (t.hostId ? '历史主机 #' + t.hostId : '未关联主机')}</code>
          <span><small data-state={t.state}>{labels[t.state] ?? '暂无状态'}</small></span>
          <time title={formatDateTime(t.updatedAt)}>{formatRelativeTime(t.updatedAt)}</time>
        </Link>)}
        {!tasks.length && empty()}
        {!!tasks.length && failed && <button type="button" disabled={busy} onClick={retry}>状态加载失败，点击重试</button>}
        {!!tasks.length && !failed && hasMore && <button type="button" disabled={busy}
          onClick={() => setOffset(rows.length)}>加载更多状态</button>}
      </div>
    </div>
  </section>
}
