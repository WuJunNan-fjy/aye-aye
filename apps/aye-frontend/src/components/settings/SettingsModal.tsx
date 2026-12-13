import type { ReactNode } from 'react'
import { Modal } from 'antd'
import '@/styles/settings-workspace.css'
import {
  SlidersHorizontal,
  Boxes,
  Info,
} from 'lucide-react'
import SettingsGeneralPage from '@/pages/settings/SettingsGeneralPage'
import SettingsModelsPage from '@/pages/settings/SettingsModelsPage'
import SettingsAboutPage from '@/pages/settings/SettingsAboutPage'

/** 主机已升为一级视图（/hosts），设置里不再重复。 */
export type SettingsSection = 'general' | 'models' | 'about'

export const SETTINGS_SECTIONS: ReadonlyArray<{ id: SettingsSection; label: string; icon: ReactNode }> = [
  { id: 'general', label: '通用', icon: <SlidersHorizontal /> },
  { id: 'models', label: '模型', icon: <Boxes /> },
  { id: 'about', label: '关于', icon: <Info /> },
]

export function isSettingsSection(v: string | undefined): v is SettingsSection {
  return !!v && SETTINGS_SECTIONS.some((s) => s.id === v)
}

type Props = {
  section: SettingsSection
  onSelect: (id: SettingsSection) => void
  onClose: () => void
}

export default function SettingsModal({ section, onSelect, onClose }: Props) {
  return (
    <Modal open centered footer={null} title="设置" onCancel={onClose}
      width="min(870px, calc(100vw - 28px))" className="orbit-settings-modal">
      <div className="sg-panel">
        <nav className="sg-nav" aria-label="设置分类">
          <div className="sg-nav-title">工作区</div>
          <div className="sg-nav-list">
            {SETTINGS_SECTIONS.map((row) => (
              <button
                key={row.id}
                type="button"
                className={`sg-nav-cell ${row.id === section ? 'active' : ''}`}
                aria-current={row.id === section ? 'page' : undefined}
                onClick={() => onSelect(row.id)}
              >
                <span className="sg-nav-icon">{row.icon}</span>
                <span className="sg-nav-label">{row.label}</span>
              </button>
            ))}
          </div>
        </nav>
        <div className="sg-content">
          <div className="sg-options">
            {section === 'general' && <SettingsGeneralPage />}
            {section === 'models' && <SettingsModelsPage />}
            {section === 'about' && <SettingsAboutPage />}
          </div>
        </div>
      </div>
    </Modal>
  )
}
