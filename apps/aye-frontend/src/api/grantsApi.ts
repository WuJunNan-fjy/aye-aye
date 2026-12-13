import request from '@/api/request'

/**
 * 「本会话记住」的命令授权：你在审批卡上勾选后，后端在本会话内不再逐条询问。
 * 授权只存在于后端内存里（会话结束即失效），按主机聚合便于在主机页查看与清除。
 */

export interface CommandGrant {
  sessionId: string
  sessionTitle: string | null
  toolName: string
  /** 命令或目标摘要。 */
  summary: string
}

export const grantsApi = {
  list: (hostId: number) =>
    request.get('/agent/grants', { params: { hostId } }) as Promise<{ total: number; items: CommandGrant[] }>,

  clear: (hostId: number) =>
    request.delete('/agent/grants', { params: { hostId } }) as Promise<{ cleared: number }>,
}
