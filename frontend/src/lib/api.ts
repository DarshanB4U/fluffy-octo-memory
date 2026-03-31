import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3001',
  withCredentials: true,
})

// Attach AI API key and provider from localStorage on every request
api.interceptors.request.use((config) => {
  const aiKey = localStorage.getItem('ai_key') ?? localStorage.getItem('gemini_key')
  const aiProvider = localStorage.getItem('ai_provider') ?? 'gemini'
  if (aiKey) {
    config.headers['x-gemini-key'] = aiKey // fallback for existing backend routes that haven't been migrated
    config.headers['x-ai-key'] = aiKey
    config.headers['x-ai-provider'] = aiProvider
  }
  return config
})
