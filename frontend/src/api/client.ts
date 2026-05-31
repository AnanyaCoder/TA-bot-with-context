const API_BASE = '/api'

export interface CurriculumSelection {
  board: string
  grade: string
  subject: string
  book: string
  chapter: string
  class_size?: number | null
  period_minutes?: number | null
  medium_of_instruction?: string | null
}

function getToken(): string | null {
  return localStorage.getItem('token')
}

function authHeaders(): Record<string, string> {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(options.headers || {}),
    },
  })
  if (res.status === 401) {
    localStorage.removeItem('token')
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || 'Request failed')
  }
  return res.json()
}

// Auth
export const api = {
  getConfig: () => request<any>('/config'),
  getGoogleAuthUrl: () => request<{ auth_url: string }>('/auth/google'),
  devLogin: (email: string, name: string) =>
    request<{ token: string; user: any }>('/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify({ email, name }),
    }),
  register: (data: { email: string; password: string; name: string; language?: string }) =>
    request<{ token: string; user: any }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  emailLogin: (email: string, password: string) =>
    request<{ token: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  getMe: () => request<any>('/auth/me'),

  // Curriculum
  getCurriculumCatalog: () => request<any[]>('/curriculum/catalog'),
  getCurriculumIndex: () => request<any>('/curriculum/index'),

  // Chat
  createSession: (selection: CurriculumSelection) =>
    request<any>('/chat/sessions', {
      method: 'POST',
      body: JSON.stringify(selection),
    }),
  listSessions: () => request<any[]>('/chat/sessions'),
  getSessionMessages: (sessionId: string) =>
    request<any[]>(`/chat/sessions/${sessionId}/messages`),
  endSession: (sessionId: string) =>
    request<any>(`/chat/sessions/${sessionId}/end`, { method: 'POST' }),

  // Send message with SSE streaming
  sendMessageStream: (
    sessionId: string,
    content: string,
    language?: string | null,
    audioPath?: string | null,
    onChunk?: (chunk: string) => void,
    onDone?: (fullContent: string, latencyMs?: number) => void,
    onError?: (error: string) => void,
  ) => {
    const controller = new AbortController()
    fetch(`${API_BASE}/chat/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({
        session_id: sessionId,
        content,
        language,
        audio_path: audioPath,
      }),
      signal: controller.signal,
    }).then(async (res) => {
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Request failed' }))
        onError?.(err.detail || 'Request failed')
        return
      }

      const contentType = res.headers.get('content-type') || ''
      const isSSE = contentType.includes('text/event-stream') || contentType.includes('text/plain')

      if (isSSE || res.body) {
        const reader = res.body!.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let detectedSSE = isSSE

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          const text = decoder.decode(value, { stream: true })

          // Auto-detect SSE from body if content-type was ambiguous
          if (!detectedSSE) {
            if (text.startsWith('data: ')) {
              detectedSSE = true
            } else {
              // Not SSE — fall back to JSON
              const data = JSON.parse(buffer + text)
              if (data.error) {
                onError?.(data.content)
              } else {
                onDone?.(data.content, data.latency_ms)
              }
              return
            }
          }

          buffer += text
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6))
                if (data.type === 'chunk') {
                  onChunk?.(data.content)
                } else if (data.type === 'done') {
                  onDone?.(data.content, data.latency_ms)
                } else if (data.type === 'error') {
                  onError?.(data.content)
                }
              } catch {}
            }
          }
        }
      }
    }).catch((err) => {
      if (err.name !== 'AbortError') {
        onError?.(err.message)
      }
    })

    return controller
  },

  // Voice
  transcribeAudio: async (audio: Blob, sessionId: string, language: string) => {
    const formData = new FormData()
    formData.append('audio', audio, 'recording.wav')
    formData.append('session_id', sessionId)
    formData.append('language', language)

    const res = await fetch(`${API_BASE}/chat/voice/transcribe`, {
      method: 'POST',
      headers: authHeaders(),
      body: formData,
    })
    if (!res.ok) throw new Error('Transcription failed')
    return res.json() as Promise<{ transcript: string; audio_path: string }>
  },

  // Feedback
  submitFeedback: (data: any) =>
    request<any>('/feedback', { method: 'POST', body: JSON.stringify(data) }),
  getSessionFeedback: (sessionId: string) =>
    request<any[]>(`/feedback/session/${sessionId}`),

  // Admin
  getAdminUsers: () => request<any[]>('/admin/users'),
  getAdminUserDetail: (userId: string) => request<any>(`/admin/users/${userId}`),
  getAdminSessionMessages: (userId: string, sessionId: string) =>
    request<any[]>(`/admin/users/${userId}/sessions/${sessionId}/messages`),
  getAnalytics: () => request<any>('/admin/analytics'),
  exportData: (type: string) => {
    const token = getToken()
    window.open(`${API_BASE}/admin/export/${type}?token=${token}`, '_blank')
  },
}
