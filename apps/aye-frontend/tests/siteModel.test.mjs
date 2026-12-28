import test from 'node:test'
import assert from 'node:assert/strict'
import { collectSites, diagnosisDraft, deploymentStats, durationLabel, runStatus, siteAddress } from '../src/pages/deployments/siteModel.ts'

const run = (id, patch = {}) => ({
  id, updatedAt: id, hostId: 1, workspaceId: 9, project: 'Docs', remoteAppDir: '/opt/docs',
  active: false, currentStage: 'verify', stages: { verify: { status: 'done' } }, ...patch,
})

test('同一项目、主机与目录按时间聚合，使用最初的记录作为稳定入口', () => {
  const records = [run(4), run(1, { remoteAppDir: '/opt/docs/' }), run(3, { updatedAt: 4 })]
  const sites = collectSites(records, [], [{ id: 1, name: '服务器' }])
  assert.equal(sites.length, 1)
  assert.equal(sites[0].id, '1')
  assert.equal(sites[0].host.name, '服务器')
  assert.deepEqual(sites[0].runs.map(r => r.id), [4, 3, 1])
})

test('不同主机、目录、项目和缺少目标的记录分别保留', () => {
  const records = [run(1), run(2, { hostId: 2 }), run(3, { remoteAppDir: '/opt/docs-preview' }),
    run(4, { workspaceId: 4 }), run(5, { hostId: 0 }), run(6, { hostId: 0 }),
    run(7, { remoteAppDir: null }), run(8, { remoteAppDir: null })]
  assert.equal(collectSites(records, [], []).length, records.length)
})

test('一轮部署后合并资料保留最新编辑，手动收录始终独立', () => {
  const profiles = [
    { id: '1', name: '旧版本', savedAt: 5 }, { id: '2', name: '新版', savedAt: 6 },
    { id: 'local-test', name: '文档', savedAt: 8, url: 'https://docs.example.com/' },
  ]
  const [manual, deployed] = collectSites([run(1), run(2)], profiles, [])
  assert.equal(manual.status, 'manual')
  assert.equal(manual.runs.length, 0)
  assert.equal(deployed.name, '新版')
  assert.equal(collectSites([], profiles, []).length, 1)
})

test('只有验证完成才显示已部署，停止、失败和进行中可以区分', () => {
  const building = run(1, { currentStage: 'build', stages: { build: { status: 'running' } } })
  assert.equal(runStatus(building), 'pending')
  assert.equal(runStatus({ ...building, active: true }), 'running')
  assert.equal(runStatus(run(1, { stages: { verify: { status: 'failed' } }, active: true })), 'failed')
  assert.equal(runStatus(run(1)), 'done')
})

test('访问地址只接受不含账号密码的完整 HTTP(S) URL', () => {
  assert.equal(siteAddress('https://EXAMPLE.com'), 'https://example.com/')
  assert.equal(siteAddress('http://127.0.0.1:3000/demo?q=1#intro'), 'http://127.0.0.1:3000/demo?q=1#intro')
  for (const input of ['https:example.com', 'file:///tmp', 'javascript:void(0)', 'ftp://example.com',
    'https://user:pass@example.com/', 'https://user@example.com/', 'example.com', 'http:///']) {
    assert.throws(() => siteAddress(input))
  }
})

test('置顶站点排在最前，归并后保留备注和访问地址', () => {
  const profiles = [
    { id: '1', pinned: true, name: '旧站点', url: 'https://old.example.com/', note: '已归档', savedAt: 1 },
    { id: '2', pinned: true, name: '官网', url: 'https://www.example.com/', note: '发布说明', savedAt: 2 },
  ]
  const sites = collectSites([run(3, { hostId: 2 }), run(2), run(1)], profiles, [])
  assert.deepEqual(sites.map(s => s.id), ['1', '3'])
  assert.equal(sites[0].note, '发布说明')
  assert.equal(sites[0].url, 'https://www.example.com/')
  assert.equal(sites[0].updatedAt, 2)
})

test('成功率仅统计已有结果的部署', () => {
  const stopped = run(1, { currentStage: 'build' })
  const active = { ...stopped, active: true }
  assert.deepEqual(deploymentStats([active, stopped]), { successful: 0, failed: 0, rate: '—' })
  const failure = run(4, { stages: { verify: { status: 'failed' } } })
  assert.deepEqual(deploymentStats([run(2), active, stopped, run(3), failure]),
    { successful: 2, failed: 1, rate: '67%' })
})

test('只给已结束的记录标注部署耗时', () => {
  assert.equal(durationLabel(run(2, { createdAt: 0, updatedAt: 76300 })), '1 分 16 秒')
  assert.equal(durationLabel(run(4, { createdAt: 0, updatedAt: 5500 })), '6 秒')
  assert.equal(durationLabel(run(1, { createdAt: 10000 })), null)
  assert.equal(durationLabel(run(2, { createdAt: 0, currentStage: 'build', active: true })), null)
})

test('排查草稿仅使用所选部署的失败摘要，不带命令和未截断的日志', () => {
  const selected = run(42, { currentStage: 'build', stages: {
    build: { status: 'failed', summary: '找不到依赖' + 'x'.repeat(800) + '其余日志', command: 'npm run build' },
    prepare: { status: 'done', summary: '其他阶段说明' },
  } })
  const draft = diagnosisDraft('文档', selected, '构建打包')
  assert.match(draft, /文档.*#42.*构建打包/)
  assert.match(draft, /找不到依赖.*…/)
  assert.doesNotMatch(draft, /其余日志|npm run build|其他阶段说明|\/opt\//)
  assert.match(draft, /不要执行变更/)
})

test('没有错误摘要仍能从部署编号和阶段开始排查', () => {
  const draft = diagnosisDraft('博客', run(11, { currentStage: 'upload' }), '上传服务器')
  assert.match(draft, /#11.*上传服务器/)
  assert.doesNotMatch(draft, /undefined|null|错误摘要/)
})
