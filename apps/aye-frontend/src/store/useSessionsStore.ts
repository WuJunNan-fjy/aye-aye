import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import sessionsApi, { type SessionInfo } from '@/api/sessionsApi'
import { draftKey, writeDraft } from './composerDrafts'

/**
 * 历史会话全局 store。
 * 会话树挂在应用侧栏（AppSidebar）中，不再从属于对话页，
 * 因此会话列表从 ConversationPage 上提至此，对话页与侧栏共用一份数据。
 */
interface SessionsState {
  /** 仅保存用户主动输入的本地别名和归档 ID。 */
  archived: string[]
  aliases: Record<string, string>
  rename: (id: string, title: string) => void
  setArchived: (id: string, value: boolean) => void
  sessions: SessionInfo[]
  loading: boolean
  loaded: boolean
  /** 加载列表；force=true 时跳过 loaded 缓存与并发短路。 */
  load: (force?: boolean) => Promise<void>
  /** 删除会话并同步本地列表（后端调用由调用方决定是否还需要其他副作用）。 */
  remove: (id: string) => Promise<void>
}

export const useSessionsStore = create<SessionsState>()(persist((set, get) => ({
  aliases: {},
  archived: [],
  rename: (id, title) => set(state => ({
    aliases: { ...state.aliases, [id]: title },
    sessions: state.sessions.map(s => s.id === id ? { ...s, title } : s),
  })),
  setArchived: (id, value) => set(state => ({
    archived: value ? [...new Set([...state.archived, id])] : state.archived.filter(x => x !== id),
  })),
  sessions: [],
  loading: false,
  loaded: false,

  load: async (force) => {
    if (get().loading) return
    if (get().loaded && !force) return
    set({ loading: true })
    try {
      const r = await sessionsApi.list()
      const { aliases } = get()
      const sessions = (r.sessions ?? []).map(s => aliases[s.id] ? { ...s, title: aliases[s.id] } : s)
      set({ sessions, loaded: true })
    } catch (e) {
      console.error('Failed to load sessions:', e)
    } finally {
      set({ loading: false })
    }
  },

  remove: async (id) => {
    await sessionsApi.delete(id)
    writeDraft(draftKey(id), null)
    set(state => {
      const aliases = { ...state.aliases }
      delete aliases[id]
      return { aliases, archived: state.archived.filter(x => x !== id), sessions: state.sessions.filter(x => x.id !== id) }
    })
  },
}), {
  name: 'aye.sessionPreferences',
  partialize: ({ archived, aliases }) => ({ archived, aliases }),
}))
