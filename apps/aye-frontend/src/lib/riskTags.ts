/**
 * 风险标签：与后端 aye-ai-core 的 DestructiveTag 枚举一一对应。
 * 标签只描述「这是哪一类操作」，由权限规则识别后随审批请求一起给到前端。
 */

export interface RiskTag {
  key: string
  label: string
}

export const RISK_TAGS: readonly RiskTag[] = [
  { key: 'RECURSIVE_FORCE_DELETE', label: '递归删除文件' },
  { key: 'SINGLE_FILE_DELETE', label: '删除文件' },
  { key: 'DB_DROP', label: '删除数据库表' },
  { key: 'DB_MASS_DELETE', label: '批量删除数据' },
  { key: 'K8S_DELETE', label: '删除集群资源' },
  { key: 'TF_DESTROY', label: '销毁基础设施' },
  { key: 'GIT_DATA_LOSS', label: '可能丢失 Git 提交' },
  { key: 'GIT_HISTORY_REWRITE', label: '重写 Git 历史' },
  { key: 'GIT_SKIP_HOOKS', label: '跳过 Git 钩子' },
  { key: 'PATH_ESCAPE_WRITE', label: '越界写入' },
  { key: 'PATH_ESCAPE_READ', label: '越界读取' },
  { key: 'COMMAND_SUBSTITUTION_BYPASS', label: '命令间接执行' },
  { key: 'SHELL_CODE_INJECTION', label: '命令注入' },
  { key: 'POWERSHELL_IEX', label: '远程下载执行' },
  { key: 'SYSTEM_DOWN', label: '关机或重启' },
]

export function tagLabel(key: string): string {
  return RISK_TAGS.find((tag) => tag.key === key)?.label ?? key
}
