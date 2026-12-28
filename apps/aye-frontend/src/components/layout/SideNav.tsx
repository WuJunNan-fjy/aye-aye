import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { App, Drawer, Popconfirm } from 'antd'
import { Image as SceneIcon, ImageOff, Trash2, X } from 'lucide-react'
import { useAppearance } from '@/store/useAppearance'
import { useChatSidebar } from '@/store/useChatSidebar'
import { AyeIcon, type Glyph } from '@/components/AyeIcon'
import { useSessionsStore } from '@/store/useSessionsStore'
import { useHostStore } from '@/store/useHostStore'
import { hostStatusLabels, openHostConnections } from '@/lib/hostConnections'
import { setTheme } from '@/lib/theme'
import { formatRelativeTime } from '@/lib/time'
import { RecordsLink } from './RecordsLink'

const areas = [
  { to: '/chat', icon: 'chat', name: 'AI 对话' },
  { to: '/hosts', icon: 'server', name: '我的主机' },
  { to: '/deployments', icon: 'deploy', name: '我的部署' },
] as const

function sessionIcon(title: string): Glyph {
  if (/日志|报错|异常|log\b/i.test(title)) return 'logs'
  if (/部署|上线|发布|deploy/i.test(title)) return 'rocket'
  if (/磁盘|空间|disk/i.test(title)) return 'disk'
  if (/数据库|备份|sql/i.test(title)) return 'db'
  if (/防火墙|证书|权限|ssl/i.test(title)) return 'shield'
  if (/巡检|负载|内存|CPU|性能/i.test(title)) return 'inspect'
  if (/文件|配置|目录/.test(title)) return 'file'
  return 'text'
}

function dayGroup(ts: number) {
  const date = new Date(ts)
  const now = new Date()
  const age = (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
    - Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())) / 86400000
  return age < 1 ? '' : age === 1 ? '昨天' : age < 7 ? '过去 7 天' : age < 30 ? '过去 30 天' : '更早'
}

function Brand() {
  return <>
    <svg className="ag-mark" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="15" cy="16" r="11.4" fill="none" stroke="currentColor" strokeWidth="4" />
      <path stroke="currentColor" strokeWidth="4" strokeLinecap="round" d="M26.6 4.5v23" />
      <circle cx="15" cy="16" r="4.25" fill="var(--accent)" />
    </svg><b>aye-aye</b>
  </>
}

