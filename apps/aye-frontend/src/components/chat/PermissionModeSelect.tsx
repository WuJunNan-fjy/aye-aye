import { AyeIcon } from '@/components/AyeIcon'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, ShieldQuestion, ShieldAlert } from 'lucide-react'
import type { ExecutionMode } from '@/api/agentApi'

/**
 * PermissionModeSelect —— 输入条上的权限模式「盾牌 chip + 向上菜单」（图标盾牌→当前模式名→chevron），
 * 菜单三行：盾牌 glyph + 名称 + 当前档对勾。
 * 三档（readonly / write_confirm / all_confirm）为 只读 / 写确认 / 全确认，
 * 严格度递进，盾牌族图标同系：ShieldCheck → ShieldQuestion → ShieldAlert。
 */

interface ModeMeta {
  value: ExecutionMode
  label: string
  desc: string
  glyph: ReactNode
}

const PERMISSION_MODES: ModeMeta[] = [
  { value: 'readonly', label: '只读', desc: '禁止写操作，仅允许读取/查询类工具', glyph: <AyeIcon name="shield" size={16} /> },
  { value: 'write_confirm', label: '写操作确认', desc: '写操作需确认，读取自动执行（默认）', glyph: <ShieldQuestion size={15} /> },
  { value: 'all_confirm', label: '全部确认', desc: '所有工具调用都需手动确认', glyph: <ShieldAlert size={15} /> },
]

interface Props {
  value: ExecutionMode
  onChange: (mode: ExecutionMode) => void
  disabled?: boolean
  disabledReason?: string
}

export default function PermissionModeSelect({ value, onChange, disabled, disabledReason }: Props) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const current = PERMISSION_MODES.find((m) => m.value === value) ?? PERMISSION_MODES[0]

  // 外部点击 / Esc 关单（菜单向上弹，与同排 ModelSelect 一致）。
  useEffect(() => {
    if (!open) return
    rootRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  return (
    <div className="pm-root" ref={rootRef} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      {open && (
        <div className="pm-menu" role="listbox" id={listId} aria-label="执行模式" onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault()
            setOpen(false)
            triggerRef.current?.focus()
            return
          }
          if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'))
          const currentIndex = options.indexOf(event.target as HTMLButtonElement)
          const lastIndex = options.length - 1
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? lastIndex
            : Math.max(0, Math.min(lastIndex, currentIndex + (event.key === 'ArrowUp' ? -1 : 1)))
          options[next]?.focus()
        }}>
          {PERMISSION_MODES.map(m => (
            <button
              key={m.value}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={m.value === value}
              className={`pm-item ${m.value === value ? 'selected' : ''}`}
              title={m.desc}
              onClick={() => { onChange(m.value); setOpen(false); triggerRef.current?.focus() }}
            >
              <span className="pm-item-icon" aria-hidden>{m.glyph}</span>
              <span className="pm-item-label">{m.label}</span>
              <span className="pm-check" aria-hidden>{m.value === value && <Check />}</span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        ref={triggerRef}
        className="pm-trigger"
        aria-label={'执行模式，' + current.label}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        title={disabled && disabledReason ? disabledReason : `执行模式：${current.desc}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' && !open) { event.preventDefault(); setOpen(true) }
        }}
      >
        <span className="pm-trigger-icon" aria-hidden>{current.glyph}</span>
        <span className="pm-trigger-label">{current.label}</span>
        <span className={`pm-chevron ${open ? 'pm-chevronOpen' : ''}`} aria-hidden>
          <ChevronDown />
        </span>
      </button>
    </div>
  )
}
