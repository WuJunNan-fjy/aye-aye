import test from 'node:test'
import assert from 'node:assert/strict'
import {
  draftKey, finishNewDraft, readDraft, restoreFailedDraft, retargetText, startSuggestedDraft, writeDraft,
} from '../src/store/composerDrafts.ts'

test('同一主机上的会话分别保留输入，删除一个会话不会清空其他草稿', () => {
  const first = draftKey('a', 1)
  const second = draftKey('b', 1)
  writeDraft(first, { text: '第一行\n第二行' })
  writeDraft(second, { text: '会话 B' })
  assert.equal(readDraft(draftKey('a')).text, '第一行\n第二行')
  writeDraft(first, null)
  assert.equal(readDraft(first).text, '')
  assert.equal(readDraft(second).text, '会话 B')
})

test('新对话只允许普通文字随手动选择的主机移动，不合并目标草稿或带走文件', () => {
  const a = draftKey(undefined, 10)
  const b = draftKey(undefined, 11)
  writeDraft(a, { text: '草稿' })
  retargetText(10, 11)
  assert.equal(readDraft(a).text, '')
  assert.equal(readDraft(b).text, '草稿')
  writeDraft(a, { text: '另一个任务' })
  retargetText(11, 10)
  assert.equal(readDraft(a).text, '另一个任务')
  writeDraft(a, null)
  writeDraft(b, { tags: [{ name: 'app.log', path: '/var/log/app.log', isDir: false }] })
  retargetText(11, 10)
  assert.equal(readDraft(a).text, '')
  assert.equal(readDraft(b).tags.length, 1)
})

test('发送失败可恢复文字和附件，迟到的失败响应不会覆盖新输入', () => {
  const key = draftKey('failed')
  writeDraft(key, { text: '查看记录', attachments: [{ name: 'report.txt', status: 'done' }] })
  const submitted = readDraft(key)
  writeDraft(key, null)
  restoreFailedDraft(key, submitted)
  assert.deepEqual(readDraft(key), submitted)
  writeDraft(key, { text: '后来补充的内容', attachments: [] })
  restoreFailedDraft(key, submitted)
  assert.equal(readDraft(key).text, '后来补充的内容')
  assert.equal(readDraft(key).attachments.length, 0)
})

test('自动生成的任务隔离原有附件，发送或退出后恢复原草稿', () => {
  const key = draftKey(undefined, 23)
  writeDraft(key, { text: '我的草稿', tags: [{ path: '/tmp/log', name: 'log', isDir: false }] })
  const saved = readDraft(key)
  for (const sent of [true, false]) {
    startSuggestedDraft(key, { text: '检查系统', workspace: null, deployMode: false, diagnosisOrigin: '' })
    assert.equal(readDraft(key).tags.length, 0)
    finishNewDraft(key, sent)
    assert.deepEqual(readDraft(key), saved)
  }
  finishNewDraft(key, true)
  assert.equal(readDraft(key).text, '')
})
