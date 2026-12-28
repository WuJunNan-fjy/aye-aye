import { useId, useState } from 'react'
import type { HostMetricsSample } from '@/api/hostMetricsApi'

/**
 * 主机观测数据：CPU、内存、负载三张图。
 * 曲线只画后端采到的样本；没有样本时显示「还没有采到样本」，不画假线。
 */

interface Line {
  name: string
  className: string
  pick: (sample: HostMetricsSample) => number | null
}

interface ChartProps {
  label: string
  /** 大号数值：最新样本的文字（没有样本时由调用方给「—」）。 */
  value: string
  samples: HostMetricsSample[]
  lines: Line[]
  /** 固定纵轴上限（百分比图固定 100）；不给则按数据取整。 */
  fixedMax?: number
  /** 纵轴刻度后缀。 */
  unit?: string
  wide?: boolean
  legend?: string[]
}

function niceMax(v: number): number {
  if (v <= 0) return 1
  if (v <= 1) return Math.ceil(v * 2) / 2
  return Math.ceil(v)
}

function clock(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fmtTick(v: number, unit?: string): string {
  const text = Number.isInteger(v) ? String(v) : v.toFixed(1)
  return unit ? `${text}${unit}` : text
}

function Chart({ label, value, samples, lines, fixedMax, unit, wide, legend }: ChartProps) {
  const gradId = useId()
  const [position, setPosition] = useState<number | null>(null)
  const W = 360
  const H = 110
  const L = 30
  const R = 6
  const T = 8
  const B = 18

  const values: number[] = []
  for (const sample of samples) {
    for (const line of lines) {
      const v = line.pick(sample)
      if (v !== null && Number.isFinite(v)) values.push(v)
    }
  }

  if (samples.length < 2 || values.length === 0) {
    return (
      <div className={`ag-chart${wide ? ' is-wide' : ''}`}>
        <div className="ag-chart-head"><span>{label}</span><b>{value}</b></div>
        <div className="ag-chart-empty">{values.length ? '等待更多采样' : '当前时段暂无采样'}</div>
      </div>
    )
  }

  let minTs = samples[0].ts
  let maxTs = samples[0].ts
  for (const sample of samples) {
    if (sample.ts < minTs) minTs = sample.ts
    if (sample.ts > maxTs) maxTs = sample.ts
  }
  const max = fixedMax ?? niceMax(Math.max(...values))
  const x = (ts: number): number => L + ((ts - minTs) / Math.max(1, maxTs - minTs)) * (W - L - R)
  const y = (v: number): number => T + (1 - Math.min(max, Math.max(0, v)) / max) * (H - T - B)
  const pathOf = (line: Line): string => {
    let started = false
    const parts: string[] = []
    for (const sample of samples) {
      const v = line.pick(sample)
      if (v === null || !Number.isFinite(v)) continue
      parts.push(`${started ? 'L' : 'M'}${x(sample.ts).toFixed(1)} ${y(v).toFixed(1)}`)
      started = true
    }
    return parts.join(' ')
  }
  const first = lines[0]
  const area = `${pathOf(first)} L${x(maxTs).toFixed(1)} ${H - B} L${x(minTs).toFixed(1)} ${H - B} Z`
  const point = position === null ? null : samples.reduce((closest, sample) =>
    Math.abs(x(sample.ts) - position) < Math.abs(x(closest.ts) - position) ? sample : closest)
  const ticks = [0, max / 2, max]
  const midTs = minTs + Math.round((maxTs - minTs) / 2)

  return (
    <div className={`ag-chart${wide ? ' is-wide' : ''}`}>
      <div className="ag-chart-head"><span>{label}</span><b>{value}</b></div>
      {point && <div className="ag-chart-tip">
        <b>{clock(point.ts)}</b>
        {lines.map(line => {
          const n = line.pick(point)
          return <span key={line.name}>{line.name} {n == null ? '—' : fmtTick(n, unit ?? '')}</span>
        })}
      </div>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
        onPointerMove={event => {
          const bounds = event.currentTarget.getBoundingClientRect()
          setPosition((event.clientX - bounds.left) / bounds.width * W)
        }}
        onPointerLeave={() => setPosition(null)} aria-label={`${label}曲线`}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.28" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} y1={y(t)} x2={W - R} y2={y(t)} className="ag-chart-grid" />
            <text x={L - 5} y={y(t) + 3} className="ag-chart-tick" textAnchor="end">{fmtTick(t, unit)}</text>
          </g>
        ))}
        {lines.length === 1 && <path d={area} fill={`url(#${gradId})`} className="ag-chart-area" />}
        {lines.map((line) => (
          <path key={line.name} d={pathOf(line)} className={`ag-chart-line ${line.className}`} />
        ))}
        {point && <line x1={x(point.ts)} x2={x(point.ts)} y1={T} y2={H - B} stroke="currentColor" strokeDasharray="3 2" />}
        <text x={L} y={H - 4} className="ag-chart-tick" textAnchor="start">{clock(minTs)}</text>
        <text x={(L + W - R) / 2} y={H - 4} className="ag-chart-tick" textAnchor="middle">{clock(midTs)}</text>
        <text x={W - R} y={H - 4} className="ag-chart-tick" textAnchor="end">{clock(maxTs)}</text>
      </svg>
      {legend && legend.length > 0 && (
        <div className="ag-chart-legend">
          {legend.map((name, i) => (
            <span key={name}><i className={`ag-legend-dot ${lines[i]?.className ?? ''}`} />{name}</span>
          ))}
        </div>
      )}
    </div>
  )
}

function pct(v: number | null): string {
  return v === null ? '—' : `${Math.round(v)}%`
}

interface Props {
  samples: HostMetricsSample[]
  latest: HostMetricsSample | null
}

export function MetricsCharts({ samples, latest }: Props) {
  return (
    <div className="ag-charts">
      <Chart
        label="CPU 使用率"
        value={pct(latest?.cpu ?? null)}
        samples={samples}
        fixedMax={100}
        unit="%"
        lines={[{ name: 'CPU', className: 'is-cpu', pick: (s) => s.cpu }]}
      />
      <Chart
        label="内存使用率"
        value={pct(latest?.mem ?? null)}
        samples={samples}
        fixedMax={100}
        unit="%"
        lines={[{ name: '内存', className: 'is-mem', pick: (s) => s.mem }]}
      />
      <Chart
        label="系统负载"
        value={latest?.load1 !== null && latest?.load1 !== undefined ? latest.load1.toFixed(2) : '—'}
        samples={samples}
        wide
        legend={['1 分钟', '5 分钟', '15 分钟']}
        lines={[
          { name: '1 分钟', className: 'is-load1', pick: (s) => s.load1 },
          { name: '5 分钟', className: 'is-load5', pick: (s) => s.load5 },
          { name: '15 分钟', className: 'is-load15', pick: (s) => s.load15 },
        ]}
      />
    </div>
  )
}
