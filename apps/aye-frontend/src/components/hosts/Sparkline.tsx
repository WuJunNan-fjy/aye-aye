/** 小走势线：主机卡片「状态屏」里的 CPU 走势。点数不足两个时只画一条基线。 */
export function Sparkline({ values, off = false }: { values: number[]; off?: boolean }) {
  const W = 120
  const H = 34
  const points = values.filter((v) => Number.isFinite(v))
  if (points.length < 2) {
    return (
      <svg className={`ag-spark${off ? ' is-off' : ''}`} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <line x1="0" y1={H - 4} x2={W} y2={H - 4} strokeDasharray="3 4" />
      </svg>
    )
  }
  const step = W / (points.length - 1)
  const path = points
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)} ${(H - 2 - (Math.min(100, Math.max(0, v)) / 100) * (H - 6)).toFixed(1)}`)
    .join(' ')
  return (
    <svg className="ag-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={`${path} L${W} ${H} L0 ${H} Z`} className="ag-spark-fill" />
      <path d={path} className="ag-spark-line" />
    </svg>
  )
}
