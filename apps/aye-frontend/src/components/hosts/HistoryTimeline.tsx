import { Check, Minus, X } from 'lucide-react'
import type { ActivityRow } from '@/api/observabilityApi'
import { getToolLabel } from '@/api/auditApi'
import { formatDateTime } from '@/lib/time'

/**
 * 操作历史：竖向时间轴，每条是一次工具调用（状态点 · 动作 · 结果 · 时间 · 会话）。
 * 数据来自 /api/observability/activity?hostId=…，与对话页共用同一事实源。
 */

function resultOf(row: ActivityRow): { state: 'ok' | 'warn' | 'bad'; text: string } {
  if (row.approval === 'rejected') return { state: 'warn', text: '已拒绝' }
  switch (row.status) {
    case 'success':
      return { state: 'ok', text: '成功' }
    case 'failed':
      return { state: 'bad', text: '失败' }
    case 'interrupted':
      return { state: 'warn', text: '已中断' }
    case 'running':
      return { state: 'warn', text: '进行中' }
    default:
      return { state: 'warn', text: row.status }
  }
}

interface Props {
  rows: ActivityRow[]
  onOpenSession: (sessionId: string) => void
}

export function HistoryTimeline({ rows, onOpenSession }: Props) {
  return (
    <ol className="ag-tl">
      {rows.map((row) => {
        const result = resultOf(row)
        const detail = row.command?.trim()
          || (typeof row.arguments === 'string' ? row.arguments.trim() : '')
        return (
          <li key={row.callId || `${row.sessionId}-${row.seq}`} className={`is-${result.state}`}>
            <span className="ag-tl-dot" aria-hidden="true">
              {result.state === 'ok' ? <Check size={11} strokeWidth={2.4} /> : result.state === 'bad' ? <X size={11} strokeWidth={2.4} /> : <Minus size={11} strokeWidth={2.4} />}
            </span>
            <div className="ag-tl-body">
              <b>{getToolLabel(row.toolName)}</b>
              {detail !== '' && <code className="ag-tl-cmd">{detail}</code>}
              <span>
                {result.text} · {formatDateTime(row.tsMs)} · 会话「{row.sessionTitle || '未命名会话'}」
              </span>
              {row.sessionId && (
                <button type="button" className="ag-link" onClick={() => onOpenSession(row.sessionId)}>
                  回到会话
                </button>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
