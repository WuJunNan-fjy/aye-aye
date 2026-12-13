import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Popconfirm, message } from 'antd'
import { MessageSquare, Moon, Plus, ScrollText, Server, Settings, Sun, Trash2 } from 'lucide-react'
import { useSessionsStore } from '@/store/useSessionsStore'
import { useHostStore } from '@/store/useHostStore'
import { useHostMetricsStore } from '@/store/useHostMetricsStore'
import { hostStatusLabels } from '@/lib/hostConnections'
import { setTheme } from '@/lib/theme'
import { formatRelativeTime } from '@/lib/time'

/**
 * 左侧导航：主导航「对话 / 主机」，下面是当前区域的列表（会话或主机）。
 * 观测与设置收在页脚的小图标里——它们是辅助入口，不占主导航。
 */
export default function SideNav() {
  const navigate = useNavigate()
  const location = useLocation()
  const onHosts = location.pathname.startsWith('/hosts')
  const onObservability = location.pathname.startsWith('/observability')

  const sessions = useSessionsStore((s) => s.sessions)
  const loadSessions = useSessionsStore((s) => s.load)
  const removeSession = useSessionsStore((s) => s.remove)
  const hosts = useHostStore((s) => s.hosts)
  const serverStates = useHostStore((s) => s.serverStates)
  const loadHosts = useHostStore((s) => s.loadHosts)
  const metrics = useHostMetricsStore((s) => s.byHost)
  const loadMetrics = useHostMetricsStore((s) => s.load)

  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  useEffect(() => { void loadSessions() }, [loadSessions])
  useEffect(() => {
    void loadHosts().catch(() => { /* 列表加载失败由主机页呈现 */ })
    void loadMetrics()
  }, [loadHosts, loadMetrics])

  const toggleTheme = (): void => {
    const next = dark ? 'light' : 'dark'
    setTheme(next)
    setDark(!dark)
  }

  const handleDeleteSession = async (id: string): Promise<void> => {
    try {
      await removeSession(id)
      if (location.pathname === `/chat/${id}`) navigate('/chat?new=1', { replace: true })
    } catch (e) {
      message.error(`删除失败：${e instanceof Error ? e.message : String(e)}`)
    }
  }

  return (
    <aside className="ag-side">
      <nav className="ag-nav" aria-label="主导航">
        <button
          type="button"
          className={!onHosts && !onObservability ? 'is-on' : undefined}
          aria-current={!onHosts && !onObservability ? 'page' : undefined}
          onClick={() => navigate('/chat')}
        >
          <MessageSquare size={15} strokeWidth={1.7} aria-hidden="true" />
          对话
        </button>
        <button
          type="button"
          className={onHosts ? 'is-on' : undefined}
          aria-current={onHosts ? 'page' : undefined}
          onClick={() => navigate('/hosts')}
        >
          <Server size={15} strokeWidth={1.7} aria-hidden="true" />
          主机
        </button>
      </nav>

      {onObservability ? (
        <>
          <div className="ag-side-h"><h2>观测</h2></div>
          <ul className="ag-side-list">
            <li>
              <button
                type="button"
                className={`ag-side-item${location.pathname.startsWith('/observability/logs') ? ' is-on' : ''}`}
                onClick={() => navigate('/observability/logs')}
              >
                <b>操作日志</b>
                <span>工具调用、审批结果与输出</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className={`ag-side-item${location.pathname.startsWith('/observability/traces') ? ' is-on' : ''}`}
                onClick={() => navigate('/observability/traces')}
              >
                <b>Agent 追踪</b>
                <span>按会话看请求与耗时</span>
              </button>
            </li>
          </ul>
        </>
      ) : onHosts ? (
        <>
          <div className="ag-side-h"><h2>主机</h2></div>
          <ul className="ag-side-list">
            {hosts.filter((host) => host.id != null).map((host) => {
              const id = host.id as number
              const status = serverStates[id]?.status ?? 'disconnected'
              const os = metrics[id]?.os
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={`ag-side-item${location.pathname === `/hosts/${id}` ? ' is-on' : ''}`}
                    aria-current={location.pathname === `/hosts/${id}` ? 'page' : undefined}
                    onClick={() => navigate(`/hosts/${id}`)}
                  >
                    <b title={host.name}>{host.name}</b>
                    <span>{hostStatusLabels[status]}{os ? ` · ${os}` : ''}</span>
                  </button>
                </li>
              )
            })}
            {hosts.length === 0 && <li className="ag-side-empty">还没有主机</li>}
          </ul>
        </>
      ) : (
        <>
          <div className="ag-side-h">
            <h2>会话</h2>
            <button
              type="button"
              className="ag-icon-btn"
              title="新会话"
              aria-label="新会话"
              onClick={() => navigate('/chat?new=1')}
            >
              <Plus size={15} strokeWidth={1.8} />
            </button>
          </div>
          <ul className="ag-side-list">
            {sessions.map((session) => {
              const active = location.pathname === `/chat/${session.id}`
              const running = session.runningTurn != null
              const hostName = hosts.find((host) => host.id === session.hostId)?.name
              const sub = running
                ? '执行中'
                : [hostName, formatRelativeTime(session.updatedAt)].filter(Boolean).join(' · ')
              return (
                <li key={session.id}>
                  <button
                    type="button"
                    className={`ag-side-item${active ? ' is-on' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigate(`/chat/${session.id}`)}
                  >
                    <b title={session.title}>{session.title || '未命名会话'}</b>
                    <span>{sub}</span>
                  </button>
                  <Popconfirm
                    title="删除这个会话？"
                    description="删除后不可恢复。"
                    okText="删除"
                    cancelText="取消"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => handleDeleteSession(session.id)}
                  >
                    <button
                      type="button"
                      className="ag-side-del"
                      title="删除会话"
                      aria-label={`删除会话 ${session.title || ''}`}
                    >
                      <Trash2 size={13} strokeWidth={1.7} />
                    </button>
                  </Popconfirm>
                </li>
              )
            })}
            {sessions.length === 0 && <li className="ag-side-empty">还没有会话</li>}
          </ul>
        </>
      )}

      <div className="ag-side-foot">
        <button
          type="button"
          className="ag-icon-btn"
          title={dark ? '切到浅色' : '切到深色'}
          aria-label={dark ? '切到浅色' : '切到深色'}
          onClick={toggleTheme}
        >
          {dark ? <Sun size={15} strokeWidth={1.7} /> : <Moon size={15} strokeWidth={1.7} />}
        </button>
        <span className="ag-grow" />
        <button
          type="button"
          className={`ag-icon-btn${onObservability ? ' is-on' : ''}`}
          title="操作日志与 Agent 追踪"
          aria-label="操作日志与 Agent 追踪"
          onClick={() => navigate('/observability/logs')}
        >
          <ScrollText size={15} strokeWidth={1.7} />
        </button>
        <button
          type="button"
          className="ag-icon-btn"
          title="设置"
          aria-label="设置"
          onClick={() => navigate('/settings/general', { state: { from: location.pathname } })}
        >
          <Settings size={15} strokeWidth={1.7} />
        </button>
      </div>
    </aside>
  )
}
