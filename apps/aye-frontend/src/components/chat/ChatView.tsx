import type { ReactNode, RefObject } from 'react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Dropdown } from 'antd'
import { Ellipsis, FileText } from 'lucide-react'
import { useChatSidebar } from '@/store/useChatSidebar'
import { RecordsLink } from '@/components/layout/RecordsLink'
import { WorkspaceBar } from '@/components/layout/WorkspaceBar'
import { AyeIcon } from '@/components/AyeIcon'
import type { CharacterState } from '@/components/ai-character/characterState'
import { ConversationThread } from './ConversationThread'
import { Seaside } from './Seaside'
import { PaperPlane } from './PaperPlane'
import { useAppearance } from '@/store/useAppearance'
import { ChatRightPanel, type RightTab } from './ChatRightPanel'
import type { LedgerEntry, ToolRow, Turn } from '@/lib/turnModel'

/**
 * 对话视图外壳 —— 三栏：主对话列（顶栏 / 消息 / 输入座）+ 右栏（变更 / 详情）。
 * 只做布局：内容全部由对话页传入。
 */

interface Props {
  sessionId?: string
  diagnosisOrigin?: string
  title: string
  onOpenShortcuts: () => void
  interaction: ReactNode
  changes: number
  character: CharacterState
  stateWord: string
  turns: readonly Turn[]
  inspectedKey: string | null
  inspectedRow: ToolRow | null
  onInspect: (key: string) => void
  rightTab: RightTab
  onRightTab: (tab: RightTab) => void
  ledger: readonly LedgerEntry[]
  onUndo: (text: string) => void
  canUndo: boolean
  canResume: boolean
  onResume: () => void
  flowRef: RefObject<HTMLDivElement>
  onFlowScroll: () => void
  restoring: boolean
  empty: boolean
  welcome: ReactNode
  starters: ReactNode
  panelOpen: boolean
  onPanelOpen: (open: boolean) => void
  aboveSeat: ReactNode
  seat: ReactNode
}

export function ChatView({
  diagnosisOrigin, title, onOpenShortcuts, interaction, changes, character, stateWord,
  turns, inspectedKey, inspectedRow, onInspect, rightTab, onRightTab, ledger, onUndo,
  canUndo, canResume, onResume, flowRef, onFlowScroll, restoring, empty, welcome, aboveSeat, seat,
  starters, panelOpen, onPanelOpen, sessionId,
}: Props) {
  const home = empty && !restoring && !sessionId
  const scene = useAppearance(s => s.scene)
  const sidebar = useChatSidebar()
  useEffect(() => {
    if (!panelOpen) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onPanelOpen(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [panelOpen, onPanelOpen])
  return (
    <div className={`ag-chat${panelOpen ? ' show-panel' : ''}${empty && !restoring ? ' is-empty' : ''}${home ? ' is-home' : ''}${home && scene ? ' with-coast' : ''}`}>
      {home && scene && <Seaside />}
      {!home && (empty && !restoring ? <WorkspaceBar chat /> : <header className="ag-head">
        <button type="button" className={'ag-icon-btn chat-navigation-toggle' + (sidebar.collapsed ? ' is-collapsed' : '')}
          title="打开侧栏" aria-label="打开侧栏" onClick={sidebar.toggle}><AyeIcon name="panel" size={18} /></button>
        <h1 className="ag-head-title" title={title}>{title}</h1>
        <span className="ag-grow" />
        {!empty && !['idle', 'success'].includes(character) && <div className="ag-head-state" role="status" data-state={character}>
          <i className="turn-indicator" aria-hidden />
          <span>{stateWord}</span>
        </div>}
        {!empty && changes > 0 && <button type="button" className="ag-head-changes"
          aria-expanded={panelOpen && rightTab === 'ledger'} title="查看本次对话的变更"
          onClick={() => { onRightTab('ledger'); onPanelOpen(!panelOpen || rightTab !== 'ledger') }}>
          <FileText size={15} /><span>查看变更</span><b>{changes}</b>
        </button>}
        <Dropdown trigger={['click']} autoFocus overlayClassName="chat-action-menu" menu={{ items: [
          { key: 'records', icon: <AyeIcon name="history" size={16} />,
            label: <RecordsLink className="chat-menu-link" session={sessionId} label="操作记录">操作记录</RecordsLink> },
          { key: 'shortcuts', icon: <AyeIcon name="keys" size={16} />, label: '快捷键', onClick: onOpenShortcuts },
        ] }}>
          <button type="button" className="ag-icon-btn" aria-label="更多" title="更多" aria-haspopup="menu"><Ellipsis size={18} /></button>
        </Dropdown>
      </header>)}

      <div className="ag-scroll" ref={flowRef} onScroll={onFlowScroll}>
        <div className="ag-col">
          {restoring && empty
            ? <div className="ag-restore">正在恢复会话…</div>
            : empty
              ? <div className="ag-welcome">{home && scene && <PaperPlane />}{welcome}</div>
              : (
                <ConversationThread
                  turns={turns}
                  inspectedKey={inspectedKey}
                  onInspect={onInspect}
                  onOpenLedger={() => { onRightTab('ledger'); onPanelOpen(true) }}
                  canResume={canResume}
                  onResume={onResume}
                  pendingInteraction={!!interaction}
                />
              )}
          {interaction && <div className="chat-interaction">{interaction}</div>}
          <div className="ag-seat">
            {diagnosisOrigin && <Link className="diagnosis-origin" to={diagnosisOrigin}>
              <AyeIcon name="deploy" size={16} />返回部署记录
            </Link>}
            {aboveSeat}
            {seat}
          </div>
          {empty && !restoring && starters}
        </div>
      </div>

      {home && <WorkspaceBar chat home scene={scene} />}
      {panelOpen && <ChatRightPanel
        onClose={() => onPanelOpen(false)}
        tab={rightTab}
        onTab={onRightTab}
        ledger={ledger}
        row={inspectedRow}
        onUndo={onUndo}
        canUndo={canUndo}
      />}
    </div>
  )
}
