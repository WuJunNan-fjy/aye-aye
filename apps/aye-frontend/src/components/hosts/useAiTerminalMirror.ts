import { useEffect, useRef, type RefObject } from 'react'
import { ET, type SessionEvent } from '@/api/sessionEventsApi'
import {
  clampForTerminal, hostKeyOf, isMutationTool, parseSshResult, resultOutputText,
} from '@/lib/remoteTools'
import {
  addRuntimeEventListener, attachSessionRuntime, detachSessionRuntime,
} from '@/store/useSessionRuntime'
import { selectSessionId, useHostStore } from '@/store/useHostStore'
import { useSessionsStore } from '@/store/useSessionsStore'
import { useUploadStore } from '@/store/useUploadStore'
import type { SshTerminalPanelRef } from '@/components/terminal/SshTerminalPanel'
import type { ServerFileTreeRef } from '@/components/files/ServerFileTree'

/**
 * AI 命令镜像：这台主机上正在运行的会话，它执行的命令与输出同步写进本页终端；
 * 写类工具或上传任务完成后刷新本页文件树。
 *
 * 只在「终端 / 文件」页签打开、且这台主机就是当前任务主机时挂载；
 * 只镜像 host_key 与本页主机一致的操作，避免写错面板。
 */
export function useAiTerminalMirror(
  hostId: number,
  hostKey: string | undefined,
  panelRef: RefObject<SshTerminalPanelRef | null>,
  treeRef: RefObject<ServerFileTreeRef | null>,
  active: boolean,
): void {
  const sessions = useSessionsStore((s) => s.sessions)
  const sessionId = active
    ? sessions.find((s) => s.hostId === hostId && s.runningTurn != null)?.id ?? null
    : null
  const treeTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (sessionId === null || hostKey === undefined) return
    attachSessionRuntime(sessionId)
    const scheduleTreeRefresh = (): void => {
      if (treeTimerRef.current !== null) window.clearTimeout(treeTimerRef.current)
      treeTimerRef.current = window.setTimeout(() => {
        treeTimerRef.current = null
        treeRef.current?.refresh()
      }, 400)
    }

    const onEvent = (ev: SessionEvent): void => {
      const d = ev.data ?? {}
      const eventHost = typeof d.hostKey === 'string' && d.hostKey.length > 0
        ? d.hostKey
        : hostKeyOf(d.arguments)
      const sameHost = eventHost != null && eventHost === hostKey

      if (ev.type === ET.TOOL_CALL) {
        const name = String(d.name ?? '')
        if ((name === 'run_ssh' || name === 'run_ssh_async') && sameHost) {
          const command = typeof d.arguments?.command === 'string' ? d.arguments.command : ''
          const panel = panelRef.current
          panel?.writeAiCommand(command.slice(0, 2000))
          if (name === 'run_ssh_async') {
            panel?.writeAiOutput('异步任务已启动（后台执行），进度与结果见对话中的轮询卡片')
          }
        }
        return
      }

      if (ev.type === ET.TOOL_RESULT) {
        const name = String(d.name ?? '')
        if (name === 'run_ssh' && sameHost) {
          const panel = panelRef.current
          if (panel) {
            const { exit, body } = parseSshResult(resultOutputText(d.output))
            if (body.trim().length > 0) panel.writeAiOutput(clampForTerminal(body))
            panel.writeAiResult(exit ?? (d.isError === true ? 1 : 0))
          }
        } else if (isMutationTool(name) && d.isError !== true && sameHost) {
          scheduleTreeRefresh()
        }
      }
    }

    const off = addRuntimeEventListener(sessionId, onEvent)
    return () => {
      off()
      detachSessionRuntime(sessionId)
      if (treeTimerRef.current !== null) {
        window.clearTimeout(treeTimerRef.current)
        treeTimerRef.current = null
      }
    }
  }, [sessionId, hostKey, panelRef, treeRef])

  // 上传任务结束（成功 / 失败 / 取消）边沿：刷新文件树 + 终端回显流水。
  const prevDoneRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!active) return
    const unsub = useUploadStore.subscribe((state) => {
      const sid = selectSessionId(useHostStore.getState())
      const settled = state.tasks.filter(
        (t) => ['done', 'error', 'canceled'].includes(t.status) && t.sessionId === sid,
      )
      const nowAll = new Set(state.tasks
        .filter((t) => ['done', 'error', 'canceled'].includes(t.status))
        .map((t) => t.id))
      let fresh = 0
      for (const t of settled) if (!prevDoneRef.current.has(t.id)) fresh += 1
      if (fresh > 0) {
        treeRef.current?.refresh()
        for (const t of settled) {
          if (!prevDoneRef.current.has(t.id)) {
            panelRef.current?.writeUploadNote(
              t.status === 'done'
                ? `[上传] ${t.name} → ${t.remoteDir}`
                : `[上传未完成] ${t.name}：${t.status}`,
            )
          }
        }
      }
      prevDoneRef.current = nowAll
    })
    return unsub
  }, [active, panelRef, treeRef])
}
