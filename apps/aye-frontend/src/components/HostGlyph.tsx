/** 节点颜色由主机 ID 决定，连接状态始终由独立的指示灯表达。 */
export function HostGlyph({ hostId, size = 34, tile = true }: {
  hostId?: number | null
  size?: number
  tile?: boolean
}) {
  const color = hostId ? ['mint', 'blue', 'violet', 'sand'][(hostId - 1) % 4] : 'neutral'
  return (
    <span aria-hidden="true" className={'focus-node' + (tile ? ' tile' : '')} data-tone={color}
      style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"
        strokeLinejoin="round" strokeLinecap="round">
        <path fill="currentColor" fillOpacity=".12" d="M3 7.4 12 2.5l9 4.9v9.2L12 21.5l-9-4.9z" />
        <path className="node-face" stroke="none" fill="currentColor" fillOpacity=".22" d="M12 12.3 21 7.4v9.2L12 21.5z" />
        <path d="m3 7.4 9 4.9 9-4.9m-9 4.9v9.2" />
        <path className="node-light" d="M6.5 13l2.3 1.25" />
      </svg>
    </span>
  )
}

export function AyeMark({ size = 25 }: { size?: number }) {
  return (
    <svg className="aye-mark" width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="15" cy="16" r="11" stroke="currentColor" strokeWidth="4.4" />
      <path d="M26.3 4.8v22.4" stroke="currentColor" strokeLinecap="round" strokeWidth="4.4" />
      <circle cx="15" cy="16" r="4.45" fill="var(--studio-jade)" />
    </svg>
  )
}
