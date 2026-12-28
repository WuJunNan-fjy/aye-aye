export const suggestions = [
  {
    title: '巡检主机',
    label: '看看主机',
    prompt: '巡检这台主机，检查 CPU、内存、磁盘占用和主要服务状态，汇总需要关注的问题。',
    icon: 'inspect',
    alias: 'inspect',
  },
  {
    title: '排查日志',
    label: '查报错',
    prompt: '查找这台主机最近的报错日志，按服务归类，列出错误时间和可能的排查方向。',
    icon: 'logs',
    alias: 'logs',
  },
  {
    title: '分析磁盘',
    label: '找大文件',
    prompt: '分析这台主机的磁盘占用，定位高占用目录和大文件，给出清理建议。',
    icon: 'disk',
    alias: 'disk',
  },
  { title: '部署项目', label: '部署项目', prompt: '', icon: 'rocket', alias: 'deploy' },
] as const

export const guides = {
  inspect: {
    subjects: ['整台主机', '系统服务', '网络连接'],
    ranges: ['当前状态', '最近 1 小时', '最近 24 小时'],
    text: (subject: string, range: string) => `帮我看看${subject}的运行情况（${range}），哪些地方需要留意？`,
  },
  logs: {
    subjects: ['Nginx', '应用服务', '系统日志'],
    ranges: ['最近 1 小时', '最近 24 小时', '最近 7 天'],
    text: (subject: string, range: string) => `帮我看看 ${subject} ${range}报了哪些错，有什么办法能修好？`,
  },
  disk: {
    subjects: ['根目录 /', '/var', '/home'],
    ranges: ['前 10 项', '前 20 项', '前 50 项'],
    text: (subject: string, range: string) => `帮我找一下 ${subject} 下面最大的文件，列出${range}，先别删除。`,
  },
}

type Task = Exclude<(typeof suggestions)[number], { alias: 'deploy' }>
export type TaskSelection = { task: Task; original: string; subject: string; range: string }
export function taskDraft({ task, original, subject, range }: TaskSelection) {
  const text = guides[task.alias].text(subject, range)
  return original.trim() && original !== '/' ? original.trimEnd() + '\n' + text : text
}

export function selectTask(task: Task, original: string): TaskSelection {
  const guide = guides[task.alias]
  return { task, original, subject: guide.subjects[0], range: guide.ranges[0] }
}
