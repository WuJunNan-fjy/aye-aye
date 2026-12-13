/**
 * 对话回合模型：把「历史基线消息 + live 投影」规整成 aye-g 的工具行、回执与变更账本。
 *
 * 纯函数、不依赖 React。规整原则：
 * - 一条工具调用 = 一行；审批/提问不再单独成卡，决议结果落在它自己的那一行上。
 * - 只写后端给得出的事实：没有用时就不显示用时，没有主机就不显示主机。
 * - 「改」= 已完成的写操作；与顶栏「改了 N 处」和变更账本同一套口径。
 */

import { getToolLabel } from '@/api/auditApi'
import { hostKeyOf, isMutationTool, targetPathOf } from '@/lib/remoteTools'
import type { AssistantBlock, ChatMessage } from '@/components/chat/MessageItem'
import type { AskCardData, ConfirmationCardData } from '@/components/chat/InteractionCards'
import type { LiveTurnView } from '@/lib/liveTurnProjector'
import type { ToolCallRecord } from '@/lib/toolTypes'

export type RowKind = 'read' | 'list' | 'exec' | 'edit' | 'ask' | 'think' | 'other'

/** 行状态：执行中 / 等你审批或作答 / 完成 / 没执行 / 出错 / 结果未记录 / 已作答。 */
export type RowState =
  | 'running' | 'awaiting' | 'done' | 'denied' | 'error' | 'unknown' | 'answered' | 'skipped'

export interface RowDiff {
  before: string
  after: string
  /** replace_all：改动覆盖文件里所有匹配处。 */
  all?: boolean
}

export interface ToolRow {
  /** 稳定键：live 用复合键，历史用工具 id，交互行用交互 id。 */
  key: string
  kind: RowKind
  name: string
  /** 单行摘要（命令 / 路径 / 问题）。 */
  summary: string
  /** 摘要全文（悬停提示用）。 */
  detail: string
  state: RowState
  /** 这次调用会改动系统（琥珀点）。 */
  write: boolean
  hostName: string | null
  /** 主机 id（主机列表里查得到时），用于从详情跳到主机页。 */
  hostId: number | null
  durationMs: number | null
  /** 用户点过「允许」。 */
  approvedByUser: boolean
  /** 出错行的首行错误文案。 */
  errorText: string
  record?: ToolCallRecord
  inputText: string
  outputText: string
  diff?: RowDiff
  /** 审批请求（等待态时带着，等你决定）。 */
  approval?: ConfirmationCardData
  /** 提问内容（ask 行）。 */
  ask?: AskCardData
  /** 作答原文（已回答的 ask 行）。 */
  answer?: string
  /** 账本目标：路径或命令。 */
  target: string
  /** 还原指令（发给 AI 的一条新请求）；null = 不可还原。 */
  undo: string | null
  /** 完成时间（毫秒），账本显示用。 */
  time: number | null
}

export type TurnItem =
  | { type: 'row'; row: ToolRow }
  | { type: 'text'; key: string; text: string; streaming: boolean }
  | { type: 'context'; key: string; items: Array<{ name: string; summary: string }> }
  | { type: 'error'; key: string; error: NonNullable<ChatMessage['error']> }

export interface Receipt {
  read: number
  exec: number
  ask: number
  write: number
  /** 本轮用时（毫秒）；历史轮次没有时间戳时为 null。 */
  elapsedMs: number | null
  running: boolean
}

export interface Turn {
  id: string
  user?: ChatMessage
  items: TurnItem[]
  receipt: Receipt
  /** live 轮次的起止时间（毫秒）：进行中用 startedAt 实时算用时。 */
  startedAt?: number
  endedAt?: number
}

export interface LedgerEntry {
  key: string
  name: string
  target: string
  hostName: string | null
  time: number | null
  diff?: RowDiff
  /** 没有 diff 时账本里展示的命令 / 路径原文。 */
  command: string
  undo: string | null
}

/** 主机解析结果：名字用于展示，id 用于跳转。 */
export interface HostRef {
  id: number | null
  name: string
}

export type HostResolver = (hostKey: string | null | undefined) => HostRef | null

