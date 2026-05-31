import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function AuthCallback() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { login } = useAuth()

  useEffect(() => {
    const token = params.get('token')
    const error = params.get('error')

    if (token) {
      login(token).then(() => navigate('/', { replace: true }))
    } else {
      console.error('Auth callback error:', error)
      navigate('/login', { replace: true })
    }
  }, [params, login, navigate])

  return (
    <div className="flex items-center justify-center h-screen">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      <span className="ml-3 text-gray-600">Signing in...</span>
    </div>
  )
}
