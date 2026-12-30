import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { App, Dropdown, Input, Modal, type MenuProps } from 'antd'
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { Archive, ArchiveRestore, ArrowLeft, ChevronDown, PanelRight, PencilLine } from 'lucide-react'
import { AyeIcon } from '@/components/AyeIcon'
import { AyeMark, HostGlyph } from '@/components/HostGlyph'
import { ArchivedSessions } from '@/components/settings/QuickPreferences'
import { HostPicker } from '@/components/servers/HostPicker'
import { selectCurrentHost, useHostStore } from '@/store/useHostStore'
import { useSessionsStore } from '@/store/useSessionsStore'
import { useChatSidebar } from '@/store/useChatSidebar'
import { useAppearance } from '@/store/useAppearance'
import { setLastSessionId } from '@/lib/prefs'
import { setTheme } from '@/lib/theme'
import { openFocusTool, useFocusTools, useTargetTool } from './FocusTools'
import { useWorkspaceTools } from './WorkspaceBar'

export function FocusBrand() {
  const { collapsed, toggle } = useChatSidebar()
  const label = collapsed ? '展开侧栏' : '收起侧栏'
  return <div className={'focus-brand' + (collapsed ? ' folded' : '')}>
    {!collapsed && <Link to="/chat" aria-label="回到对话"><AyeMark /><b>aye-aye</b></Link>}
    <button type="button" title={label} aria-label={label} aria-controls="focus-sidebar"
      aria-expanded={!collapsed} onClick={toggle}>
      <AyeIcon name="panel" size={17} />
    </button>
  </div>
}

interface ChatContext {
  title: string
  sessionId?: string
  answer?: string
  busy: boolean
  closePanel: () => void
  onOpenShortcuts: () => void
  children?: ReactNode
}

// 在窗口标题栏中渲染实际会话，避免复制流式状态或另起一排工具栏。
export function ChatHeader(props: ChatContext) {
  const slot = useOutletContext<HTMLElement | null>()
  const host = useHostStore(selectCurrentHost)
  if (!slot) return null
  return createPortal(<>
    <HostPicker placement="bottomLeft">
      <button type="button" className="focus-crumb" title={'切换主机 · ' + (host?.name || '未选择')}>
        <HostGlyph hostId={host?.id} tile={false} size={17} /><span>{host?.name ?? '选择主机'}</span>
      </button>
    </HostPicker>
    <span className="focus-slash">/</span>
    <button type="button" className="focus-title" title={props.title}
      onClick={() => window.dispatchEvent(new CustomEvent('aye:search-tasks'))}>
      <span>{props.title}</span><ChevronDown size={13} />
    </button>
    <div className="frame-top-drag" />
    {props.children}
    <Actions chat={props} onKeys={props.onOpenShortcuts} />
  </>, slot)
}

export function PageHeader() {
  const { open, dialog } = useWorkspaceTools()
  return <>
    <Link className="focus-return" to="/chat"><ArrowLeft size={16} />返回对话</Link>
    <div className="frame-top-drag" />
    <Actions onKeys={() => open('keys')} />
    {dialog}
  </>
}

function Actions({ chat, onKeys }: { chat?: ChatContext; onKeys: () => void }) {
  const terminal = useFocusTools(s => s.terminal)
  const right = useFocusTools(s => s.right)
  const { blocked, target, open } = useTargetTool()
  const suffix = target ? ' · ' + target.name : ''
  const label = right ? '收起工具区' : '展开工具区'
  return <>
    {!chat && target && <span className="focus-tool-target" title={target.name}>
      <HostGlyph hostId={target.id} tile={false} size={15} /><span>{target.name}</span>
    </span>}
    <button type="button" title={'终端' + suffix} aria-label="终端" aria-pressed={!blocked && terminal}
      onClick={() => open('terminal', 'toggle')}><AyeIcon name="terminal" size={16} /><span>终端</span></button>
    <button type="button" title={'文件' + suffix} aria-label="文件" aria-pressed={!blocked && right === 'files'}
      onClick={() => open('files', 'toggle')}><AyeIcon name="folder" size={16} /><span>文件</span></button>
    {chat && <button type="button" title={label} aria-label={label} className="focus-solo" aria-pressed={!!right}
      onClick={() => right === 'ledger' || right === 'detail' ? chat.closePanel() : openFocusTool(right ?? 'logs', 'toggle')}>
      <PanelRight size={17} />
    </button>}
    <span className="focus-divider" />
    <MoreActions chat={chat} onKeys={onKeys} />
  </>
}

