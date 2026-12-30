import { useEffect, useState } from 'react'
import { App, Modal, Switch } from 'antd'
import { ArchiveRestore, Check, ChevronRight } from 'lucide-react'
import { AyeIcon } from '@/components/AyeIcon'
import { listConfiguredProviders, type ProviderProfile } from '@/api/modelApi'
import { getSettings, updateSettings, errorMessage } from '@/api/settingsApi'
import { getStoredModelSelection, setStoredModelSelection } from '@/lib/modelSelection'
import { setTheme } from '@/lib/theme'
import { useAppearance } from '@/store/useAppearance'
import { useSessionsStore } from '@/store/useSessionsStore'
import './quick-preferences.css'

export function ArchivedSessions({ onClose }: { onClose: () => void }) {
  const { sessions, archived, setArchived } = useSessionsStore()
  const { message } = App.useApp()
  const items = sessions.filter(s => archived.includes(s.id))
  return <Modal open className="focus-dialog" title="已归档的对话" width={440} centered footer={null} onCancel={onClose}>
    <div className="focus-archive">
      {items.length === 0 && <p>还没有归档的对话</p>}
      {items.map(s => <button key={s.id} type="button"
        onClick={() => { setArchived(s.id, false); onClose(); void message.success('已恢复到最近对话') }}>
        <span>{s.title || '未命名对话'}</span><ArchiveRestore size={15} />恢复
      </button>)}
    </div>
  </Modal>
}

export default function QuickPreferences({ onClose, onFull }: {
  onClose: () => void
  onFull: (section: 'general' | 'models') => void
}) {
  const { message } = App.useApp()
  const { motionEnabled, reduced, toggle } = useAppearance()
  const count = useSessionsStore(s => s.sessions.filter(item => s.archived.includes(item.id)).length)
  const [archive, setArchive] = useState(false)
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const [mode, setMode] = useState('')
  const [saving, setSaving] = useState(false)
  const [providers, setProviders] = useState<ProviderProfile[]>()
  const [selection, setSelection] = useState(getStoredModelSelection)
  useEffect(() => {
    let active = true
    void getSettings().then(settings => { if (active) setMode(settings.defaultExecutionMode) })
      .catch(error => { if (active) void message.warning(errorMessage(error)) })
    void listConfiguredProviders().then(list => { if (active) setProviders(list) })
      .catch(() => { if (active) setProviders([]) })
    return () => { active = false }
  }, [message])

  const models = (providers ?? []).flatMap(provider => (provider.models.length ? provider.models : provider.popular ?? [])
    .map(model => ({ provider: provider.id, id: model.id, name: model.name || model.id,
      thinking: model.thinking, configured: provider.configured })))
  const current = models.findIndex(m => selection ? m.provider === selection.provider && m.id === selection.model
    : m.provider === 'deepseek' && m.id === 'deepseek-v4-pro')
  const saveMode = async (value: string) => {
    setSaving(true)
    try {
      const settings = await updateSettings({ defaultExecutionMode: value })
      setMode(settings.defaultExecutionMode)
    } catch (error) { void message.error(errorMessage(error)) }
    finally { setSaving(false) }
  }
  return <Modal open title="偏好设置" className="focus-preferences" centered width={468} onCancel={onClose} footer={null}>
    <strong>界面外观</strong>
    <div className="fp-themes">
      {(['light', 'dark'] as const).map(theme => <button type="button" data-theme={theme} key={theme}
        aria-pressed={dark === (theme === 'dark')} onClick={() => { setTheme(theme); setDark(theme === 'dark') }}>
        <i />{theme === 'dark' ? '深色' : '浅色'}{dark === (theme === 'dark') && <Check size={14} />}
      </button>)}
    </div>
    <div className="fp-row">{reduced ? '界面动效（系统已减少动效）' : '界面动效'}
      <Switch aria-label="界面动效" checked={motionEnabled && !reduced} disabled={reduced} onChange={() => toggle('motionEnabled')} />
    </div>
    <div className="fp-row">模型
      {models.length ? <select aria-label="模型" value={Math.max(0, current)} onChange={e => {
        const m = models[Number(e.target.value)]
        if (!m?.configured) return
        const next = { provider: m.provider, model: m.id, reasoningEffort: m.thinking ? 'high' : undefined }
        setStoredModelSelection(next)
        setSelection(next)
      }}>
        {models.map((m, i) => <option key={m.provider + ':' + m.id} value={i} disabled={!m.configured}>{m.name}</option>)}
      </select> : <button type="button" onClick={() => onFull('models')}>{providers ? '配置模型' : '加载中…'}<ChevronRight /></button>}
    </div>
    <div className="fp-row">默认执行权限
      <select aria-label="默认执行权限" value={mode} disabled={!mode || saving} onChange={e => void saveMode(e.target.value)}>
        {!mode && <option value="">未读取</option>}
        <option value="readonly">只读</option>
        <option value="write_confirm">写操作确认</option>
        <option value="all_confirm">全部确认</option>
      </select>
    </div>
    <div className="fp-row">已归档的对话
      <button type="button" onClick={() => setArchive(true)}>{count} 条<ChevronRight /></button>
    </div>
    <footer>
      <button type="button" onClick={() => onFull('general')}><AyeIcon name="gear" size={16} />全部设置</button>
      <button type="button" onClick={onClose}>完成</button>
    </footer>
    {archive && <ArchivedSessions onClose={() => setArchive(false)} />}
  </Modal>
}
