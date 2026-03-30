import {
  BarChart, Bar,
  LineChart, Line,
  PieChart, Pie, Cell,
  ScatterChart, Scatter,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import type { ChartHint } from '../lib/types'
import ResultsTable from './ResultsTable'

const COLORS = [
  '#7c3aed', '#6d28d9', '#8b5cf6', '#a78bfa', '#c4b5fd',
  '#4f46e5', '#2563eb', '#0284c7', '#0891b2', '#0d9488',
]

interface ChartRendererProps {
  columns: string[]
  rows: Record<string, unknown>[]
  chartType: ChartHint
}

function toNumber(v: unknown): number {
  return typeof v === 'number' ? v : parseFloat(String(v)) || 0
}

export default function ChartRenderer({ columns, rows, chartType }: ChartRendererProps) {
  if (rows.length === 0 || chartType === 'table') {
    return <ResultsTable columns={columns} rows={rows} />
  }

  // Identify key columns: first non-numeric = category/x-axis, rest = numeric series
  const firstRow = rows[0] ?? {}
  const numericCols = columns.filter((c) => {
    const v = firstRow[c]
    return typeof v === 'number' || (typeof v === 'string' && !isNaN(Number(v)))
  })
  const categoryCols = columns.filter((c) => !numericCols.includes(c))

  const categoryKey = categoryCols[0] ?? columns[0]
  const valueKey = numericCols[0] ?? columns[1]

  const data = rows.map((r) => ({
    ...Object.fromEntries(columns.map((c) => [c, r[c]])),
    _label: String(r[categoryKey] ?? ''),
  }))

  const height = 300

  if (chartType === 'line') {
    return (
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 5, right: 20, bottom: 40, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
          <XAxis dataKey="_label" tick={{ fill: '#9ca3af', fontSize: 11 }} angle={-35} textAnchor="end" interval="preserveStartEnd" />
          <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
          <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 8, color: '#f3f4f6' }} />
          <Legend wrapperStyle={{ color: '#9ca3af', fontSize: 12 }} />
          {numericCols.map((col, i) => (
            <Line key={col} type="monotone" dataKey={col} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'pie') {
    const pieData = rows.map((r) => ({
      name: String(r[categoryKey] ?? ''),
      value: toNumber(r[valueKey]),
    }))
    return (
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={110} label={({ name, percent }) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`} labelLine={false}>
            {pieData.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 8, color: '#f3f4f6' }} />
          <Legend wrapperStyle={{ color: '#9ca3af', fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'scatter') {
    const xKey = numericCols[0] ?? columns[0]
    const yKey = numericCols[1] ?? columns[1]
    return (
      <ResponsiveContainer width="100%" height={height}>
        <ScatterChart margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
          <XAxis dataKey={xKey} name={xKey} tick={{ fill: '#9ca3af', fontSize: 11 }} />
          <YAxis dataKey={yKey} name={yKey} tick={{ fill: '#9ca3af', fontSize: 11 }} />
          <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 8, color: '#f3f4f6' }} cursor={{ strokeDasharray: '3 3' }} />
          <Scatter data={rows as Record<string, number>[]} fill={COLORS[0]} />
        </ScatterChart>
      </ResponsiveContainer>
    )
  }

  // bar or grouped_bar
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 5, right: 20, bottom: 40, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
        <XAxis dataKey="_label" tick={{ fill: '#9ca3af', fontSize: 11 }} angle={-35} textAnchor="end" interval={0} />
        <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
        <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 8, color: '#f3f4f6' }} />
        <Legend wrapperStyle={{ color: '#9ca3af', fontSize: 12 }} />
        {numericCols.map((col, i) => (
          <Bar key={col} dataKey={col} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
