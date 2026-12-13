import { memo, useEffect, useMemo, useState } from 'react'
import { AssistantMessage, ContextGroup, UserMessage } from './MessageItem'
import { ToolRow } from './ToolRow'
import { formatElapsed, type Turn, type TurnItem } from '@/lib/turnModel'

/**
 * 对话线程 —— 每个回合：用户气泡（右对齐）+ 助手时间线（工具行与正文按到达顺序穿插）+ 回执。
 * 数据由 turnModel.buildTurns 规整好，这里只负责渲染。
 */

const TurnText = memo(function TurnText({ text, streaming }: { text: string; streaming: boolean }) {
  const blocks = useMemo(() => [{ kind: 'text' as const, text }], [text])
  return <AssistantMessage text={text} blocks={blocks} streaming={streaming} pending={streaming} />
})

/** 回执：这一轮读了几、执行了几、改了几、用了多久。进行中实时计时。 */
function TurnReceipt({ turn, onOpenLedger }: { turn: Turn; onOpenLedger: () => void }) {
  const { receipt } = turn
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!receipt.running) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [receipt.running])

  const total = receipt.read + receipt.exec + receipt.ask + receipt.write
  if (total === 0 && receipt.running) return null
  const elapsed = receipt.running && turn.startedAt !== undefined
    ? Math.max(0, now - turn.startedAt)
    : receipt.elapsedMs

  return (
    <div className="ag-turn-meta">
      {receipt.read > 0 && <span>读 {receipt.read}</span>}
      {receipt.exec > 0 && <span>执行 {receipt.exec}</span>}
      {receipt.ask > 0 && <span>问 {receipt.ask}</span>}
      {receipt.write > 0 && (
        <button type="button" className="ag-rc-write" onClick={onOpenLedger}>改 {receipt.write}</button>
      )}
      {elapsed !== null && <span>用时 {formatElapsed(elapsed)}</span>}
    </div>
  )
}

interface Props {
  turns: readonly Turn[]
  inspectedKey: string | null
  onInspect: (key: string) => void
  onOpenLedger: () => void
  canResume: boolean
  onResume: () => void
}

export function ConversationThread({ turns, inspectedKey, onInspect, onOpenLedger, canResume, onResume }: Props) {
  const renderItem = (item: TurnItem) => {
    switch (item.type) {
      case 'row':
        return (
          <ToolRow
            key={item.row.key}
            row={item.row}
            inspected={inspectedKey === item.row.key}
            onInspect={onInspect}
            canResume={canResume}
            onResume={onResume}
          />
        )
      case 'text':
        return <TurnText key={item.key} text={item.text} streaming={item.streaming} />
      case 'context':
        return <ContextGroup key={item.key} items={item.items} />
      case 'error':
        return <AssistantMessage key={item.key} text="" error={item.error} />
    }
  }

  return (
    <div className="ag-msgs">
      {turns.map((turn) => (
        <div key={turn.id}>
          {turn.user && (
            <UserMessage
              text={turn.user.text}
              time={turn.user.time}
              attachments={turn.user.attachments}
              fileTags={turn.user.fileTags}
            />
          )}
          <div className="ag-turn">
            {turn.items.map(renderItem)}
          </div>
          <TurnReceipt turn={turn} onOpenLedger={onOpenLedger} />
        </div>
      ))}
    </div>
  )
}
