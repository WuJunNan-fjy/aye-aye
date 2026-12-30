import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { App, type MenuProps } from 'antd'
import { useWorkspaceTools } from '@/components/layout/WorkspaceBar'
import { AyeIcon } from '@/components/AyeIcon'
import { ChevronDown, Rocket, X } from 'lucide-react'
import type { CharacterState } from '@/components/ai-character/characterState'
import { getCharacterState } from '@/components/ai-character/characterState'
import ModelSelect, { type ModelSelection, type ModelSelectGroup } from '@/components/chat/ModelSelect'
import PermissionModeSelect from '@/components/chat/PermissionModeSelect'
import InputBar, { type ComposerSubmitPayload, type InputBarHandle } from '@/components/chat/InputBar'
import type { ChatMessage, AssistantBlock } from '@/components/chat/MessageItem'
import { OrbitWelcome, OrbitTaskStarters } from '@/components/chat/OrbitWelcome'
import { ChatView } from '@/components/chat/ChatView'
import type { RightTab } from '@/components/chat/ChatRightPanel'
import type { ToolCallRecord } from '@/lib/toolTypes'
import {
  ComposerApprovalCard, ComposerQuestionCard,
  type ConfirmationCardData, type AskCardData,
} from '@/components/chat/InteractionCards'
import { errorMessage, listConfiguredProviders, type ProviderProfile } from '@/api/modelApi'
import { getSettings } from '@/api/settingsApi'
import { startTurn, cancelTurn, type ExecutionMode } from '@/api/agentV2Api'
import sessionsApi, { type SessionMessage } from '@/api/sessionsApi'
import { useHostStore, selectCurrentHost } from '@/store/useHostStore'
import { useSessionsStore } from '@/store/useSessionsStore'
import {
  draftKey, finishNewDraft, readDraft, restoreFailedDraft, startSuggestedDraft, useDraftField, writeDraft,
} from '@/store/composerDrafts'
import {
  useLiveTurn,
  useRuntimeConnState,
  attachSessionRuntime,
  detachSessionRuntime,
} from '@/store/useSessionRuntime'
import type { LiveTurnView } from '@/lib/liveTurnProjector'
import { getStoredModelSelection, setStoredModelSelection } from '@/lib/modelSelection'
import { getLastSessionId, setLastSessionId } from '@/lib/prefs'
import { HostPicker } from '@/components/servers/HostPicker'
import { HostGlyph } from '@/components/HostGlyph'
import { hostStatusLabels } from '@/lib/hostConnections'
import { buildTurns, findRow, ledgerOf, type HostResolver } from '@/lib/turnModel'
import WorkspacePicker from '@/components/deploy/WorkspacePicker'
import { NewDeployment } from './deployments/SiteDialogs'
import { DeployDock, standingDeployFromMessages, deployIsFinished } from '@/components/deploy/DeployDock'
import { TodoDock, standingTodoFromMessages } from '@/components/chat/TodoDock'
import { getBoundWorkspace, type Workspace } from '@/api/deployApi'

/**
 * 对话页 —— 布局见 ChatView（顶栏 / 消息回合 / 输入座 / 右栏 变更·详情）。
 * 本文件只管数据与动作：会话基线、live 投影、发送/停止、权限模式、模型、项目与部署。
 *
 * 后端接线（模型目录）：
 *   - 组件挂载时调 GET /api/models/providers?configuredOnly=true（listConfiguredProviders）
 *     拉取「已配置 API Key」的厂商列表；后端不可达时目录留空并弹 antd.warning 提示。
 *   - 默认选中项（current）必须在 groups 的 options 集合中，不匹配时按 §经验 1807893
 *     自动回退到 groups[0].models[0] 并 antd.warn 提示原因。
 *   - 发送走 POST /api/v2/agent/turns（startTurn），运行态由 runtime 事件投影驱动。
 */

/** 支持思考模式的模型附带的推理档位（Aye 侧 mock）。 */
const REASONING = {
  defaultEffort: 'high',
  efforts: [
    { id: 'low', name: '低', description: '最快，适合简单任务' },
    { id: 'medium', name: '中', description: '均衡' },
    { id: 'high', name: '高', description: '更深入，适合复杂推理' },
  ],
}

const MODE_LABELS: Record<ExecutionMode, string> = {
  readonly: '只读',
  write_confirm: '写操作确认',
  all_confirm: '全部确认',
}

const STATE_WORDS: Record<CharacterState, string> = {
  idle: '空闲',
  thinking: '思考中',
  working: '执行中',
  waiting: '等你确认',
  success: '已完成',
  error: '执行异常',
  paused: '已停止',
  disconnected: '连接中断',
}

const nextId = (prefix: string): string => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const deploymentPrompt = '请部署当前项目，先检查环境和构建方式，上传前让我确认部署计划。'

/** 乐观用户行：__optSid 为发送时所属会话（新会话首条消息在 startTurn 返回前为 null）。 */
type OptimisticMessage = ChatMessage & { __optSid: string | null; draftId: string }

/**
 * 把后端历史消息（{role, parts:[...]}）转换为前端 ChatMessage 格式。
 *
 * parts wire 类型（见后端 MessageCodec）：text / reasoning / tool_call / tool_result /
 * context / interaction_confirm / interaction_ask。
 *
 * 还原规则（与实时投影路径同一套 block 结构，保证历史与执行时看到的一致）：
 * - assistant parts 严格按落库顺序映射为时间线 blocks：思考、正文、工具行、交互；
 * - tool_result 存在独立的 tool 角色消息里，不单独成块，按 id 回填对应工具记录；
 * - interaction_* 还原为已决议的交互，审批挂回它自己的工具行。
 */
