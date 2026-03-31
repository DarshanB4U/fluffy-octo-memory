import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { DbProvider } from './context/DbContext'
import Chat from './pages/Chat'
import Connect from './pages/Connect'
import DashboardPage from './pages/Dashboard'
import Login from './pages/Login'
import Register from './pages/Register'
import SharedDashboard from './pages/SharedDashboard'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DbProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/share/:id" element={<SharedDashboard />} />
            <Route path="/connect" element={<ProtectedRoute><Connect /></ProtectedRoute>} />
            <Route path="/chat" element={<ProtectedRoute><Chat /></ProtectedRoute>} />
            <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
            <Route path="/" element={<Navigate to="/connect" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </DbProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
