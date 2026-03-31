import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ChartHint } from '../lib/types'
import ResultsTable from './ResultsTable'

const COLORS = [
  '#10b981', '#f43f5e', '#f59e0b', '#06b6d4', '#8b5cf6',
  '#34d399', '#fb7185', '#fbbf24', '#22d3ee', '#a78bfa',
]

interface ChartRendererProps {
  columns: string[]
  rows: Record<string, unknown>[]
  chartType: ChartHint
}

function toNumber(value: unknown): number {
  return typeof value === 'number' ? value : parseFloat(String(value)) || 0
}

export default function ChartRenderer({ columns, rows, chartType }: ChartRendererProps) {
  if (rows.length === 0 || chartType === 'table') {
    return <ResultsTable columns={columns} rows={rows} />
  }

  if (chartType === 'text') {
    const row = rows[0] ?? {}
    const entries = columns.map((col) => ({ label: col, value: row[col] }))
    return (
      <div className="space-y-2">
        {entries.map(({ label, value }) => (
          <div key={label}>
            <span className="text-xs text-zinc-500 uppercase tracking-wide">{label}</span>
            <p className="text-lg font-semibold text-white">{String(value ?? 'N/A')}</p>
          </div>
        ))}
      </div>
    )
  }

  const firstRow = rows[0] ?? {}
  const numericCols = columns.filter((col) => {
    const value = firstRow[col]
    return typeof value === 'number' || (typeof value === 'string' && !Number.isNaN(Number(value)))
  })
  const categoryCols = columns.filter((col) => !numericCols.includes(col))
  const categoryKey = categoryCols[0] ?? columns[0]
  const valueKey = numericCols[0] ?? columns[1]
  const data = rows.map((row) => ({
    ...Object.fromEntries(columns.map((col) => [col, row[col]])),
    _label: String(row[categoryKey] ?? ''),
  }))

  if (chartType === 'line') {
    return (
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data} margin={{ top: 5, right: 20, bottom: 40, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
          <XAxis dataKey="_label" tick={{ fill: '#a1a1aa', fontSize: 11 }} angle={-35} textAnchor="end" interval="preserveStartEnd" />
          <YAxis tick={{ fill: '#a1a1aa', fontSize: 11 }} />
          <Tooltip contentStyle={{ background: '#18181b', border: '1px solid #27272a', borderRadius: 8, color: '#fafafa' }} />
          <Legend wrapperStyle={{ color: '#a1a1aa', fontSize: 12 }} />
          {numericCols.map((col, i) => (
            <Line key={col} type="monotone" dataKey={col} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'pie') {
    const pieData = rows.map((row) => ({
      name: String(row[categoryKey] ?? ''),
      value: toNumber(row[valueKey]),
    }))

    return (
      <ResponsiveContainer width="100%" height={300}>
        <PieChart>
          <Pie
            data={pieData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius={110}
            label={({ name, percent }) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`}
            labelLine={false}
          >
            {pieData.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={{ background: '#18181b', border: '1px solid #27272a', borderRadius: 8, color: '#fafafa' }} />
          <Legend wrapperStyle={{ color: '#a1a1aa', fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    )
  }

  if (chartType === 'scatter') {
    const xKey = numericCols[0] ?? columns[0]
    const yKey = numericCols[1] ?? columns[1]

    return (
      <ResponsiveContainer width="100%" height={300}>
        <ScatterChart margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
          <XAxis dataKey={xKey} name={xKey} tick={{ fill: '#a1a1aa', fontSize: 11 }} />
          <YAxis dataKey={yKey} name={yKey} tick={{ fill: '#a1a1aa', fontSize: 11 }} />
          <Tooltip contentStyle={{ background: '#18181b', border: '1px solid #27272a', borderRadius: 8, color: '#fafafa' }} cursor={{ strokeDasharray: '3 3' }} />
          <Scatter data={rows as Record<string, number>[]} fill={COLORS[0]} />
        </ScatterChart>
      </ResponsiveContainer>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={data} margin={{ top: 5, right: 20, bottom: 40, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
        <XAxis dataKey="_label" tick={{ fill: '#a1a1aa', fontSize: 11 }} angle={-35} textAnchor="end" interval={0} />
        <YAxis tick={{ fill: '#a1a1aa', fontSize: 11 }} />
        <Tooltip contentStyle={{ background: '#18181b', border: '1px solid #27272a', borderRadius: 8, color: '#fafafa' }} />
        <Legend wrapperStyle={{ color: '#a1a1aa', fontSize: 12 }} />
        {numericCols.map((col, i) => (
          <Bar key={col} dataKey={col} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