function convertSessionMessages(msgs: SessionMessage[]): ChatMessage[] {
  const out: ChatMessage[] = []
  // id → 工具记录（跨 assistant/tool 消息回填结果；id 全局唯一）。
  const recById = new Map<string, ToolCallRecord>()

  for (const m of msgs) {
    if (m.role === 'user') {
      const text = m.parts
        .filter((p): p is Extract<SessionMessage['parts'][number], { type: 'text' }> => p.type === 'text')
        .map((p) => p.text)
        .join('')
      out.push({ id: nextId('u'), role: 'user', text })
      continue
    }

    if (m.role === 'assistant') {
      const blocks: AssistantBlock[] = []
      const tools: ToolCallRecord[] = []
      let thinking = ''
      let text = ''
      for (const p of m.parts) {
        switch (p.type) {
          case 'text':
            text += p.text
            blocks.push({ kind: 'text', text: p.text })
            break
          case 'reasoning':
            thinking += p.text
            blocks.push({ kind: 'thinking', text: p.text, state: 'done' })
            break
          case 'context':
            blocks.push({ kind: 'context', name: p.name, summary: p.summary })
            break
          case 'tool_call': {
            // 历史中缺少结果时，只显示已有调用记录。
            const rec: ToolCallRecord = {
              id: p.id,
              toolName: p.toolName,
              input: p.input,
              output: undefined,
              isError: false,
              status: 'unknown',
              write: typeof p.write === 'boolean' ? p.write : undefined,
            }
            tools.push(rec)
            recById.set(p.id, rec)
            blocks.push({ kind: 'tool', id: p.id })
            break
          }
          case 'interaction_confirm':
            blocks.push({
              kind: 'interaction',
              data: {
                confirmId: p.id,
                toolName: p.toolName,
                message: p.message,
                tags: p.tags,
                input: p.input,
                resolved: p.approved,
                brief: p.brief,
              },
            })
            break
          case 'interaction_ask':
            blocks.push({
              kind: 'interaction',
              data: {
                askId: p.id,
                question: p.question,
                hint: p.hint ?? undefined,
                options: p.options,
                resolvedAnswer: p.skipped === true ? null : (p.answer ?? ''),
              },
            })
            break
          default:
            break
        }
      }
      out.push({
        id: nextId('a'),
        role: 'assistant',
        text,
        thinking,
        thinkingState: 'done',
        pending: false,
        blocks,
        tools: tools.length > 0 ? tools : undefined,
      })
      continue
    }

    if (m.role === 'tool') {
      // tool 消息不直接渲染：把结果与成败回填到对应工具行。
      for (const p of m.parts) {
        if (p.type !== 'tool_result') continue
        const rec = recById.get(p.id)
        if (rec !== undefined) {
          rec.output = p.output
          rec.isError = p.isError === true
          rec.status = rec.isError ? 'error' : 'done'
        }
      }
    }
    // system 角色消息不渲染
  }
  return out
}

/** 把 ProviderProfile 列表组装成 ModelSelect 需要的 groups。
 * 规则：每个厂商先用「用户自定义目录 models」，空则用「内置流行 popular」。
 *       模型带 thinking 标记的挂 REASONING 档位。
 */
function buildGroups(providers: readonly ProviderProfile[]): ModelSelectGroup[] {
  return providers
    .filter(v => v.models.length > 0 || (v.popular?.length ?? 0) > 0)
    .map(v => {
      const source = v.models.length > 0 ? v.models : v.popular ?? []
      return {
        id: v.id,
        name: v.displayName,
        configured: v.configured,
        models: source.map(m => ({
          id: m.id,
          name: m.name ?? m.id,
          reasoning: m.thinking ? REASONING : undefined,
        })),
      }
    })
}

/**
 * turn 非 completed 闭合时的收尾提示（停止/中断/出错）。
 * 投影器已按「空回复才提示 stopped」等规则给出 endNote；这里转成可渲染的 assistant 消息。
 */
function endNoteMessage(view: LiveTurnView): ChatMessage | null {
  const note = view.endNote
  if (!note) return null
  if (note.tone === 'error') {
    return {
      id: `live-${view.turnNo}-end-note`,
      role: 'assistant',
      text: '',
      thinkingState: 'done',
      pending: false,
      error: { title: '本轮执行出错', message: view.errorMessage ?? note.text },
    }
  }
  return {
    id: `live-${view.turnNo}-end-note`,
    role: 'assistant',
    text: note.text,
    thinkingState: 'done',
    pending: false,
  }
}

