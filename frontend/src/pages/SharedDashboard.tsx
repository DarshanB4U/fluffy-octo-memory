import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ChartRenderer from '../components/ChartRenderer'
import { api } from '../lib/api'
import type { ChartHint, Dashboard, Widget } from '../lib/types'

function SharedWidget({ widget }: { widget: Widget }) {
  const [chartType, setChartType] = useState<ChartHint>(widget.chartType as ChartHint)
  const resultData = widget.resultData as { columns: string[]; rows: Record<string, unknown>[] }

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-zinc-800">
        <p className="text-sm text-zinc-200 font-medium">{widget.question}</p>
      </div>
      <div className="p-4">
        {resultData?.columns && resultData?.rows ? (
          <ChartRenderer columns={resultData.columns} rows={resultData.rows} chartType={chartType} />
        ) : (
          <p className="text-zinc-500 text-sm text-center py-4">No data</p>
        )}
      </div>
      <div className="px-4 pb-4 flex gap-1 flex-wrap">
        {(['bar', 'line', 'pie', 'grouped_bar', 'scatter', 'table'] as ChartHint[]).map((type) => (
          <button
            key={type}
            onClick={() => setChartType(type)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
              chartType === type ? 'bg-indigo-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
            }`}
          >
            {type}
          </button>
        ))}
      </div>
    </div>
  )
}

export default function SharedDashboard() {
  const { id } = useParams<{ id: string }>()
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get<{ success: boolean; data: Dashboard; error: string | null }>(`/api/dashboard/share/${id}`)
      .then(({ data }) => {
        if (data.success) setDashboard(data.data)
        else setError(data.error ?? 'Not found')
      })
      .catch(() => setError('Dashboard not found'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (error || !dashboard) {
    return (
      <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center text-center p-4">
        <p className="text-zinc-400 text-sm mb-4">{error || 'Dashboard not found'}</p>
        <Link to="/" className="text-indigo-400 hover:text-indigo-300 text-sm transition">Go to app</Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-zinc-950">
      <header className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <div>
            <span className="text-sm font-semibold text-white">QueryMind</span>
            <span className="text-zinc-600 mx-2">·</span>
            <span className="text-sm text-zinc-300">{dashboard.title}</span>
          </div>
        </div>
        <Link to="/login" className="text-sm text-indigo-400 hover:text-indigo-300 transition">
          Sign in to create dashboards →
        </Link>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white">{dashboard.title}</h1>
            <p className="text-xs text-zinc-500 mt-1">{dashboard.widgets.length} widget{dashboard.widgets.length !== 1 ? 's' : ''} · shared view</p>
          </div>
        </div>

        {dashboard.widgets.length === 0 ? (
          <p className="text-zinc-500 text-sm text-center py-12">This dashboard has no widgets.</p>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {dashboard.widgets.map((widget) => (
              <SharedWidget key={widget.id} widget={widget} />
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
