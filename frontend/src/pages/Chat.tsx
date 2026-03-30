import { useState, useRef, useEffect, type FormEvent } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useDb } from '../context/DbContext'
import { api } from '../lib/api'
import type { ChatMessage, ConversationTurn, ChartHint, QueryResult } from '../lib/types'
import SchemaExplorer from '../components/SchemaExplorer'
import ChartRenderer from '../components/ChartRenderer'
import ChartTypeSwitcher from '../components/ChartTypeSwitcher'

// ── Save-to-dashboard modal ───────────────────────────────────────────────────
interface SaveModalProps {
  result: QueryResult
  question: string
  chartType: ChartHint
  onClose: () => void
}

function SaveModal({ result, question, chartType, onClose }: SaveModalProps) {
  const [dashboards, setDashboards] = useState<{ id: string; title: string }[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [mode, setMode] = useState<'existing' | 'new'>('new')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    api.get<{ success: boolean; data: { id: string; title: string }[] }>('/api/dashboard')
      .then(({ data }) => {
        if (data.success && data.data.length > 0) {
          setDashboards(data.data)
          setMode('existing')
          setSelectedId(data.data[0].id)
        }
      })
      .catch(() => {})
  }, [])

  async function handleSave() {
    setError('')
    setSaving(true)
    try {
      let dashboardId = selectedId

      if (mode === 'new') {
        if (!newTitle.trim()) { setError('Enter a dashboard title'); setSaving(false); return }
        const { data } = await api.post<{ success: boolean; data: { id: string }; error: string | null }>(
          '/api/dashboard', { title: newTitle.trim() }
        )
        if (!data.success) throw new Error(data.error ?? 'Failed to create dashboard')
        dashboardId = data.data.id
      }

      await api.post('/api/dashboard/widget', {
        dashboardId,
        question,
        sql: result.sql,
        chartType,
        chartHint: result.chartHint,
        resultData: { columns: result.columns, rows: result.rows },
        position: 0,
      })
      setSuccess(true)
      setTimeout(onClose, 1200)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-base font-semibold text-white">Save to dashboard</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {success ? (
          <div className="text-center py-4">
            <div className="w-10 h-10 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-2">
              <svg className="w-5 h-5 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="text-green-400 text-sm font-medium">Saved!</p>
          </div>
        ) : (
          <div className="space-y-4">
            {error && <p className="text-red-400 text-sm">{error}</p>}

            {dashboards.length > 0 && (
              <div className="flex gap-2">
                <button
                  onClick={() => setMode('existing')}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${mode === 'existing' ? 'bg-violet-600 text-white' : 'bg-gray-800 text-gray-400'}`}
                >
                  Existing
                </button>
                <button
                  onClick={() => setMode('new')}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${mode === 'new' ? 'bg-violet-600 text-white' : 'bg-gray-800 text-gray-400'}`}
                >
                  New
                </button>
              </div>
            )}

            {mode === 'existing' && dashboards.length > 0 ? (
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              >
                {dashboards.map((d) => (
                  <option key={d.id} value={d.id}>{d.title}</option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Dashboard title"
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3.5 py-2.5 text-white placeholder-gray-500 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            )}

            <button
              onClick={handleSave}
              disabled={saving}
              className="w-full bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-medium rounded-lg py-2.5 text-sm transition flex items-center justify-center gap-2"
            >
              {saving && <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />}
              {saving ? 'Saving…' : 'Save widget'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Message bubble ────────────────────────────────────────────────────────────
interface MessageBubbleProps {
  message: ChatMessage
  onChartTypeChange: (id: string, type: ChartHint) => void
  onSave: (message: ChatMessage) => void
}

function MessageBubble({ message, onChartTypeChange, onSave }: MessageBubbleProps) {
  const [showSql, setShowSql] = useState(false)

  function downloadCsv(result: QueryResult) {
    const header = result.columns.join(',')
    const body = result.rows.map((row) =>
      result.columns.map((col) => {
        const val = row[col]
        if (val === null || val === undefined) return ''
        const str = String(val)
        return str.includes(',') || str.includes('"') || str.includes('\n')
          ? `"${str.replace(/"/g, '""')}"`
          : str
      }).join(',')
    ).join('\n')
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'query-results.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[75%] bg-violet-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm">
          {message.content}
        </div>
      </div>
    )
  }

  // Assistant
  if (!message.result) {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] bg-gray-800 text-gray-300 rounded-2xl rounded-tl-sm px-4 py-3 text-sm">
          {message.content}
        </div>
      </div>
    )
  }

  const { result, chartType = result.chartHint } = message

  return (
    <div className="flex justify-start w-full">
      <div className="w-full max-w-[95%] bg-gray-800/60 border border-gray-700/50 rounded-2xl rounded-tl-sm overflow-hidden">
        {/* Result header */}
        <div className="px-4 py-3 border-b border-gray-700/50 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400 font-medium">
              {result.rowCount} row{result.rowCount !== 1 ? 's' : ''}
            </span>
            <span className="text-xs text-gray-600">•</span>
            <span className="text-xs text-gray-400">{result.executionMs}ms</span>
          </div>
          <div className="flex items-center gap-2">
            <ChartTypeSwitcher
              current={chartType}
              onChange={(type) => onChartTypeChange(message.id, type)}
            />
            <button
              onClick={() => setShowSql((s) => !s)}
              className="px-2.5 py-1 rounded-md text-xs font-mono bg-gray-700 text-gray-400 hover:bg-gray-600 transition"
            >
              SQL
            </button>
            <button
              onClick={() => onSave(message)}
              className="px-2.5 py-1 rounded-md text-xs bg-gray-700 text-gray-400 hover:bg-gray-600 transition flex items-center gap-1"
            >
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
              </svg>
              Save
            </button>
            <button
              onClick={() => downloadCsv(result)}
              className="px-2.5 py-1 rounded-md text-xs bg-gray-700 text-gray-400 hover:bg-gray-600 transition flex items-center gap-1"
              title="Download as CSV"
            >
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              CSV
            </button>
          </div>
        </div>

        {/* SQL preview */}
        {showSql && (
          <div className="px-4 py-3 bg-gray-900/50 border-b border-gray-700/50">
            <pre className="text-xs text-violet-300 font-mono overflow-x-auto whitespace-pre-wrap">{result.sql}</pre>
          </div>
        )}

        {/* Chart */}
        <div className="p-4">
          <ChartRenderer columns={result.columns} rows={result.rows} chartType={chartType} />
        </div>
      </div>
    </div>
  )
}

// ── Chat page ─────────────────────────────────────────────────────────────────
export default function Chat() {
  const { user, logout } = useAuth()
  const { dbConfig, schema } = useDb()
  const navigate = useNavigate()

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [saveTarget, setSaveTarget] = useState<ChatMessage | null>(null)

  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!dbConfig || !schema) {
      navigate('/connect')
    }
  }, [dbConfig, schema, navigate])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const conversationHistory: ConversationTurn[] = messages.map((m) => ({
    role: m.role,
    content: m.result
      ? `SQL: ${m.result.sql}\nReturned ${m.result.rowCount} rows.`
      : m.content,
  }))

  async function handleSubmit(e?: FormEvent) {
    e?.preventDefault()
    const question = input.trim()
    if (!question || loading || !dbConfig) return

    setInput('')
    setError('')

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: question,
    }
    setMessages((prev) => [...prev, userMsg])
    setLoading(true)

    try {
      const { data } = await api.post<{ success: boolean; data: QueryResult; error: string | null }>(
        '/api/query',
        {
          question,
          history: conversationHistory.slice(-6),
          dbConfig,
        }
      )

      if (!data.success) throw new Error(data.error ?? 'Query failed')

      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: question,
        result: data.data,
        chartType: data.data.chartHint,
      }
      setMessages((prev) => [...prev, assistantMsg])
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Query failed'
      if (msg.includes('API_KEY_INVALID') || msg.includes('401') || msg.toLowerCase().includes('invalid api key')) {
        msg = 'Invalid Gemini API key — please update it on the Connect page.'
      } else if (msg.includes('statement_timeout') || msg.toLowerCase().includes('timed out') || msg.toLowerCase().includes('timeout')) {
        msg = 'Query timed out (10 s limit). Try a more specific question.'
      } else if (msg.includes('unsafe') || msg.includes('not permitted') || msg.includes('not allowed')) {
        msg = 'That query was blocked by the safety filter. Only SELECT queries are permitted.'
      }
      setError(msg)
      const errMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: msg,
      }
      setMessages((prev) => [...prev, errMsg])
    } finally {
      setLoading(false)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  function handleChartTypeChange(id: string, type: ChartHint) {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, chartType: type } : m))
    )
  }

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  if (!dbConfig || !schema) return null

  return (
    <div className="h-screen bg-gray-950 flex flex-col overflow-hidden">
      {/* Top nav */}
      <header className="h-14 border-b border-gray-800 flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen((o) => !o)}
            className="text-gray-400 hover:text-white transition p-1"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-violet-600 flex items-center justify-center">
              <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <span className="text-sm font-semibold text-white">QueryMind</span>
          </div>
          <span className="text-gray-600">|</span>
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded">
            {dbConfig.mode === 'demo' ? 'Demo DB' : 'Custom DB'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="text-sm text-gray-400 hover:text-white transition flex items-center gap-1.5"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
            </svg>
            Dashboards
          </Link>
          <Link to="/connect" className="text-sm text-gray-400 hover:text-white transition">
            Change DB
          </Link>
          <span className="text-xs text-gray-500">{user?.name}</span>
          <button onClick={handleLogout} className="text-xs text-gray-400 hover:text-white transition">
            Sign out
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Schema sidebar */}
        {sidebarOpen && (
          <aside className="w-64 shrink-0 border-r border-gray-800 overflow-hidden flex flex-col bg-gray-900/50">
            <SchemaExplorer schema={schema} />
          </aside>
        )}

        {/* Main chat area */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-violet-600/20 flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                  </svg>
                </div>
                <h2 className="text-lg font-semibold text-white mb-2">Ask anything about your data</h2>
                <p className="text-gray-400 text-sm mb-6">
                  Type a question in plain English and get SQL, charts, and results instantly.
                </p>
                <div className="space-y-2 w-full">
                  {[
                    'Top 5 products by total revenue',
                    'Order count by day for the past 30 days',
                    'Revenue by category this quarter vs last quarter',
                    'Average order value by customer segment',
                    'Customers with more than 10 orders who never left a review',
                  ].map((q) => (
                    <button
                      key={q}
                      onClick={() => { setInput(q); inputRef.current?.focus() }}
                      className="w-full text-left px-4 py-2.5 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-xl text-sm text-gray-300 transition"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                onChartTypeChange={handleChartTypeChange}
                onSave={setSaveTarget}
              />
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-gray-800 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2">
                  <div className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:0ms]" />
                    <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:150ms]" />
                    <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:300ms]" />
                  </div>
                  <span className="text-xs text-gray-400">Generating SQL…</span>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Input area */}
          <div className="border-t border-gray-800 px-4 py-4 bg-gray-900/30">
            {error && (
              <p className="text-red-400 text-xs mb-2 px-1">{error}</p>
            )}
            <form onSubmit={handleSubmit} className="flex gap-3 items-end">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                placeholder="Ask a question about your data…"
                className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white placeholder-gray-500 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition max-h-36 overflow-y-auto"
                style={{ height: 'auto' }}
                onInput={(e) => {
                  const t = e.currentTarget
                  t.style.height = 'auto'
                  t.style.height = `${t.scrollHeight}px`
                }}
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="shrink-0 w-10 h-10 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl flex items-center justify-center transition"
              >
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            </form>
            <p className="text-xs text-gray-600 mt-2 text-center">Enter to send · Shift+Enter for new line</p>
          </div>
        </main>
      </div>

      {/* Save modal */}
      {saveTarget && saveTarget.result && (
        <SaveModal
          result={saveTarget.result}
          question={saveTarget.content}
          chartType={saveTarget.chartType ?? saveTarget.result.chartHint}
          onClose={() => setSaveTarget(null)}
        />
      )}
    </div>
  )
}
