import { create } from 'zustand'

interface ChatSidebar {
  collapsed: boolean
  /** 0 使用随窗口变化的默认宽度。 */
  width: number
  setWidth: (width: number) => void
  toggle: () => void
}

export const SIDEBAR_MIN = 208
export const SIDEBAR_MAX = 360
export const narrowWindow = window.matchMedia('(max-width: 700px)')

const widthKey = 'aye.sidebarWidth'
const clampWidth = (width: number) => width > 0 && Number.isFinite(width)
  ? Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(width))) : 0
export const savedCollapse = () => narrowWindow.matches ||
  (localStorage.getItem('aye.chatSidebar') ?? localStorage.getItem('aye.sidebar')) === 'compact'

export const useChatSidebar = create<ChatSidebar>((set, get) => ({
  collapsed: savedCollapse(),
  width: clampWidth(Number(localStorage.getItem(widthKey))),
  setWidth: value => {
    const width = clampWidth(value)
    if (width === get().width) return
    set({ width })
    localStorage.setItem(widthKey, String(width))
  },
  toggle: () => {
    const collapsed = !get().collapsed
    if (!narrowWindow.matches) localStorage.setItem('aye.chatSidebar', collapsed ? 'compact' : 'full')
    set({ collapsed })
  },
}))
