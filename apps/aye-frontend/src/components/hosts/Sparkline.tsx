import { useState, type CSSProperties } from 'react'

/** 小走势线：主机卡片「状态屏」里的 CPU 走势。点数不足两个时只画一条基线。 */
export function Sparkline({ values, off = false }: { values: number[]; off?: boolean }) {
  const [index, setIndex] = useState<number | null>(null)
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
  const y = (v: number) => H - 2 - (Math.min(100, Math.max(0, v)) / 100) * (H - 6)
  const path = points
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)} ${y(v).toFixed(1)}`)
    .join(' ')
  const last = points.length - 1
  const current = Math.min(last, index ?? last)
  const left = (current / last) * 100 + '%'
  const label = 'CPU ' + Number(points[current].toFixed(1)) + '%'
  return (
    <div
      className="spark-track"
      tabIndex={0}
      role="slider"
      aria-label="CPU 历史采样"
      aria-valuemin={1}
      aria-valuemax={points.length}
      aria-valuenow={current + 1}
      aria-valuetext={label}
      onFocus={() => setIndex(last)}
      onBlur={() => setIndex(null)}
      onPointerLeave={() => setIndex(null)}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        if (rect.width) setIndex(Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * last)))
      }}
      onKeyDown={(e) => {
        const targets: Record<string, number> = {
          ArrowLeft: current - 1,
          ArrowRight: current + 1,
          ArrowDown: current - 1,
          ArrowUp: current + 1,
          Home: 0,
          End: last,
        }
        if (!Object.hasOwn(targets, e.key)) return
        e.preventDefault()
        setIndex(Math.min(last, Math.max(0, targets[e.key])))
      }}
    >
      <svg
        className={off ? 'ag-spark is-off' : 'ag-spark'}
        preserveAspectRatio="none"
        viewBox={`0 0 ${W} ${H}`}
        aria-hidden="true"
      >
        <path d={`${path} L${W} ${H} L0 ${H} Z`} className="ag-spark-fill" />
        <path d={path} className="ag-spark-line" />
      </svg>
      {index !== null && (
        <>
          <i
            className="spark-cursor"
            style={{ left, '--point-y': (y(points[current]) / H) * 100 + '%' } as CSSProperties}
          />
          <output aria-hidden="true" style={{ left: 'clamp(35px, ' + left + ', 100% - 35px)' }}>
            {label}
          </output>
        </>
      )}
    </div>
  )
}
