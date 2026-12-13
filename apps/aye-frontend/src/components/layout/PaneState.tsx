import { CircleAlert, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'

interface PaneStateProps {
  title: string
  detail?: string
  icon?: ReactNode
  tone?: 'empty' | 'loading' | 'error'
  children?: ReactNode
}

export function PaneState({ title, detail, icon, tone = 'empty', children }: PaneStateProps) {
  return (
    <div className="pane-state" data-tone={tone}>
      <div role={tone === 'error' ? 'alert' : 'status'}>
        <span className="pane-state-icon" aria-hidden="true">
          {tone === 'loading' ? <LoaderCircle className="dsh-spin" /> : tone === 'error' ? <CircleAlert /> : icon}
        </span>
        <strong>{title}</strong>
        {detail && <p>{detail}</p>}
      </div>
      {children}
    </div>
  )
}
