import { memo, useState, type ReactNode } from 'react'
import {
  Bot, Brain, Check, ChevronRight, CircleAlert, CircleHelp, CircleSlash, FileText, Folder, Pencil, SquareTerminal,
} from 'lucide-react'
import { metaOf, summaryOf, type RowDiff, type RowKind, type ToolRow as ToolRowModel } from '@/lib/turnModel'
import { HostConnectBlock, detectConnectBlock } from './HostConnectBlock'
import { replacementPreview } from '@/lib/replacementPreview'
import { CopyButton } from './MessageItem'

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

export function IoBlock({ title, content, children, exitCode }: {
  title: string; content?: string; children?: ReactNode; exitCode?: number | null
}) {
  return (
    <div className="ag-io">
      <div className="ag-io-h">
        {title}
        {exitCode != null && <span className="focus-exit" data-failed={exitCode !== 0}>退出码 {exitCode}</span>}
        {content && <CopyButton label={'复制' + title} value={content} />}
      </div>
      {content ? <pre>{content}</pre> : children}
    </div>
  )
}

// 只知道替换片段，不能推断文件行号。短单行按共同前后缀突出变化的部分。
function highlight(text: string, other: string) {
  if (text.length > 4096 || other.length > 4096 || text.includes('\n') || other.includes('\n')) return text
  const chars = Array.from(text)
  const reference = Array.from(other)
  const length = Math.min(chars.length, reference.length)
  let start = 0
  let end = 0
  while (start < length && chars[start] === reference[start]) start++
  while (end < length - start && chars.at(-1 - end) === reference.at(-1 - end)) end++
  if (start + end === 0 || start + end === chars.length) return text
  const last = chars.length - end
  return <>{chars.slice(0, start).join('')}<mark>{chars.slice(start, last).join('')}</mark>{chars.slice(last).join('')}</>
}

export const DiffView = memo(function DiffView({ diff }: { diff: RowDiff }) {
  const { head, removed, added, tail } = replacementPreview(diff.before, diff.after)
  const line = (text: string) => text.replace(/\r?\n$/, '')
  const content = (lines: string[], other: string[]) => {
    if (lines.length !== 1 || other.length !== 1) return lines.join('')
    const ending = lines[0].match(/\r?\n$/)?.[0]
    const showEnding = ending !== other[0].match(/\r?\n$/)?.[0]
    return <>{highlight(line(lines[0]), line(other[0]))}
      {showEnding && <em>{ending === '\r\n' ? ' ↵ CRLF' : ending ? ' ↵ LF' : ' 无换行'}</em>}</>
  }
  return (
    <div className="ag-diff">
      {diff.all && <div className="focus-replace-all">替换所有匹配项</div>}
      <div className="focus-patch">
        {head.length > 0 && <div><span /><code>{head.join('')}</code></div>}
        {removed.length > 0 && <div className="ag-del"><span>−</span><code>{content(removed, added)}</code></div>}
        {added.length > 0 && <div className="ag-ins"><span>+</span><code>{content(added, removed)}</code></div>}
        {diff.after === '' && <div className="ag-ins"><span>+</span><code><em>空字符串</em></code></div>}
        {tail.length > 0 && <div><span /><code>{tail.join('')}</code></div>}
      </div>
    </div>
  )
})

/** 一行的输入 / 改动 / 输出（行内展开与右栏详情共用）。 */
export function RowIo({ row }: { row: ToolRowModel }) {
  const outputTitle = row.kind === 'think' ? '思考过程' : '输出'
  const command = row.kind === 'exec' && row.record ? row.summary : ''
  const exitCode = row.record?.exitCode
  return (
    <>
      {command && <IoBlock title="命令" content={command} />}
      {row.inputText !== '' && row.inputText !== command && (command
        ? <details className="focus-raw-input">
            <summary>完整参数</summary>
            <IoBlock title="输入" content={row.inputText} />
          </details>
        : <IoBlock title="输入" content={row.inputText} />)}
      {row.diff && <IoBlock title="替换片段"><DiffView diff={row.diff} /></IoBlock>}
      {(row.outputText !== '' || exitCode != null) && (
        <IoBlock title={outputTitle} content={row.outputText} exitCode={exitCode} />
      )}
      {row.answer && <IoBlock title="回答" content={row.answer} />}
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

function statusIcon(row: ToolRowModel) {
  if (row.state === 'running') return <span className="ag-spin" />
  if (row.state === 'awaiting') return <span className="ag-wait" />
  if (row.state === 'denied' || row.state === 'skipped' || row.record?.interrupted) return <CircleSlash />
  if (row.state === 'error' || row.record?.exitCode) return <CircleAlert />
  if (row.state === 'unknown') return <CircleHelp />
  if (row.state === 'done' && row.record && !row.write) return <Check className="focus-step-done" />
  return KIND_ICON[row.kind]
}

export const ToolRow = memo(function ToolRow({ row, inspected, onInspect, canResume, onResume }: Props) {
  const [open, setOpen] = useState(false)
  const meta = row.state === 'running' ? row.hostName ?? '' : metaOf(row)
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
            <span className="ag-tool-dot">{statusIcon(row)}</span>
            <ChevronRight className="ag-tool-chev" />
          </span>
          <span className="ag-tool-name">{row.name}</span>
          <span className="ag-tool-sum">{summary}</span>
          {meta !== '' && <span className="ag-tool-meta" title={meta}>{meta}</span>}
        </button>
        <button
          type="button"
          className="ag-tool-inspect"
          aria-pressed={inspected}
          onClick={() => onInspect(row.key)}
        >
          详情
        </button>
      </div>
      {open && <div className="ag-tool-out"><RowIo row={row} /></div>}
      {connect && row.record && (
        <HostConnectBlock kind={connect} record={row.record} canResume={canResume} onResume={onResume} />
      )}
    </div>
  )
})
