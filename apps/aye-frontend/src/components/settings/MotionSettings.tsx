import { useState } from 'react'
import { Modal, Switch } from 'antd'
import { RotateCw } from 'lucide-react'
import { AyeIcon, type Glyph } from '@/components/AyeIcon'
import { useAppearance } from '@/store/useAppearance'
import './MotionSettings.css'

const samples = [
  ['chat', '对话'],
  ['server', '主机'],
  ['deploy', '部署'],
  ['compose', '新对话'],
  ['inspect', '巡检'],
  ['logs', '日志'],
  ['disk', '磁盘'],
  ['rocket', '发布'],
  ['terminal', '终端'],
  ['folder', '文件'],
  ['shield', '权限'],
  ['history', '记录'],
  ['gear', '设置'],
  ['panel', '侧栏'],
  ['sun', '浅色'],
  ['moon', '深色'],
] as const satisfies ReadonlyArray<readonly [Glyph, string]>

export function MotionSettings() {
  const { motionEnabled, reduced, scene, toggle } = useAppearance()
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const [play, setPlay] = useState(0)
  const [name, label] = samples[index]
  return (
    <>
      <div className="gs-card">
        <div className="gs-row">
          <div className="gs-rowText">
            <div className="gs-rowLabel">界面动效</div>
            <div className="gs-desc">
              {reduced ? '系统已开启减少动态效果，图标和风景保持静止。' : '控制图标反馈和首页动画。首页右下角可单独暂停风景。'}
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
      <Modal open={open} centered title="图标与动效" width={576} onCancel={() => setOpen(false)} footer={null}>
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
              <AyeIcon key={size} name={name} size={size} />
            ))}
          </div>
          <div className="glyph-choices">
            {samples.map(([glyph, text], i) => (
              <button
                key={glyph}
                type="button"
                aria-pressed={i === index}
                onClick={() => {
                  setIndex(i)
                  setPlay((p) => p + 1)
                }}
              >
                <AyeIcon name={glyph} size={22} />
                {text}
              </button>
            ))}
          </div>
        </div>
      </Modal>
    </>
  )
}