const EXEC_TOOLS = new Set(['run_ssh', 'run_ssh_async', 'execute_command', 'run_local_async', 'deploy_start_remote'])
const LIST_TOOLS = new Set(['sftp_list', 'list_hosts'])
const READ_TOOLS = new Set(['sftp_read', 'remote_grep', 'web_search', 'web_fetch', 'read_local_file', 'deploy_probe_remote', 'tool_search'])
const EDIT_TOOLS = new Set([
  'sftp_write', 'sftp_edit', 'sftp_remove', 'sftp_rename', 'sftp_mkdir', 'sftp_upload',
  'edit_local_file', 'deploy_upload', 'deploy_extract_remote',
])

/** 还原指令的长度上限：超过就不给「还原」（避免把整段文件塞进对话）。 */
const UNDO_MAX = 4000

export function kindOfTool(toolName: string): RowKind {
  if (toolName === 'ask_user') return 'ask'
  if (EXEC_TOOLS.has(toolName)) return 'exec'
  if (LIST_TOOLS.has(toolName)) return 'list'
  if (READ_TOOLS.has(toolName)) return 'read'
  if (EDIT_TOOLS.has(toolName)) return 'edit'
  const n = toolName.toLowerCase()
  if (/read|grep|search|fetch|view/.test(n)) return 'read'
  if (/list/.test(n)) return 'list'
  if (/run|exec|command|shell/.test(n)) return 'exec'
  if (/write|edit|remove|delete|rename|move|mkdir|upload/.test(n)) return 'edit'
  return 'other'
}

/** 写操作判定：后端给过标记就用后端的，否则只认 sftp 写类工具（命令类不猜）。 */
export function isWriteRecord(rec: ToolCallRecord): boolean {
  if (typeof rec.write === 'boolean') return rec.write
  return isMutationTool(rec.toolName)
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function str(input: Record<string, unknown> | null, key: string): string | null {
  const v = input?.[key]
  return typeof v === 'string' && v.trim().length > 0 ? v : null
}

/** 任意 input/output 规整为可读文本。 */
export function toText(v: unknown): string {
  if (v === undefined || v === null) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (Array.isArray(v)) return v.map((item) => toText(item)).join('\n')
  const o = asRecord(v)
  if (o) {
    const stdout = o.stdout
    const stderr = o.stderr
    if (typeof stdout === 'string' && typeof stderr === 'string') {
      return stdout + (stderr.length > 0 ? `\n${stderr}` : '')
    }
    if (typeof stdout === 'string') return stdout
    if (typeof stderr === 'string') return stderr
    if (Array.isArray(o.lines)) return o.lines.map((l) => toText(l)).join('\n')
    try {
      return JSON.stringify(v, null, 2)
    } catch {
      return String(v)
    }
  }
  return String(v)
}

/** 输入原文（详情面板「输入」块）。 */
export function inputText(input: unknown): string {
  if (input === undefined || input === null) return ''
  if (typeof input === 'string') return input
  try {
    return JSON.stringify(input, null, 2) ?? ''
  } catch {
    return String(input)
  }
}

function firstLine(text: string, max = 120): string {
  const one = text.split('\n').find((l) => l.trim().length > 0)?.trim() ?? ''
  return one.length > max ? `${one.slice(0, max - 1)}…` : one
}

/** 单行摘要：命令类给命令，文件类给路径，其余给首个有意义的字段。 */
export function summarize(rec: ToolCallRecord, kind: RowKind): string {
  const input = asRecord(rec.input)
  if (kind === 'exec') {
    return str(input, 'command') ?? str(input, 'cmd') ?? str(input, 'script') ?? str(input, 'shell') ?? ''
  }
  if (kind === 'read' || kind === 'list' || kind === 'edit') {
    const p = targetPathOf(rec.toolName, input) ?? str(input, 'path') ?? str(input, 'query') ?? str(input, 'pattern')
    if (p) return p
  }
  if (rec.toolName === 'todo_write') {
    const o = input ?? {}
    const action = String(o.action ?? '')
    if (action === 'clear') return '清空待办'
    if (action === 'list') return '查看待办'
    if (action === 'replace' && Array.isArray(o.items)) {
      const items = o.items as Array<Record<string, unknown>>
      const done = items.filter((i) => i.status === 'completed').length
      return `更新进度 ${done}/${items.length}`
    }
  }
  for (const key of ['command', 'query', 'pattern', 'keyword', 'path', 'url', 'job_id', 'name', 'stage']) {
    const v = str(input, key)
    if (v) return v
  }
  const raw = inputText(rec.input).trim()
  if (raw !== '' && raw !== '{}' && raw !== '[]' && raw !== 'null') return firstLine(raw)
  const out = toText(rec.output).trim()
  if (out !== '' && out !== '{}' && out !== '[]' && out !== 'null') return firstLine(out)
  return ''
}

function diffOf(rec: ToolCallRecord): RowDiff | undefined {
  if (rec.toolName !== 'sftp_edit') return undefined
  const input = asRecord(rec.input)
  const before = str(input, 'old_string')
  const after = str(input, 'new_string')
  if (before === null || after === null) return undefined
  return { before, after, all: input?.replace_all === true || undefined }
}

/** 还原指令：只有能确定「改回去」的动作才给；覆盖写、删除、执行命令一律不可还原。 */
export function undoTextOf(rec: ToolCallRecord): string | null {
  const input = asRecord(rec.input)
  let text: string | null = null
  switch (rec.toolName) {
    case 'sftp_edit': {
      const path = str(input, 'path')
      const before = str(input, 'old_string')
      const after = str(input, 'new_string')
      if (path && before !== null && after !== null) {
        const scope = input?.replace_all === true ? '里所有' : '里的'
        text = `把 ${path} ${scope}「${after}」改回「${before}」`
      }
      break
    }
    case 'sftp_rename': {
      const from = str(input, 'old_path')
      const to = str(input, 'new_path')
      if (from && to) text = `把 ${to} 改回 ${from}`
      break
    }
    case 'sftp_mkdir': {
      const path = str(input, 'path')
      if (path) text = `删除目录 ${path}`
      break
    }
    case 'sftp_upload': {
      const target = targetPathOf(rec.toolName, input)
      if (target) text = `删除 ${target}`
      break
    }
    default:
      return null
  }
  return text !== null && text.length <= UNDO_MAX ? text : null
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))} ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`
  const m = Math.floor(ms / 60_000)
  const s = Math.round((ms % 60_000) / 1000)
  return s > 0 ? `${m} 分 ${s} 秒` : `${m} 分`
}

export function formatElapsed(ms: number): string {
  if (ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))} 秒`
  const m = Math.floor(ms / 60_000)
  const s = Math.round((ms % 60_000) / 1000)
  return s > 0 ? `${m} 分 ${s} 秒` : `${m} 分钟`
}

