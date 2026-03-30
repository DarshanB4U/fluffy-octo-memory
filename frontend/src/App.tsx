import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { DbProvider } from './context/DbContext'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import Register from './pages/Register'
import Connect from './pages/Connect'
import Chat from './pages/Chat'
import DashboardPage from './pages/Dashboard'
import SharedDashboard from './pages/SharedDashboard'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DbProvider>
          <Routes>
            {/* Public */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/share/:id" element={<SharedDashboard />} />

            {/* Protected */}
            <Route
              path="/connect"
              element={<ProtectedRoute><Connect /></ProtectedRoute>}
            />
            <Route
              path="/chat"
              element={<ProtectedRoute><Chat /></ProtectedRoute>}
            />
            <Route
              path="/dashboard"
              element={<ProtectedRoute><DashboardPage /></ProtectedRoute>}
            />

            {/* Default redirect */}
            <Route path="/" element={<Navigate to="/connect" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </DbProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
