import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '../lib/api'
import type { User } from '../lib/types'

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  aiProvider: string
  setAiProvider: (provider: string) => void
  aiKey: string
  setAiKey: (key: string) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [aiProvider, setAiProviderState] = useState<string>(
    () => localStorage.getItem('ai_provider') ?? 'gemini'
  )
  const [aiKey, setAiKeyState] = useState<string>(
    () => localStorage.getItem('ai_key') ?? localStorage.getItem('gemini_key') ?? ''
  )

  useEffect(() => {
    api.get<{ success: boolean; data: User | null }>('/api/auth/me')
      .then(({ data }) => {
        if (data.success) setUser(data.data)
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  async function login(email: string, password: string) {
    try {
      const { data } = await api.post<{ success: boolean; data: User; error: string | null }>(
        '/api/auth/login',
        { email, password }
      )
      if (!data.success) throw new Error(data.error ?? 'Login failed')
      setUser(data.data)
    } catch (err: any) {
      const msg = err?.response?.data?.error ?? (err instanceof Error ? err.message : 'Login failed')
      throw new Error(msg)
    }
  }

  async function logout() {
    await api.post('/api/auth/logout')
    setUser(null)
  }

  function setAiProvider(provider: string) {
    localStorage.setItem('ai_provider', provider)
    setAiProviderState(provider)
  }

  function setAiKey(key: string) {
    localStorage.setItem('ai_key', key)
    setAiKeyState(key)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, aiProvider, setAiProvider, aiKey, setAiKey }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
