import { useState } from 'react'
import { resolveAsk, resolveConfirmation } from '@/api/agentApi'
import { getToolLabel } from '@/api/auditApi'
import { hostKeyOf, targetPathOf } from '@/lib/remoteTools'
import { tagLabel } from '@/lib/riskTags'
import { useHostStore } from '@/store/useHostStore'
import { DiffView } from './ToolRow'

/**
 * 交互卡 —— 审批与提问。它们只在等待期间出现，并接管输入框的位置：
 * 等待审批 → 原因 → 命令 → 影响 / 范围 / 撤销 → 「本会话记住」+ 拒绝 + 允许一次；
 * 提问是带序号的选项 + 自由输入 + 跳过 / 提交。
 * 决议之后卡离开，对应工具行落下事实（已放行 / 已拒绝 / 已回答）。
 */

/** 审批简报：后端从工具与参数推出的事实；旧后端没有时整块不显示。 */
export interface ApprovalBrief {
  /** 会发生什么。 */
  impact: string
  /** 波及哪里：主机 · 目标。 */
  scope: string
  /** 怎么撤回去；null = 不可还原。 */
  undo: string | null
}

export interface ConfirmationCardData {
  confirmId: string
  toolName: string
  message: string
  tags?: string[]
  input?: unknown
  /**
   * 历史重放 / 实时决议回写标记：携带布尔决议结果。
   * true=已批准，false=已拒绝；缺省（undefined）=等待态（实时接管卡或结束未处理）。
   */
  resolved?: boolean
  brief?: ApprovalBrief
}

export interface AskCardData {
  askId: string
  question: string
  hint?: string
  /** 后端结构化选项（ask_user 工具的 options 参数）。 */
  options?: string[]
  /**
   * 历史重放 / 实时决议回写标记：
   * string=当时的作答原文，null=已跳过，undefined=等待态。
   */
  resolvedAnswer?: string | null
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function str(input: Record<string, unknown> | null, key: string): string | null {
  const v = input?.[key]
  return typeof v === 'string' && v.trim().length > 0 ? v : null
}

/** 参数摘要（既不是命令也不是路径时，给一段 JSON）。 */
function inputPreview(input: unknown): string {
  if (input === undefined || input === null) return ''
  if (typeof input === 'string') return input
  try {
    return JSON.stringify(input, null, 2) ?? ''
  } catch {
    return String(input)
  }
}

interface ApprovalProps {
  data: ConfirmationCardData
  onSettled: (approved: boolean) => void
  /** 后端只在「写操作确认」且无风险标签时接受「本会话记住」。 */
  allowRemember?: boolean
  /** 顶栏右侧的权限模式说明。 */
  modeLabel?: string
  targetHostKey?: string
}

export function ComposerApprovalCard({ data, onSettled, allowRemember = false, modeLabel, targetHostKey }: ApprovalProps) {
  const { confirmId, toolName, message, input, brief } = data
  const tags = data.tags ?? []
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [remember, setRemember] = useState(false)
  const canRemember = allowRemember && tags.length === 0

  const args = asRecord(input)
  const hostKey = targetHostKey ?? hostKeyOf(args) ?? undefined
  const host = useHostStore((s) => (hostKey ? s.hosts.find((item) => item.hostKey === hostKey) : undefined))
  const hostName = host?.name ?? hostKey
  const command = str(args, 'command')
  const path = targetPathOf(toolName, args)
  const before = str(args, 'old_string')
  const after = str(args, 'new_string')
  const params = inputPreview(input)
  const danger = tags.length > 0

  const act = async (ok: boolean): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await resolveConfirmation(confirmId, ok, ok && canRemember && remember)
      // 成功即交还输入框；失败留在原卡可重试。
      onSettled(ok)
    } catch (e) {
      setBusy(false)
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <section className="ag-card" aria-label="等待审批" data-approval-key={confirmId}>
      <div className="ag-card-bar">
        <span className="ag-wait" />
        <span>等待审批</span>
        {modeLabel && <span className="ag-card-bar-meta">{modeLabel}</span>}
      </div>
      <div className="ag-card-body">
        <div className="ag-card-title">
          {getToolLabel(toolName)}
          {hostName ? <span className="ag-card-host">{hostName}</span> : null}
        </div>
        {message !== '' && <div className="ag-card-why">{message}</div>}
        {command !== null
          ? <pre className="ag-card-cmd">{command}</pre>
          : path !== null
            ? <pre className="ag-card-cmd">{path}</pre>
            : params !== '' && params !== '{}' && <pre className="ag-card-cmd">{params}</pre>}
        {toolName === 'sftp_edit' && before !== null && after !== null && (
          <DiffView diff={{ before, after, all: args?.replace_all === true || undefined }} />
        )}
        {brief && (
          <dl className="ag-card-facts">
            <div><dt>影响</dt><dd>{brief.impact}</dd></div>
            <div><dt>范围</dt><dd>{brief.scope}</dd></div>
            <div><dt>撤销</dt><dd className={brief.undo ? undefined : 'is-none'}>{brief.undo ?? '不可还原'}</dd></div>
          </dl>
        )}
        {danger && (
          <div className="ag-card-tags">
            {tags.map((tag) => <span key={tag}>{tagLabel(tag)}</span>)}
          </div>
        )}
      </div>
      <div className="ag-card-foot">
        {canRemember && (
          <label className="ag-check">
            <input
              type="checkbox"
              checked={remember}
              disabled={busy}
              onChange={(e) => setRemember(e.target.checked)}
            />
            本会话内相同的命令不再询问
          </label>
        )}
        <span className="ag-grow" />
        {error !== '' && <span className="ag-card-err">{error}</span>}
        <button type="button" className="ag-btn ag-btn-ghost" disabled={busy} onClick={() => { void act(false) }}>
          拒绝
        </button>
        <button
          type="button"
          className={danger ? 'ag-btn ag-btn-bad' : 'ag-btn ag-btn-primary'}
          disabled={busy}
          onClick={() => { void act(true) }}
        >
          {danger ? '仍然执行' : '允许一次'}
        </button>
      </div>
    </section>
  )
}

