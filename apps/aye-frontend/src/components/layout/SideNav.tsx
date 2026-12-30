import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom'
import { App, Modal, Popconfirm } from 'antd'
import {
  Box, ChevronDown, ChevronRight, ChevronsUpDown, History, Layers, ListTree, LoaderCircle,
  MessageSquare, Search, SearchX, Settings, SquarePen, Trash2,
} from 'lucide-react'
import type { Host } from '@/api/hostApi'
import type { SessionInfo } from '@/api/sessionsApi'
import { HostGlyph } from '@/components/HostGlyph'
import { FocusEmpty } from './FocusEmpty'
import { revealPrimary } from './FocusTools'
import { HostPicker } from '@/components/servers/HostPicker'
import { narrowWindow, savedCollapse, SIDEBAR_MAX, SIDEBAR_MIN, useChatSidebar } from '@/store/useChatSidebar'
import { useSessionsStore } from '@/store/useSessionsStore'
import { useHasDraft } from '@/store/composerDrafts'
import { useHostStore } from '@/store/useHostStore'
import { usePendingInteractions, useRunningSessionIds } from '@/store/useSessionRuntime'
import { HOST_CONNECTIONS_EVENT, hostStatusLabels } from '@/lib/hostConnections'
import { formatRelativeTime } from '@/lib/time'
import '@/styles/focus-sidebar.css'

const searchShortcut = /Mac/.test(navigator.platform) ? '⌘ ⇧ F' : 'Ctrl ⇧ F'
const titleOf = (session: SessionInfo) => session.title?.trim() || '未命名会话'
const groupName = (id: number, host?: Host) => host?.name || (id ? '历史主机 #' + id : '未关联主机')
const closeNarrow = () => {
  if (narrowWindow.matches) useChatSidebar.setState({ collapsed: true })
}
// Clicking the current destination does not change the route, but should still reveal its content.
const showDestination = () => {
  closeNarrow()
  revealPrimary()
}

function SessionTime({ id, time, active }: { id: string; time: string; active: boolean }) {
  const pending = useHasDraft(id)
  return pending && !active ? <small className="focus-draft">草稿</small>
    : <time>{time.replace(' 分钟前','m').replace(' 小时前','h')}</time>
}

// 主机 ID 是分组依据。即使主机已移除，也不能把历史对话归给当前连接。
function groupSessions(hosts: Host[], sessions: SessionInfo[]) {
  const groups = new Map<number, { id: number; name: string; entries: SessionInfo[] }>()
  for (const host of hosts) {
    if (host.id) groups.set(host.id, { id: host.id, name: host.name, entries: [] })
  }
  for (const entry of sessions) {
    const id = entry.hostId || 0
    if (!groups.has(id)) groups.set(id, { id, name: groupName(id), entries: [] })
    groups.get(id)!.entries.push(entry)
  }
  return [...groups.values()].filter(g => g.entries.length)
}

