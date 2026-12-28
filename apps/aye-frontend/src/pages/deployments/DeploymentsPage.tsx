import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { App, Dropdown } from 'antd'
import { ArrowUpRight, Globe, History, Link2, Pencil, Pin, PinOff, RefreshCw, ScrollText } from 'lucide-react'
import { AyeIcon } from '@/components/AyeIcon'
import { listDeployRuns, type DeployRun } from '@/api/deployApi'
import { CollectionTools, FilterSelect, useCollectionView } from '@/components/layout/CollectionTools'
import { useHostStore } from '@/store/useHostStore'
import { useHostMetricsStore } from '@/store/useHostMetricsStore'
import { formatDateTime, formatRelativeTime } from '@/lib/time'
import { collectSites, hostLabel, statusNames, type Site, type SiteProfile } from './siteModel'
import { loadProfiles, removeProfile, saveProfile } from './siteProfiles'
import { CopyButton, SiteDetail, Status } from './SiteDetail'
import { EditSite, NewDeployment } from './SiteDialogs'
import { Landscape } from '@/components/layout/Landscape'
import { SiteCover } from './SiteCover'
import './deployments.css'

function SiteCard({ site, search, onEdit, onPin }: {
  site: Site; search: string; onEdit: () => void; onPin: () => void
}) {
  const to = '/deployments/' + site.id + search
  const tab = (name: string) => to + (search ? '&' : '?') + 'tab=' + name
  return (
    <article className="site-card">
      <SiteCover id={site.id} name={site.name} cover={site.cover} scene={site.scene} />
      <div className="site-card-body">
        <div className="site-card-title">
          {site.pinned && <Pin aria-label="已置顶" />}
          <Link to={to} title={site.name}>{site.name}</Link>
          <Status value={site.status} />
        </div>
        <div className="site-card-url">
          {site.url ? <>
            <a title={site.url} href={site.url} target="_blank" rel="noopener noreferrer">
              <span>{site.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span><ArrowUpRight />
            </a>
            <CopyButton value={site.url} label="复制网址" />
          </>
            : <button className="ag-link" onClick={onEdit}><Link2 />添加访问地址</button>}
        </div>
        <div className="site-card-meta">
          <AyeIcon name="server" size={15} /><span>{hostLabel(site)}</span>
          <time title={formatDateTime(site.updatedAt)}>{formatRelativeTime(site.updatedAt)}</time>
        </div>
      </div>
      <div className="site-actions">
        <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
          { key: 'pin', icon: site.pinned ? <PinOff /> : <Pin />, label: site.pinned ? '取消置顶' : '置顶站点', onClick: onPin },
          { key: 'edit', icon: <Pencil />, label: '编辑站点', onClick: onEdit },
          ...(site.runs.length ? [
            { key: 'history', icon: <History />, label: <Link to={tab('history')}>部署历史</Link> },
            { key: 'logs', icon: <ScrollText />, label: <Link to={tab('logs')}>部署日志</Link> },
          ] : []),
        ] }}>
          <button className="ag-icon-btn" aria-label={site.name + ' 的更多操作'} title="更多操作"><AyeIcon name="more" size={17} /></button>
        </Dropdown>
      </div>
    </article>
  )
}

