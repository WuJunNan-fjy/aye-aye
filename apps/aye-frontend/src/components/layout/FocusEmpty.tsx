import type { ReactNode } from 'react'
import './focus-empty.css'

interface FocusEmptyProps {
  icon: ReactNode
  title: string
  detail?: string
  compact?: boolean
  children?: ReactNode
}

/** 同一套引导用于空页面和小面板。操作按钮由页面提供，保留原来的路由和焦点行为。 */
export function FocusEmpty({ icon, title, detail, compact, children }: FocusEmptyProps) {
  return (
    <div className={'focus-empty' + (compact ? ' is-compact' : '')}>
      <span className="focus-empty-icon" aria-hidden="true">{icon}</span>
      <div role="status">
        <strong>{title}</strong>
        {detail && <p>{detail}</p>}
      </div>
      {children && <div className="focus-empty-actions">{children}</div>}
    </div>
  )
}
