export const HOST_CONNECTIONS_EVENT = 'aye:open-host-switcher'

export const hostStatusLabels = {
  connected: '已连接',
  connecting: '连接中',
  disconnected: '未连接',
  error: '连接异常',
} as const

export function openHostConnections(hostId?: number) {
  window.dispatchEvent(new CustomEvent(HOST_CONNECTIONS_EVENT, { detail: hostId }))
}