function TaskSearch({ onClose, onPick }: {
  onClose: () => void
  onPick: (session: SessionInfo) => void
}) {
  const navigate = useNavigate()
  const hosts = useHostStore(s => s.hosts)
  const sessions = useSessionsStore(s => s.sessions)
  const archived = useSessionsStore(s => s.archived)
  const input = useRef<HTMLInputElement>(null)
  const selected = useRef<HTMLButtonElement>(null)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    const byId = new Map(hosts.map(h => [h.id, h]))
    const archivedIds = new Set(archived)
    const items = sessions.map(session => {
      const id = session.hostId || 0
      return {
        key: 'session-' + session.id, title: titleOf(session), session, host: undefined,
        subtitle: [groupName(id, byId.get(id)), archivedIds.has(session.id) && '已归档', formatRelativeTime(session.updatedAt)]
          .filter(Boolean).join(' · '),
      }
    })
    const machines = hosts.filter(h => h.id != null).map(host => ({
      key: 'host-' + host.id, title: host.name, session: undefined, host,
      subtitle: '我的主机 · ' + host.username + '@' + host.address + ':' + host.port,
    }))
    return [...items, ...machines].filter(item =>
      (item.title + ' ' + item.subtitle).toLowerCase().includes(q))
  }, [hosts, sessions, query, archived])
  const active = Math.min(index, results.length - 1)
  const clearQuery = () => {
    setQuery('')
    setIndex(0)
    input.current?.focus()
  }

  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest' })
  }, [active, query])

  return <Modal open centered width={500} title="搜索对话和主机" footer={null} onCancel={onClose}
    className="focus-task-search" getContainer={false} afterOpenChange={open => { if (open) input.current?.focus() }}>
    <label className="focus-search-field">
      <Search size={17} />
      <input ref={input} autoComplete="off" role="combobox" aria-label="搜索对话和主机"
        aria-controls="focus-results" aria-expanded aria-autocomplete="list"
        aria-activedescendant={active < 0 ? undefined : 'focus-result-' + active}
        placeholder="输入对话标题、主机名称或地址" value={query}
        onChange={e => { setQuery(e.target.value); setIndex(0) }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || !results.length) return
          if (e.key === 'Enter') { e.preventDefault(); selected.current?.click() }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            setIndex((active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
          }
        }} />
    </label>
    <div className="focus-results" role="listbox" id="focus-results" aria-label="搜索结果">
      {results.map((item, i) => <button key={item.key} type="button" role="option" tabIndex={-1}
        id={'focus-result-' + i} aria-selected={active === i} ref={active === i ? selected : undefined}
        onClick={() => {
          onClose()
          if (item.session) onPick(item.session)
          else {
            showDestination()
            navigate('/hosts/' + item.host.id)
          }
        }}>
        {item.host ? <HostGlyph hostId={item.host.id} size={17} tile={false} /> : <MessageSquare size={16} />}
        <span>{item.title}<small>{item.subtitle}</small></span>
      </button>)}
    </div>
    {!results.length && (query.trim()
      ? <FocusEmpty compact icon={<SearchX />} title="没有匹配的对话或主机" detail="试试其他关键词，或按主机地址搜索。">
          <button type="button" className="is-secondary" onClick={clearQuery}>清空搜索</button>
        </FocusEmpty>
      : <FocusEmpty compact icon={<MessageSquare />} title="还没有对话或主机" detail="发送第一条消息后，就可以在这里找到对话。">
          <Link to="/chat?new=1" onClick={onClose}><SquarePen />新对话</Link>
          <Link className="is-secondary" to="/hosts" onClick={onClose}>我的主机</Link>
        </FocusEmpty>)}
  </Modal>
}

function SidebarResize() {
  const { width, setWidth } = useChatSidebar()
  const start = useRef(0)
  const update = (next: number) => setWidth(Math.max(SIDEBAR_MIN, next))
  return <div className="focus-side-resize" role="separator" aria-orientation="vertical" tabIndex={0}
    aria-label="调整侧栏宽度" title="拖动调整侧栏宽度，双击恢复默认"
    aria-valuemin={SIDEBAR_MIN} aria-valuemax={SIDEBAR_MAX}
    aria-valuenow={width || Math.round(Math.max(224, Math.min(274, window.innerWidth * .183)))}
    onDoubleClick={() => setWidth(0)}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return
      event.preventDefault()
      start.current = event.clientX - event.currentTarget.parentElement!.offsetWidth
      event.currentTarget.setPointerCapture(event.pointerId)
    }}
    onPointerMove={event => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) update(event.clientX - start.current)
    }}
    onKeyDown={event => {
      if (event.key === 'Home') { event.preventDefault(); setWidth(0); return }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const delta = (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 40 : 10)
      update(event.currentTarget.parentElement!.offsetWidth + delta)
    }} />
}

