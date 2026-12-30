import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'
import { ArrowLeft, FolderOpen, Maximize2, Minimize2, ScrollText, SquareTerminal, X } from 'lucide-react'
import ServerFileTree, { type ServerFileTreeRef } from '@/components/files/ServerFileTree'
import UploadManager from '@/components/files/UploadManager'
import SshTerminalPanel, { type SshTerminalPanelRef } from '@/components/terminal/SshTerminalPanel'
import { useAiTerminalMirror } from '@/components/hosts/useAiTerminalMirror'
import { selectCurrentHost, selectSessionId, useHostStore } from '@/store/useHostStore'
import { openHostConnections } from '@/lib/hostConnections'
import type { RightTab } from '@/components/chat/ChatRightPanel'
import PanelResizer from './PanelResizer'
import FocusLogs from './FocusLogs'
import './focus-tools.css'

type Tool = 'terminal' | 'files' | 'logs'
type Panel = 'terminal' | 'right'
interface ToolsState {
  right: RightTab | 'files' | 'logs' | null
  terminal: boolean
  maximized: Panel | null
  compact: boolean
  reveal: { hostId: number; sessionId: string | null; path: string } | null
}

// Only panel state is shared with the title bar. Chat data and SSH refs stay local.
export const useFocusTools = create<ToolsState>(() => ({
  terminal: false, right: null, maximized: null, compact: false, reveal: null,
}))

// A host detail page may be inspecting a different server from the active task.
// Route every entry point through that page's explicit target confirmation.
export function useTargetTool() {
  const { pathname, search, state } = useLocation()
  const navigate = useNavigate()
  const detail = useMatch('/hosts/:hostId')?.params.hostId
  const current = useHostStore(selectCurrentHost)
  const target = useHostStore(s => detail ? s.hosts.find(h => h.id === Number(detail)) : current)
  const blocked = detail !== undefined && current?.id !== Number(detail)
  const open = (tool: 'terminal' | 'files', mode: 'open' | 'toggle' = 'open') => {
    if (!blocked) return openFocusTool(tool, mode)
    revealPrimary()
    const params = new URLSearchParams(search)
    params.set('tab', tool)
    params.delete('reveal')
    navigate({ pathname, search: params.toString() }, { replace: true, state })
  }
  return { blocked, target, open }
}

/** Restore the primary view on navigation without tearing down a live terminal. */
export function revealPrimary() {
  const { compact, maximized, right } = useFocusTools.getState()
  if (maximized) useFocusTools.setState({ maximized: null })
  if (compact && right) closePanel('right')
}

function closePanel(panel: Panel) {
  useFocusTools.setState(state => ({
    ...(panel === 'terminal' ? { terminal: false } : { right: null, reveal: null }),
    maximized: state.maximized === panel ? null : state.maximized,
  }))
}

export function openFocusTool(tool: Tool, mode: 'open' | 'toggle' = 'open') {
  const { right, terminal, maximized } = useFocusTools.getState()
  const panel = tool === 'terminal' ? 'terminal' : 'right'
  if (mode === 'toggle' && (!maximized || maximized === panel) && (tool === 'terminal' ? terminal : right === tool)) {
    closePanel(panel)
    return
  }
  useFocusTools.setState({
    ...(tool === 'terminal' ? { terminal: true } : { right: tool, reveal: null }),
    maximized: maximized === panel ? maximized : null,
  })
}

export function revealFocusFile(hostId: number, path: string) {
  const hostState = useHostStore.getState()
  const sessionId = selectSessionId(hostState)
  if (hostState.currentHostId !== hostId) return false
  useFocusTools.setState({ right: 'files', maximized: null, reveal: { hostId, sessionId, path } })
  return true
}

