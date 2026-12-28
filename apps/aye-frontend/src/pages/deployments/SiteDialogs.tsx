import { useEffect, useState } from 'react'
import { Modal } from 'antd'
import { ArrowRight, FolderOpen, ImagePlus, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import WorkspacePicker from '@/components/deploy/WorkspacePicker'
import { listWorkspaces, type Workspace, type DeployRun } from '@/api/deployApi'
import { useHostStore } from '@/store/useHostStore'
import { siteAddress, type Site, type SiteProfile } from './siteModel'
import { defaultScene, coverOptions, CoverArt } from './SiteCover'
import { saveProfile } from './siteProfiles'

function HostField({ value, onChange, placeholder }: {
  value: number; onChange: (id: number) => void; placeholder: string
}) {
  const hosts = useHostStore(s => s.hosts)
  return (
    <label>目标主机
      <select value={value} onChange={e => onChange(Number(e.target.value))}>
        <option value={0}>{placeholder}</option>
        {value > 0 && !hosts.some(h => h.id === value) && <option value={value} disabled>主机 #{value}（不可用）</option>}
        {hosts.map(h => <option key={h.id} value={h.id}>{h.name} · {h.address}</option>)}
      </select>
    </label>
  )
}

export function NewDeployment({ onClose, initialHost, previous, onChoose }: {
  onClose: () => void
  initialHost?: number
  previous?: DeployRun
  onChoose?: (project: Workspace) => void
}) {
  const navigate = useNavigate()
  const currentHost = useHostStore(s => s.currentHostId)
  const selectHost = useHostStore(s => s.selectHost)
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [hostId, setHostId] = useState(initialHost ?? (previous ? 0 : currentHost ?? 0))
  const [restoring, setRestoring] = useState(!!previous)
  const [missing, setMissing] = useState(false)
  const projectId = previous?.workspaceId
  useEffect(() => {
    if (projectId == null) return
    let cancelled = false
    void listWorkspaces().then(items => {
      if (cancelled) return
      const project = items.find(item => item.id === projectId)
      if (project) setWorkspace(project)
      else setMissing(true)
    }).catch(() => { if (!cancelled) setMissing(true) })
      .finally(() => { if (!cancelled) setRestoring(false) })
    return () => { cancelled = true }
  }, [projectId])
  const directory = previous && workspace?.id === projectId && hostId && previous.hostId === hostId
    ? previous.remoteAppDir : null
  return (
    <Modal open centered title={previous ? '重新部署' : '新建部署'} onCancel={onClose} footer={null} width={470}>
      <div className="site-form">
        <p>确认项目和主机后，在对话里检查并发送部署请求。</p>
        {missing && !workspace && <div role="status">未找到原项目，请重新选择。</div>}
        {restoring ? <div role="status">正在读取原项目…</div> : workspace ? <div className="site-project">
          <FolderOpen /><span><b>{workspace.title}</b><small>{workspace.canonical_path}</small></span>
          <button className="ag-link" onClick={() => setWorkspace(null)}>更换</button>
        </div> : <WorkspacePicker embedded open onSelect={setWorkspace} onClose={() => {}} />}
        <HostField value={hostId} onChange={setHostId} placeholder="稍后在对话中选择" />
        {directory && <div className="site-destination">上次部署目录 <code>{directory}</code></div>}
        <div className="site-form-actions">
          <button className="ag-btn ag-btn-ghost" onClick={onClose}>取消</button>
          <button className="ag-btn ag-btn-primary" disabled={!workspace} onClick={() => {
            if (!workspace) return
            selectHost(hostId || null)
            if (onChoose) {
              onChoose(workspace)
              onClose()
              return
            }
            navigate('/chat?new=1', { replace: true, state: { deployWorkspace: workspace, deployDirectory: directory } })
          }}>{onChoose ? '生成草稿' : '前往对话'} <ArrowRight /></button>
        </div>
      </div>
    </Modal>
  )
}

export function EditSite({ site, initialHost, onClose, onSaved }: {
  site?: Site; initialHost?: number; onClose: () => void; onSaved: (profile: SiteProfile) => void
}) {
  const [id] = useState(() => site?.id ?? 'local-' + crypto.randomUUID())
  const [scene, setScene] = useState(site?.scene ?? defaultScene(id))
  const [name, setName] = useState(site?.name ?? '')
  const [url, setUrl] = useState(site?.url ?? '')
  const [note, setNote] = useState(site?.note ?? '')
  const [cover, setCover] = useState(site?.cover ?? '')
  const [hostId, setHostId] = useState(site?.hostId ?? initialHost ?? 0)
  const [error, setError] = useState('')
  const [invalidAddress, setInvalidAddress] = useState(false)
  const [busy, setBusy] = useState(false)
  const manual = !site?.runs.length
  const readCover = (file?: File) => {
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 3 * 1024 * 1024) {
      setError('请选择 3 MB 以内的 PNG、JPG 或 WebP 图片')
      return
    }
    setBusy(true)
    setError('')
    const reader = new FileReader()
    reader.onload = () => setCover(String(reader.result))
    reader.onerror = () => setError('无法读取截图，请重新选择')
    reader.onloadend = () => setBusy(false)
    reader.readAsDataURL(file)
  }
  return (
    <Modal open centered title={site ? '编辑站点' : '收录已有站点'} onCancel={onClose} footer={null} width={460}>
      <form className="site-form site-edit-form" onSubmit={async e => {
        e.preventDefault()
        if (!name.trim() || busy) return
        let address = ''
        try {
          if (url.trim()) address = siteAddress(url.trim())
          else if (manual) throw new Error()
        } catch {
          setInvalidAddress(true)
          e.currentTarget.querySelector<HTMLInputElement>('[name="site-url"]')?.focus()
          return
        }
        setBusy(true)
        try {
          const value = { id, scene, name: name.trim(), hostId,
            url: address, cover, note: note.trim(), pinned: site?.pinned, savedAt: Date.now() }
          await saveProfile(value)
          onSaved(value)
        } catch {
          setError('无法保存到本地，请检查可用存储空间。')
          setBusy(false)
        }
      }}>
        <p>资料仅保存在本机，不会修改服务器或域名配置。</p>
        <label>站点名称
          <input autoFocus required value={name} onChange={e => setName(e.target.value)} maxLength={80} placeholder="例如，产品官网" />
        </label>
        <label>访问地址{!manual && '（选填）'}
          <input name="site-url" required={manual} value={url} aria-invalid={invalidAddress} onChange={e => {
            setUrl(e.target.value)
            setInvalidAddress(false)
          }} placeholder="https://example.com" spellCheck={false} />
          {invalidAddress && <small className="site-invalid" role="alert">请输入完整的 HTTP 或 HTTPS 地址，移除账号和密码。</small>}
        </label>
        {manual && <HostField value={hostId} onChange={setHostId} placeholder="暂不关联" />}
        <label>备注（选填）
          <textarea rows={2} maxLength={300} value={note} onChange={e => setNote(e.target.value)}
            placeholder="例如，项目用途、发布说明或维护人" />
        </label>
        {!cover && <div className="site-scenes" role="group" aria-label="站点封面">
          <span>站点封面</span>
          {coverOptions.map(({label, index}) =>
            <button key={label} type="button" title={label} aria-label={label + '封面'}
              aria-pressed={scene === index} onClick={() => setScene(index)}><CoverArt scene={index} /></button>)}
        </div>}
        <div className="site-upload" onDragOver={e => e.preventDefault()} onDrop={e => {
          e.preventDefault()
          if (!busy) readCover(e.dataTransfer.files[0])
        }}>
          {cover && <img src={cover} alt="站点封面" />}
          <label><ImagePlus />{cover ? '更换截图' : '选择或拖入站点截图'}
            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => {
              readCover(e.target.files?.[0])
              e.target.value = ''
            }} />
          </label>
          {!cover && <small>PNG / JPG / WebP · 3 MB 以内</small>}
          {cover && <button className="ag-icon-btn" type="button" aria-label="清除截图" onClick={() => setCover('')}><X /></button>}
        </div>
        {error && <div className="ag-error" role="alert">{error}</div>}
        <div className="site-form-actions">
          <button className="ag-btn ag-btn-ghost" type="button" onClick={onClose}>取消</button>
          <button className="ag-btn ag-btn-primary" type="submit" disabled={busy || !name.trim()}>{site ? '保存' : '收录站点'}</button>
        </div>
      </form>
    </Modal>
  )
}