export default function SideNav() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const activeId = useMatch('/chat/:sessionId')?.params.sessionId
  const collapsed = useChatSidebar(s => s.collapsed)
  const sessions = useSessionsStore(s => s.sessions)
  const archived = useSessionsStore(s => s.archived)
  const loading = useSessionsStore(s => s.loading)
  const loaded = useSessionsStore(s => s.loaded)
  const loadSessions = useSessionsStore(s => s.load)
  const removeSession = useSessionsStore(s => s.remove)
  const hosts = useHostStore(s => s.hosts)
  const current = useHostStore(s => s.hosts.find(h => h.id === s.currentHostId))
  const hostStatus = useHostStore(s => current?.id ? s.serverStates[current.id]?.status ?? 'disconnected' : null)
  const running = useRunningSessionIds()
  const pending = usePendingInteractions()
  const groups = useMemo(() => {
    const excluded = new Set(archived)
    return groupSessions(hosts, sessions.filter(session => !excluded.has(session.id)))
  }, [hosts, sessions, archived])
  const [hidden, setHidden] = useState<number[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const activeGroup = sessions.find(s => s.id === activeId)?.hostId
  const activeButton = useRef<HTMLButtonElement>(null)
  const showSearch = () => { closeNarrow(); setSearchOpen(true) }

  useEffect(() => { void loadSessions() }, [loadSessions])
  useEffect(() => {
    if (activeId) setHidden(prev => prev.filter(id => id !== (activeGroup || 0)))
  }, [activeId, activeGroup])
  useEffect(() => {
    activeButton.current?.scrollIntoView({ block: 'nearest' })
  }, [activeId, activeGroup, collapsed, hidden])

  useEffect(() => {
    const resize = () => useChatSidebar.setState({ collapsed: savedCollapse() })
    const closeSearch = () => setSearchOpen(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return
      if (e.key === 'Escape') closeNarrow()
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        if (document.querySelector('[role="dialog"]:not([aria-hidden="true"])')) return
        e.preventDefault()
        showSearch()
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('aye:search-tasks', showSearch)
    window.addEventListener(HOST_CONNECTIONS_EVENT, closeSearch)
    narrowWindow.addEventListener('change', resize)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('aye:search-tasks', showSearch)
      window.removeEventListener(HOST_CONNECTIONS_EVENT, closeSearch)
      narrowWindow.removeEventListener('change', resize)
    }
  }, [])

  const deleteSession = async (id: string) => {
    try {
      await removeSession(id)
      if (activeId === id) navigate('/chat?new=1', { replace: true })
    } catch (e) {
      void message.error('删除失败，' + (e instanceof Error ? e.message : String(e)))
    }
  }
  const openSession = (session: SessionInfo) => {
    showDestination()
    if (session.id === activeId) return
    navigate('/chat/' + encodeURIComponent(session.id), {
      state: { targetHostId: session.hostId ?? 0 }
    })
  }
  const allHidden = groups.every(g => hidden.includes(g.id))
  const size = collapsed ? 18 : 17

  return <>
    {!collapsed && <button className="focus-side-mask" type="button" aria-label="收起侧栏" onClick={closeNarrow} />}
    <aside id="focus-sidebar" className={'focus-sidebar' + (collapsed ? ' is-collapsed' : '')}>
      <nav className="focus-side-nav" aria-label="主导航">
        <Link className="focus-new" to="/chat?new=1" title="新对话" aria-label="新对话" onClick={showDestination}>
          <SquarePen size={size} /><span>新对话</span>
        </Link>
        <button type="button" title="搜索对话和主机" aria-label="搜索对话和主机" aria-keyshortcuts="Control+Shift+F"
          onClick={showSearch}><Search size={size} /><span>搜索</span><kbd>{searchShortcut}</kbd></button>
        {collapsed && <><hr /><Link to="/chat" title="对话" aria-label="对话" onClick={showDestination}
          aria-current={location.pathname.startsWith('/chat') ? 'page' : undefined}><MessageSquare size={size} /></Link></>}
        <Link to="/hosts" title="我的主机" aria-label="我的主机" onClick={showDestination}
          aria-current={location.pathname.startsWith('/hosts') ? 'page' : undefined}>
          <Box size={size} /><span>我的主机</span>
        </Link>
        <Link to="/deployments" title="我的部署" aria-label="我的部署" onClick={showDestination}
          aria-current={location.pathname.startsWith('/deployments') ? 'page' : undefined}>
          <Layers size={size} /><span>我的部署</span>
        </Link>
        <Link to="/records" className="focus-records" title="运行记录" aria-label="运行记录" onClick={showDestination}
          aria-current={location.pathname === '/records' ? 'page' : undefined}>
          <History size={size} /><span>运行记录</span>
        </Link>
      </nav>
      {!collapsed && <>
        <div className="focus-tree-heading">最近对话
          {!!groups.length && <button type="button" title={allHidden ? '展开全部主机' : '收起全部主机'} aria-label="展开或收起主机分组"
            onClick={() => setHidden(allHidden ? [] : groups.map(g => g.id))}>
            <ListTree size={15} />
          </button>}
        </div>
        <div className="focus-tree">
          {groups.map(group => {
            const folded = hidden.includes(group.id)
            return <section key={group.id}>
              <button className="focus-group" type="button" title={group.name} aria-expanded={!folded}
                onClick={() => setHidden(folded ? hidden.filter(id => id !== group.id) : [...hidden, group.id])}>
                {group.id ? <HostGlyph hostId={group.id} size={17} tile={false} /> : <MessageSquare size={16} />}
                <span>{group.name}</span>{folded ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
              </button>
              {!folded && group.entries.map(session => {
                const wait = pending.find(item => item.sessionId === session.id)?.interaction
                const state = wait ? wait.kind === 'confirm' ? '待确认' : '待回复'
                  : running.includes(session.id) || session.runningTurn != null ? '执行中' : ''
                const active = session.id === activeId
                const title = titleOf(session)
                const time = formatRelativeTime(session.updatedAt)
                return <div className="focus-task-row" key={session.id}>
                  <button type="button" className="focus-task" ref={active ? activeButton : undefined}
                    aria-current={active ? 'page' : undefined} title={[title, group.name, state || time].join(' · ')}
                    onClick={() => openSession(session)}>
                    <span>{title}</span>
                    {wait ? <i role="img" aria-label={state} /> : state ? <LoaderCircle className="dsh-spin" size={13} aria-label={state} />
                      : <SessionTime id={session.id} time={time} active={active} />}
                  </button>
                  <Popconfirm title="删除这个会话？" description="删除后不可恢复。" okText="删除" cancelText="取消"
                    okButtonProps={{ danger: true }} onConfirm={() => deleteSession(session.id)}>
                    <button type="button" className="focus-delete" title="删除会话" aria-label={'删除会话 ' + title}><Trash2 size={14} /></button>
                  </Popconfirm>
                </div>
              })}
            </section>
          })}
          {!groups.length && <div className="focus-tree-empty" role="status">
            {loading ? '正在读取对话…' : !loaded
              ? <button type="button" onClick={() => void loadSessions(true)}>加载失败，点击重试</button>
              : sessions.length ? <button type="button" onClick={showSearch}><Search size={13} />查找已归档的对话</button>
                : '发送消息后，最近对话会显示在这里。'}
          </div>}
        </div>
      </>}
      <div className="focus-side-footer">
        <HostPicker placement="topLeft" onSelected={closeNarrow}>
          <button type="button" className="focus-host-pin" title={[current?.name, '切换任务主机 (Ctrl+K)'].filter(Boolean).join(' · ')} aria-label="切换任务主机">
            {current?.id ? <HostGlyph hostId={current.id} size={collapsed ? 31 : 34} /> : <HostGlyph size={18} tile={false} />}
            {!collapsed && <><span className="focus-host-name"><b>{current?.name || '选择任务主机'}</b>
              <small data-status={hostStatus}><i />{hostStatus ? hostStatusLabels[hostStatus] : '未选择'}</small>
            </span><ChevronsUpDown size={14} /></>}
          </button>
        </HostPicker>
        <button type="button" className="focus-settings" title="偏好设置" aria-label="偏好设置"
          onClick={() => { closeNarrow(); navigate('/settings/preferences', { state: { background: location } }) }}>
          <Settings size={17} />
        </button>
      </div>
      {!collapsed && <SidebarResize />}
    </aside>
    {searchOpen && <TaskSearch onClose={() => setSearchOpen(false)} onPick={openSession} />}
  </>
}