function toolRow(
  key: string,
  rec: ToolCallRecord,
  awaiting: boolean,
  hostNameOf: HostResolver,
): ToolRow {
  const kind = kindOfTool(rec.toolName)
  const input = asRecord(rec.input)
  const hostKey = rec.hostKey ?? hostKeyOf(input)
  const host = hostNameOf(hostKey)
  const outputText = toText(rec.output)
  const state: RowState = awaiting
    ? 'awaiting'
    : rec.decision === 'deny'
      ? 'denied'
      : rec.isError === true
        ? 'error'
        : rec.status === 'running'
          ? 'running'
          : rec.status === 'done'
            ? 'done'
            : 'unknown'
  const summary = summarize(rec, kind)
  return {
    key,
    kind,
    name: getToolLabel(rec.toolName),
    summary,
    detail: summary,
    state,
    write: isWriteRecord(rec),
    hostName: host?.name ?? null,
    hostId: host?.id ?? null,
    durationMs: rec.startedAt !== undefined && rec.endedAt !== undefined
      ? Math.max(0, rec.endedAt - rec.startedAt)
      : null,
    approvedByUser: rec.decision === 'allow' && rec.decidedBy === 'user',
    errorText: rec.isError === true ? firstLine(outputText) || '执行失败' : '',
    record: rec,
    inputText: inputText(rec.input),
    outputText,
    diff: diffOf(rec),
    target: summary,
    undo: undoTextOf(rec),
    time: rec.endedAt ?? rec.startedAt ?? null,
  }
}

function askRow(key: string, data: AskCardData, active: boolean): ToolRow {
  const answered = typeof data.resolvedAnswer === 'string' && data.resolvedAnswer.length > 0
  const state: RowState = data.resolvedAnswer === undefined
    ? (active ? 'awaiting' : 'skipped')
    : answered ? 'answered' : 'skipped'
  return {
    key,
    kind: 'ask',
    name: '向你提问',
    summary: data.question,
    detail: data.hint ? `${data.question}\n${data.hint}` : data.question,
    state,
    write: false,
    hostName: null,
    hostId: null,
    durationMs: null,
    approvedByUser: false,
    errorText: '',
    inputText: inputText({ question: data.question, hint: data.hint, options: data.options }),
    outputText: '',
    ask: data,
    answer: answered ? data.resolvedAnswer ?? undefined : undefined,
    target: data.question,
    undo: null,
    time: null,
  }
}