export default function DeploymentsPage() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { siteId, sessionId } = useParams()
  const [params, setParams] = useSearchParams()
  const [view, onView] = useCollectionView('aye.deployments.view')
  const hosts = useHostStore(s => s.hosts)
  const [runs, setRuns] = useState<DeployRun[] | null>(null)
  const [profiles, setProfiles] = useState<SiteProfile[] | null>(null)
  const [editing, setEditing] = useState<Site | 'new' | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(false)
  const [localError, setLocalError] = useState(false)
  const request = useRef<AbortController>()
  const refresh = useCallback((manual = false) => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const signal = controller.signal
    setRefreshing(true)
    if (manual) {
      void useHostStore.getState().loadHosts().catch(() => {})
      void useHostMetricsStore.getState().load()
    }
    void listDeployRuns(signal).then(data => {
      if (signal.aborted) return
      setRuns(data)
      setError(false)
    }).catch(() => {
      if (signal.aborted) return
      setError(true)
      setRuns(prev => prev ?? [])
    }).finally(() => { if (!signal.aborted) setRefreshing(false) })
  }, [])

  useEffect(() => {
    let closed = false
    void loadProfiles().then(data => { if (!closed) setProfiles(data) }).catch(() => {
      if (!closed) { setLocalError(true); setProfiles([]) }
    })
    refresh()
    const onFocus = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', onFocus)
    window.addEventListener('aye:backend-restarted', onFocus)
    return () => {
      closed = true
      request.current?.abort()
      document.removeEventListener('visibilitychange', onFocus)
      window.removeEventListener('aye:backend-restarted', onFocus)
    }
  }, [refresh])
  useEffect(() => {
    if (!runs?.some(r => r.active) || error || refreshing) return
    const timer = window.setInterval(() => { if (!document.hidden) refresh() }, 5000)
    return () => window.clearInterval(timer)
  }, [runs, error, refreshing, refresh])

  const sites = useMemo(() => collectSites(runs ?? [], profiles ?? [], hosts), [runs, profiles, hosts])
  const query = params.get('q') ?? ''
  const filter = params.get('status') ?? ''
  const status = Object.hasOwn(statusNames, filter) ? filter : 'all'
  const hostId = Number(params.get('host')) || 0
  const listParams = new URLSearchParams(params)
  for (const key of ['new', 'tab', 'run', 'stage']) listParams.delete(key)
  const search = listParams.size ? '?' + listParams : ''
  const back = '/deployments' + search
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (!value || (key === 'status' && value === 'all')) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }
  const openDeploy = () => update('new', '1')
  const loading = profiles === null || runs === null
  const matching = sites.filter(s =>
    (!hostId || hostId === s.hostId)
    && [s.name, s.url, hostLabel(s), s.host?.address, s.note].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const visible = matching.filter(s => status === 'all' || s.status === status)
  // 列表和详情共享同一个路由组件，返回列表时还原滚动位置。
  const viewport = useRef<HTMLDivElement>(null)
  const scrollPosition = useRef(0)
  const inDetail = !!(siteId || sessionId)
  const tab = params.get('tab')
  const stage = params.get('stage')
  useLayoutEffect(() => {
    if (!viewport.current) return
    if (!inDetail) viewport.current.scrollTop = scrollPosition.current
    // 点击阶段时交给日志行定位，其余切换从标题和操作区开始。
    else if (!stage) viewport.current.scrollTop = 0
  }, [inDetail, tab, stage])
  const targetId = sessionId ? String(runs?.find(r => r.sessionId === sessionId)?.id) : siteId
  const site = sites.find(s => s.id === targetId || s.runs.some(r => String(r.id) === targetId))
  const currentHost = hosts.find(h => h.id === hostId)
  const pin = async (site: Site) => {
    const { id, name, hostId, url, cover, scene, note } = site
    const profile = { id, name, hostId, url, cover, scene, note, pinned: !site.pinned, savedAt: Date.now() }
    try {
      await saveProfile(profile)
      setProfiles(prev => [...(prev ?? []).filter(p => p.id !== id), profile])
      void message.success(site.pinned ? '已取消置顶' : '已置顶站点')
    } catch { void message.error('无法保存置顶状态，请检查本地存储权限') }
  }
  const add = <button className="ag-btn ag-btn-ghost" onClick={() => setEditing('new')}><Link2 />收录站点</button>
  const deploy = <button className="ag-btn ag-btn-primary" onClick={openDeploy}><AyeIcon name="plus" size={17} />新建部署</button>

  return <div className="ag-hostview site-page" ref={viewport}
    onScroll={e => { if (!inDetail) scrollPosition.current = e.currentTarget.scrollTop }} key={siteId ?? sessionId ?? 'home'}>
    <div className="ag-page">
      {error && <div role="alert" className="site-notice">
        暂时无法同步部署记录。请检查本地服务，已收录的站点仍可使用。
        <button className="ag-link" onClick={() => refresh(true)} disabled={refreshing}>重试</button>
      </div>}
      {localError && <div role="alert" className="site-notice">无法读取本地站点资料，请检查浏览器存储权限。</div>}
      {siteId || sessionId ? (
        loading ? <div className="ag-empty" role="status">正在读取站点…</div>
        : !site ? <div className="collection-empty"><Globe /><h2>未找到站点记录</h2>
          <p>部署刚开始时，阶段记录可能还未写入。</p>
          <div><Link className="ag-btn ag-btn-ghost" to={back}>我的部署</Link>
            <button className="ag-btn ag-btn-primary" onClick={() => refresh(true)}>重新加载</button></div>
        </div>
        : site.id !== siteId ? <Navigate to={'/deployments/' + site.id + (params.size ? '?' + params : '')} replace />
        : <SiteDetail site={site} back={back} onRefresh={() => refresh(true)} refreshing={refreshing}
          onEdit={() => setEditing(site)} onDeploy={openDeploy}
          onRemove={async () => {
            try {
              await removeProfile(site.id)
              setProfiles(prev => (prev ?? []).filter(p => p.id !== site.id))
              void message.success('已移除本地收录')
              navigate(back, { replace: true })
            } catch { void message.error('移除失败，请重试') }
          }} />
      ) : <>
        <header className="ag-phead">
          <div><h1>我的部署</h1>
            <p>{loading || !sites.length ? '管理部署项目与已收录的站点' :
              <>{matching.length} 个站点{matching.length > 0 && <span className="ag-count-sep" />}
                {Object.entries(statusNames).map(([key, label]) => {
                  const count = matching.filter(s => s.status === key).length
                  return count > 0 && <button key={key} className="site-stat" data-status={key}
                    aria-pressed={status === key} onClick={() => update('status', status === key ? 'all' : key)}>
                    {label} {count}
                  </button>
                })}
              </>}</p>
          </div>
          <div className="ag-dtools">
            <button className="ag-icon-btn" title="刷新" aria-label="刷新部署" onClick={() => refresh(true)} disabled={refreshing}>
              <RefreshCw className={refreshing ? 'dsh-spin' : ''} /></button>
            {sites.length > 0 && <>{add}{deploy}</>}
          </div>
        </header>
        {loading ? <div className="ag-empty" role="status">正在读取部署记录…</div>
        : !sites.length ? <div className="collection-empty">
          <div className="ag-empty-art"><Landscape /></div>
          <h2>{error ? '收录已有站点' : '部署你的第一个项目'}</h2>
          <p>{error ? '可以先将站点名称和访问地址保存在本机。' :
            <>从本地文件夹或 Git 仓库开始部署。已有上线服务？<br />收录访问地址，即可在这里集中管理。</>}</p>
          <div>{add}{deploy}</div>
        </div> : <>
          <CollectionTools placeholder="搜索站点、域名或主机" view={view} onView={onView} query={query}
            onQuery={q => update('q', q)} status={status} onStatus={s => update('status', s)} options={statusNames}>
            {(hosts.length > 0 || hostId > 0) && <FilterSelect label="按主机筛选" value={hostId ? String(hostId) : ''} onChange={id => update('host', id)}>
              <option value="">全部主机</option>
              {hostId > 0 && !currentHost && <option value={hostId}>主机 #{hostId}</option>}
              {hosts.map(host => <option key={host.id} value={host.id}>{host.name}</option>)}
            </FilterSelect>}
          </CollectionTools>
          {visible.length ? <div className={'site-collection ' + view}>
            {visible.map(s => <SiteCard key={s.id} site={s} search={search} onPin={() => void pin(s)} onEdit={() => setEditing(s)} />)}
          </div> : <div className="collection-empty"><Globe /><h2>没有匹配的站点</h2>
            <button className="ag-link" onClick={() => setParams({}, { replace: true })}>清除筛选条件</button></div>}
        </>}
      </>}
    </div>
    {editing && <EditSite initialHost={currentHost?.id} site={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)}
      onSaved={value => {
        setProfiles(prev => [...(prev ?? []).filter(p => p.id !== value.id), value])
        if (editing === 'new') setParams({}, { replace: true })
        setEditing(null)
        void message.success('已保存站点资料')
      }} />}
    {params.has('new') && (!inDetail || site) && <NewDeployment onClose={() => update('new', '')}
      initialHost={site ? (site.host?.id ?? 0) : currentHost?.id} previous={site?.runs[0]} />}
  </div>
}