export default function SideNav({ home }: { home: boolean }) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const chat = location.pathname.startsWith('/chat')
  const thread = chat && !home
  const chatSidebar = useChatSidebar()
  const [small, setSmall] = useState(() => window.matchMedia('(max-width: 860px)').matches)
  const threadDrawer = thread && (small || chatSidebar.collapsed)
  const scene = useAppearance(s => s.scene)
  const toggleAppearance = useAppearance(s => s.toggle)
  const [compact, setCompact] = useState(() => localStorage.getItem('aye.sidebar') === 'compact')
  const [expanded, setExpanded] = useState(false)
  const [filter, setFilter] = useState<string | null>(null)
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const toggle = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const sessions = useSessionsStore(s => s.sessions)
  const loadSessions = useSessionsStore(s => s.load)
  const removeSession = useSessionsStore(s => s.remove)
  const hosts = useHostStore(s => s.hosts)
  const current = useHostStore(s => s.hosts.find(h => h.id === s.currentHostId))
  const states = useHostStore(s => s.serverStates)
  const hostStatus = current?.id ? states[current.id]?.status ?? 'disconnected' : null
  const matched = filter ? sessions.filter(s =>
    [s.title || '未命名会话', hosts.find(h => h.id === s.hostId)?.name].join(' ')
      .toLowerCase().includes(filter.trim().toLowerCase())) : sessions

  useEffect(() => { void loadSessions() }, [loadSessions])
  useEffect(() => {
    setExpanded(false); setFilter(null); useChatSidebar.getState().setOpen(false)
  }, [location.pathname, location.search])
  useEffect(() => {
    const media = window.matchMedia('(max-width: 860px)')
    const update = () => { setSmall(media.matches); useChatSidebar.getState().setOpen(false) }
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (!expanded || chat) return
    const close = () => setExpanded(false)
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) { close(); toggle.current?.focus() }
    }
    const small = window.matchMedia('(max-width: 860px)')
    small.addEventListener('change', close)
    window.addEventListener('keydown', escape)
    return () => {
      small.removeEventListener('change', close)
      window.removeEventListener('keydown', escape)
    }
  }, [expanded, chat])
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const handleDeleteSession = async (id: string) => {
    try {
      await removeSession(id)
      if (location.pathname === '/chat/' + id) navigate('/chat?new=1', { replace: true })
    } catch (e) {
      void message.error('删除失败，' + (e instanceof Error ? e.message : String(e)))
    }
  }

  const sidebar = (
    <aside className={'ag-side' + (chat ? ' is-chat' : '') + (!chat && compact ? ' is-compact' : '') + (expanded ? ' is-expanded' : '')}>
      <div className="ag-brand">
        <Brand />
        <button ref={toggle} className="ag-icon-btn" title="切换侧栏" aria-label="切换侧栏" onClick={() => {
          if (thread) { chatSidebar.toggle(); return }
          if (home || window.matchMedia('(max-width: 860px)').matches) { setExpanded(!expanded); return }
          localStorage.setItem('aye.sidebar', compact ? 'full' : 'compact')
          setCompact(!compact)
        }}><AyeIcon name="panel" size={19} /></button>
      </div>
      <nav className="ag-nav" aria-label="主导航">
        {areas.map(({ to, icon, name }) => {
          const active = location.pathname.startsWith('/' + to.split('/')[1])
          return <button key={to} type="button" className={active ? 'is-on' : ''}
            aria-label={name} title={name} aria-current={active ? 'page' : undefined} onClick={() => {
              setExpanded(false)
              if (to !== '/chat') navigate(to)
              else if (location.pathname !== '/chat') navigate('/chat?new=1')
            }}><AyeIcon name={icon} size={20} /><span>{name}</span></button>
        })}
      </nav>
      <div className="ag-side-content">
        <div className="ag-side-h">
          <h2>最近对话</h2>
          {sessions.length > 0 && <button className="ag-icon-btn" title="搜索会话" aria-label="搜索会话"
            aria-expanded={filter !== null} onClick={() => setFilter(filter === null ? '' : null)}><AyeIcon name="search" size={16} /></button>}
          <Link className="ag-icon-btn" title="新建对话" aria-label="新建对话" to="/chat?new=1" onClick={() => setExpanded(false)}><AyeIcon name="compose" size={17} /></Link>
        </div>
        {filter !== null && <div className="ag-side-search">
          <input ref={search} autoFocus value={filter} placeholder="搜索会话或主机" aria-label="搜索会话或主机"
            onChange={e => setFilter(e.target.value)} onKeyDown={e => {
              if (e.key === 'Escape' && !home) { e.preventDefault(); setFilter(null) }
            }} />
          <button className="ag-icon-btn" aria-label="关闭搜索" onClick={() => setFilter(null)}><X /></button>
        </div>}
        <ul className="ag-side-list">
          {matched.map((session, index) => {
            const active = location.pathname === '/chat/' + session.id
            const running = session.runningTurn != null
            const host = hosts.find(h => h.id === session.hostId)
            const title = session.title || '未命名会话'
            const group = dayGroup(session.updatedAt)
            const info = [host?.name, formatRelativeTime(session.updatedAt)].filter(Boolean).join(' · ')
            return <li key={session.id}>
              {group && (!index || dayGroup(matched[index - 1].updatedAt) !== group) && <div className="session-period">{group}</div>}
              <div className="session-line">
              <button type="button" className={'ag-side-item ag-session-item' + (active ? ' is-on' : '')}
                aria-current={active ? 'page' : undefined} title={title + ' · ' + info} onClick={() => {
                  setExpanded(false)
                  if (!active) navigate('/chat/' + session.id, { state: { targetHostId: session.hostId } })
                }}>
                {running ? <i className="ag-wait" /> : !chat && <AyeIcon name={sessionIcon(title)} size={16} />}
                <b>{title}</b>
                {running && <span>执行中</span>}
              </button>
              <Popconfirm title="删除这个会话？" description="删除后不可恢复。" okText="删除" cancelText="取消"
                okButtonProps={{ danger: true }} onConfirm={() => handleDeleteSession(session.id)}>
                <button className="ag-side-del" title="删除会话" aria-label={'删除会话 ' + title}><Trash2 /></button>
              </Popconfirm>
              </div>
            </li>
          })}
          {!matched.length && <li className="ag-side-empty">{filter ? '未找到匹配的会话' : '发送消息后，会话会保存在这里。'}</li>}
        </ul>
      </div>
      {!chat && <button className="ag-switch-host" title="切换任务主机 (Ctrl+K)" aria-label="切换任务主机"
        onClick={() => { setExpanded(false); openHostConnections() }}>
        <AyeIcon name="server" size={20} />
        <span><b>{current?.name || '选择任务主机'}</b>
          <small data-status={hostStatus}>{hostStatus ? hostStatusLabels[hostStatus] : '未选择'} · Ctrl K</small>
        </span><AyeIcon name="swap" size={15} />
      </button>}
      <div className="ag-side-foot">
        {!chat && <RecordsLink className="ag-side-settings" label="运行记录" onClick={() => setExpanded(false)}>
          <AyeIcon name="history" size={17} /><span>运行记录</span>
        </RecordsLink>}
        <button type="button" className="ag-side-settings" title="设置" aria-label="设置"
          onClick={() => { setExpanded(false); navigate('/settings/general', { state: { background: location } }) }}>
          <AyeIcon name="gear" size={18} />
          {chat && <span>偏好设置</span>}
        </button>
        <button type="button" className="ag-icon-btn" title={dark ? '切到浅色' : '切到深色'}
          aria-label={dark ? '切到浅色' : '切到深色'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
          <AyeIcon name={dark ? 'sun' : 'moon'} />
        </button>
      </div>
    </aside>
  )
  if (threadDrawer) return <Drawer open={chatSidebar.open}
    onClose={() => chatSidebar.setOpen(false)} placement="left" closable={false}
    aria-label="导航与对话" rootClassName="home-drawer chat-drawer" getContainer={false}
    rootStyle={{ position: 'absolute' }} styles={{ body: { padding: 0 } }} width="min(280px, 90vw)"
    afterOpenChange={open => { if (open) (search.current ?? toggle.current)?.focus() }}>
    {sidebar}
  </Drawer>
  if (!home) return <>
    {expanded && <button className="ag-side-mask" aria-label="收起侧栏" onClick={() => setExpanded(false)} />}
    {sidebar}
  </>
  const sceneLabel = scene ? '切换到纯色背景' : '显示首页风景'
  const themeLabel = dark ? '切到浅色' : '切到深色'
  return <>
    <header className="home-top">
      <button type="button" aria-label="打开侧栏" title="打开侧栏" aria-expanded={expanded}
        onClick={() => { setFilter(null); setExpanded(true) }}><AyeIcon name="panel" size={19} /></button>
      <Brand />
      <button className="home-history" type="button" aria-label="历史对话" title="历史对话"
        onClick={() => { setFilter(''); setExpanded(true) }}>
        <AyeIcon name="history" size={17} /><span>历史对话</span>
      </button>
      <span className="home-separator" />
      <button type="button" aria-label={sceneLabel} title={sceneLabel} onClick={() => toggleAppearance('scene')}>
        {scene ? <SceneIcon /> : <ImageOff />}
      </button>
      <button type="button" aria-label={themeLabel} title={themeLabel} onClick={() => setTheme(dark ? 'light' : 'dark')}>
        <AyeIcon name={dark ? 'sun' : 'moon'} size={18} />
      </button>
    </header>
    <Drawer open={expanded} onClose={() => setExpanded(false)} placement="left" closable={false}
      aria-label="导航与对话" rootClassName="home-drawer" getContainer={false}
      rootStyle={{ position: 'absolute' }} styles={{ body: { padding: 0 } }} width="min(296px, 90vw)"
      afterOpenChange={open => { if (open) (search.current ?? toggle.current)?.focus() }}>
      {sidebar}
    </Drawer>
  </>
}
