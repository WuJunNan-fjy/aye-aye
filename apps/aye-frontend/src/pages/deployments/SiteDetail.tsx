import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AyeIcon } from '@/components/AyeIcon'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { App, Popconfirm } from 'antd'
import {
  ArrowLeft, ArrowUpRight, Check, Clock3, FileBox, FolderOpen, Globe,
  Hash, MessageSquare, Pencil, RefreshCw, Server, SquareTerminal, Trash2, Minus, X, StickyNote, Search,
} from 'lucide-react'
import { deployStages, type DeployRun } from '@/api/deployApi'
import { useHostMetricsStore } from '@/store/useHostMetricsStore'
import { useHostStore } from '@/store/useHostStore'
import { formatDateTime, formatRelativeTime } from '@/lib/time'
import { hostStatusLabels } from '@/lib/hostConnections'
import { Sparkline } from '@/components/hosts/Sparkline'
import { diagnosisDraft, deploymentStats, durationLabel, hostLabel, runStatus, sizeLabel, statusNames, type Site, type SiteStatus } from './siteModel'
import { SiteCover } from './SiteCover'
import { RecordsLink } from '@/components/layout/RecordsLink'

export function Status({ value }: { value: SiteStatus }) {
  return <span className="site-status" data-status={value}>
    {value === 'done' ? <AyeIcon name="check" size={13} /> : value === 'failed' ? <AyeIcon name="alert" size={13} /> : <i />}
    {statusNames[value]}
  </span>
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const { message } = App.useApp()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1800)
    return () => window.clearTimeout(timer)
  }, [copied])
  return <button className="ag-icon-btn" data-copied={copied} title={copied ? '已复制' : label} aria-label={copied ? '已复制' : label} onClick={async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch { void message.error('复制失败，请手动选择内容复制') }
  }}><AyeIcon name={copied ? "check" : "copy"} size={15} /></button>
}

function StageLog({ run, focus }: { run: DeployRun; focus: string | null }) {
  const [query, setQuery] = useState('')
  const results = deployStages.filter(({ id, title }) => {
    const stage = run.stages[id]
    return [title, stage?.summary, stage?.purpose, stage?.command].join(' ').toLowerCase()
      .includes(query.trim().toLowerCase())
  })
  const target = useRef<HTMLLIElement>(null)
  useLayoutEffect(() => {
    target.current?.scrollIntoView({ block: 'nearest' })
  }, [run.id, focus])
  const labels = { pending: '未开始', running: run.active ? '执行中' : '未完成', done: '已完成', failed: '失败', skipped: '已跳过' }
  return <div className="ag-tile">
    <div className="stage-search">
      <Search />
      <input value={query} placeholder="搜索阶段、说明或命令" aria-label="搜索部署日志"
        onKeyDown={e => { if (e.key === 'Escape') setQuery('') }} onChange={e => setQuery(e.target.value)} />
      {query && <button className="ag-icon-btn" onClick={() => setQuery('')} aria-label="清空搜索"><X /></button>}
    </div>
    {!results.length && <div className="ag-empty" role="status">没有匹配的阶段记录</div>}
    <ol className="stage-log">
    {results.map(item => {
      const { id, title } = item
      const i = deployStages.indexOf(item)
      const stage = run.stages[id]
      const status = stage?.status ?? 'pending'
      return <li key={id} data-status={status} ref={focus === id ? target : null}
        aria-current={focus === id ? 'step' : undefined}>
        <i>{status === 'done' ? <Check /> : i + 1}</i>
        <div>
          <b>{title}</b><span>{labels[status]}</span>
          {stage?.summary && <p>{stage.summary}</p>}
          {stage?.purpose && <p>{stage.purpose}</p>}
          {stage?.command && <div className="stage-command"><pre>{stage.command}</pre>
            <CopyButton value={stage.command} label="复制命令" /></div>}
        </div>
        {status !== 'pending' && <time>{formatDateTime(stage.ts)}</time>}
      </li>
    })}
    </ol>
  </div>
}