/** 没有对应工具记录的审批（历史里偶发）：单独落一行，只写决议事实。 */
function orphanConfirmRow(key: string, data: ConfirmationCardData, active: boolean, hostNameOf: HostResolver): ToolRow {
  const kind = kindOfTool(data.toolName)
  const input = asRecord(data.input)
  const host = hostNameOf(hostKeyOf(input))
  const summary = str(input, 'command') ?? targetPathOf(data.toolName, input) ?? firstLine(inputText(data.input))
  const state: RowState = data.resolved === undefined
    ? (active ? 'awaiting' : 'unknown')
    : data.resolved ? 'done' : 'denied'
  return {
    key,
    kind,
    name: getToolLabel(data.toolName),
    summary,
    detail: summary,
    state,
    write: isMutationTool(data.toolName),
    hostName: host?.name ?? null,
    hostId: host?.id ?? null,
    durationMs: null,
    approvedByUser: data.resolved === true,
    errorText: '',
    inputText: inputText(data.input),
    outputText: '',
    approval: data,
    target: summary,
    undo: null,
    time: null,
  }
}

function isConfirm(data: ConfirmationCardData | AskCardData): data is ConfirmationCardData {
  return 'confirmId' in data
}

function findTool(tools: ToolCallRecord[] | undefined, id: string): ToolCallRecord | undefined {
  if (!tools) return undefined
  return tools.find((t) => t.key === id) ?? tools.find((t) => t.id === id)
}

/**
 * 把展示消息按「用户行 + 其后的助手消息」切成回合，并按到达顺序展开成行。
 * liveTurn 只属于最后一个回合（它的步消息就是那个回合的尾部）。
 */
export function buildTurns(
  messages: readonly ChatMessage[],
  liveTurn: LiveTurnView | null,
  hostNameOf: HostResolver,
): Turn[] {
  const groups: Array<{ id: string; user?: ChatMessage; assistant: ChatMessage[] }> = []
  for (const message of messages) {
    if (message.role === 'user') {
      groups.push({ id: message.id, user: message, assistant: [] })
      continue
    }
    if (groups.length === 0) groups.push({ id: message.id, assistant: [] })
    groups[groups.length - 1].assistant.push(message)
  }

  return groups.map((group, index) => {
    const live = index === groups.length - 1 ? liveTurn : null
    const items: TurnItem[] = []
    const pendingInteraction = live?.activeInteraction ?? null

    for (const message of group.assistant) {
      const blocks: AssistantBlock[] = message.blocks ?? (message.text ? [{ kind: 'text', text: message.text }] : [])
      const streaming = message.streaming === true && message.pending === true
      // ask_user 的工具调用与提问交互是同一件事：只保留提问行。
      const hasAsk = blocks.some((b) => b.kind === 'interaction' && !isConfirm(b.data))
      let contexts: Array<{ name: string; summary: string }> = []
      const flushContexts = (): void => {
        if (contexts.length === 0) return
        items.push({ type: 'context', key: `${message.id}-ctx-${items.length}`, items: contexts })
        contexts = []
      }

      blocks.forEach((block, bi) => {
        const blockKey = `${message.id}-b${bi}`
        switch (block.kind) {
          case 'context':
            contexts.push({ name: block.name, summary: block.summary })
            return
          case 'text':
            flushContexts()
            if (block.text.length > 0) items.push({ type: 'text', key: blockKey, text: block.text, streaming })
            return
          case 'thinking':
            flushContexts()
            items.push({
              type: 'row',
              row: {
                key: blockKey,
                kind: 'think',
                name: '思考',
                summary: firstLine(block.text, 80),
                detail: block.text,
                state: block.state === 'running' ? 'running' : 'done',
                write: false,
                hostName: null,
                hostId: null,
                durationMs: null,
                approvedByUser: false,
                errorText: '',
                inputText: '',
                outputText: block.text,
                target: '',
                undo: null,
                time: null,
              },
            })
            return
          case 'tool': {
            flushContexts()
            const rec = findTool(message.tools, block.id)
            if (!rec) return
            if (hasAsk && rec.toolName === 'ask_user') return
            const key = rec.key ?? block.id
            const awaiting = pendingInteraction?.kind === 'confirm' && pendingInteraction.callKey === key
            items.push({ type: 'row', row: toolRow(key, rec, awaiting, hostNameOf) })
            return
          }
          case 'interaction': {
            flushContexts()
            const data = block.data
            const active = pendingInteraction?.interactionId !== undefined
              && pendingInteraction.interactionId === (isConfirm(data) ? data.confirmId : data.askId)
            if (!isConfirm(data)) {
              items.push({ type: 'row', row: askRow(`ix-${data.askId}`, data, active) })
              return
            }
            // 审批挂在它自己的工具行上：找到本条消息里同一工具、尚未绑定审批的那一行。
            let target: ToolRow | undefined
            for (let i = items.length - 1; i >= 0; i--) {
              const it = items[i]
              if (it.type !== 'row' || it.row.record === undefined) continue
              if (it.row.approval !== undefined || it.row.record.toolName !== data.toolName) continue
              target = it.row
              break
            }
            if (!target) {
              items.push({ type: 'row', row: orphanConfirmRow(`ix-${data.confirmId}`, data, active, hostNameOf) })
              return
            }
            target.approval = data
            if (data.resolved === false) {
              target.state = 'denied'
            } else if (data.resolved === true) {
              target.approvedByUser = true
            }
            return
          }
        }
      })
      flushContexts()
      if (message.error) items.push({ type: 'error', key: `${message.id}-err`, error: message.error })
    }

    let read = 0
    let exec = 0
    let ask = 0
    let write = 0
    for (const item of items) {
      if (item.type !== 'row') continue
      const row = item.row
      if (row.kind === 'read' || row.kind === 'list') read += 1
      else if (row.kind === 'exec') exec += 1
      else if (row.kind === 'ask') ask += 1
      if (row.write && row.state === 'done') write += 1
    }

    const lastAssistant = group.assistant[group.assistant.length - 1]
    const turnMs = (lastAssistant as (ChatMessage & { turnMs?: number }) | undefined)?.turnMs
    const elapsedMs = live
      ? live.endedAt !== undefined ? Math.max(0, live.endedAt - live.startedAt) : null
      : turnMs ?? null

    return {
      id: group.id,
      user: group.user,
      items,
      receipt: { read, exec, ask, write, elapsedMs, running: live?.phase === 'running' },
      startedAt: live?.startedAt,
      endedAt: live?.endedAt,
    }
  })
}