// ChatRightPanel portals its buttons and current ledger into this shared layout.
// Selecting a non-chat tab must clear the conversation's own inspection state too.
const ChatSlots = createContext<{ tabs: HTMLElement | null; body: HTMLElement | null }>({ tabs: null, body: null })
export function useFocusChatPanel(open: boolean, tab: RightTab, onClose: () => void) {
  const slots = useContext(ChatSlots)
  const close = useRef(onClose)
  useLayoutEffect(() => { close.current = onClose })
  useLayoutEffect(() => {
    if (!open) return
    useFocusTools.setState(state => ({
      right: tab, reveal: null, maximized: state.maximized === 'terminal' ? null : state.maximized,
    }))
  }, [open, tab])
  useLayoutEffect(() => {
    if (!open) return
    const isChat = ({ right }: ToolsState) => right === 'ledger' || right === 'detail'
    const unsubscribe = useFocusTools.subscribe((state, previous) => {
      if (isChat(previous) && !isChat(state)) close.current()
    })
    return () => {
      unsubscribe()
      if (isChat(useFocusTools.getState())) closePanel('right')
    }
  }, [open])
  return slots
}

function PanelControls({ panel }: { panel: Panel }) {
  const full = useFocusTools(s => s.maximized === panel)
  const compact = useFocusTools(s => s.compact)
  const label = panel === 'terminal' ? '终端' : '右侧面板'
  const maximize = (full ? '还原' : '最大化') + label
  return <>
    {(!compact || panel === 'terminal' || full) && <button type="button" className="ft-control" title={maximize} aria-label={maximize}
      onClick={() => useFocusTools.setState({ maximized: full ? null : panel })}>
      {full ? <Minimize2 /> : <Maximize2 />}
    </button>}
    <button type="button" className="ft-control" title={'关闭' + label} aria-label={'关闭' + label}
      onClick={() => closePanel(panel)}><X /></button>
  </>
}

function FilePane({ fileRef }: { fileRef: React.RefObject<ServerFileTreeRef> }) {
  const host = useHostStore(selectCurrentHost)
  const session = useHostStore(selectSessionId)
  const reveal = useFocusTools(s => s.reveal)
  useEffect(() => {
    if (!reveal || useFocusTools.getState().reveal !== reveal) return
    if (reveal.hostId === host?.id && (!reveal.sessionId || reveal.sessionId === session)) {
      if (!session) return
      fileRef.current?.revealFile(reveal.path)
    }
    useFocusTools.setState({ reveal: null })
  }, [reveal, session, fileRef, host?.id])
  return <div className="ft-files">
    {host && <button type="button" className="ft-host" onClick={() => openHostConnections(host.id)}
      title={'切换任务主机 · ' + host.name}><i data-connected={!!session} />{host.name}</button>}
    <ServerFileTree ref={fileRef} />
    <UploadManager />
  </div>
}

