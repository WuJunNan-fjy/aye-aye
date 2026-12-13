import type { ReactNode, RefObject } from 'react'
import { Server } from 'lucide-react'
import { AICharacter } from '@/components/ai-character/AICharacter'
import type { CharacterState } from '@/components/ai-character/characterState'
import { ConversationThread } from './ConversationThread'
import { ChatRightPanel, type RightTab } from './ChatRightPanel'
import type { LedgerEntry, ToolRow, Turn } from '@/lib/turnModel'

/**
 * 对话视图外壳 —— 三栏：主对话列（顶栏 / 消息 / 输入座）+ 右栏（变更 / 详情）。
 * 只做布局：内容全部由对话页传入。
 */

interface Props {
  title: string
  hostName: string | null
  onOpenHost: () => void
  modeLabel: string
  modelLabel: string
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
  aboveSeat: ReactNode
  seat: ReactNode
}

export function ChatView({
  title, hostName, onOpenHost, modeLabel, modelLabel, changes, character, stateWord,
  turns, inspectedKey, inspectedRow, onInspect, rightTab, onRightTab, ledger, onUndo,
  canUndo, canResume, onResume, flowRef, onFlowScroll, restoring, empty, welcome, aboveSeat, seat,
}: Props) {
  return (
    <div className="ag-chat">
      <header className="ag-head">
        <h1 className="ag-head-title" title={title}>{title}</h1>
        <div className="ag-head-meta">
          {hostName !== null && (
            <button type="button" className="ag-host-chip" onClick={onOpenHost} title="打开这台主机">
              <Server size={14} strokeWidth={1.6} aria-hidden="true" />
              <span>{hostName}</span>
            </button>
          )}
          <span title="权限模式">{modeLabel}</span>
          <span title="模型">{modelLabel}</span>
        </div>
        <span className="ag-grow" />
        <button
          type="button"
          className={`ag-head-changes${changes > 0 ? ' has' : ''}`}
          onClick={() => onRightTab('ledger')}
        >
          {changes > 0 ? `改了 ${changes} 处` : '暂无改动'}
        </button>
        <div className="ag-head-state" role="status" data-state={character}>
          <AICharacter state={character} size={22} />
          <span>{stateWord}</span>
        </div>
      </header>

      <div className="ag-scroll" ref={flowRef} onScroll={onFlowScroll}>
        <div className="ag-col">
          {restoring && empty
            ? <div className="ag-restore">正在恢复会话…</div>
            : empty
              ? <div className="ag-welcome">{welcome}</div>
              : (
                <ConversationThread
                  turns={turns}
                  inspectedKey={inspectedKey}
                  onInspect={onInspect}
                  onOpenLedger={() => onRightTab('ledger')}
                  canResume={canResume}
                  onResume={onResume}
                />
              )}
          <div className="ag-seat">
            {aboveSeat}
            {seat}
          </div>
        </div>
      </div>

      <ChatRightPanel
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
