import { memo, useState, type ReactNode } from 'react'
import {
  Bot, Brain, ChevronRight, CircleHelp, FileText, Folder, Pencil, SquareTerminal,
} from 'lucide-react'
import { metaOf, summaryOf, type RowDiff, type RowKind, type ToolRow as ToolRowModel } from '@/lib/turnModel'
import { HostConnectBlock, detectConnectBlock } from './HostConnectBlock'

/**
 * 工具调用行 —— 默认折叠成一行：图标 · 动作名 · 参数摘要 · 主机·用时。
 * 写操作带琥珀点；点开看输入 / 改动 / 输出；hover 露出 Inspect 推到右栏详情。
 */

const KIND_ICON: Record<RowKind, ReactNode> = {
  read: <FileText />,
  list: <Folder />,
  exec: <SquareTerminal />,
  edit: <Pencil />,
  ask: <CircleHelp />,
  think: <Brain />,
  other: <Bot />,
}

export function IoBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="ag-io">
      <div className="ag-io-h">{title}</div>
      {children}
    </div>
  )
}

export function DiffView({ diff }: { diff: RowDiff }) {
  return (
    <div className="ag-diff">
      <span className="ag-del">- {diff.before}</span>
      <span className="ag-ins">+ {diff.after}</span>
    </div>
  )
}

/** 一行的输入 / 改动 / 输出（行内展开与右栏详情共用）。 */
export function RowIo({ row }: { row: ToolRowModel }) {
  const outputTitle = row.kind === 'think' ? '思考过程' : '输出'
  return (
    <>
      {row.inputText !== '' && (
        <IoBlock title="输入"><pre>{row.inputText}</pre></IoBlock>
      )}
      {row.diff
        ? <IoBlock title="改动"><DiffView diff={row.diff} /></IoBlock>
        : row.outputText !== '' && <IoBlock title={outputTitle}><pre>{row.outputText}</pre></IoBlock>}
    </>
  )
}

interface Props {
  row: ToolRowModel
  /** 右栏详情正在展示这一行。 */
  inspected: boolean
  onInspect: (key: string) => void
  canResume: boolean
  onResume: () => void
}

export const ToolRow = memo(function ToolRow({ row, inspected, onInspect, canResume, onResume }: Props) {
  const [open, setOpen] = useState(false)
  const meta = metaOf(row)
  const summary = summaryOf(row)
  const connect = row.record ? detectConnectBlock(row.record) : null
  const cls = [
    'ag-tool',
    open && 'is-open',
    row.write && 'is-write',
    `is-${row.state}`,
    inspected && 'is-inspected',
  ].filter(Boolean).join(' ')

  return (
    <div className="ag-tool-wrap">
      <div className={cls}>
        <button
          type="button"
          className="ag-tool-main"
          aria-expanded={open}
          title={row.detail || undefined}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="ag-tool-ico">
            <span className="ag-tool-dot">
              {row.state === 'running'
                ? <span className="ag-spin" />
                : row.state === 'awaiting'
                  ? <span className="ag-wait" />
                  : KIND_ICON[row.kind]}
            </span>
            <ChevronRight className="ag-tool-chev" />
          </span>
          <span className="ag-tool-name">{row.name}</span>
          <span className="ag-tool-sum">{summary}</span>
          {meta !== '' && <span className="ag-tool-meta">{meta}</span>}
        </button>
        <button
          type="button"
          className="ag-tool-inspect"
          onClick={() => onInspect(row.key)}
        >
          Inspect
        </button>
      </div>
      {open && <div className="ag-tool-out"><RowIo row={row} /></div>}
      {connect && row.record && (
        <HostConnectBlock kind={connect} record={row.record} canResume={canResume} onResume={onResume} />
      )}
    </div>
  )
})
