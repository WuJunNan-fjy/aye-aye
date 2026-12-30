import { memo, useEffect, useRef, useState } from 'react'
import { Check, ChevronRight, GitCompare, ListChecks, ScrollText } from 'lucide-react'
import { REASON } from '@/api/sessionEventsApi'
import { useLiveTurn } from '@/store/useSessionRuntime'
import { AyeMark } from '@/components/HostGlyph'
import { RecordsLink } from '@/components/layout/RecordsLink'
import { AssistantMessage, ContextGroup, CopyButton, UserMessage } from './MessageItem'
import { ToolRow } from './ToolRow'
import { formatDuration, formatElapsed, type ToolRow as Step, type Turn, type TurnItem } from '@/lib/turnModel'
import './focus-thread.css'

interface Props {
  sessionId?: string
  turns: readonly Turn[]
  inspectedKey: string | null
  onInspect: (key: string) => void
  onOpenLedger: () => void
  canResume: boolean
  onResume: () => void
  pendingInteraction: boolean
}

const TurnText = memo(function TurnText({ text, streaming }: { text: string; streaming: boolean }) {
  return <AssistantMessage text={text} streaming={streaming} pending={streaming} />
})

// 仅当前页亲历的「运行中 → 成功」给出短反馈，重开历史、取消和报错都不触发。
function CompletionCue({ sessionId }: { sessionId: string }) {
  const live = useLiveTurn(sessionId)
  const running = useRef<number>()
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const completed = live?.phase === 'ended' && live.reason === REASON.COMPLETED && running.current === live.turnNo
    running.current = live?.phase === 'running' ? live.turnNo : undefined
    setVisible(completed)
    if (!completed) return
    const timer = window.setTimeout(() => setVisible(false), 1800)
    return () => window.clearTimeout(timer)
  }, [live?.phase, live?.reason, live?.turnNo])
  return visible && live?.phase === 'ended'
    ? <span className="focus-task-success" role="status"><Check aria-hidden />已完成</span> : null
}

// 只折叠相邻且明确完成的常规操作，保留审批、写入、错误和正文的原始顺序。
function groupSteps(items: TurnItem[]) {
  const groups: Array<TurnItem | { type: 'steps'; rows: Step[] }> = []
  for (const item of items) {
    const row = item.type === 'row' && item.row
    if (!row || !row.record || row.state !== 'done' || row.write || row.approval || row.approvedByUser
      || row.record.interrupted || row.record.exitCode || row.kind === 'ask' || row.kind === 'edit') {
      groups.push(item)
      continue
    }
    const previous = groups.at(-1)
    if (previous?.type === 'steps') previous.rows.push(row)
    else groups.push({ type: 'steps', rows: [row] })
  }
  return groups
}

// 并行执行的工具可能有重叠，只在每一步均有完整时间戳时给出这组操作的总跨度。
function stepDuration(rows: Step[]) {
  let first = Infinity
  let last = -Infinity
  for (const row of rows) {
    const { startedAt, endedAt } = row.record ?? {}
    if (startedAt == null || endedAt == null || endedAt < startedAt) return null
    first = Math.min(first, startedAt)
    last = Math.max(last, endedAt)
  }
  return Number.isFinite(last - first) ? formatDuration(last - first) : null
}

type StepProps = Pick<Props, 'onInspect' | 'inspectedKey' | 'onResume' | 'canResume'>

function CompletedSteps({ rows, ...props }: StepProps & { rows: Step[] }) {
  const [open, setOpen] = useState(false)
  const duration = stepDuration(rows)
  return (
    <div className="focus-steps">
      <button className="focus-step-summary" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ListChecks />
        <span>已完成 {rows.length} 个步骤</span>
        {duration && <span>· {duration}</span>}
        <ChevronRight />
      </button>
      {open && <div className="focus-step-list">
        {rows.map(row => <ToolRow key={row.key} row={row} inspected={props.inspectedKey === row.key}
          onInspect={props.onInspect} canResume={props.canResume} onResume={props.onResume} />)}
      </div>}
    </div>
  )
}

