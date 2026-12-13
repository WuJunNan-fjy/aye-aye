import request from '@/api/request'

/**
 * 主机指标（CPU / 内存 / 负载 / 系统 / 运行时长）。
 *
 * 数据由后端对「已连接」的主机定时采样并落库；未连接的主机没有新样本，
 * 列表里展示的是最后一次采样的事实。前端只负责读取：接口不存在（旧后端）
 * 或主机没有样本时，调用方按「没有数据」处理，不编造。
 */

export interface HostMetricsSample {
  ts: number
  cpu: number | null
  mem: number | null
  load1: number | null
  load5: number | null
  load15: number | null
}

export interface HostMetricsLatest extends HostMetricsSample {
  hostId: number
  /** 发行版名称，如 Ubuntu 24.04.1 LTS；没采到为 null。 */
  os: string | null
  /** 运行时长（秒）。 */
  uptimeSec: number | null
  /** 内存总量（字节）。 */
  memTotal: number | null
  /** 最近若干次 CPU 使用率（百分比），列表卡片的小走势线用。 */
  spark: number[]
}

export const hostMetricsApi = {
  /** 各主机最近一次采样（列表卡片与侧栏用）。 */
  summary: () =>
    request.get('/hosts/metrics/summary') as Promise<{ hosts: HostMetricsLatest[] }>,

  /** 某台主机在 [fromMs, toMs] 内的样本（详情页曲线用）。 */
  series: (hostId: number, fromMs: number, toMs: number) =>
    request.get(`/hosts/${hostId}/metrics`, { params: { fromMs, toMs } }) as Promise<{ samples: HostMetricsSample[] }>,

  /** 立刻采一次（仅对已连接主机有效）。 */
  sample: (hostId: number) =>
    request.post(`/hosts/${hostId}/metrics/sample`) as Promise<{ ok: boolean; sample?: HostMetricsLatest }>,
}