function HostSample({ site }: { site: Site }) {
  const sample = useHostMetricsStore(s => s.byHost[site.hostId])
  const supported = useHostMetricsStore(s => !s.unsupported)
  const load = useHostMetricsStore(s => s.load)
  const status = useHostStore(s => s.serverStates[site.hostId]?.status ?? 'disconnected')
  const hostId = site.host?.id
  useEffect(() => {
    if (!hostId || !supported) return
    const refresh = () => { if (!document.hidden) void load() }
    refresh()
    if (status !== 'connected') return
    const timer = window.setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [hostId, supported, load, status])
  if (!site.host) return null
  return (
    <section className="ag-section">
      <div className="ag-section-head"><h2>主机观测</h2>
        <Link className="ag-link" to={'/hosts/' + site.hostId}>查看主机 <ArrowUpRight /></Link>
      </div>
      <div className="ag-tile site-sample">
        <div className="sample-head"><AyeIcon name="server" size={20} /><b>{site.host.name}</b>
          <span className={'ag-badge is-' + status}>{hostStatusLabels[status]}</span></div>
        {sample && supported ? <>
          <div className="sample-data">
            <div><small>CPU 使用率</small><strong>{sample.cpu == null ? '—' : Math.round(sample.cpu) + '%'}</strong></div>
            <div><small>内存使用率</small><strong>{sample.mem == null ? '—' : Math.round(sample.mem) + '%'}</strong></div>
          </div>
          {sample.spark.length > 1 && <Sparkline values={sample.spark} off={status !== 'connected'} />}
          <small>{sample.spark.length > 1 && 'CPU 走势 · '}最近采样 {formatDateTime(sample.ts)}</small>
        </> : <small>{!supported ? '当前服务不提供指标' : status === 'connected' ? '等待首次采样' : '连接主机后可采集指标'}</small>}
      </div>
    </section>
  )
}

interface Props {
  site: Site
  refreshing: boolean
  onRefresh: () => void
  onEdit: () => void
  onRemove: () => Promise<void>
  onDeploy: () => void
  back: string
}

export function SiteDetail({ site, refreshing, onRefresh, onEdit, onRemove, onDeploy, back }: Props) {
  const [params, setParams] = useSearchParams()
  const current = params.get('tab')
  const tab = current === 'history' || current === 'logs' ? current : 'manage'
  const latest = site.runs[0]
  const stats = deploymentStats(site.runs)
  const selected = site.runs.find(r => String(r.id) === params.get('run')) ?? latest
  const showTab = (name: string, runId?: number, stage?: string) => {
    const next = new URLSearchParams(params)
    next.set('tab', name)
    if (runId) next.set('run', String(runId))
    else next.delete('run')
    if (stage) next.set('stage', stage)
    else next.delete('stage')
    setParams(next, { replace: true })
  }
  const contextRun = tab === 'logs' ? selected : latest
  const location = useLocation()
  const failure = contextRun && runStatus(contextRun) === 'failed' && deployStages.find(s => s.id === contextRun.currentStage)
  const problem = failure && <div className="site-failure">
    <AyeIcon name="alert" size={16} />
    <span><b>{failure.title}失败</b>　{contextRun.stages[failure.id].summary || '请查看本次部署的阶段日志。'}</span>
    <Link to="/chat?new=1" state={{
      diagnosis: {
        draft: diagnosisDraft(site.name, contextRun, failure.title),
        hostId: site.host?.id ?? null,
        origin: location.pathname + location.search,
      }
    }} className="ag-link">在对话中排查 <ArrowUpRight /></Link>
  </div>
  const chat = contextRun?.hasSession ? '/chat/' + encodeURIComponent(contextRun.sessionId) : null
  return <>
    <div className="ag-back"><Link to={back} className="ag-link"><ArrowLeft />返回我的部署</Link></div>
    <header className="ag-dhead">
      <div className="site-thumb"><SiteCover id={site.id} name={site.name} cover={site.cover} scene={site.scene} /></div>
      <div className="ag-dtitle">
        <h1><span>{site.name}</span><Status value={site.status} /></h1>
        <div className="ag-durl">{site.url ? <>
          <a href={site.url} target="_blank" rel="noopener noreferrer" title={site.url}>{site.url}</a>
          <CopyButton value={site.url} label="复制网址" />
        </> : <button className="ag-link" onClick={onEdit}>添加访问地址</button>}</div>
      </div>
      <div className="ag-dtools">
        <button className="ag-icon-btn" aria-label="刷新记录" title="刷新记录" onClick={onRefresh} disabled={refreshing}>
          <RefreshCw className={refreshing ? 'dsh-spin' : ''} />
        </button>
        <button className="ag-btn ag-btn-ghost" onClick={onEdit}><Pencil />编辑站点</button>
        {chat && <Link to={chat} state={{ targetHostId: contextRun.hostId }} className="ag-btn ag-btn-ghost"><MessageSquare />回到对话</Link>}
        <button className="ag-btn ag-btn-primary" disabled={latest?.active} onClick={onDeploy}>
          <AyeIcon name="rocket" size={17} />{latest ? '重新部署' : '新建部署'}
        </button>
      </div>
    </header>
    <nav className="ag-tabs" aria-label="站点详情">
      {Object.entries({ manage: '站点管理', history: '部署历史', logs: '部署日志' }).map(([id, name]) =>
        <button className={'ag-tab' + (id === tab ? ' is-on' : '')} key={id} aria-current={id === tab ? 'page' : undefined}
          onClick={() => showTab(id)}>{name}{id === 'history' && <small>{site.runs.length}</small>}</button>)}
    </nav>
    {tab === 'history' || tab === 'logs' ? (
      !latest ? <div className="collection-empty"><Clock3 /><h2>暂无部署记录</h2>
        <p>手动收录的站点仅保存访问资料，未关联部署会话。</p></div>
      : tab === 'history' ? <>
        <div className="ag-section-head"><h2>全部部署</h2>
          <small>成功 {stats.successful} 次 · 失败 {stats.failed} 次</small></div>
        <div className="ag-tile">
        {site.runs.map(run => <div className="ag-row site-history" key={run.id}>
          <div className="ag-row-text"><b>部署 #{run.id}</b> <Status value={runStatus(run)} />
            <p>{formatDateTime(run.createdAt)}{durationLabel(run) && ' · 耗时 ' + durationLabel(run)} · {run.artifact ? sizeLabel(run.artifact.size) : '未记录产物'}</p>
          </div>
          {run.hasSession && <Link className="ag-link" to={'/chat/' + encodeURIComponent(run.sessionId)}
            state={{ targetHostId: run.hostId }}>查看对话</Link>}
          <button className="ag-btn ag-btn-ghost" onClick={() => showTab('logs', run.id)}>查看日志</button>
        </div>)}
      </div></> : <section className="ag-section">
        <div className="ag-section-head"><h2>阶段记录</h2>
          {selected.hasSession && <RecordsLink className="ag-link" label="会话操作日志" session={selected.sessionId}>会话操作日志 <ArrowUpRight /></RecordsLink>}
          <select className="ag-select" aria-label="选择部署记录" value={selected.id} onChange={e => showTab('logs', Number(e.target.value))}>
            {site.runs.map(r => <option key={r.id} value={r.id}>#{r.id} · {formatDateTime(r.updatedAt)}</option>)}
          </select>
        </div>
        {problem}
        <StageLog key={selected.id} run={selected} focus={params.get('stage')} />
      </section>
    ) : <>
      {latest && <section className="ag-section">
        <div className="ag-tile site-pipeline">
          <div className="pipeline-heading"><h2>最近部署</h2><b>#{latest.id}</b>
            <span>更新于 {formatDateTime(latest.updatedAt)}</span>
            {durationLabel(latest) && <span>耗时 {durationLabel(latest)}</span>}
            <button className="ag-link" onClick={() => showTab('logs', latest.id, latest.currentStage)}>查看日志 <ArrowUpRight /></button>
          </div>
          <div className="pipeline-steps">{deployStages.map(({ id, title }, i) => {
            const stage = latest.stages[id]
            const status = stage?.status === 'running' && !latest.active ? 'pending' : stage?.status ?? 'pending'
            return <button key={id} data-status={status} title={stage?.summary ?? title}
              onClick={() => showTab('logs', latest.id, id)}>
              <i>{status === 'done' ? <Check /> : status === 'failed' ? <X /> : status === 'skipped' ? <Minus /> : i + 1}</i>{title}
            </button>
          })}</div>
          {problem || (latest.stages[latest.currentStage]?.summary && <p data-status={site.status}>
            {latest.stages[latest.currentStage].summary}
          </p>)}
        </div>
      </section>}
      <div className="site-overview">
        <section className="ag-section">
          <div className="ag-section-head"><h2>站点资源</h2>
            <small>{latest ? '来自最近一次部署' : '收录于 ' + formatRelativeTime(site.updatedAt)}</small>
          </div>
          <div className="ag-tile site-resources">
            <div className="ag-row"><Globe /><b>访问地址</b>
              {site.url ? <a href={site.url} target="_blank" rel="noopener noreferrer">{site.url}<ArrowUpRight /></a> : <span>未设置</span>}
              <button className="ag-link" onClick={onEdit}>更改</button>
            </div>
            <div className="ag-row"><Server /><b>目标主机</b><span>{hostLabel(site)}</span>
              {site.host ? <Link className="ag-link" to={'/hosts/' + site.hostId + '?tab=terminal'}><SquareTerminal />终端</Link>
                : !latest && <button className="ag-link" onClick={onEdit}>关联主机</button>}
            </div>
            {latest && <>
              <div className="ag-row"><FolderOpen /><b>远程目录</b><code>{latest.remoteAppDir || '未记录'}</code>
                {latest.remoteAppDir && <CopyButton value={latest.remoteAppDir} label="复制路径" />}
                {site.host && <Link className="ag-link" to={'/hosts/' + site.hostId + '?tab=files'}>文件管理</Link>}
              </div>
              <div className="ag-row"><FileBox /><b>构建产物</b>
                <code>{latest.artifact ? latest.artifact.localPath + ' · ' + sizeLabel(latest.artifact.size) : '未记录'}</code>
              </div>
              <div className="ag-row"><Hash /><b>部署时 PID</b><code>{latest.remotePid ?? '未记录'}</code></div>
            </>}
            <div className="ag-row"><StickyNote /><b>站点备注</b>
              {site.note ? <span>{site.note}</span> : <button className="ag-link" onClick={onEdit}>添加备注</button>}
            </div>
          </div>
        </section>
        {(site.host || latest) && <div>
          <HostSample site={site} />
          {latest && <section className="ag-section">
            <div className="ag-section-head"><h2>部署概况</h2>
              <button className="ag-link" onClick={() => showTab('history')}>全部历史 <ArrowUpRight /></button>
            </div>
            <div className="ag-tile site-activity">
              <div><small>累计部署</small><strong>{site.runs.length} 次</strong></div>
              <div title="成功次数 ÷ 成功与失败次数之和"><small>部署成功率</small><strong>{stats.rate}</strong></div>
              {site.runs.length > 1 && <div className="site-run-strip" aria-label="近期部署，从旧到新">
                {site.runs.slice(0, 24).reverse().map(run => {
                  const label = '#' + run.id + ' · ' + statusNames[runStatus(run)] + ' · ' + formatDateTime(run.updatedAt)
                  return <button key={run.id} data-status={runStatus(run)} title={label} aria-label={label}
                    onClick={() => showTab('logs', run.id)} />
                })}
              </div>}
            </div>
          </section>}
        </div>}
      </div>
      {!latest && <Popconfirm title="从本地移除这个站点？" description="只会移除此客户端保存的资料，线上站点不受影响。"
        okText="移除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={onRemove}>
        <button className="ag-link site-remove"><Trash2 />移除收录</button>
      </Popconfirm>}
    </>}
  </>
}
