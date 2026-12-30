import type { ReactNode, RefObject } from 'react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { ChatHeader } from '@/components/layout/FocusHeader'
import { AyeMark } from '@/components/HostGlyph'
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
  const last = turns[turns.length - 1]
  const answer = last?.receipt.running ? undefined :
    last?.items.filter(item => item.type === 'text').map(item => item.text).join('\n\n')
  useEffect(() => {
    if (!panelOpen) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onPanelOpen(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [panelOpen, onPanelOpen])
  return (
    <div className={'ag-chat focus-chat' + (empty && !restoring ? ' is-empty' : '') + (home && scene ? ' is-home with-coast' : '')}>
      {home && scene && <Seaside />}
      <ChatHeader sessionId={sessionId} title={title} answer={answer} busy={!!last?.receipt.running || !!interaction}
        onOpenShortcuts={onOpenShortcuts} closePanel={() => onPanelOpen(false)}>
        {!empty && !interaction && !['idle', 'success'].includes(character) && <div className="ag-head-state" role="status" data-state={character}>
          <i className="turn-indicator" aria-hidden />
          <span>{stateWord}</span>
        </div>}
        {!empty && changes > 0 && <button type="button" className="ag-head-changes"
          aria-expanded={panelOpen && rightTab === 'ledger'} title="查看本次对话的变更"
          onClick={() => { onRightTab('ledger'); onPanelOpen(!panelOpen || rightTab !== 'ledger') }}>
          <FileText size={15} /><span>查看变更</span><b>{changes}</b>
        </button>}
      </ChatHeader>

      <div className="ag-scroll" ref={flowRef} onScroll={onFlowScroll}>
        <div className="ag-col">
          {restoring && empty
            ? <div className="ag-restore">正在恢复会话…</div>
            : empty
              ? <div className="ag-welcome">{home && scene ? <PaperPlane /> : <AyeMark size={42} />}{welcome}</div>
              : (
                <ConversationThread
                  sessionId={sessionId}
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

      <ChatRightPanel open={panelOpen} onOpen={() => onPanelOpen(true)}
        onClose={() => onPanelOpen(false)}
        tab={rightTab}
        onTab={onRightTab}
        ledger={ledger}
        row={inspectedRow}
        onUndo={onUndo}
        canUndo={canUndo}
      />
    </div>
  )
}
