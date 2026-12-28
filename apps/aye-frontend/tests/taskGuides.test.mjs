import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guides, selectTask, suggestions, taskDraft } from '../src/components/chat/taskGuides.ts'

test('每个快捷任务的默认草稿都使用当前显示的对象和范围', () => {
  for (const task of suggestions.filter(item => item.alias !== 'deploy')) {
    const selection = selectTask(task, '')
    const draft = taskDraft(selection)
    assert.ok(draft.includes(guides[task.alias].subjects[0]))
    assert.ok(draft.includes(guides[task.alias].ranges[0]))
    assert.equal(taskDraft(selectTask(task, '/')), draft)
  }
})

test('修改查询范围时保留原始草稿，只更新自动生成的部分', () => {
  const original = '别修改配置文件。\n'
  const selection = selectTask(suggestions.find(item => item.alias === 'logs'), original)
  const draft = taskDraft({ ...selection, subject: '系统日志', range: '最近 7 天' })
  assert.equal(selection.original, original)
  assert.ok(draft.startsWith(original))
  assert.match(draft, /系统日志.*最近 7 天/)
  assert.doesNotMatch(draft, /Nginx|最近 1 小时/)
})

test('磁盘任务保留只查看文件的要求', () => {
  const selection = selectTask(suggestions.find(item => item.alias === 'disk'), '')
  assert.match(taskDraft({ ...selection, subject: '/home', range: '前 20 项' }), /\/home.*前 20 项.*先别删除/)
})