export default function ConversationPage() {
  const { message: antdMessage } = App.useApp()
  const navigate = useNavigate()
  const { sessionId } = useParams<{ sessionId?: string }>()
  /**
   * ?new=1：显式「新会话」标记。仅靠无 sessionId 无法区分「点新会话」与「点对话导航」，
   * 因此新会话按钮带该参数；进入空白态后立即用 replace 抹掉（不污染后退栈）。
   */
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const { open: openWorkspaceTool, dialog: workspaceToolDialog } = useWorkspaceTools(true)

  const currentHost = useHostStore(selectCurrentHost)
  const draftId = draftKey(sessionId, currentHost?.id)
  const [draft, editDraft] = useDraftField(draftId, 'text')
  const [diagnosisOrigin, setDiagnosisOrigin] = useDraftField(draftId, 'diagnosisOrigin')
  const [preview, setPreview] = useState('')
  const composerRef = useRef<InputBarHandle>(null)
  const activeDraft = useRef<string | null>(null)
  useLayoutEffect(() => {
    activeDraft.current = draftId
    return () => { activeDraft.current = null }
  }, [draftId])
  /** 历史基线消息（GET messages，仅挂载/sessionId 变化时拉取；turn 结束后不重拉）。 */
  const [messages, setMessages] = useState<ChatMessage[]>([])
  /** 历史会话消息加载中：输入座先隐藏，避免空态闪一下再跳底部。 */
  const [restoring, setRestoring] = useState(false)

  /**
   * 本页发送但当前基线尚未确认的用户行（startTurn 成功即插入；基线拉取命中同文本后移除）。
   * 用户行不经过 live 投影（runAgent 会把它直接写入旧 messages 表，投影会重复）。
   */
  const [optimistic, setOptimistic] = useState<OptimisticMessage[]>([])

  /** live turn 单一真值：running 态、草稿、交互卡、终态提示全部来自 runtime 事件投影。 */
  const liveTurn = useLiveTurn(sessionId)
  const connection = useRuntimeConnState(sessionId)
  const running = !!sessionId && liveTurn?.phase === 'running'
  /**
   * startTurn 请求在途（202 已返回到 turn/start 事件到达前有一个短窗口 running 仍为 false），
   * 本地再挡一道重复发送；服务端 409 SESSION_BUSY 是最终防线。
   */
  const [startingTurn, setStartingTurn] = useState(false)
  const [failedStart, setFailedStart] = useState<{ sessionId?: string; at: number } | null>(null)
  useEffect(() => { setFailedStart(null) }, [sessionId])
  const characterState = getCharacterState(liveTurn, connection, startingTurn,
    failedStart !== null && failedStart.sessionId === sessionId)
  const stateWord = characterState === 'waiting' && liveTurn?.activeInteraction?.kind === 'ask'
    ? '等你回答'
    : STATE_WORDS[characterState]

  /** 当前选中的项目（工作区）：一键部署流程的前提。 */
  const [workspace, setWorkspace] = useDraftField(draftId, 'workspace')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [newDeployment, setNewDeployment] = useState(false)

  /**
   * 部署模式（显式开启：火箭钮 / 输入 /部署 / 一键部署建议条）。
   * 开启后每轮请求带 deploy=true，后端才注入 7 阶段流水线提示词；
   * verify 完成后自动退出，也可用模式条上的 × 手动退出。切会话复位。
   */
  const [deployMode, setDeployMode] = useDraftField(draftId, 'deployMode')
  /** B 方案：显式选中项目后出现一次的「一键部署」建议条；用掉/关掉后不再出现。 */
  const [deployHint, setDeployHint] = useState(false)
  /** startTurn 回填新会话 ID 时保留当前项目、部署模式与消息。 */
  const selfNavigatedRef = useRef(false)

  // 切会话复位部署态（绑定项目由下方 effect 从后端回填，回填不弹建议条）。
  useEffect(() => {
    if (selfNavigatedRef.current) return
    if (sessionId) {
      setDeployMode(false)
      setDiagnosisOrigin('')
    }
    setDeployHint(false)
    setPreview('')
    setPickerOpen(false)
  }, [draftId, sessionId, setDeployMode, setDiagnosisOrigin])

  // 工作区绑定：切换会话先清空旧选择（避免新会话瞬间显示上个会话的项目），
  // 再从后端回填该会话持久化的绑定（刷新/重启后仍在）。
  useEffect(() => {
    if (selfNavigatedRef.current || !sessionId) return
    let cancelled = false
    setWorkspace(null)
    void (async () => {
      try {
        const ws = await getBoundWorkspace(sessionId)
        if (!cancelled && ws) setWorkspace(ws)
      } catch {
        /* 绑定查询失败不影响对话 */
      }
    })()
    return () => { cancelled = true }
  }, [sessionId, setWorkspace])

  /** 先读取用户保存的默认模式；加载失败时采用只读模式。 */
  const [mode, setMode] = useState<ExecutionMode>('readonly')
  const [modeLoading, setModeLoading] = useState(true)
  const activeMode = running && (liveTurn?.mode === 'readonly'
    || liveTurn?.mode === 'write_confirm' || liveTurn?.mode === 'all_confirm')
    ? liveTurn.mode : mode
  useEffect(() => {
    let cancelled = false
    const applyMode = (saved: unknown): void => {
      if (saved === 'readonly' || saved === 'write_confirm' || saved === 'all_confirm') setMode(saved)
    }
    // 设置面板修改默认值后用于下一轮；进行中的任务仍显示后端确定的 activeMode。
    const onDefaultModeChanged = (event: Event): void => applyMode((event as CustomEvent<unknown>).detail)
    window.addEventListener('aye:default-execution-mode-changed', onDefaultModeChanged)
    void getSettings().then(settings => {
      if (cancelled) return
      applyMode(settings.defaultExecutionMode)
    }).catch(() => {
      if (!cancelled) void antdMessage.warning('读取默认权限模式失败，已使用只读模式')
    }).finally(() => {
      if (!cancelled) setModeLoading(false)
    })
    return () => {
      cancelled = true
      window.removeEventListener('aye:default-execution-mode-changed', onDefaultModeChanged)
    }
  }, [])

  /** 历史会话列表（全局 store，侧栏会话列表与本页共用）。 */
  const sessions = useSessionsStore((s) => s.sessions)
  const sessionsLoading = useSessionsStore((s) => s.loading)
  const loadSessions = useSessionsStore((s) => s.load)

  /** 当前选中的服务器：每轮请求带它的 id，AI 据此通过 SFTP/SSH 工具操作远程。 */
  const hostStatus = useHostStore(s => currentHost?.id ? s.serverStates[currentHost.id]?.status ?? 'disconnected' : null)
  const hosts = useHostStore((s) => s.hosts)
  const hostsLoaded = useHostStore(s => s.loaded)
  // 从历史列表、通知、深链接和启动恢复进入时，都使用这条会话的主机。
  const sessionHostId = sessions.find(s => s.id === sessionId)?.hostId
  const targetHostId = location.state?.targetHostId || sessionHostId
  useLayoutEffect(() => {
    if (!sessionId || targetHostId === undefined || !hostsLoaded) return
    const store = useHostStore.getState()
    store.selectHost(targetHostId && store.hosts.some(h => h.id === targetHostId) ? targetHostId : null)
  }, [sessionId, targetHostId, hostsLoaded, location.key])

  // 厂商目录数据 + 加载态
  const [providers, setProviders] = useState<ProviderProfile[]>([])
  const [providersLoading, setProvidersLoading] = useState(true)
  /** 是否已做过「默认选中项 vs 已加载目录」的回显校准，仅做一次，避免覆盖用户手动选中。 */
  const defaultAdjustedRef = useRef(false)

  const [current, setCurrent] = useState<ModelSelection>(() =>
    getStoredModelSelection() ?? {
      provider: 'deepseek',
      model: 'deepseek-v4-pro',
      reasoningEffort: 'high',
    },
  )

  const flowRef = useRef<HTMLDivElement>(null)
  /**
   * 贴底跟随标记：只有用户（或新发送）本来就停在底部附近时，新内容才自动滚到底。
   * 用户上翻看历史时绝不抢滚动；同时避免流式期间每 token 无意义的强制回流。
   */
  const stickToBottomRef = useRef(true)
  const handleFlowScroll = useCallback((): void => {
    const el = flowRef.current
    if (el === null) return
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight
    stickToBottomRef.current = dist < 48
  }, [])
  // 调整窗口、终端高度或工具面板宽度时，仍在底部的用户应能看到审批按钮。
  useEffect(() => {
    const el = flowRef.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      if (stickToBottomRef.current) el.scrollTop = el.scrollHeight
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  /** 项目入口按钮，WorkspacePicker 弹层锚定它向上展开。 */
  const wsTriggerRef = useRef<HTMLButtonElement | null>(null)
  /**
   * 用户显式点了「新会话」：停留在空白态。参数 ?new=1 抹除后本 effect 会再跑一次，
   * 用该标记拦住「恢复上次会话」分支；进入具体会话（sessionId 出现）后复位。
   */
  const freshSessionRef = useRef(false)

  // 挂载时拉取已配置厂商（Settings → Models 页写入的真数据）。
  useEffect(() => {
    let cancelled = false
    const syncProviders = (event: Event) => {
      defaultAdjustedRef.current = false
      setProviders((event as CustomEvent<ProviderProfile[]>).detail)
    }
    const syncModel = (event: Event) => setCurrent((event as CustomEvent<ModelSelection>).detail)
    window.addEventListener('aye:model-selection', syncModel)
    window.addEventListener('aye:providers', syncProviders)
    ;(async (): Promise<void> => {
      setProvidersLoading(true)
      try {
        const list = await listConfiguredProviders()
        if (cancelled) return
        setProviders(list)
      } catch (err) {
        if (cancelled) return
        // 后端不可达：模型目录留空（下拉无可用项），提示用户启动后端后刷新。
        setProviders([])
        antdMessage.warning({
          content: `后端不可达（${errorMessage(err)}），请启动 Aye Server 后刷新页面以读取模型配置。`,
          duration: 8,
        })
      } finally {
        if (!cancelled) setProvidersLoading(false)
      }
    })()
    return () => {
      cancelled = true
      window.removeEventListener('aye:providers', syncProviders)
      window.removeEventListener('aye:model-selection', syncModel)
    }
  }, [])

  // 目录：providers → groups（跟随 providers loading 完成后稳定）。
  const groups: ModelSelectGroup[] = useMemo(() => buildGroups(providers), [providers])

  // 默认选中项回显校准（经验 1807893）：
  //   providers 首次加载完成后，一次性校验 current.provider/current.model 是否存在于 groups。
  //   若不存在 → 回退 groups[0].models[0] 并 antd 告警。
  //   「仅校准一次」，之后用户手动选择不再被覆盖。
  useEffect(() => {
    if (providersLoading) return
    if (defaultAdjustedRef.current) return
    if (groups.length === 0) return
    defaultAdjustedRef.current = true

    const grp = groups.find(g => g.id === current.provider)
    const modelExists = grp !== undefined && grp.models.some(m => m.id === current.model)
    if (modelExists) return

    const fallbackGrp = groups[0]
    const fallbackModel = fallbackGrp.models[0]
    if (fallbackModel === undefined) return
    const fallbackReasoning = fallbackModel.reasoning?.defaultEffort
    const fallbackSelection: ModelSelection =
      fallbackReasoning === undefined
        ? { provider: fallbackGrp.id, model: fallbackModel.id }
        : { provider: fallbackGrp.id, model: fallbackModel.id, reasoningEffort: fallbackReasoning }

    antdMessage.warning(
      `默认模型 (${current.provider}/${current.model}) 在当前可用目录中不存在，已自动切换为 ` +
      `${fallbackGrp.name} / ${fallbackModel.name ?? fallbackModel.id}。`,
      6,
    )
    setCurrent(fallbackSelection)
    setStoredModelSelection(fallbackSelection)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providersLoading, groups])

  // 新消息 / 生成中自动滚到底部（依赖拼接后的展示列表）。
  const displayMessages = useMemo<ChatMessage[]>(() => {
    const opts = optimistic
      .filter(o => sessionId ? o.__optSid === sessionId : o.__optSid === null && o.draftId === draftId)
    const liveMsgs: ChatMessage[] = liveTurn?.stepMessages ?? []
    const note = liveTurn ? endNoteMessage(liveTurn) : null
    return note !== null
      ? [...messages, ...opts, ...liveMsgs, note]
      : [...messages, ...opts, ...liveMsgs]
  }, [messages, optimistic, sessionId, draftId, liveTurn])

  /** 工具行里的 host_key → 主机名（查不到就退回 key 本身）。 */
  const hostNameOf = useMemo<HostResolver>(() => (hostKey) => {
    if (!hostKey) return null
    const host = hosts.find(h => h.hostKey === hostKey)
    return host ? { id: host.id ?? null, name: host.name } : { id: null, name: hostKey }
  }, [hosts])

  /** 回合模型：工具行、回执、变更账本都从这一份派生。 */
  const turns = useMemo(
    () => buildTurns(displayMessages, liveTurn, hostNameOf),
    [displayMessages, liveTurn, hostNameOf],
  )
  const ledger = useMemo(() => ledgerOf(turns), [turns])

  /** 右栏：页签 + Inspect 选中的那一行。 */
  const [rightTab, setRightTab] = useState<RightTab>('ledger')
  const [panelOpen, setPanelOpen] = useState(false)
  useEffect(() => {
    setPanelOpen(false)
    setInspectedKey(null)
    setRightTab('ledger')
  }, [sessionId])
  const [inspectedKey, setInspectedKey] = useState<string | null>(null)
  const inspectedRow = useMemo(() => findRow(turns, inspectedKey), [turns, inspectedKey])
  const handleInspect = useCallback((key: string): void => {
    setInspectedKey(key)
    setRightTab('detail')
    setPanelOpen(true)
  }, [])

  /**
   * 待办码头数据：跨全会话可见消息回放 todo_write，取最后一次 replace 快照。
   * 历史基线 + 乐观行 + live 草稿都在 displayMessages 内，live 期间随 rAF 合流刷新。
   */
  const standingTodo = useMemo(() => standingTodoFromMessages(displayMessages), [displayMessages])

  /**
   * 部署阶段快照：回放全会话 deploy_stage 调用得到固定 7 阶段状态。
   * 与部署模式开关无关——AI 即便靠自然语言走进部署，阶段卡也照常出现。
   */
  const standingDeploy = useMemo(() => standingDeployFromMessages(displayMessages), [displayMessages])

  /** 部署进行中：任一阶段处于 running——火箭钮在此期间持续推力震动循环。 */
  const deployRunning = useMemo(
    () => !!standingDeploy?.some(s => s.status === 'running'),
    [standingDeploy],
  )

  // verify 完成 → 自动退出部署模式（失败不退出，留在模式内修复重试）。
  const finished = deployIsFinished(standingDeploy)
  useEffect(() => {
    if (finished) setDeployMode(false)
  }, [finished])

  // 新内容到达：仅在贴底时跟随滚动（用户上翻阅读时保持原位；合流后最多每帧一次）。
  useEffect(() => {
    const el = flowRef.current
    if (el !== null && stickToBottomRef.current) el.scrollTop = el.scrollHeight
  }, [displayMessages])

  // 历史会话列表由全局 store 提供（侧栏也会触发加载，store 内短路去重）。
  useEffect(() => {
    void loadSessions()
  }, [loadSessions])

  /**
   * live 视图跨轮跟踪，承担两件事：
   * 1) 新轮 turn/start 让投影器复位时，把上一 ended 轮的「用户行 + 助手定稿」
   *    一起固化进本地基线——用户行经 turnUserMapRef 按 turnNo 精确关联（仅本挂载
   *    发出的轮有映射），刷新恢复的轮其用户行已在服务端基线则只固化助手；
   *    本挂载不重拉 GET messages（避免与 live 视图竞态/重复），真正的重挂载/刷新
   *    仍以服务端基线为准（assistant 投影仅在 turn 闭合后落旧表）。
   * 2) running→ended 边沿刷新会话列表（标题/更新时间可能已变）。
   */
  const sealedTurnsRef = useRef<Set<number>>(new Set())
  const prevLiveViewRef = useRef<LiveTurnView | null>(null)
  /**
   * 本挂载内 turnNo → 触发该轮的乐观用户行 id。
   * 仅记录本挂载内发出的轮；刷新/重挂载后从 snapshot 恢复的在跑轮不占映射
   * （其用户行已由 runAgent 写入服务端 messages 基线）。
   */
  const turnUserMapRef = useRef<Map<number, string>>(new Map())
  useEffect(() => {
    // 切会话：跨轮跟踪状态按会话隔离（不同会话 turnNo 都可能从 1 开始）。
    sealedTurnsRef.current.clear()
    prevLiveViewRef.current = null
    turnUserMapRef.current.clear()
  }, [sessionId])
  // useLayoutEffect：固化与投影器 reset 在同一次提交内完成，
  // 浏览器绘制前基线已补齐，避免旧轮内容闪空一帧。
  useLayoutEffect(() => {
    const prev = prevLiveViewRef.current
    prevLiveViewRef.current = liveTurn
    const sid = sessionId ?? null

    // running 轮首次进入视图：把本挂载内尚未归属的最旧一条同会话乐观行关联给该轮。
    // 新会话首条消息的 __optSid 在 startTurn 返回后才回填，随后续 live 发布也能补上。
    if (liveTurn?.phase === 'running' && !turnUserMapRef.current.has(liveTurn.turnNo)) {
      const assigned = new Set(turnUserMapRef.current.values())
      const candidate = optimistic.find(
        (o) => (o.__optSid ?? null) === sid && !assigned.has(o.id),
      )
      if (candidate) turnUserMapRef.current.set(liveTurn.turnNo, candidate.id)
    }

    if (prev && liveTurn && prev.turnNo !== liveTurn.turnNo
      && prev.phase === 'ended' && !sealedTurnsRef.current.has(prev.turnNo)) {
      sealedTurnsRef.current.add(prev.turnNo)
      const sealed: ChatMessage[] = []

      // 该轮乐观用户行随助手定稿一起固化进基线，保持「用户→助手」顺序；
      // 找不到（刷新恢复的轮、冷恢复 interrupted 轮）说明用户行已在服务端基线，
      // 只固化助手行，绝不能按文本/位置兜底误捞属于其他轮的乐观行。
      const userOptId = turnUserMapRef.current.get(prev.turnNo)
      const userOpt = userOptId
        ? optimistic.find((o) => o.id === userOptId && (o.__optSid ?? null) === sid)
        : undefined
      if (userOpt) {
        sealed.push({
          id: `sealed-${prev.turnNo}-user`,
          role: 'user',
          text: userOpt.text,
          time: userOpt.time,
          attachments: userOpt.attachments,
          fileTags: userOpt.fileTags,
        })
        setOptimistic((prevOpts) => prevOpts.filter((o) => o.id !== userOpt.id))
        turnUserMapRef.current.delete(prev.turnNo)
      }

      const steps = prev.stepMessages.map(m => ({
        ...m,
        id: `sealed-${prev.turnNo}-s${m.stepNo}`,
      }))
      // 回执的「用时」只在本挂载固化时记一次：基线消息没有时间戳。
      const lastStep = steps[steps.length - 1]
      if (lastStep !== undefined && prev.endedAt !== undefined) {
        lastStep.turnMs = Math.max(0, prev.endedAt - prev.startedAt)
      }
      sealed.push(...steps)
      const note = endNoteMessage(prev)
      if (note) sealed.push(note)
      setMessages(prevMsgs => [...prevMsgs, ...sealed])
    }
    if (prev?.phase === 'running' && liveTurn?.phase === 'ended') void loadSessions(true)
  }, [liveTurn, loadSessions, optimistic, sessionId])

  /**
   * 订阅当前会话的运行时（Agent 生命周期与 HTTP 连接解耦的核心）：
   * 挂载/切换会话即 attach，卸载只 detach；turn 在后台继续运行，不会被中止。
   */
  useEffect(() => {
    if (!sessionId) return
    attachSessionRuntime(sessionId)
    return () => { detachSessionRuntime(sessionId) }
  }, [sessionId])

  // URL sessionId 变化时加载该会话的历史消息（基线）；无 sessionId 则清空（新会话）。
  // 自导航（startTurn 返回回填 ID）时跳过：新会话基线必为空，避免空态闪烁；
  // live 草稿与乐观用户行不受基线影响，无需「防止覆盖流式内容」。
  useEffect(() => {
    if (selfNavigatedRef.current) {
      selfNavigatedRef.current = false
      return
    }
    if (!sessionId) {
      setMessages([])
      setOptimistic([])
      setRestoring(false)
      return
    }
    let cancelled = false
    // 切换/进入会话恢复贴底（沿用上翻标记会让新打开的会话不跟随首屏内容）。
    stickToBottomRef.current = true
    setRestoring(true)
    ;(async () => {
      try {
        const r = await sessionsApi.messages(sessionId)
        if (cancelled) return
        const baseline = convertSessionMessages(r.messages ?? [])
        setMessages(baseline)
        // 基线已落库的用户行按多重集合逐个消耗乐观行（兼容连续发送相同文本）。
        const userTexts = baseline.filter((m) => m.role === 'user').map((m) => m.text)
        if (userTexts.length > 0) {
          setOptimistic((prev) => {
            const remain = [...prev]
            for (const text of userTexts) {
              const idx = remain.findIndex((o) => o.__optSid === sessionId && o.text === text)
              if (idx >= 0) remain.splice(idx, 1)
            }
            return remain
          })
        }
      } catch (e) {
        console.error('Failed to load session messages:', e)
        if (!cancelled) setMessages([])
      } finally {
        if (!cancelled) setRestoring(false)
      }
    })()
    return () => { cancelled = true }
  }, [sessionId])

  /**
   * 进入 /chat（无 sessionId）时的默认行为（对齐主流聊天产品）：
   *  - 带 ?new=1（点了「新会话」）→ 停留空白态，replace 抹掉参数；
   *  - 否则恢复上次打开的会话（localStorage 记录，且必须仍存在于历史列表）；
   *  - 没有上次会话 / 历史已删除 → 停留空白态。
   * 刷新和重开应用可以继续上次会话。侧栏「AI 对话」显式打开起始页。
   */
  useEffect(() => {
    if (sessionId) {
      // 已进入具体会话（含新会话发出首条消息后回填 ID）：解除「显式新开」锁定。
      setLastSessionId(sessionId)
      freshSessionRef.current = false
      return
    }
    if (searchParams.get('new') === '1') {
      // 从主机、记录页点「返回对话」时也应回到这份尚未产生会话 ID 的草稿。
      setLastSessionId(null)
      setNewDeployment(false)
      setMessages([])
      const project = location.state?.deployWorkspace as Workspace | undefined
      setDeployHint(false)
      const directory = location.state?.deployDirectory
      const destination = typeof directory === 'string' && directory
        ? ' 上次部署目录是 ' + JSON.stringify(directory) + '，请先核对目标目录和受影响的服务。' : ''
      const diagnosis = location.state?.diagnosis
      const troubleshooting = !project && typeof diagnosis?.draft === 'string'
        && typeof diagnosis.origin === 'string' && diagnosis.origin.startsWith('/deployments/')
      if (troubleshooting) {
        const store = useHostStore.getState()
        store.selectHost(store.hosts.some(h => h.id === diagnosis.hostId) ? diagnosis.hostId : null)
      }
      const hostDraft = typeof location.state?.hostDraft === 'string' ? location.state.hostDraft : ''
      const key = draftKey(undefined, useHostStore.getState().currentHostId)
      if (project || troubleshooting || hostDraft) {
        startSuggestedDraft(key, {
          text: project ? deploymentPrompt + destination : troubleshooting ? diagnosis.draft : hostDraft,
          workspace: project ?? null, deployMode: !!project, diagnosisOrigin: troubleshooting ? diagnosis.origin : '',
        })
      } else finishNewDraft(key, false)
      freshSessionRef.current = true
      const next = new URLSearchParams(searchParams)
      next.delete('new')
      setSearchParams(next, { replace: true, state: null })
      return
    }
    // 本次空白态是用户显式新开的（参数刚被抹除，effect 重跑会走到这里）：保持空白。
    if (sessionsLoading || freshSessionRef.current) return
    const lastId = getLastSessionId()
    if (lastId && !useSessionsStore.getState().archived.includes(lastId) && sessions.some((s) => s.id === lastId)) {
      navigate(`/chat/${lastId}`, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, sessionsLoading, sessions, searchParams])

  /** ModelSelect 的选择校验：选择「未配置 API Key」的厂商时拒绝选中（toast 展示）。 */
  const selectModel = useCallback(async (selection: ModelSelection): Promise<boolean> => {
    const vendor = providers.find(v => v.id === selection.provider)
    if (vendor !== undefined && !vendor.configured) return false
    setCurrent(selection)
    setStoredModelSelection(selection)
    return true
  }, [providers])

  /**
   * 发送一条用户消息。载荷来自 InputBar：本地附件（已上传）与服务器文件 @path 标签。
   * 服务器文件标签以 `@path` 追加进消息文本（对齐 v1 的插槽语义，AI 据 path 走 SFTP 工具读写）。
   *
   * 方案 C：只负责 POST /api/v2/agent/turns 启动 turn；运行态与所有渲染由 runtime 事件投影驱动，
   * 切走/断线/刷新都不影响 Agent 执行。用户行做乐观展示，基线重拉命中后消耗移除。
   */
  const send = (
    payload: ComposerSubmitPayload,
    opts?: { deploy?: boolean; fromComposer?: boolean },
  ): void | false => {
    const rawText = payload.text.trim()

    if (running || startingTurn || modeLoading) return false

    // 特殊操作：/部署（/deploy）斜杠命令只切换部署模式，不产生对话消息。
    // InputBar 在 onSubmit 后会自行清空输入框。
    if (rawText === '/部署' || rawText === '/deploy') {
      chooseDeployment()
      return
    }

    const text = rawText
    const wantDeploy = opts?.deploy === true || deployMode
    const tagLines = payload.fileTags.map((t) => `@${t.path}`)
    const finalText = [text, ...tagLines].filter(Boolean).join('\n\n')
    const hasAnything = finalText.length > 0 || payload.attachments.length > 0
    if (!hasAnything) return

    if (providersLoading) {
      void antdMessage.info('正在读取模型配置，请稍后发送')
      return false
    }
    if (groups.length === 0) {
      void antdMessage.info('请先添加模型，再返回对话发送。草稿已保留。')
      navigate('/settings/models', { state: { background: location } })
      return false
    }
    const modelRef = `${current.provider}::${current.model}`
    const preSid = sessionId ?? null
    const userMsg: OptimisticMessage = {
      id: nextId('u'), role: 'user', text: finalText, time: Date.now(),
      attachments: payload.attachments, fileTags: payload.fileTags,
      __optSid: preSid, draftId,
    }
    setOptimistic(prev => [...prev, userMsg])
    const submitted = opts?.fromComposer ? readDraft(draftId) : null
    // 主动发送强制贴底：即使用户之前上翻看过历史，新轮也要跟到最新内容。
    stickToBottomRef.current = true
    setFailedStart(null)
    setStartingTurn(true)

    void (async () => {
      try {
        const res = await startTurn({
          sessionId: sessionId ?? undefined,
          message: finalText,
          modelRef,
          hostId: currentHost?.id,
          mode,
          attachments: payload.attachments,
          workspaceId: workspace?.id,
          deploy: wantDeploy,
        })
        // 新会话拿到后端 ID 后同步地址栏（replace 不污染后退栈）；attach 由 sessionId effect 承担。
        if (!sessionId) {
          void loadSessions(true)
          // 用户已切页或切换目标时，不抢回焦点，也不把旧请求的内容带到新主机。
          const pending = readDraft(draftId)
          if (activeDraft.current !== draftId) {
            setOptimistic(prev => prev.filter(o => o.id !== userMsg.id))
            if (submitted && !pending.text && !pending.tags.length && !pending.attachments.length &&
                pending.workspace === workspace && pending.diagnosisOrigin === diagnosisOrigin) {
              finishNewDraft(draftId, true)
            }
            return
          }
          writeDraft(draftKey(res.sessionId), { ...pending, workspace, deployMode, diagnosisOrigin })
          finishNewDraft(draftId, true)
          setOptimistic(prev => prev.map(o => o.id === userMsg.id ? { ...o, __optSid: res.sessionId } : o))
          selfNavigatedRef.current = true
          navigate(`/chat/${res.sessionId}`, { replace: true })
        }
      } catch (e: any) {
        // 启动失败：回滚乐观行，展示后端错误（409 会话忙/422 模型未配置/503 执行池满等）。
        antdMessage.error(e?.message ? String(e.message) : '启动失败，请重试')
        setFailedStart({ sessionId, at: Date.now() })
        if (submitted) restoreFailedDraft(draftId, submitted)
        setOptimistic(prev => prev.filter(o => o.id !== userMsg.id))
      } finally {
        setStartingTurn(false)
      }
    })()
  }

  /**
   * send 闭包依赖大量渲染态（running/sessionId/current/mode…），每帧都是新引用。
   * 用 ref 暴露最新实现，让传给 memo 子组件（InputBar/AssistantMessage）的回调
   * 保持永久稳定——否则这些内联闭包会击穿所有历史消息的 memo，流式期间每个
   * token 都把整页 Markdown 重新解析一遍（页面卡死的主因之一）。
   */
  const sendRef = useRef(send)
  sendRef.current = send
  const handleSubmit = useCallback((payload: ComposerSubmitPayload) => sendRef.current(payload, { fromComposer: true }), [])
  const handleResumeTurn = useCallback((): void => {
    sendRef.current({ text: '已连接，请继续刚才的任务', attachments: [], fileTags: [] })
  }, [])
  /** 变更账本的「还原」：把还原指令作为一条新请求发给 AI（同样要走审批）。 */
  const handleUndo = useCallback((text: string): void => {
    sendRef.current({ text, attachments: [], fileTags: [] })
  }, [])

  /**
   * 进入部署模式：必须先绑定项目，否则引导打开项目选择器。
   * 火箭钮、/部署 斜杠、一键部署建议条共用此入口。
   */
  const enterDeployMode = useCallback((): boolean => {
    if (!workspace) {
      antdMessage.warning('请先选择项目，再进入部署模式')
      setPickerOpen(true)
      return false
    }
    setDeployHint(false)
    setDeployMode(true)
    return true
  }, [workspace])

  const toggleDeployMode = useCallback((): void => {
    if (deployMode) setDeployMode(false)
    else enterDeployMode()
  }, [deployMode, enterDeployMode])

  /** B 方案建议条：进入部署模式并立即发出确定性部署指令（同事件内显式带 deploy）。 */
  const startQuickDeploy = useCallback((): void => {
    if (!enterDeployMode()) return
    setDeployHint(false)
    sendRef.current(
      { text: '部署当前项目', attachments: [], fileTags: [] },
      { deploy: true },
    )
  }, [enterDeployMode])
  /**
   * 停止：请求后端取消当前 turn（幂等，无运行 turn 返回 ok=false）。
   * 不在本地置态——终态以 turn/end(reason=aborted) 事件投影为准，保证多标签/断线恢复一致。
   */
  const stop = useCallback((): void => {
    const id = sessionId
    if (!id) return
    void cancelTurn(id).catch((e) => {
      console.error('cancel turn failed:', e)
    })
  }, [sessionId])

  // 空态 = 无历史基线、无乐观用户行、无 live 草稿（发送瞬间即离开空态）。
  const empty = displayMessages.length === 0
  // 斜杠指令和首页任务使用同一个选择项目、主机和生成草稿的流程。
  const chooseDeployment = useCallback(() => {
    if (empty && !workspace) setNewDeployment(true)
    else toggleDeployMode()
  }, [empty, workspace, toggleDeployMode])
  // 仅在新对话初次就绪时聚焦，避免抢走弹窗或侧栏搜索框的焦点。
  useEffect(() => {
    const focus = document.activeElement
    if (!sessionId && !modeLoading && !restoring &&
      (focus === document.body || focus?.matches('[aria-label="AI 对话"],[aria-label="新建对话"]'))) {
      composerRef.current?.focusComposer()
    }
  }, [sessionId, modeLoading, restoring])
  const conversationTitle = sessionId
    ? sessions.find(session => session.id === sessionId)?.title?.trim() || displayMessages.find(message => message.role === 'user')?.text.trim()
    : undefined


  /**
   * 当前等待用户处理的交互：单一真值来自 live 投影。
   * 存在期间输入座由审批/提问卡整体接管；卡片组件自行调用 resolve API，
   * interaction/resolved 事件清掉 active，输入框回来。
   */
  const activeInteraction = useMemo<
    | { id: string; kind: 'confirm'; data: ConfirmationCardData }
    | { id: string; kind: 'ask'; data: AskCardData }
    | null
  >(() => {
    const a = liveTurn?.activeInteraction
    if (!a) return null
    // kind 与 data 由投影器按 interaction/requested 载荷成对构造（kind 与 data 字段天然对应）。
    return a.kind === 'confirm'
      ? { id: a.interactionId, kind: 'confirm', data: a.data as ConfirmationCardData }
      : { id: a.interactionId, kind: 'ask', data: a.data as AskCardData }
  }, [liveTurn])

  // 模型列表加载期间暂不可选。
  const modelSelectDimmed = providersLoading

  /**
   * 输入框插槽用 useMemo 钉住引用：InputBar 是 memo 组件，
   * 内联新建的元素对象每帧引用都不同，会击穿 memo 让整条输入栏随流式重渲染。
   * 新对话将目标主机放在附件旁，右边只保留模型和发送按钮。
   */
  const hostButton = useMemo(() => {
    const description = currentHost && hostStatus
      ? currentHost.name + ' · ' + hostStatusLabels[hostStatus] : '选择任务主机'
    return <HostPicker placement="topLeft">
      <button type="button" className="ag-chip composer-host" data-status={hostStatus}
        title={description + ' (Ctrl+K)'} aria-label={'切换任务主机，' + description}>
        {hostStatus ? <i /> : <HostGlyph size={15} tile={false} />}
        <span>{currentHost?.name ?? '选择主机'}</span><ChevronDown size={13} />
      </button>
    </HostPicker>
  }, [currentHost, hostStatus])
  const permissionButton = useMemo(() =>
    <PermissionModeSelect value={activeMode} onChange={setMode}
      disabled={modelSelectDimmed || modeLoading || running || startingTurn}
      disabledReason={running || startingTurn ? '任务运行期间不能切换权限模式；请先停止任务' : undefined} />,
    [activeMode, setMode, modelSelectDimmed, modeLoading, running, startingTurn])

  const composerTrailing = useMemo(
    () => <div className="conv-trailing">
      {!providersLoading && groups.length === 0
        ? <button type="button" className="ag-chip setup-model"
            onClick={() => navigate('/settings/models', { state: { background: location } })}>配置模型</button>
        : <ModelSelect groups={groups} current={current} select={selectModel} locked={providersLoading} />}
    </div>,
    [providersLoading, groups, current, selectModel, navigate, location],
  )

  const composerTools = useMemo(() => <>{hostButton}{permissionButton}</>, [hostButton, permissionButton])
  const composerMenu = useMemo<MenuProps['items']>(() => [
    { key: 'project', icon: <AyeIcon name="folder" size={16} />,
      label: workspace ? <span className="chat-menu-project" title={workspace.canonical_path}>切换项目 · {workspace.title}</span> : '选择项目',
      disabled: running || startingTurn, onClick: () => setPickerOpen(true) },
    { key: 'deploy', icon: <AyeIcon name="rocket" size={16} />,
      label: deployMode ? '退出部署模式' : '部署项目',
      disabled: running || startingTurn, onClick: chooseDeployment },
    { type: 'divider' },
    { key: 'terminal', icon: <AyeIcon name="terminal" size={16} />, label: '终端', onClick: () => openWorkspaceTool('terminal') },
    { key: 'files', icon: <AyeIcon name="folder" size={16} />, label: '主机文件', onClick: () => openWorkspaceTool('folder') },
  ], [workspace, running, startingTurn, deployMode, chooseDeployment, openWorkspaceTool])

  /** 输入座上方的随动条：部署模式条 / 一键部署建议 / 部署阶段卡 / 待办码头 / 空态任务起点。 */
  const aboveSeat = activeInteraction !== null || (restoring && empty) ? null : (
    <>
      {deployMode && workspace ? (
        <div className="dmb-row">
          <div className="dmb-bar">
            <span className="dmb-icon" aria-hidden><Rocket size={13} /></span>
            <span className="dmb-name">部署模式</span>
            <span className="dmb-project" title={workspace.canonical_path}>· {workspace.title}</span>
            <button
              type="button"
              className="dmb-exit"
              aria-label="退出部署模式"
              title="退出部署模式"
              onClick={() => setDeployMode(false)}
            >
              <X size={12} strokeWidth={2.2} />
            </button>
          </div>
        </div>
      ) : !deployMode && workspace && deployHint ? (
        <div className="dph-row">
          <div className="dph-bar">
            <button
              type="button"
              className="dph-go"
              onClick={startQuickDeploy}
              title={`按标准 7 阶段流水线部署 ${workspace.title}`}
            >
              <Rocket size={12} />
              一键部署 {workspace.title} →
            </button>
            <button
              type="button"
              className="dph-close"
              aria-label="关闭建议"
              title="关闭（之后可用火箭钮或输入 /部署 进入部署模式）"
              onClick={() => setDeployHint(false)}
            >
              <X size={12} strokeWidth={2.2} />
            </button>
          </div>
        </div>
      ) : null}

      {/* 部署阶段卡：回放 deploy_stage 事件的固定 7 阶段，全会话唯一实例。 */}
      <DeployDock key={`deploy-${sessionId ?? 'new'}`} stages={standingDeploy} sessionId={sessionId} />

      {/* 待办码头：全会话唯一实例；全部完成后自动收口为可点开的极简摘要。key 绑会话：切会话折叠态重建。 */}
      <TodoDock key={sessionId ?? 'new'} items={standingTodo} />

    </>
  )

  /** 输入座：等待审批/提问期间由卡片整体接管，否则是常驻的胶囊输入框。 */
  const seat = restoring && empty ? null : (
    <InputBar
      key={draftId}
      draftId={draftId}
      ref={composerRef}
      placeholder={running ? '任务执行中，可以补充要求…' : empty ? preview || '描述你的任务，或粘贴一段日志…' : '补充要求，或输入 / 查看快捷指令…'}
      value={draft}
      onChange={editDraft}
      onDeployCommand={chooseDeployment}
      onSubmit={handleSubmit}
      onStop={stop}
      running={running}
      disabled={startingTurn || modeLoading || activeInteraction !== null}
      tools={composerTools}
      menuItems={composerMenu}
      menuAnchorRef={wsTriggerRef}
      trailing={composerTrailing}
    />
  )
  const interactionCard = activeInteraction === null ? null : activeInteraction.kind === 'confirm' ? (
    <ComposerApprovalCard
      key={activeInteraction.id}
      data={activeInteraction.data}
      allowRemember={activeMode === 'write_confirm'}
      modeLabel={MODE_LABELS[activeMode]}
      targetHostKey={liveTurn?.activeInteraction?.callKey
        ? liveTurn.toolsByKey[liveTurn.activeInteraction.callKey]?.hostKey : undefined}
      onSettled={() => { /* API 已由卡片调用；接管解除以 interaction/resolved 事件为准 */ }}
    />
  ) : (
    <ComposerQuestionCard
      key={activeInteraction.id}
      data={activeInteraction.data}
      onSettled={() => { /* 同上：作答 API 已由卡片调用 */ }}
    />
  )

  return (
    <>
      <ChatView
        sessionId={sessionId}
        diagnosisOrigin={diagnosisOrigin}
        title={conversationTitle || (empty ? '新对话' : '当前会话')}
        onOpenShortcuts={() => openWorkspaceTool('keys')}
        interaction={interactionCard}
        changes={ledger.length}
        character={characterState}
        stateWord={stateWord}
        turns={turns}
        inspectedKey={panelOpen ? inspectedKey : null}
        panelOpen={panelOpen}
        onPanelOpen={setPanelOpen}
        inspectedRow={inspectedRow}
        onInspect={handleInspect}
        rightTab={rightTab}
        onRightTab={setRightTab}
        ledger={ledger}
        onUndo={handleUndo}
        canUndo={!running && !startingTurn}
        canResume={!running}
        onResume={handleResumeTurn}
        flowRef={flowRef}
        onFlowScroll={handleFlowScroll}
        restoring={restoring}
        empty={empty}
        welcome={<OrbitWelcome diagnosing={!!diagnosisOrigin} project={deployMode ? workspace?.title : undefined} />}
        starters={!deployMode && !workspace && !diagnosisOrigin && <OrbitTaskStarters draft={draft}
          onChoose={(value, focus) => { editDraft(value); if (focus) composerRef.current?.focusComposer() }}
          onPreview={setPreview} onDeploy={chooseDeployment} />}
        aboveSeat={aboveSeat}
        seat={seat}
      />

      {workspaceToolDialog}
      {newDeployment && <NewDeployment onClose={() => setNewDeployment(false)} onChoose={(project) => {
        // 部署弹窗可能刚刚选中了另一台主机，当前渲染帧里的 draftId 仍是旧值。
        const key = draftKey(sessionId, useHostStore.getState().currentHostId)
        const text = readDraft(key).text.trimEnd()
        writeDraft(key, {
          workspace: project, deployMode: true,
          text: text.endsWith(deploymentPrompt) ? text : [text, deploymentPrompt].filter(Boolean).join('\n'),
        })
        setDeployHint(false)
        composerRef.current?.focusComposer()
      }} />}
      <WorkspacePicker
        open={pickerOpen}
        anchorRef={wsTriggerRef}
        sessionId={sessionId}
        selectedId={workspace?.id}
        onClose={() => setPickerOpen(false)}
        onSelect={(ws) => {
          setWorkspace(ws)
          if (!ws) setDeployMode(false)
          // 仅用户在选择器内显式选中（或新建/拉取）时给一次性建议；
          // 会话绑定回填走 getBoundWorkspace effect，不经过这里，不会弹建议。
          setDeployHint(ws !== null)
        }}
      />
    </>
  )
}
