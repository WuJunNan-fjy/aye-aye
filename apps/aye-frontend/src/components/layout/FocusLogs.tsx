import { useEffect, useState } from 'react'
import { useMatch } from 'react-router-dom'
import { ArrowUpRight, ChevronRight, RefreshCw, ScrollText, Search } from 'lucide-react'
import observabilityApi, { type ActivityResult, type ActivityStatus } from '@/api/observabilityApi'
import { formatDateTime } from '@/lib/time'
import { selectCurrentHost, useHostStore } from '@/store/useHostStore'
import { RecordsLink } from './RecordsLink'
import { PaneState } from './PaneState'
import { FocusEmpty } from './FocusEmpty'

const statuses: Record<ActivityStatus, string> = {
  success: '成功', running: '运行中', failed: '失败', interrupted: '中断',
}

/** A compact view of the same operation log as the full records dialog. */
export default function FocusLogs() {
  const session = useMatch('/chat/:sessionId')?.params.sessionId
  const hostPage = useMatch('/hosts/:hostId')?.params.hostId
  const host = useHostStore(selectCurrentHost)
  const hostId = session ? undefined : Number(hostPage) || host?.id
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<ActivityResult>()
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    setResult(undefined)
    setError(false)
    const timer = window.setTimeout(() => {
      void observabilityApi.activity({
        sessionId: session, hostId, status: status || undefined,
        search: search.trim() || undefined, limit: 50,
      }).then(data => {
        if (active) setResult(data)
      }).catch(() => {
        if (active) setError(true)
      })
    }, search ? 250 : 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [hostId, session, search, status, revision])

  return <div className="ft-logs">
    <div className="ft-log-scope">
      <span>{session ? '本次对话' : hostId ? '当前主机' : '全部主机'} · 操作日志</span>
      <RecordsLink label="查看全部操作日志" className="ft-all" session={session} host={hostId}>
        全部记录<ArrowUpRight />
      </RecordsLink>
    </div>
    <div className="ft-filters">
      <label><Search /><input type="search" aria-label="搜索操作日志" placeholder="搜索操作日志"
        value={search} onChange={event => setSearch(event.target.value)} /></label>
      <select aria-label="按操作状态筛选" value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">全部状态</option>
        {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <button type="button" title="刷新操作日志" aria-label="刷新操作日志" className="ft-control"
        onClick={() => setRevision(r => r + 1)}><RefreshCw /></button>
    </div>
    <div className="ft-log-list">
      {error ? <PaneState title="读取操作日志失败" tone="error">
        <button className="ag-link" type="button" onClick={() => setRevision(r => r + 1)}>重新加载</button>
      </PaneState> : !result ? <PaneState title="正在读取操作日志…" tone="loading" />
        : result.rows.length === 0 ? <FocusEmpty compact icon={<ScrollText />}
          title={status || search ? '没有匹配的操作' : '暂无操作记录'}
          detail={status || search ? '换个关键词或清除筛选条件。' : '任务执行后，命令和结果会显示在这里。'}>
          {(status || search) && <button type="button" onClick={() => { setStatus(''); setSearch('') }}>清除筛选</button>}
        </FocusEmpty>
          : result.rows.map(row => (
            <details key={row.sessionId + ':' + row.seq} className="ft-log">
              <summary>
                <time>{formatDateTime(row.tsMs)}</time>
                <span data-status={row.status}>{statuses[row.status]}</span>
                <strong>{row.command || row.toolName}</strong><ChevronRight />
              </summary>
              <div className="ft-log-details">
                <span>{[row.hostName, row.toolName, row.durationMs != null && row.durationMs + ' ms'].filter(Boolean).join(' · ')}</span>
                {row.command && <pre>{row.command}</pre>}
                {row.output && <pre>{row.output}</pre>}
              </div>
            </details>
          ))}
      {result && result.total > result.rows.length && <RecordsLink label="查看全部记录" className="ft-all" session={session} host={hostId}>
        查看全部记录<ArrowUpRight />
      </RecordsLink>}
    </div>
  </div>
}
