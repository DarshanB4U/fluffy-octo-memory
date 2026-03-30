import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import type { Dashboard, Widget, ChartHint } from '../lib/types'
import ChartRenderer from '../components/ChartRenderer'
import ChartTypeSwitcher from '../components/ChartTypeSwitcher'

// ── Widget card ───────────────────────────────────────────────────────────────
function WidgetCard({
  widget,
  onDelete,
  onChartTypeChange,
}: {
  widget: Widget
  onDelete: (id: string) => void
  onChartTypeChange: (id: string, type: ChartHint) => void
}) {
  const [chartType, setChartType] = useState<ChartHint>(widget.chartType as ChartHint)
  const [showSql, setShowSql] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const resultData = widget.resultData as { columns: string[]; rows: Record<string, unknown>[] }

  async function handleDelete() {
    if (!confirm('Remove this widget?')) return
    setDeleting(true)
    try {
      await api.delete(`/api/dashboard/widget/${widget.id}`)
      onDelete(widget.id)
    } catch {
      setDeleting(false)
    }
  }

  async function handleChartChange(type: ChartHint) {
    setChartType(type)
    onChartTypeChange(widget.id, type)
    await api.patch(`/api/dashboard/widget/${widget.id}`, { chartType: type }).catch(() => {})
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-gray-800 flex items-start justify-between gap-2">
        <p className="text-sm text-gray-200 font-medium leading-snug">{widget.question}</p>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setShowSql((s) => !s)}
            className="p-1.5 rounded-lg text-gray-500 hover:text-gray-300 hover:bg-gray-800 transition text-xs font-mono"
          >
            SQL
          </button>
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-gray-800 transition"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
      </div>

      {showSql && (
        <div className="px-4 py-3 bg-gray-950/50 border-b border-gray-800">
          <pre className="text-xs text-violet-300 font-mono overflow-x-auto whitespace-pre-wrap">{widget.sql}</pre>
        </div>
      )}

      <div className="p-4 flex-1">
        {resultData?.columns && resultData?.rows ? (
          <ChartRenderer columns={resultData.columns} rows={resultData.rows} chartType={chartType} />
        ) : (
          <p className="text-gray-500 text-sm text-center py-4">No data</p>
        )}
      </div>

      <div className="px-4 pb-4">
        <ChartTypeSwitcher current={chartType} onChange={handleChartChange} />
      </div>
    </div>
  )
}

// ── Dashboard page ────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [dashboards, setDashboards] = useState<Dashboard[]>([])
  const [activeDashboardId, setActiveDashboardId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [copied, setCopied] = useState(false)

  const active = dashboards.find((d) => d.id === activeDashboardId) ?? null

  useEffect(() => {
    api.get<{ success: boolean; data: Dashboard[] }>('/api/dashboard')
      .then(({ data }) => {
        if (data.success) {
          setDashboards(data.data)
          if (data.data.length > 0) setActiveDashboardId(data.data[0].id)
        }
      })
      .finally(() => setLoading(false))
  }, [])

  async function createDashboard() {
    if (!newTitle.trim()) return
    setCreating(true)
    try {
      const { data } = await api.post<{ success: boolean; data: Dashboard }>('/api/dashboard', {
        title: newTitle.trim(),
      })
      if (data.success) {
        setDashboards((prev) => [data.data, ...prev])
        setActiveDashboardId(data.data.id)
        setNewTitle('')
      }
    } finally {
      setCreating(false)
    }
  }

  async function deleteDashboard(id: string) {
    if (!confirm('Delete this dashboard and all its widgets?')) return
    await api.delete(`/api/dashboard/${id}`)
    setDashboards((prev) => prev.filter((d) => d.id !== id))
    if (activeDashboardId === id) {
      const remaining = dashboards.filter((d) => d.id !== id)
      setActiveDashboardId(remaining[0]?.id ?? null)
    }
  }

  function handleWidgetDelete(widgetId: string) {
    setDashboards((prev) =>
      prev.map((d) =>
        d.id === activeDashboardId
          ? { ...d, widgets: d.widgets.filter((w) => w.id !== widgetId) }
          : d
      )
    )
  }

  function handleWidgetChartChange(widgetId: string, type: ChartHint) {
    setDashboards((prev) =>
      prev.map((d) =>
        d.id === activeDashboardId
          ? {
              ...d,
              widgets: d.widgets.map((w) =>
                w.id === widgetId ? { ...w, chartType: type } : w
              ),
            }
          : d
      )
    )
  }

  function copyShareLink() {
    if (!active) return
    const url = `${window.location.origin}/share/${active.id}`
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      {/* Nav */}
      <header className="h-14 border-b border-gray-800 flex items-center justify-between px-6 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-md bg-violet-600 flex items-center justify-center">
            <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <span className="text-sm font-semibold text-white">QueryMind</span>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/chat" className="text-sm text-gray-400 hover:text-white transition">← Chat</Link>
          <span className="text-xs text-gray-500">{user?.name}</span>
          <button onClick={handleLogout} className="text-xs text-gray-400 hover:text-white transition">Sign out</button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-60 shrink-0 border-r border-gray-800 bg-gray-900/40 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-gray-800">
            <h2 className="text-sm font-semibold text-white mb-3">Dashboards</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && createDashboard()}
                placeholder="New dashboard…"
                className="flex-1 min-w-0 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-white placeholder-gray-500 text-xs focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <button
                onClick={createDashboard}
                disabled={creating || !newTitle.trim()}
                className="shrink-0 w-8 h-8 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 rounded-lg flex items-center justify-center transition"
              >
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {loading ? (
              <div className="flex justify-center py-6">
                <div className="w-5 h-5 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : dashboards.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-4 px-2">
                No dashboards yet. Create one above.
              </p>
            ) : (
              dashboards.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setActiveDashboardId(d.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition mb-1 group flex items-center justify-between ${
                    d.id === activeDashboardId
                      ? 'bg-violet-600/20 text-violet-300'
                      : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                  }`}
                >
                  <span className="truncate">{d.title}</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); deleteDashboard(d.id) }}
                    className="opacity-0 group-hover:opacity-100 p-0.5 text-gray-500 hover:text-red-400 transition shrink-0"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-6">
          {!active ? (
            <div className="h-full flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-gray-800 flex items-center justify-center mb-4">
                <svg className="w-6 h-6 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
                </svg>
              </div>
              <p className="text-gray-400 text-sm">Create a dashboard or select one from the sidebar</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h1 className="text-xl font-bold text-white">{active.title}</h1>
                  <p className="text-xs text-gray-500 mt-0.5">{active.widgets.length} widget{active.widgets.length !== 1 ? 's' : ''}</p>
                </div>
                <button
                  onClick={copyShareLink}
                  className="flex items-center gap-2 px-3.5 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg text-sm text-gray-300 transition"
                >
                  {copied ? (
                    <>
                      <svg className="w-4 h-4 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Copied!
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                      </svg>
                      Share link
                    </>
                  )}
                </button>
              </div>

              {active.widgets.length === 0 ? (
                <div className="border-2 border-dashed border-gray-800 rounded-2xl p-12 text-center">
                  <p className="text-gray-500 text-sm mb-3">No widgets yet</p>
                  <Link
                    to="/chat"
                    className="inline-flex items-center gap-2 text-sm text-violet-400 hover:text-violet-300 transition"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Ask a question to add widgets
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                  {active.widgets.map((widget) => (
                    <WidgetCard
                      key={widget.id}
                      widget={widget}
                      onDelete={handleWidgetDelete}
                      onChartTypeChange={handleWidgetChartChange}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  )
}
