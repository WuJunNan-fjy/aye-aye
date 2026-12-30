import test from 'node:test'
import assert from 'node:assert/strict'
import { replacementPreview } from '../src/lib/replacementPreview.ts'

test('只标记替换的行，保留相同行的缩进和位置', () => {
  assert.deepEqual(replacementPreview('a {\n  port 1\n}', 'a {\n  port 2\n}'), {
    head: ['a {\n'], removed: ['  port 1\n'], added: ['  port 2\n'], tail: ['}'],
  })
})

test('空片段、重复行和行尾变更都能无损重建', () => {
  for (const [before, after] of [['', ''], ['x', ''], ['', '\n'], ['a\na\n', 'a\n'], ['x\r\n', 'x\n'], ['x', 'x\n'], ['空白\n\n', '  变化\n\n']]) {
    const { head, removed, added, tail } = replacementPreview(before, after)
    assert.equal([...head, ...removed, ...tail].join(''), before)
    assert.equal([...head, ...added, ...tail].join(''), after)
    if (before !== after) assert.ok(removed.length || added.length)
  }
})
