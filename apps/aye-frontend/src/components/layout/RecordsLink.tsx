import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'

export function RecordsLink({ label, className, session, host, onClick, children }: {
  label: string
  className: string
  session?: string
  host?: number
  onClick?: () => void
  children: ReactNode
}) {
  const location = useLocation()
  const params = new URLSearchParams()
  if (session) params.set('session', session)
  if (host) params.set('host', String(host))
  const inRecords = location.pathname.startsWith('/observability/')
  return <Link to={{ pathname: '/observability/logs', search: params.toString() }}
    state={inRecords ? undefined : { background: location }} onClick={onClick}
    title={label} aria-label={label} className={className} aria-current={inRecords ? 'page' : undefined}>
    {children}
  </Link>
}