export function FocusTools({ children }: { children: ReactNode }) {
  const { right, terminal, maximized, compact } = useFocusTools()
  const { blocked, open } = useTargetTool()
  const { pathname, search } = useLocation()
  const layout = useRef<HTMLDivElement>(null)
  const host = useHostStore(selectCurrentHost)
  const session = useHostStore(selectSessionId)
  // 浏览其他主机时只暂藏原来的终端。切换任务主机后不能让旧面板自动打开另一台的 shell。
  const previousHost = useRef(host?.id)
  const changingHost = previousHost.current != null && previousHost.current !== host?.id
  const showTerminal = terminal && !blocked && !changingHost
  useLayoutEffect(() => {
    if (changingHost && terminal) closePanel('terminal')
    previousHost.current = host?.id
  }, [changingHost, terminal, host?.id])
  const terminalRef = useRef<SshTerminalPanelRef>(null)
  const fileRef = useRef<ServerFileTreeRef>(null)
  const [tabs, setTabs] = useState<HTMLDivElement | null>(null)
  const [body, setBody] = useState<HTMLDivElement | null>(null)
  const side = useRef<HTMLElement>(null)
  const bottom = useRef<HTMLElement>(null)
  const chat = right === 'ledger' || right === 'detail'
  useAiTerminalMirror(host?.id ?? 0, host?.hostKey, terminalRef, fileRef,
    !blocked && !!session && (showTerminal || right === 'files'))

  useLayoutEffect(() => {
    const node = layout.current!
    const update = () => {
      const narrow = node.clientWidth <= 625
      const previous = useFocusTools.getState()
      if (previous.compact === narrow) return
      useFocusTools.setState({ compact: narrow })
      if (narrow && previous.right && !previous.maximized) closePanel('right')
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // Ignore changes to filters and the consumption of ?tab=files&reveal=…
  useLayoutEffect(revealPrimary, [pathname])
  useLayoutEffect(() => {
    if (pathname === '/chat' && new URLSearchParams(search).get('new') === '1') revealPrimary()
  }, [pathname, search])
  useLayoutEffect(() => {
    if (!blocked) return
    if (useFocusTools.getState().right === 'files') closePanel('right')
    revealPrimary()
  }, [blocked])

  useEffect(() => {
    if (!maximized && !(compact && right)) return
    const restore = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented ||
          (event.target instanceof Element && event.target.closest('.xterm, [role="dialog"], input, textarea'))) return
      event.preventDefault()
      if (maximized === 'terminal') useFocusTools.setState({ maximized: null })
      else revealPrimary()
    }
    window.addEventListener('keydown', restore, true)
    return () => window.removeEventListener('keydown', restore, true)
  }, [maximized, compact, right])

  // Change only the panel basis on drag. The main view and xterm stay mounted,
  // and CSS constrains the result again whenever the window is resized.
  const resize = (panel: Panel, delta: number) => {
    const node = panel === 'right' ? side.current : bottom.current
    if (!node) return
    const size = panel === 'right' ? node.offsetWidth : node.offsetHeight
    node.style.setProperty('--ft-size', Math.max(0, size - delta) + 'px')
  }

  return <div ref={layout} className="ft-layout" data-max={maximized ?? undefined} data-compact={compact}>
    <div className="ft-workspace" data-split={!!right}>
      <div className="ft-primary">
        <ChatSlots.Provider value={{ tabs, body }}>{children}</ChatSlots.Provider>
      </div>
      {right && <PanelResizer onResize={delta => resize('right', delta)} />}
      <aside ref={side} hidden={!right} className="ft-side" aria-label="右侧工具面板">
        <div className="ft-bar">
          {compact && <button type="button" className="ft-control ft-back" onClick={revealPrimary}
            title="返回主视图" aria-label="返回主视图"><ArrowLeft /></button>}
          <div className="ft-tabs" role="group" aria-label="切换工具">
            <div ref={setTabs} className="ft-chat-tabs" />
            <button type="button" aria-pressed={right === 'files'} onClick={() => open('files')}>
              <FolderOpen />文件
            </button>
            <button type="button" aria-pressed={right === 'logs'} onClick={() => openFocusTool('logs')}>
              <ScrollText />日志
            </button>
          </div>
          <PanelControls panel="right" />
        </div>
        <div ref={setBody} className="ft-chat-panel" hidden={!chat} />
        {right === 'files' && !blocked && <FilePane key={host?.id} fileRef={fileRef} />}
        {right === 'logs' && <FocusLogs />}
      </aside>
    </div>
    {showTerminal && <PanelResizer direction="horizontal" onResize={delta => resize('terminal', delta)} />}
    <section ref={bottom} hidden={!showTerminal} className="ft-bottom" aria-label="SSH 终端">
      <div className="ft-bar">
        <strong><SquareTerminal />终端</strong>
        {host && <button type="button" className="ft-host" title={'切换任务主机 · ' + host.name}
          onClick={() => openHostConnections(host.id)}><i data-connected={!!session} />{host.name}</button>}
        <PanelControls panel="terminal" />
      </div>
      {terminal && !changingHost && <SshTerminalPanel ref={terminalRef} key={session} hideHeader />}
    </section>
  </div>
}

export default FocusTools
