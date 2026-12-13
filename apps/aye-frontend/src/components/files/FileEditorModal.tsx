import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal, message } from 'antd'
import { FileText, Save } from 'lucide-react'
import sftpApi from '@/api/sftpApi'

export interface RemoteTextFile {
  sessionId: string
  path: string
  name: string
  host: string
}

interface FileEditorModalProps {
  connectedSessionId: string | null
  file: RemoteTextFile
  onClose: () => void
  onSaved?: () => void
}

const MAX_BYTES = 65536
const byteLength = (text: string) => new TextEncoder().encode(text).length
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error)

function fileType(name: string) {
  const extension = name.toLowerCase().split(".").at(-1)
  switch (extension) {
    case "json": case "jsonl": return "JSON"
    case "yaml": case "yml": return "YAML"
    case "conf": case "ini": case "env": case "toml": return "配置文件"
    case "sh": case "bash": case "zsh": return "Shell"
    case "md": return "Markdown"
    case "log": return "日志"
    default: return "文本"
  }
}

function inspect(content: string) {
  const crlf = content.includes('\r\n')
  const lf = content.replace(/\r\n/g, '\n')
  const unusualNewlines = lf.includes('\r') || (crlf && content.replace(/\r\n/g, '').includes('\n'))
  const restriction = byteLength(content) > MAX_BYTES
    ? '文件超过 64 KiB，仅显示开头。请下载完整文件查看或编辑。'
    : /[\u0000\ufffd]/.test(content)
      ? '内容可能不是完整的 UTF-8 文本，已启用只读预览。'
      : unusualNewlines ? '文件使用混合或旧式换行符，已启用只读预览。' : null
  return { lf, crlf, restriction }
}

export default function FileEditorModal({ connectedSessionId, file, onClose, onSaved }: FileEditorModalProps) {
  const [baseline, setBaseline] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const gutter = useRef<HTMLDivElement>(null)
  const writeLock = useRef(false)

  useEffect(() => {
    let cancelled = false
    sftpApi.readText(file.sessionId, file.path, MAX_BYTES + 1)
      .then(({ content }) => {
        if (cancelled) return
        setBaseline(content)
        setDraft(inspect(content).lf)
      })
      .catch((err: unknown) => { if (!cancelled) setError(`读取失败：${errorText(err)}`) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [file])

  const original = useMemo(() => baseline === null ? null : inspect(baseline), [baseline])
  const dirty = original !== null && original.lf !== draft
  const connected = connectedSessionId === file.sessionId
  const encoded = original?.crlf ? draft.replace(/\n/g, '\r\n') : draft
  const size = useMemo(() => byteLength(encoded), [encoded])
  const lines = useMemo(() => draft.split('\n').length, [draft])
  const canSave = dirty && connected && !saving && !confirmClose && !original?.restriction && size <= MAX_BYTES && !/[\u0000\ufffd]/.test(encoded)

  const save = async () => {
    if (!canSave || writeLock.current) return
    writeLock.current = true
    setSaving(true)
    setError(null)
    try {
      const latest = await sftpApi.readText(file.sessionId, file.path, MAX_BYTES + 1)
      if (latest.content !== baseline) {
        setError('服务器上的文件已修改，未覆盖。请先复制草稿，再关闭并重新打开文件。')
        return
      }
      await sftpApi.writeText(file.sessionId, file.path, encoded)
      setBaseline(encoded)
      message.success(`已保存 ${file.name}`)
      onSaved?.()
    } catch (err: unknown) {
      setError(`保存失败：${errorText(err)}`)
    } finally {
      writeLock.current = false
      setSaving(false)
    }
  }

  const close = () => {
    if (writeLock.current) return
    if (dirty) setConfirmClose(true)
    else onClose()
  }

  return (
    <Modal
      open centered width="min(900px, calc(100vw - 32px))"
      title={<span className="file-editor-heading"><FileText size={17} />{file.name}</span>}
      className="orbit-file-editor"
      onCancel={close} closable={!saving} keyboard={!confirmClose && !saving} maskClosable={false}
      footer={(
        <div className="file-editor-footer">
          <span className="file-editor-meta" aria-live="polite">
            {original ? `${fileType(file.name)} · UTF-8 · ${original.crlf ? 'CRLF' : 'LF'} · ${size.toLocaleString()} B` : ''}
            {dirty && <strong>未保存</strong>}
          </span>
          {confirmClose ? (
            <>
              <span role="alert" className="file-editor-close-prompt">关闭将丢弃未保存的修改。</span>
              <button type="button" className="dsh-btn dsh-btn-outline" onClick={() => setConfirmClose(false)}>继续编辑</button>
              <button type="button" className="dsh-btn dsh-btn-outline file-editor-discard" onClick={onClose}>丢弃修改</button>
            </>
          ) : (
            <button type="button" className="dsh-btn dsh-btn-primary" disabled={!canSave} onClick={() => void save()}>
              <Save size={15} /> {saving ? '保存中…' : '保存'}
            </button>
          )}
        </div>
      )}
    >
      <div className="file-editor-location">
        <span>{file.host}</span><code title={file.path}>{file.path}</code>
      </div>
      {!connected && <div className="file-editor-notice" role="status">原 SSH 会话已断开或切换。可复制草稿，暂时无法保存。</div>}
      {original?.restriction && <div className="file-editor-notice" role="status">{original.restriction}</div>}
      {size > MAX_BYTES && !original?.restriction && <div className="file-editor-notice" role="status">草稿超过 64 KiB，无法在编辑器内保存。</div>}
      {!original?.restriction && /[\u0000\ufffd]/.test(encoded) && <div className="file-editor-notice" role="status">草稿含无法安全保存的字符。</div>}
      {error && <div className="file-editor-error" role="alert">{error}</div>}
      {loading ? <div className="file-editor-loading" role="status">正在读取远程文件…</div> : original && (
        <div className="file-editor-body">
          <div className="file-editor-gutter" ref={gutter} aria-hidden="true">
            {Array.from({ length: lines }, (_, index) => index + 1).join('\n')}
          </div>
          <textarea
            className="file-editor-textarea" aria-label="文件内容" value={draft} spellCheck={false}
            autoComplete="off" autoCapitalize="off" wrap="off"
            readOnly={!!original.restriction || saving || confirmClose}
            onChange={(event) => setDraft(event.target.value)}
            onScroll={(event) => { if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop }}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
                event.preventDefault()
                void save()
              }
            }}
          />
        </div>
      )}
    </Modal>
  )
}
