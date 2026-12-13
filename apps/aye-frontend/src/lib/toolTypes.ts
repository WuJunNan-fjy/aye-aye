/**
 * 工具调用记录：实时投影（liveTurnProjector）与历史基线（convertSessionMessages）共用的结构。
 * 字段只增不改：后端事件里没有的字段保持 undefined，渲染层按「未知」处理，不编造。
 */

export type ToolStatus = 'running' | 'done' | 'error' | 'unknown'

export interface ToolCallRecord {
  /** 与 SSE tool_call/tool_result 的 id 对齐，用于结果回填 */
  id: string
  toolName: string
  input?: unknown
  output?: unknown
  isError?: boolean
  status: ToolStatus
  /** 复合键 `${turnNo}:${callId}`（callId 序号跨 turn 复用）；历史记录没有。 */
  key?: string
  hostKey?: string
  exitCode?: number | null
  interrupted?: boolean
  decision?: 'allow' | 'deny'
  decidedBy?: 'user' | 'auto'
  /** 后端判定这次调用会改动系统（命令类由只读分类器给出）；缺省时只认 sftp 写类工具。 */
  write?: boolean
  /** tool/call 的事件时间（毫秒）。 */
  startedAt?: number
  /** tool/result 的事件时间（毫秒）。 */
  endedAt?: number
}