/** 本会话已经落地的改动：写操作且已完成。 */
export function ledgerOf(turns: readonly Turn[]): LedgerEntry[] {
  const out: LedgerEntry[] = []
  for (const turn of turns) {
    for (const item of turn.items) {
      if (item.type !== 'row') continue
      const row = item.row
      if (!row.write || row.state !== 'done') continue
      out.push({
        key: row.key,
        name: row.name,
        target: row.target,
        hostName: row.hostName,
        time: row.time,
        diff: row.diff,
        command: row.summary,
        undo: row.undo,
      })
    }
  }
  return out
}

export function findRow(turns: readonly Turn[], key: string | null): ToolRow | null {
  if (!key) return null
  for (const turn of turns) {
    for (const item of turn.items) {
      if (item.type === 'row' && item.row.key === key) return item.row
    }
  }
  return null
}

/** 行右侧的元信息：主机 · 用时；等待态只给主机；没执行/已放行等事实放在最前。 */
export function metaOf(row: ToolRow): string {
  if (row.state === 'running') return ''
  if (row.state === 'awaiting') return row.hostName ?? ''
  const parts: string[] = []
  if (row.state === 'denied') parts.push(row.kind === 'ask' ? '已跳过' : '已拒绝')
  else if (row.state === 'answered') parts.push(`已回答 · ${row.answer ?? ''}`)
  else if (row.state === 'skipped') parts.push('已跳过')
  else if (row.state === 'unknown') parts.push('结果未记录')
  else if (row.record?.interrupted === true) parts.push('已中断')
  else if (row.approvedByUser) parts.push('已放行')
  if (row.durationMs !== null && row.state !== 'denied' && row.state !== 'skipped' && row.state !== 'answered') {
    parts.push(formatDuration(row.durationMs))
  }
  if (row.hostName) parts.push(row.hostName)
  return parts.join(' · ')
}

/** 行摘要：没执行就写「没有执行」，出错给错误首行。 */
export function summaryOf(row: ToolRow): string {
  if (row.state === 'denied') return '没有执行'
  if (row.state === 'error') return row.errorText
  return row.summary
}
