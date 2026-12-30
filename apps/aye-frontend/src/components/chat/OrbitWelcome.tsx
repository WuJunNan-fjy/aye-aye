import { memo, useEffect, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { AyeIcon } from '@/components/AyeIcon'
import { guides, selectTask, suggestions, taskDraft, type TaskSelection } from './taskGuides'

const deploymentPreview = '选择项目和目标主机，生成可编辑的部署请求。'
export const OrbitWelcome = memo(function OrbitWelcome({
  project,
  diagnosing,
}: {
  project?: string
  diagnosing?: boolean
}) {
  return (
    <h1 className="chat-intro">
      {project ? '准备部署 ' + project : diagnosing ? '排查部署失败原因' : '今天想折腾点什么？'}
    </h1>
  )
})

export function OrbitTaskStarters({
  draft,
  onChoose,
  onDeploy,
  onPreview,
}: {
  draft: string
  onChoose: (prompt: string, focusComposer: boolean) => void
  onDeploy: () => void
  onPreview: (prompt: string) => void
}) {
  const [selected, setSelected] = useState<TaskSelection | null>(null)
  // 手动编辑后交还文本控制权，取消或更换参数不能覆盖用户输入。
  useEffect(() => {
    if (selected && draft !== taskDraft(selected)) setSelected(null)
  }, [draft, selected])
  function choose(next: TaskSelection | null) {
    onPreview('')
    setSelected(next)
    onChoose(next ? taskDraft(next) : (selected?.original ?? ''), !selected || !next)
  }
  if (selected) {
    const { task } = selected
    const guide = guides[task.alias]
    return (
      <div className="chat-actions" data-task={task.alias}>
        <div className="home-params" role="group" aria-label="任务选项">
          <span>
            <AyeIcon name={task.icon} size={18} />
            {task.title}
          </span>
          {(['subject', 'range'] as const).map((key) => (
            <label key={key}>
              <select
                aria-label={key === 'subject' ? '检查对象' : task.alias === 'disk' ? '结果数量' : '时间范围'}
                value={selected[key]}
                onChange={(e) => choose({ ...selected, [key]: e.target.value })}
              >
                {(key === 'subject' ? guide.subjects : guide.ranges).map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" />
            </label>
          ))}
          <button
            type="button"
            className="ag-icon-btn"
            aria-label="取消选择"
            title="取消选择"
            onClick={() => choose(null)}
          >
            <X />
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="chat-actions">
      <div role="group" aria-label="快捷任务" className="chat-starters">
        {suggestions.map((task) => {
          const preview = task.alias === 'deploy' ? deploymentPreview : taskDraft(selectTask(task, ''))
          return (
            <button
              key={task.alias}
              data-task={task.alias}
              type="button"
              className="orbit-starter"
              aria-description={preview}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') onPreview(preview)
              }}
              onPointerLeave={() => onPreview('')}
              onFocus={() => onPreview(preview)}
              onBlur={() => onPreview('')}
              onClick={() => {
                if (task.alias === 'deploy') {
                  onPreview('')
                  onDeploy()
                  return
                }
                choose(selectTask(task, draft))
              }}
            >
              <AyeIcon name={task.icon} size={15} />
              {task.title}
            </button>
          )
        })}
      </div>
    </div>
  )
}
