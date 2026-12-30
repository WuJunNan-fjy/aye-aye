import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Modal } from 'antd'
import { Check, Plus, Search, Server, Settings } from 'lucide-react'
import { HostGlyph } from '@/components/HostGlyph'
import { PaneState } from '@/components/layout/PaneState'
import { hostStatusLabels } from '@/lib/hostConnections'
import { connectHost } from '@/lib/sshConnect'
import { useHostStore } from '@/store/useHostStore'
import { retargetText } from '@/store/composerDrafts'
import HostFormModal from './HostFormModal'
import './host-connections.css'

export default function HostSwitcher({ request, onClose }: {
  request: { hostId?: number } | null
  onClose: () => void
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const hosts = useHostStore(s => s.hosts)
  const loaded = useHostStore(s => s.loaded)
  const loadHosts = useHostStore(s => s.loadHosts)
  const currentHostId = useHostStore(s => s.currentHostId)
  const selectHost = useHostStore(s => s.selectHost)
  const serverStates = useHostStore(s => s.serverStates)
  const disconnect = useHostStore(s => s.disconnect)

  const [query, setQuery] = useState('')
  const [detailId, setDetailId] = useState<number | null>(null)
  const [password, setPassword] = useState('')
  const [passwordRequired, setPasswordRequired] = useState(false)
  const [busy, setBusy] = useState<'connect' | 'disconnect' | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [loadError, setLoadError] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const rowsRef = useRef<HTMLDivElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setQuery('')
    setDetailId(request?.hostId ?? useHostStore.getState().currentHostId)
    setPassword('')
    setPasswordRequired(false)
    setFormOpen(false)
  }, [request])

  const open = request !== null
  useEffect(() => {
    if (!open || loaded) return
    let active = true
    setLoadError('')
    void loadHosts().catch(error => {
      if (active) setLoadError(error instanceof Error ? error.message : '请稍后重试')
    })
    return () => { active = false }
  }, [open, loaded, loadHosts])

  useEffect(() => {
    if (open && passwordRequired && !busy) passwordRef.current?.focus()
  }, [open, passwordRequired, busy])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return hosts.filter(host => host.id != null && [host.name, host.address, host.username]
      .some(value => value.toLowerCase().includes(term)))
  }, [hosts, query])

  const host = filtered.find(item => item.id === detailId) ?? filtered[0]
  const hostId = host?.id
  const state = hostId === undefined ? undefined : serverStates[hostId]
  const status = state?.status ?? 'disconnected'
  const isCurrent = hostId !== undefined && hostId === currentHostId
  const unavailable = busy !== null || status === 'connecting'
  const manageHosts = () => {
    onClose()
    if (location.pathname === '/hosts') return
    navigate('/hosts')
  }

  const doConnect = async () => {
    if (hostId === undefined || unavailable || (passwordRequired && !password)) return
    setBusy('connect')
    try {
      const result = await connectHost(hostId, passwordRequired ? password : undefined)
      setPassword('')
      if (result === 'connected') {
        // Ctrl+K 主动切换任务目标时另开对话。在工具行补连指定主机时仍留在原会话。
        if (!isCurrent && location.pathname === '/chat') retargetText(currentHostId, hostId)
        if (!isCurrent && request?.hostId !== hostId && /^\/chat\/[^/]+/.test(location.pathname)) {
          navigate('/chat?new=1')
        }
        onClose()
      }
      else if (result === 'need_password' || (result === 'failed' && host?.authType === 'PASSWORD')) {
        setPasswordRequired(true)
      }
    } finally {
      setBusy(null)
    }
  }

  const doDisconnect = async () => {
    if (hostId === undefined || unavailable) return
    setBusy('disconnect')
    try {
      await disconnect(hostId)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open={open}
      title="主机连接"
      width={600}
      centered
      footer={null}
      destroyOnHidden
      className="host-connections"
      closable={!busy && !formOpen}
      keyboard={!busy && !formOpen}
      maskClosable={!busy && !formOpen}
      onCancel={onClose}
      afterOpenChange={visible => {
        if (visible) searchRef.current?.focus()
      }}
    >
      {hosts.length === 0 ? (
        loaded ? (
          <PaneState icon={<Server />} title="还没有主机" detail="添加 SSH 主机后，即可在这里连接或将它设为任务主机。">
            <button type="button" className="dsh-btn dsh-btn-primary" onClick={() => setFormOpen(true)}>
              <Plus /> 添加主机
            </button>
          </PaneState>
        ) : loadError ? (
          <PaneState tone="error" title="无法加载主机" detail={loadError}>
            <button type="button" className="dsh-btn dsh-btn-outline" onClick={() => {
              setLoadError('')
              void loadHosts().catch(error => setLoadError(error instanceof Error ? error.message : '请稍后重试'))
            }}>重试</button>
          </PaneState>
        ) : <PaneState tone="loading" title="正在加载主机" />
      ) : (
        <>
          <div className="host-connections-grid">
            <div className="host-connections-list">
              <label className="dsh-input-wrap host-connections-search">
                <span className="dsh-input-icon"><Search size={15} aria-hidden="true" /></span>
                <input ref={searchRef} type="search" className="dsh-input" aria-label="搜索主机" placeholder="搜索主机"
                  value={query} disabled={!!busy} onChange={event => {
                    setQuery(event.target.value)
                    setPassword('')
                    setPasswordRequired(false)
                  }} onKeyDown={event => {
                    if (!['ArrowDown', 'Enter'].includes(event.key) || event.nativeEvent.isComposing) return
                    event.preventDefault()
                    rowsRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
                  }} />
              </label>
              <div ref={rowsRef} className="host-connections-rows" aria-label="主机列表" onKeyDown={event => {
                if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
                event.preventDefault()
                const rows = Array.from(event.currentTarget.querySelectorAll('button'))
                const index = rows.indexOf(event.target as HTMLButtonElement)
                if (event.key === 'ArrowUp' && index === 0) searchRef.current?.focus()
                else rows[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
              }}>
                {filtered.length === 0 && <p className="host-connections-no-results">没有匹配的主机</p>}
                {filtered.map(item => {
                  const itemStatus = item.id == null ? 'disconnected' : serverStates[item.id]?.status ?? 'disconnected'
                  return (
                    <button key={item.id} type="button" className="host-connections-row"
                      aria-pressed={item.id === hostId} disabled={!!busy}
                      onClick={() => {
                        if (item.id === hostId) return
                        setDetailId(item.id ?? null)
                        setPassword('')
                        setPasswordRequired(false)
                      }}>
                      <HostGlyph hostId={item.id} size={26} />
                      <span className="host-connections-row-label">
                        <strong title={item.name}>{item.name}</strong>
                        <small><span className="host-connection-dot" data-status={itemStatus} aria-hidden="true" /> {hostStatusLabels[itemStatus]}</small>
                      </span>
                      {item.id === currentHostId && <Check size={14} aria-label="当前任务主机" />}
                    </button>
                  )
                })}
              </div>
            </div>
            {host ? (
              <section className="host-connections-detail" aria-label="主机详情">
                <header>
                  <h3>{host.name}</h3>
                  <p><code>{host.username}@{host.address}:{host.port}</code></p>
                </header>
                <dl>
                  <div><dt>连接状态</dt><dd><span className="host-connection-dot" data-status={status} />{hostStatusLabels[status]}</dd></div>
                  <div><dt>认证方式</dt><dd>{host.authType === 'PRIVATE_KEY' ? '私钥' : '密码'}</dd></div>
                </dl>
                {isCurrent && <span className="host-connections-current"><Check size={14} aria-hidden="true" /> 当前任务主机</span>}
                {status === 'error' && state?.error && <p className="host-connections-error" role="alert">{state.error}</p>}
                {passwordRequired && <label className="host-connections-password">
                  SSH 密码
                  <input ref={passwordRef} type="password" autoComplete="off" className="dsh-input"
                    value={password} disabled={unavailable} onChange={event => setPassword(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' && !event.nativeEvent.isComposing) void doConnect()
                    }} />
                </label>}
                <div className="host-connections-actions">
                  {!isCurrent && (
                    <button type="button" className="dsh-btn dsh-btn-outline" disabled={unavailable}
                      onClick={() => {
                        if (hostId === undefined) return
                        if (location.pathname === '/chat') retargetText(currentHostId, hostId)
                        selectHost(hostId)
                        if (/^\/chat\/[^/]+/.test(location.pathname)) navigate('/chat?new=1')
                        onClose()
                      }}>设为任务主机</button>
                  )}
                  {status === 'connected' ? (
                    <button type="button" className="dsh-btn dsh-btn-outline" disabled={unavailable}
                      onClick={() => void doDisconnect()}>{busy === 'disconnect' ? '断开中…' : '断开连接'}</button>
                  ) : (
                    <button type="button" className="dsh-btn dsh-btn-primary"
                      disabled={unavailable || (passwordRequired && !password)}
                      onClick={() => void doConnect()}>
                      {busy === 'connect' || status === 'connecting' ? '连接中…'
                        : status === 'error' ? '重试连接' : isCurrent ? '连接' : '连接并使用'}
                    </button>
                  )}
                </div>
              </section>
            ) : <div className="host-connections-detail"><p className="host-connections-no-results">试试主机名称或地址。</p></div>}
          </div>
          <div className="host-connections-footer">
            <button type="button" className="dsh-btn dsh-btn-sm dsh-btn-ghost" disabled={!!busy} onClick={() => setFormOpen(true)}><Plus /> 添加主机</button>
            <button type="button" className="dsh-btn dsh-btn-sm dsh-btn-ghost" disabled={!!busy} onClick={manageHosts}><Settings /> 管理主机</button>
          </div>
        </>
      )}
      <HostFormModal open={formOpen} editing={null} onClose={() => setFormOpen(false)}
        onSaved={item => { setQuery(''); setDetailId(item.id ?? null); setPassword(''); setPasswordRequired(false) }} />
    </Modal>
  )
}
