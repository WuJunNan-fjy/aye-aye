import { useEffect, useId, useRef, useState } from 'react'
import { Modal, message } from 'antd'
import { KeyRound, Lock } from 'lucide-react'
import type { Host } from '@/api/hostApi'
import { useHostStore } from '@/store/useHostStore'

interface HostFormState {
  name: string
  address: string
  port: string
  username: string
  authType: 'PASSWORD' | 'PRIVATE_KEY'
  privateKeyPath: string
}

const EMPTY_FORM: HostFormState = {
  name: '',
  address: '',
  port: '22',
  username: '',
  authType: 'PASSWORD',
  privateKeyPath: '',
}

/**
 * 主机新增/编辑弹窗（唯一的主机表单容器）。
 * 密码只用于连接、不落库；编辑时不回填密码。
 */
export default function HostFormModal(props: {
  open: boolean
  /** 传入主机=编辑；null=新增 */
  editing: Host | null
  onClose: () => void
  onSaved?: (host: Host) => void
}) {
  const { open, editing, onClose, onSaved } = props
  const addHost = useHostStore((s) => s.addHost)
  const updateHost = useHostStore((s) => s.updateHost)
  const [form, setForm] = useState<HostFormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const formId = useId()
  const fieldGroup = useRef<HTMLDivElement>(null)
  const [attempted, setAttempted] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    if (!open) return
    setAttempted(false)
    setSaveError('')
    setForm(editing
      ? {
          name: editing.name,
          address: editing.address,
          port: String(editing.port),
          username: editing.username,
          authType: editing.authType,
          privateKeyPath: editing.privateKeyPath || '',
        }
      : EMPTY_FORM)
  }, [open, editing])

  const set = (patch: Partial<HostFormState>) => setForm((f) => ({ ...f, ...patch }))

  const port = form.port.trim() || "22"
  const fields = {
    name: form.name.trim() ? "" : "请输入名称。",
    address: form.address.trim() ? "" : "请输入主机地址。",
    username: form.username.trim() ? "" : "请输入 SSH 用户名。",
    port: /^\d+$/.test(port) && Number(port) >= 1 && Number(port) <= 65535 ? "" : "端口必须是 1–65535 之间的整数。",
  }
  const save = async () => {
    if (saving) return
    setAttempted(true)
    setSaveError("")
    const invalid = Object.entries(fields).find(([, error]) => error)
    if (invalid) {
      fieldGroup.current?.querySelector<HTMLInputElement>(`[name="${invalid[0]}"]`)?.focus()
      return
    }
    const payload = {
      name: form.name.trim(),
      address: form.address.trim(),
      port: Number(port),
      username: form.username.trim(),
      authType: form.authType,
      privateKeyPath: form.authType === 'PRIVATE_KEY' ? form.privateKeyPath.trim() || undefined : undefined,
    }
    setSaving(true)
    try {
      const saved = editing?.id
        ? await updateHost(editing.id, { ...editing, ...payload })
        : await addHost(payload as Host)
      message.success(editing ? '已更新主机' : '已添加主机')
      onSaved?.(saved)
      onClose()
    } catch (e: unknown) {
      setSaveError(`保存失败：${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={editing ? '编辑主机' : '添加主机'}
      open={open}
      onCancel={() => { if (!saving) onClose() }}
      onOk={save}
      confirmLoading={saving}
      okText={editing ? '保存修改' : '添加'}
      cancelText="取消"
      width="min(520px, calc(100vw - 32px))"
      destroyOnHidden
      maskClosable={false}
      className="host-form-modal"
    >
      <div className="host-form-grid" ref={fieldGroup}>
        <label className="host-form-field">
          <span>名称</span>
          <input className="dsh-input" name="name" aria-label="名称" aria-invalid={attempted && !!fields.name} aria-describedby={attempted && fields.name ? formId + "-name-error" : undefined} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="生产服务器" autoFocus />
          {attempted && fields.name && <small id={formId + "-name-error"} className="host-form-error" role="alert">{fields.name}</small>}
        </label>
        <label className="host-form-field host-form-field-addr">
          <span>地址</span>
          <input className="dsh-input" name="address" aria-label="地址" aria-invalid={attempted && !!fields.address} aria-describedby={attempted && fields.address ? formId + "-address-error" : undefined} value={form.address} onChange={(e) => set({ address: e.target.value })} placeholder="192.168.1.10" />
          {attempted && fields.address && <small id={formId + "-address-error"} className="host-form-error" role="alert">{fields.address}</small>}
        </label>
        <label className="host-form-field host-form-field-port">
          <span>端口</span>
          <input className="dsh-input" name="port" aria-label="端口" aria-invalid={attempted && !!fields.port} aria-describedby={attempted && fields.port ? formId + "-port-error" : undefined} inputMode="numeric" value={form.port} onChange={(e) => set({ port: e.target.value })} placeholder="22" />
          {attempted && fields.port && <small id={formId + "-port-error"} className="host-form-error" role="alert">{fields.port}</small>}
        </label>
        <label className="host-form-field">
          <span>用户名</span>
          <input className="dsh-input" name="username" aria-label="用户名" aria-invalid={attempted && !!fields.username} aria-describedby={attempted && fields.username ? formId + "-username-error" : undefined} value={form.username} onChange={(e) => set({ username: e.target.value })} placeholder="root" />
          {attempted && fields.username && <small id={formId + "-username-error"} className="host-form-error" role="alert">{fields.username}</small>}
        </label>
        <div className="host-form-field" role="group" aria-label="认证方式">
          <span>认证方式</span>
          <div className="host-auth-switch">
            <button
              type="button"
              className={`dsh-pill interactive ${form.authType === 'PASSWORD' ? 'active' : ''}`}
              aria-pressed={form.authType === 'PASSWORD'}
              onClick={() => set({ authType: 'PASSWORD' })}
            >
              <Lock /> 密码
            </button>
            <button
              type="button"
              className={`dsh-pill interactive ${form.authType === 'PRIVATE_KEY' ? 'active' : ''}`}
              aria-pressed={form.authType === 'PRIVATE_KEY'}
              onClick={() => set({ authType: 'PRIVATE_KEY' })}
            >
              <KeyRound /> 私钥
            </button>
          </div>
        </div>
        {form.authType === 'PRIVATE_KEY' && (
          <label className="host-form-field">
            <span>私钥路径</span>
            <input className="dsh-input" value={form.privateKeyPath} onChange={(e) => set({ privateKeyPath: e.target.value })} placeholder="/root/.ssh/id_rsa" />
          </label>
        )}
        {form.authType === 'PASSWORD' && (
          <div className="host-form-hint">密码在主机连接面板中输入，仅缓存在内存中。</div>
        )}
      </div>
      {saveError && <p className="host-form-error" role="alert">{saveError}</p>}
    </Modal>
  )
}
