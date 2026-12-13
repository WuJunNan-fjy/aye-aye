/** 相对时间：会话列表、主机「最后操作」用。超过两天落到日期。 */
export function formatRelativeTime(ts: number, now = Date.now()): string {
  const diff = now - ts
  if (!Number.isFinite(diff)) return ''
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 172_800_000) return '昨天'
  const d = new Date(ts)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

/** 运行时间（秒）→ 「37 天」「3 小时」「12 分钟」。 */
export function formatUptime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return '—'
  const days = Math.floor(sec / 86_400)
  if (days >= 1) return `${days} 天`
  const hours = Math.floor(sec / 3_600)
  if (hours >= 1) return `${hours} 小时`
  const minutes = Math.floor(sec / 60)
  return minutes >= 1 ? `${minutes} 分钟` : '不到 1 分钟'
}

/** 月日时分：操作历史时间轴用。 */
export function formatDateTime(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