function TurnReceipt({ turn, sessionId, onOpenLedger }: Pick<Props, 'sessionId' | 'onOpenLedger'> & { turn: Turn }) {
  const { receipt } = turn
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!receipt.running || turn.startedAt == null) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [receipt.running, turn.startedAt])

  const elapsed = receipt.running && turn.startedAt !== undefined
    ? Math.max(0, now - turn.startedAt)
    : receipt.elapsedMs
  const canCopy = !receipt.running && turn.items.some(item => item.type === 'text' && item.text.trim())
  const showLog = !receipt.running && sessionId && turn.items.length > 0
  if (!canCopy && !showLog && elapsed === null && !(receipt.read || receipt.exec || receipt.ask || receipt.write)) return null

  return (
    <div className="ag-turn-meta">
      {canCopy && <CopyButton label="复制回答"
        value={() => turn.items.flatMap(item => item.type === 'text' ? [item.text] : []).join('\n\n')} />}
      {showLog && <RecordsLink className="focus-turn-log" session={sessionId} label="查看本会话操作日志">
        <ScrollText />查看日志
      </RecordsLink>}
      {receipt.write > 0 && (
        <button type="button" className="ag-rc-write" onClick={onOpenLedger}><GitCompare />查看变更 {receipt.write}</button>
      )}
      {receipt.read > 0 && <span>读取 {receipt.read}</span>}
      {receipt.exec > 0 && <span>执行 {receipt.exec}</span>}
      {receipt.ask > 0 && <span>提问 {receipt.ask}</span>}
      {elapsed !== null && <span>用时 {formatElapsed(elapsed)}</span>}
    </div>
  )
}

export function ConversationThread({ turns, sessionId, pendingInteraction, onOpenLedger, ...steps }: Props) {
  const renderItem = (item: ReturnType<typeof groupSteps>[number]) => {
    switch (item.type) {
      case 'steps':
        if (item.rows.length === 1) return renderRow(item.rows[0])
        return <CompletedSteps key={'steps-' + item.rows[0].key} rows={item.rows} {...steps} />
      case 'row':
        return renderRow(item.row)
      case 'text':
        return <TurnText key={item.key} text={item.text} streaming={item.streaming} />
      case 'context':
        return <ContextGroup key={item.key} items={item.items} />
      case 'error':
        return <AssistantMessage key={item.key} text="" error={item.error} />
    }
  }
  function renderRow(row: Step) {
    return <ToolRow key={row.key} row={row} inspected={steps.inspectedKey === row.key}
      onInspect={steps.onInspect} canResume={steps.canResume} onResume={steps.onResume} />
  }

  return (
    <div className="ag-msgs" data-pending={pendingInteraction || undefined}>
      {turns.map((turn, index) => {
        const waiting = pendingInteraction && index === turns.length - 1
        const question = waiting && turn.items.some(item =>
          item.type === 'row' && item.row.state === 'awaiting' && item.row.kind === 'ask')
        return <div key={turn.id} className="focus-round">
          {turn.user && (
            <UserMessage
              text={turn.user.text}
              time={turn.user.time}
              attachments={turn.user.attachments}
              fileTags={turn.user.fileTags}
            />
          )}
          {(waiting || turn.receipt.running || turn.items.length > 0) && <article className="ag-turn">
            <div className="focus-agent">
              <AyeMark size={21} /><strong>aye</strong>
              {sessionId && index === turns.length - 1 && <CompletionCue key={sessionId} sessionId={sessionId} />}
              {waiting ? <span className="focus-await" role="status"><i />{question ? '等待回答' : '等待确认'}</span>
                : turn.receipt.running && <span className="focus-running" role="status"><i className="ag-spin" />处理中</span>}
            </div>
            {groupSteps(turn.items).map(renderItem)}
          </article>}
          {!waiting && <TurnReceipt turn={turn} sessionId={sessionId} onOpenLedger={onOpenLedger} />}
        </div>
      })}
    </div>
  )
}