interface QuestionProps {
  data: AskCardData
  onSettled: (answer: string | null) => void
}

export function ComposerQuestionCard({ data, onSettled }: QuestionProps) {
  const { askId, question, hint } = data
  const options = data.options ?? []
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<number | null>(null)
  const [free, setFree] = useState('')

  const chosen = free.trim() !== ''
    ? free.trim()
    : picked !== null ? options[picked] : null

  const submit = async (answer: string | null): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await resolveAsk(askId, answer)
      onSettled(answer)
    } catch (e) {
      setBusy(false)
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <section className="ag-card" aria-label="向你提问">
      <div className="ag-card-bar">
        <span className="ag-wait" />
        <span>向你提问</span>
      </div>
      <div className="ag-card-body">
        <div className="ag-q-head">
          <div className="ag-q-eyebrow">它需要你定一下</div>
          <div className="ag-q-title">{question}</div>
          {hint && <div className="ag-q-hint">{hint}</div>}
        </div>
        {options.length > 0 && (
          <div className="ag-q-opts">
            {options.map((option, index) => (
              <button
                type="button"
                key={option}
                className={`ag-q-opt${picked === index ? ' is-on' : ''}`}
                disabled={busy}
                onClick={() => { setPicked(index); setFree('') }}
              >
                <span className="ag-q-num">{index + 1}</span>
                <span className="ag-q-text">{option}</span>
              </button>
            ))}
          </div>
        )}
        <input
          className="ag-q-free"
          value={free}
          placeholder="或者直接说…"
          disabled={busy}
          onChange={(e) => { setFree(e.target.value); setPicked(null) }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && chosen !== null) {
              e.preventDefault()
              void submit(chosen)
            }
          }}
        />
      </div>
      <div className="ag-card-foot">
        <span className="ag-q-page">{options.length > 0 ? `共 ${options.length} 个选项` : '可直接输入'}</span>
        <span className="ag-grow" />
        {error !== '' && <span className="ag-card-err">{error}</span>}
        <button type="button" className="ag-btn ag-btn-ghost" disabled={busy} onClick={() => { void submit(null) }}>
          跳过
        </button>
        <button
          type="button"
          className="ag-btn ag-btn-primary"
          disabled={busy || chosen === null}
          onClick={() => { void submit(chosen) }}
        >
          提交
        </button>
      </div>
    </section>
  )
}
