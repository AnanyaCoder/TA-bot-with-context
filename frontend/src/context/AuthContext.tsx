import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { api } from '../api/client'

interface User {
  id: string
  email: string
  display_name: string
  avatar_url: string | null
  is_admin: boolean
}

interface AppConfig {
  app_title: string
  features: {
    voice_input: boolean
    voice_output: boolean
    admin_panel: boolean
    prompt_diff_viewer: boolean
    auto_improve_on_feedback: boolean
    dev_login: boolean
  }
  voice_languages: string[]
  max_messages_per_session: number
  auth_method: 'google' | 'email_password'
  google_oauth_configured: boolean
}

interface AuthContextType {
  user: User | null
  config: AppConfig | null
  loading: boolean
  login: (token: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchUser = useCallback(async () => {
    try {
      const me = await api.getMe()
      setUser(me)
    } catch {
      localStorage.removeItem('token')
      setUser(null)
    }
  }, [])

  useEffect(() => {
    const init = async () => {
      try {
        const cfg = await api.getConfig()
        setConfig(cfg)
      } catch (e) {
        console.error('Failed to load config', e)
      }

      const token = localStorage.getItem('token')
      if (token) {
        await fetchUser()
      }
      setLoading(false)
    }
    init()
  }, [fetchUser])

  const login = async (token: string) => {
    localStorage.setItem('token', token)
    await fetchUser()
  }

  const logout = () => {
    localStorage.removeItem('token')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, config, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
