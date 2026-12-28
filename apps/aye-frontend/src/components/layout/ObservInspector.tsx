import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface Props {
  title: string
  eyebrow: string
  icon?: ReactNode
  actions?: ReactNode
  children: ReactNode
  onClose: () => void
}

export function ObservInspector({ title, eyebrow, icon, actions, children, onClose }: Props) {
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => { heading.current?.focus() }, [])

  return (
    <section className="obs-inspector" aria-labelledby={id} onKeyDown={(event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.stopPropagation()
        onClose()
      }
    }}>
      <header className="obs-inspector-header">
        <div className="obs-inspector-heading">
          <span>{eyebrow}</span>
          <h2 id={id} ref={heading} tabIndex={-1} title={title}>{icon}{title}</h2>
        </div>
        {actions}
        <button type="button" className="dsh-icon-btn" title="关闭详情，返回列表" aria-label="关闭详情，返回列表" onClick={onClose}><X size={17} /></button>
      </header>
      <div className="obs-inspector-content">{children}</div>
    </section>
  )
}

