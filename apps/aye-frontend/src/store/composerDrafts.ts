import { useCallback, type SetStateAction } from 'react'
import { create } from 'zustand'
import type { FileTag, LocalAttachment } from '@/components/chat/InputBar'
import type { Workspace } from '@/api/deployApi'

// 日志、附件路径及授权令牌只在当前窗口内存中保留，不进入会话偏好或浏览器存储。
interface Draft {
  text: string
  attachments: LocalAttachment[]
  tags: FileTag[]
  workspace: Workspace | null
  deployMode: boolean
  diagnosisOrigin: string
}
const empty: Draft = {
  text: '', attachments: [], tags: [], workspace: null, deployMode: false, diagnosisOrigin: '',
}
const useDrafts = create<{ entries: Map<string, Draft> }>(() => ({ entries: new Map() }))

export function draftKey(sessionId?: string, hostId?: number | null) {
  return sessionId ? 'session/' + sessionId : 'new/' + (hostId ?? 'local')
}

export function readDraft(key: string) {
  return useDrafts.getState().entries.get(key) ?? empty
}

function hasContent(draft: Draft) {
  return !!(draft.text || draft.tags.length || draft.attachments.length)
}

export function useHasDraft(sessionId: string) {
  return useDrafts(state => hasContent(state.entries.get(draftKey(sessionId)) ?? empty))
}

export function writeDraft(key: string, change: Partial<Draft> | null) {
  const entries = new Map(useDrafts.getState().entries)
  const next = change && { ...readDraft(key), ...change }
  if (next && (hasContent(next) ||
      next.workspace || next.deployMode || next.diagnosisOrigin)) entries.set(key, next)
  else if (!entries.delete(key)) return
  useDrafts.setState({ entries })
}

// 巡检、故障诊断和重新部署会生成整条指令。不要把未发送的附件拼进指令，
// 原草稿在发出指令或回到「新对话」时恢复。
export function startSuggestedDraft(key: string, seed: Pick<Draft, 'text' | 'workspace' | 'deployMode' | 'diagnosisOrigin'>) {
  const before = readDraft(key)
  const saved = 'saved/' + key
  if (hasContent(before) && readDraft(saved) === empty &&
      (before.text !== seed.text || before.workspace !== seed.workspace ||
        before.diagnosisOrigin !== seed.diagnosisOrigin || before.tags.length || before.attachments.length)) {
    writeDraft(saved, before)
  }
  writeDraft(key, { ...empty, ...seed })
}

export function finishNewDraft(key: string, sent: boolean) {
  const saved = 'saved/' + key
  const previous = readDraft(saved)
  if (previous !== empty) {
    writeDraft(key, previous)
    writeDraft(saved, null)
  } else if (sent) writeDraft(key, null)
}

export function restoreFailedDraft(key: string, submitted: Draft) {
  if (!hasContent(readDraft(key))) writeDraft(key, submitted)
}

// 回调绑定原始草稿，异步文件上传结束时不会改写用户刚切到的会话。
export function useDraftField<K extends keyof Draft>(key: string, field: K) {
  const value = useDrafts(state => (state.entries.get(key) ?? empty)[field])
  const set = useCallback((update: SetStateAction<Draft[K]>) => {
    const prev = readDraft(key)[field]
    const next = typeof update === 'function' ? update(prev) : update
    if (prev !== next) writeDraft(key, { [field]: next })
  }, [key, field])
  return [value, set] as const
}

// 用户在空白会话主动选择目标时，保留已输入的普通文字；不挪动文件和部署上下文。
export function retargetText(from: number | null, to: number) {
  const source = draftKey(undefined, from)
  const target = draftKey(undefined, to)
  const draft = readDraft(source)
  if (!draft.text || draft.attachments.length || draft.tags.length || draft.workspace || readDraft('saved/' + source) !== empty ||
      draft.diagnosisOrigin || draft.deployMode || readDraft(target) !== empty) return
  writeDraft(target, { text: draft.text })
  writeDraft(source, null)
}
