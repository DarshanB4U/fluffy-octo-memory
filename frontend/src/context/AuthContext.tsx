import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '../lib/api'
import type { User } from '../lib/types'

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  geminiKey: string
  setGeminiKey: (key: string) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [geminiKey, setGeminiKeyState] = useState<string>(
    () => localStorage.getItem('gemini_key') ?? ''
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
    const { data } = await api.post<{ success: boolean; data: User; error: string | null }>(
      '/api/auth/login',
      { email, password }
    )
    if (!data.success) throw new Error(data.error ?? 'Login failed')
    setUser(data.data)
  }

  async function logout() {
    await api.post('/api/auth/logout')
    setUser(null)
  }

  function setGeminiKey(key: string) {
    localStorage.setItem('gemini_key', key)
    setGeminiKeyState(key)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, geminiKey, setGeminiKey }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
