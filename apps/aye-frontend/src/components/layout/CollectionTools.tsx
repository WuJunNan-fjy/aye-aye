import { ChevronDown, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { AyeIcon } from '@/components/AyeIcon'

export type CollectionView = 'grid' | 'list'

export function useCollectionView(key: string) {
  const [view, setView] = useState<CollectionView>(() => localStorage.getItem(key) === 'list' ? 'list' : 'grid')
  return [view, (next: CollectionView) => {
    setView(next)
    localStorage.setItem(key, next)
  }] as const
}

interface Props {
  placeholder: string
  query: string
  onQuery: (query: string) => void
  view: CollectionView
  onView: (view: CollectionView) => void
  status: string
  onStatus: (status: string) => void
  options: Record<string, string>
  children?: ReactNode
}

export function FilterSelect({ label, value, onChange, children }: {
  label: string; value: string; onChange: (value: string) => void; children: ReactNode
}) {
  return <span className="ag-filter-select">
    <select className="ag-select" aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
      {children}
    </select>
    <ChevronDown aria-hidden />
  </span>
}

export function CollectionTools({ placeholder, query, onQuery, view, onView, status, onStatus, options, children }: Props) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey ||
        (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) ||
        Array.from(document.querySelectorAll('[role="dialog"], [role="menu"]')).some(el => el.getClientRects().length)) return
      event.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', focus)
    return () => window.removeEventListener('keydown', focus)
  }, [])
  return (
    <div className="ag-phead-tools">
      <div className="ag-search">
        <AyeIcon name="search" size={17} />
        <input ref={input} value={query} placeholder={placeholder} aria-label={placeholder} aria-keyshortcuts="/"
          onChange={e => onQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Escape') onQuery('') }} />
        {query ? <button type="button" className="ag-icon-btn" aria-label="清空搜索" onClick={() => {
          onQuery('')
          input.current?.focus()
        }}><X /></button> : <kbd aria-hidden>/</kbd>}
      </div>
      {children}
      <FilterSelect label="按状态筛选" value={status} onChange={onStatus}>
        <option value="all">全部状态</option>
        {Object.entries(options).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </FilterSelect>
      <div className="ag-seg" role="group" aria-label="视图">
        {(['grid', 'list'] as const).map(type => {
          const label = type === 'grid' ? '卡片视图' : '列表视图'
          return <button key={type} type="button" className={view === type ? 'is-on' : ''}
            aria-pressed={view === type} title={label} aria-label={label} onClick={() => onView(type)}><AyeIcon name={type} size={17} /></button>
        })}
      </div>
    </div>
  )
}
