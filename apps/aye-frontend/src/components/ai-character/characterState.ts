import { REASON, type ConnectionState } from '@/api/sessionEventsApi'
import type { LiveTurnView } from '@/lib/liveTurnProjector'

export const characterLabels = {
  idle: '就绪', thinking: '正在思考', working: '正在执行', waiting: '等待你的确认',
  success: '已完成', error: '执行异常', paused: '已停止', disconnected: '连接中断',
} as const

export type CharacterState = keyof typeof characterLabels

export function getCharacterState(
  turn: LiveTurnView | null,
  connection: ConnectionState | null,
  starting: boolean,
  startFailed: boolean,
): CharacterState {
  if (turn?.phase === 'running') {
    if (connection === 'reconnecting' || connection === 'closed') return 'disconnected'
    if (turn.activeInteraction) return 'waiting'
    return Object.values(turn.toolsByKey).some(tool => tool.status === 'running') ? 'working' : 'thinking'
  }
  if (starting) return 'thinking'
  if (startFailed) return 'error'
  switch (turn?.reason) {
    case REASON.COMPLETED: return 'success'
    case REASON.INTERRUPTED: return 'disconnected'
    case REASON.ABORTED: return 'paused'
    case REASON.ERROR:
    case REASON.BLOCKED:
    case REASON.MAX_TOKENS: return 'error'
    default: return 'idle'
  }
}
