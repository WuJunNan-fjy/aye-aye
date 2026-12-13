import axios from 'axios'
import { create } from 'zustand'
import { hostMetricsApi, type HostMetricsLatest } from '@/api/hostMetricsApi'

/**
 * 各主机最近一次指标（系统 / 运行时长 / 负载 / CPU / 内存）。
 * 侧栏与主机列表卡片共用；主机详情页的曲线直接走 hostMetricsApi.series。
 */

interface HostMetricsState {
  byHost: Record<number, HostMetricsLatest>
  /** 后端没有这个接口（旧版本）时置 true：界面不再请求，也不显示指标。 */
  unsupported: boolean
  loading: boolean
  load: () => Promise<void>
}

export const useHostMetricsStore = create<HostMetricsState>((set, get) => ({
  byHost: {},
  unsupported: false,
  loading: false,

  load: async () => {
    if (get().unsupported || get().loading) return
    set({ loading: true })
    try {
      const r = await hostMetricsApi.summary()
      const byHost: Record<number, HostMetricsLatest> = {}
      for (const item of r.hosts ?? []) byHost[item.hostId] = item
      set({ byHost })
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.status === 404) set({ unsupported: true })
    } finally {
      set({ loading: false })
    }
  },
}))
