import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3001',
  withCredentials: true,
})

// Attach Gemini API key from localStorage on every request
api.interceptors.request.use((config) => {
  const geminiKey = localStorage.getItem('gemini_key')
  if (geminiKey) {
    config.headers['x-gemini-key'] = geminiKey
  }
  return config
})
