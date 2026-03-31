import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useDb } from '../context/DbContext'
import type { Schema } from '../lib/types'

export default function Connect() {
  const { user, logout, aiProvider, setAiProvider, aiKey, setAiKey } = useAuth()
  const { setConnection } = useDb()
  const navigate = useNavigate()

  const [mode, setMode] = useState<'demo' | 'custom'>('demo')
  const [connectionString, setConnectionString] = useState('')
  const [providerInput, setProviderInput] = useState(aiProvider)
  const [aiInput, setAiInput] = useState(aiKey)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleConnect(e: FormEvent) {
    e.preventDefault()
    setError('')

    if (!aiInput.trim()) {
      setError('An API key is required')
      return
    }

    setAiProvider(providerInput)
    setAiKey(aiInput.trim())
    setLoading(true)

    try {
      const body = mode === 'demo'
        ? { mode: 'demo' }
        : { mode: 'custom', connectionString: connectionString.trim() }

      const { data } = await api.post<{
        success: boolean
        data: { schema: Schema; schemaStr: string; mode: string; connectionString?: string }
        error: string | null
      }>('/api/connect', body)

      if (!data.success) throw new Error(data.error ?? 'Connection failed')

      setConnection(
        { mode, connectionString: mode === 'custom' ? connectionString.trim() : undefined },
        data.data.schema,
        data.data.schemaStr,
      )
      navigate('/chat')
    } catch (err: any) {
      let msg = 'Connection failed'

      // Extract error message from axios response or Error object
      if (err?.response?.data?.error) {
        msg = err.response.data.error
      } else if (err instanceof Error) {
        msg = err.message
      }

      // Friendly error rewrites
      if (msg.includes('API_KEY_INVALID') || msg.includes('401') || msg.toLowerCase().includes('api key')) {
        msg = 'Invalid API key. Please check your token and provider.'
      } else if (msg.includes('ECONNREFUSED') || msg.toLowerCase().includes('network error')) {
        msg = 'Cannot reach the server. Make sure the backend is running.'
      } else if (msg.includes('ETIMEDOUT') || msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('timed out')) {
        msg = 'Database connection timed out. The database server may be sleeping — please try again in a few seconds.'
      } else if (msg.toLowerCase().includes('password authentication') || msg.toLowerCase().includes('does not exist')) {
        msg = 'Database authentication failed — check your username, password, and database name.'
      } else if (msg.includes('status code 400') || msg.includes('status code 500')) {
        msg = 'Server error — please check the backend logs for details.'
      }
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-violet-600 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <span className="text-lg font-semibold text-white">QueryMind</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-400">{user?.name}</span>
            <button
              onClick={handleLogout}
              className="text-sm text-gray-400 hover:text-white transition"
            >
              Sign out
            </button>
          </div>
        </div>

        <div className="bg-gray-900 rounded-2xl border border-gray-800 p-8">
          <h1 className="text-xl font-bold text-white mb-1">Connect a database</h1>
          <p className="text-gray-400 text-sm mb-6">Choose a database to start asking questions</p>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg px-4 py-3 mb-5">
              {error}
            </div>
          )}

          <form onSubmit={handleConnect} className="space-y-5">
            {/* AI Provider */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">
                AI Provider
              </label>
              <select
                value={providerInput}
                onChange={(e) => setProviderInput(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3.5 py-2.5 text-white text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition"
              >
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI (ChatGPT)</option>
                <option value="openrouter">OpenRouter</option>
              </select>
            </div>

            {/* AI Key */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">
                API Key
              </label>
              <input
                type="password"
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder={providerInput === 'gemini' ? 'AIza…' : providerInput === 'openai' ? 'sk-…' : 'sk-or-v1-…'}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3.5 py-2.5 text-white placeholder-gray-500 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition"
              />
              <p className="text-xs text-gray-500 mt-1">Stored in your browser and sent only with your requests. It is not persisted server-side.</p>
            </div>

            {/* Mode toggle */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Database</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('demo')}
                  className={`rounded-lg border px-4 py-3 text-sm font-medium transition text-left ${
                    mode === 'demo'
                      ? 'bg-violet-600/20 border-violet-500 text-violet-300'
                      : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-500'
                  }`}
                >
                  <div className="font-semibold mb-0.5">Demo database</div>
                  <div className="text-xs opacity-70 leading-relaxed">
                    600 customers · 80 products<br />
                    10,500+ orders · 8 categories
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('custom')}
                  className={`rounded-lg border px-4 py-3 text-sm font-medium transition text-left ${
                    mode === 'custom'
                      ? 'bg-violet-600/20 border-violet-500 text-violet-300'
                      : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-500'
                  }`}
                >
                  <div className="font-semibold mb-0.5">Your database</div>
                  <div className="text-xs opacity-70">Connect with a PostgreSQL URL</div>
                </button>
              </div>
            </div>

            {/* Custom connection string */}
            {mode === 'custom' && (
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">
                  Connection String
                </label>
                <input
                  type="text"
                  value={connectionString}
                  onChange={(e) => setConnectionString(e.target.value)}
                  required
                  placeholder="postgresql://user:password@host:5432/dbname"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3.5 py-2.5 text-white placeholder-gray-500 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg py-2.5 text-sm transition flex items-center justify-center gap-2"
            >
              {loading && <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />}
              {loading ? 'Connecting…' : 'Connect & analyze schema'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
