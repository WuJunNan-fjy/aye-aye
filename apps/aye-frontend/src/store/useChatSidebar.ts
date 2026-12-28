import { create } from 'zustand'

interface ChatSidebar {
  collapsed: boolean
  open: boolean
  setOpen: (open: boolean) => void
  toggle: () => void
}

export const useChatSidebar = create<ChatSidebar>((set, get) => ({
  collapsed: (localStorage.getItem('aye.chatSidebar') ?? localStorage.getItem('aye.sidebar')) === 'compact',
  open: false,
  setOpen: open => set({ open }),
  toggle: () => {
    if (window.matchMedia('(max-width: 860px)').matches) {
      set({ open: !get().open })
    } else {
      const collapsed = !get().collapsed
      localStorage.setItem('aye.chatSidebar', collapsed ? 'compact' : 'full')
      set({ collapsed, open: false })
    }
  },
}))
