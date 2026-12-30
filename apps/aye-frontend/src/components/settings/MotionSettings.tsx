import { useState } from 'react'
import { Modal, Switch } from 'antd'
import { Box, History, Layers, RotateCw, Search, Settings, SquarePen, type LucideIcon } from 'lucide-react'
import { AyeIcon, type Glyph } from '@/components/AyeIcon'
import { HostGlyph } from '@/components/HostGlyph'
import { useAppearance } from '@/store/useAppearance'
import './MotionSettings.css'

// 导航使用与 SideNav 相同的图标，其余预览复用顶栏、快捷任务和输入区的图标。
type SampleIcon = Glyph | LucideIcon | 'node'
const samples = [
  ['node', '主机分组'],
  [Box, '我的主机'],
  [Layers, '我的部署'],
  [SquarePen, '新对话'],
  ['inspect', '巡检'],
  ['logs', '日志'],
  ['disk', '磁盘'],
  ['rocket', '发布'],
  ['terminal', '终端'],
  ['folder', '文件'],
  ['shield', '权限'],
  [History, '运行记录'],
  [Settings, '设置'],
  ['panel', '侧栏'],
  ['sun', '浅色'],
  ['moon', '深色'],
  [Search, '搜索'],
  ['plus', '添加'],
  ['up', '发送'],
  ['more', '更多'],
] as const satisfies ReadonlyArray<readonly [SampleIcon, string]>

function Preview({ icon: Icon, size }: { icon: SampleIcon; size: number }) {
  if (Icon === 'node') return <HostGlyph hostId={1} size={size} tile={false} />
  return typeof Icon === 'string' ? <AyeIcon name={Icon} size={size} />
    : <Icon size={size} style={{ width: size, height: size, strokeWidth: 1.75 }} />
}

export function MotionSettings() {
  const { motionEnabled, reduced, scene, toggle } = useAppearance()
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const [play, setPlay] = useState(0)
  const [icon, label] = samples[index]
  return (
    <>
      <div className="gs-card">
        <div className="gs-row">
          <div className="gs-rowText">
            <div className="gs-rowLabel">界面动效</div>
            <div className="gs-desc">
              {reduced ? '系统已开启减少动态效果，图标和风景保持静止。' : '控制图标反馈和首页动画。可通过顶栏「更多操作」单独暂停首页风景。'}
            </div>
          </div>
          <Switch
            aria-label="界面动效"
            checked={motionEnabled && !reduced}
            disabled={reduced}
            onChange={() => toggle('motionEnabled')}
          />
        </div>
        <div className="gs-row">
          <div className="gs-rowText">
            <div className="gs-rowLabel">首页风景</div>
            <div className="gs-desc">显示纸飞机和随主题切换的日夜海景</div>
          </div>
          <Switch aria-label="首页风景" checked={scene} onChange={() => toggle('scene')} />
        </div>
        <div className="gs-row">
          <button className="ag-link glyph-open" type="button" onClick={() => setOpen(true)}>
            <AyeIcon name="grid" size={16} />
            图标与动效
            <AyeIcon name="next" size={14} />
          </button>
        </div>
      </div>
      <Modal open={open} className="focus-dialog" centered title="图标与动效" width={576} onCancel={() => setOpen(false)} footer={null}>
        <div className="glyph-panel">
          <div className="glyph-info">
            <strong>{label}</strong>
            <span>16 / 20 / 24 / 48 px</span>
            {reduced ? (
              <span>静态预览</span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!motionEnabled) toggle('motionEnabled')
                  setPlay((p) => p + 1)
                }}
              >
                <RotateCw size={15} />
                {motionEnabled ? '重播' : '开启动效'}
              </button>
            )}
          </div>
          <div className="glyph-replay" key={play}>
            {[16, 20, 24, 48].map((size) => (
              <Preview key={size} icon={icon} size={size} />
            ))}
          </div>
          <div className="glyph-choices">
            {samples.map(([glyph, text], i) => (
              <button
                key={text}
                type="button"
                aria-pressed={i === index}
                onClick={() => {
                  setIndex(i)
                  setPlay((p) => p + 1)
                }}
              >
                <Preview icon={glyph} size={22} />
                {text}
              </button>
            ))}
          </div>
        </div>
      </Modal>
    </>
  )
}
