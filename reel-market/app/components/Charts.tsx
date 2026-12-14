'use client'
import { useState } from 'react'

export type BarPoint = { label: string; value: number; sub?: number }
export type HBarPoint = { label: string; value: number; color?: string }

const fmtLe = (n: number) => 'Le ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function BarChart({
  title,
  data,
  valueLabel = 'Sales',
  subLabel,
  isMoney = true,
  color = '#6bffb0',
  subColor = '#ff6b6b',
}: {
  title: string
  data: BarPoint[]
  valueLabel?: string
  subLabel?: string
  isMoney?: boolean
  color?: string
  subColor?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...data.map(d => d.value))
  const w = 640, h = 190, padL = 12, padR = 12, padT = 16, padB = 28
  const innerW = w - padL - padR, innerH = h - padT - padB
  const step = innerW / Math.max(1, data.length)
  const barW = Math.max(8, step * 0.58)
  const fmt = (n: number) => (isMoney ? fmtLe(n) : n.toLocaleString('en-US'))

  return (
    <div className="card chart-card">
      <div className="chart-head">
        <b>{title}</b>
        <small>
          {hover !== null && data[hover]
            ? `${data[hover].label}: ${valueLabel} ${fmt(data[hover].value)}${subLabel && data[hover].sub !== undefined ? ` · ${subLabel} ${fmt(data[hover].sub!)}` : ''}`
            : <span className="chart-legend">
                <span><i style={{ background: color }} />{valueLabel}</span>
                {subLabel && <span><i style={{ background: subColor }} />{subLabel}</span>}
              </span>}
        </small>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="chart-svg" role="img" aria-label={title}>
        {[0, 0.5, 1].map((t, i) => {
          const y = padT + innerH * (1 - t)
          return <line key={i} x1={padL} x2={w - padR} y1={y} y2={y} stroke="#2a2e3b" strokeDasharray="3 3" />
        })}
        {data.map((d, i) => {
          const x = padL + i * step + (step - barW) / 2
          const bh = Math.max(d.value > 0 ? 3 : 0, (d.value / max) * innerH)
          const y = padT + innerH - bh
          const sh = d.sub ? Math.max(2, (d.sub / max) * innerH) : 0
          return (
            <g key={`${d.label}-${i}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: 'pointer' }}>
              <rect x={x} y={y} width={barW} height={bh} rx={3} fill={color} opacity={hover === null || hover === i ? 0.92 : 0.4} />
              {subLabel && sh > 0 && (
                <rect x={x + barW * 0.25} y={padT + innerH - sh} width={barW * 0.5} height={sh} rx={2} fill={subColor} />
              )}
              {(data.length <= 10 || i % 2 === 0 || i === data.length - 1) && (
                <text x={x + barW / 2} y={h - 8} textAnchor="middle" fill="#889" fontSize="10">{d.label}</text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function HorizontalBars({
  title,
  data,
  isMoney = false,
}: {
  title: string
  data: HBarPoint[]
  isMoney?: boolean
}) {
  const max = Math.max(1, ...data.map(d => d.value))
  const fmt = (n: number) => (isMoney ? fmtLe(n) : n.toLocaleString('en-US'))
  return (
    <div className="card chart-card">
      <div className="chart-head"><b>{title}</b></div>
      {!data.length ? <small>No data yet.</small> : (
        <div className="hbars">
          {data.map((d, i) => (
            <div key={`${d.label}-${i}`} className="hbar-row">
              <div className="hbar-meta">
                <span>{d.label}</span>
                <b>{fmt(d.value)}</b>
              </div>
              <div className="hbar-track">
                <div className="hbar-fill" style={{ width: `${Math.max(d.value > 0 ? 4 : 0, (d.value / max) * 100)}%`, background: d.color || '#5ea1ff' }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
