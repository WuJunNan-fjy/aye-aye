import { createPortal } from 'react-dom'
import { FileDiff, ListTree } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { revealFocusFile, useFocusChatPanel } from '@/components/layout/FocusTools'
import { targetPathOf } from '@/lib/remoteTools'
import { metaOf, type LedgerEntry, type ToolRow } from '@/lib/turnModel'
import { DiffView, RowIo } from './ToolRow'

/**
 * 对话右栏 —— 两个页签：
 *   变更：本会话每处改动（动作、目标、diff 或命令、主机、时间），可还原的带「还原」。
 *   详情：Inspect 推过来的那一步工具调用的完整输入 / 改动 / 输出。
 */

export type RightTab = 'ledger' | 'detail'

function formatClock(time: number | null): string {
  if (time === null) return ''
  return new Date(time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

function LedgerItem({ entry, canUndo, onUndo }: {
  entry: LedgerEntry
  canUndo: boolean
  onUndo: (text: string) => void
}) {
  return (
    <li className="ag-lg-item">
      <div className="ag-lg-top">
        <span className="ag-lg-dot" />
        <span className="ag-lg-name">{entry.name}</span>
        {entry.time !== null && <span className="ag-lg-time">{formatClock(entry.time)}</span>}
      </div>
      <div className="ag-lg-target">{entry.target}</div>
      <div className="ag-lg-change">
        {entry.diff
          ? <DiffView diff={entry.diff} />
          : <pre className="ag-lg-cmd">{entry.command}</pre>}
      </div>
      <div className="ag-lg-foot">
        <span>{entry.hostName ?? '本机'}</span>
        {entry.undo !== null
          ? (
            <button
              type="button"
              className="ag-lg-undo"
              disabled={!canUndo}
              title={canUndo ? undefined : '它还在执行，等它停下再还原'}
              onClick={() => onUndo(entry.undo as string)}
            >
              还原
            </button>
          )
          : <span className="ag-lg-no">不可还原</span>}
      </div>
    </li>
  )
}

function Detail({ row }: { row: ToolRow | null }) {
  const navigate = useNavigate()
  if (row === null) {
    return (
      <div className="ag-empty">
        在对话里的工具调用旁点击「详情」，查看完整的输入和输出。
      </div>
    )
  }
  const meta = metaOf(row)
  const input = row.record?.input
  const path = row.record
    ? targetPathOf(row.record.toolName, input !== null && typeof input === 'object' ? input as Record<string, unknown> : null)
    : null

  return (
    <div className="ag-detail">
      <h2 className="ag-lg-name">{row.name}</h2>
      <div className="ag-detail-meta">
        {row.summary}
        {meta !== '' && ` · ${meta}`}
      </div>
      <RowIo row={row} />
      {path !== null && row.hostId !== null && (
        <button
          type="button"
          className="ag-link"
          onClick={() => {
            if (row.hostId !== null && !revealFocusFile(row.hostId, path)) {
              navigate(`/hosts/${row.hostId}?tab=files&reveal=${encodeURIComponent(path)}`)
            }
          }}
        >
          在文件面板中打开
        </button>
      )}
    </div>
  )
}

interface Props {
  open: boolean
  onOpen: () => void
  onClose: () => void
  tab: RightTab
  onTab: (tab: RightTab) => void
  ledger: readonly LedgerEntry[]
  row: ToolRow | null
  onUndo: (text: string) => void
  canUndo: boolean
}

export function ChatRightPanel({ open, onOpen, tab, onTab, ledger, row, onUndo, canUndo, onClose }: Props) {
  const { tabs, body } = useFocusChatPanel(open, tab, onClose)
  const select = (next: RightTab) => {
    onTab(next)
    onOpen()
  }
  return <>
    {tabs && createPortal(<>
      <button type="button" aria-pressed={open && tab === 'ledger'} onClick={() => select('ledger')}>
        <FileDiff />变更
        {ledger.length > 0 && <span className="ft-count">{ledger.length}</span>}
      </button>
      {(row || (open && tab === 'detail')) && <button type="button"
        aria-pressed={open && tab === 'detail'} onClick={() => select('detail')}>
        <ListTree />详情
      </button>}
    </>, tabs)}
    {open && body && createPortal(
      <div className="ag-tab-body" key={tab}>
        {tab === 'detail' ? <Detail row={row} /> : ledger.length === 0
          ? <div className="ag-empty">会话中对文件和系统的改动会显示在这里。</div>
          : <ul className="ag-ledger">
            {ledger.map(entry => <LedgerItem key={entry.key} entry={entry} canUndo={canUndo} onUndo={onUndo} />)}
          </ul>}
      </div>, body)}
  </>
}