function MoreActions({ chat, onKeys }: { chat?: ChatContext; onKeys: () => void }) {
  const { message } = App.useApp()
  const location = useLocation()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<'rename' | 'archive' | null>(null)
  const [draft, setDraft] = useState('')
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const archived = useSessionsStore(s => s.archived)
  const rename = useSessionsStore(s => s.rename)
  const setArchived = useSessionsStore(s => s.setArchived)
  const { scene, scenePaused, toggle, reduced, motionEnabled } = useAppearance()
  const id = chat?.sessionId
  const isArchived = !!id && archived.includes(id)
  const items: MenuProps['items'] = []
  if (id) {
    items.push(
      { key: 'rename', label: '重命名对话', icon: <PencilLine size={16} />, onClick: () => {
        setDraft(chat.title); setDialog('rename')
      } },
      { key: 'copy', label: '复制回答', icon: <AyeIcon name="copy" size={16} />, disabled: !chat.answer,
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(chat.answer ?? '')
            void message.success('已复制回答')
          } catch { void message.error('无法访问剪贴板，请手动复制') }
        } },
    )
  }
  items.push({ key: 'records', icon: <AyeIcon name="history" size={16} />,
    label: <Link className="chat-menu-link" to="/records">运行记录</Link> })
  if (id) items.push({
    key: 'archive', label: isArchived ? '恢复对话' : '归档对话', icon: <Archive size={16} />,
    disabled: chat.busy, onClick: () => {
      setArchived(id, !isArchived)
      if (isArchived) return
      setLastSessionId(null)
      navigate('/chat?new=1')
      void message.success('已归档，可在「更多操作」中恢复')
    },
  })
  if (archived.length) items.push({ key: 'restore', label: '已归档的对话', icon: <ArchiveRestore size={16} />,
    onClick: () => setDialog('archive') })
  items.push(
    { type: 'divider' },
    { key: 'theme', label: dark ? '切换到浅色' : '切换到深色', icon: <AyeIcon name={dark ? 'sun' : 'moon'} size={16} />,
      onClick: () => setTheme(dark ? 'light' : 'dark') },
    { key: 'keys', label: '快捷键', icon: <AyeIcon name="keys" size={16} />, onClick: onKeys },
    { key: 'settings', label: '偏好设置', icon: <AyeIcon name="gear" size={16} />,
      onClick: () => navigate('/settings/preferences', { state: { background: location } }) },
  )
  if (chat && !id && scene && !reduced && motionEnabled) items.push({
    key: 'scene', label: scenePaused ? '播放首页动效' : '暂停首页动效', onClick: () => toggle('scenePaused'),
  })
  const save = () => {
    if (!id || !draft.trim()) return
    rename(id, draft.trim())
    setDialog(null)
  }
  return <>
    <Dropdown trigger={['click']} placement="bottomRight" autoFocus overlayClassName="chat-action-menu focus-options"
      onOpenChange={open => { if (open) setDark(document.documentElement.classList.contains('dark')) }} menu={{ items }}>
      <button type="button" className="focus-solo" title="更多操作" aria-label="更多操作" aria-haspopup="menu">
        <AyeIcon name="more" size={18} />
      </button>
    </Dropdown>
    <Modal open={dialog === 'rename'} className="focus-dialog" title="重命名对话" width={390} centered destroyOnHidden
      onCancel={() => setDialog(null)} okText="保存" cancelText="取消" onOk={save} okButtonProps={{ disabled: !draft.trim() }}>
      <Input autoFocus aria-label="对话名称" maxLength={120} value={draft} onChange={e => setDraft(e.target.value)}
        onPressEnter={e => { if (!e.nativeEvent.isComposing) save() }} />
    </Modal>
    {dialog === 'archive' && <ArchivedSessions onClose={() => setDialog(null)} />}
  </>
}
