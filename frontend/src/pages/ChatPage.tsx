import { useState, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api, CurriculumSelection } from '../api/client'
import ChatMessage from '../components/ChatMessage'
import VoiceRecorder from '../components/VoiceRecorder'
import CurriculumSelector from '../components/CurriculumSelector'

interface Message {
  role: 'user' | 'assistant'
  content: string
}

type Phase = 'select' | 'chat'

export default function ChatPage() {
  const { config } = useAuth()
  const navigate = useNavigate()

  const [phase, setPhase] = useState<Phase>('select')
  const [selection, setSelection] = useState<CurriculumSelection | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [streamContent, setStreamContent] = useState('')
  const [voiceLanguage, setVoiceLanguage] = useState(config?.voice_languages?.[0] || 'English')
  const [transcribing, setTranscribing] = useState(false)
  const [startingSession, setStartingSession] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })

  const handleStartSession = async (sel: CurriculumSelection) => {
    setStartingSession(true)
    try {
      const session = await api.createSession(sel)
      setSelection(sel)
      setSessionId(session.id)
      setPhase('chat')
      setMessages([])
    } catch (e: any) {
      alert('Failed to start session: ' + e.message)
    } finally {
      setStartingSession(false)
    }
  }

  const ensureSession = useCallback(async () => sessionId, [sessionId])

  const handleSend = async () => {
    const text = input.trim()
    if (!text || streaming) return

    setInput('')
    setMessages((prev) => [...prev, { role: 'user', content: text }])
    setStreaming(true)
    setStreamContent('')

    try {
      const sid = await ensureSession()
      if (!sid) return

      let accumulated = ''
      api.sendMessageStream(
        sid, text, voiceLanguage, null,
        (chunk) => {
          accumulated += chunk
          setStreamContent(accumulated)
          scrollToBottom()
        },
        (fullContent) => {
          setMessages((prev) => [...prev, { role: 'assistant', content: fullContent }])
          setStreamContent('')
          setStreaming(false)
          scrollToBottom()
        },
        (error) => {
          setMessages((prev) => [...prev, { role: 'assistant', content: error }])
          setStreamContent('')
          setStreaming(false)
        },
      )
    } catch (e: any) {
      setMessages((prev) => [...prev, { role: 'assistant', content: `Error: ${e.message}` }])
      setStreaming(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  const handleNewSession = () => {
    setPhase('select')
    setSelection(null)
    setSessionId(null)
    setMessages([])
    setStreamContent('')
  }

  const handleVoiceRecorded = async (blob: Blob) => {
    if (!sessionId) return
    setTranscribing(true)
    try {
      const result = await api.transcribeAudio(blob, sessionId, voiceLanguage)
      setInput((prev) => (prev ? prev + '\n' + result.transcript : result.transcript))
      textareaRef.current?.focus()
    } catch (e) {
      console.error('Transcription failed:', e)
    } finally {
      setTranscribing(false)
    }
  }

  // ── Selection phase ────────────────────────────────────────────────────
  if (phase === 'select') {
    return (
      <div className="max-w-xl mx-auto p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Create a Lesson Plan</h1>
          <p className="text-sm text-gray-500 mt-1">Select the chapter from your textbook to get started.</p>
        </div>
        <CurriculumSelector onStart={handleStartSession} loading={startingSession} />
      </div>
    )
  }

  // ── Chat phase ─────────────────────────────────────────────────────────
  return (
    <div className="flex h-full">
      {/* Sidebar */}
      <div className="w-64 border-r border-gray-200 bg-white flex flex-col p-4 space-y-4 overflow-y-auto shrink-0">
        {/* Context badge */}
        {selection && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-1">
            <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">Context Loaded</p>
            <p className="text-xs text-emerald-800 font-medium">{selection.board.replace('_', ' ')} · {selection.grade.replace('_', ' ')}</p>
            <p className="text-xs text-emerald-800">{selection.subject}</p>
            <p className="text-xs text-emerald-700 font-medium truncate" title={selection.chapter}>{selection.chapter}</p>
            {selection.period_minutes && (
              <p className="text-xs text-emerald-600">{selection.period_minutes} min · {selection.class_size ? `${selection.class_size} students` : ''}</p>
            )}
            {selection.medium_of_instruction && (
              <p className="text-xs text-emerald-600">{selection.medium_of_instruction} medium</p>
            )}
          </div>
        )}

        {/* Voice language */}
        {config?.features?.voice_input && (
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Voice Language</label>
            <select value={voiceLanguage} onChange={(e) => setVoiceLanguage(e.target.value)}
              className="w-full px-2 py-2 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 outline-none bg-white">
              {(config.voice_languages || []).map((lang: string) => (
                <option key={lang} value={lang}>{lang}</option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-2 pt-2">
          <button onClick={() => navigate('/feedback', { state: { sessionId, selection } })}
            className="w-full px-3 py-2.5 bg-indigo-50 text-indigo-700 rounded-lg text-sm font-medium hover:bg-indigo-100 transition">
            Rate this lesson plan
          </button>
          <button onClick={handleNewSession}
            className="w-full px-3 py-2.5 bg-gray-50 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-100 transition">
            New chapter
          </button>
        </div>

        <div className="pt-2">
          <p className="text-xs text-gray-400">Start by asking: "Generate a lesson plan for this chapter."</p>
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="px-6 py-3 border-b border-gray-200 bg-white shrink-0">
          <h2 className="text-sm font-semibold text-gray-900 truncate">
            {selection?.chapter || 'Lesson Plan Chat'}
          </h2>
          <p className="text-xs text-gray-400">{messages.length} messages</p>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {messages.length === 0 && !streamContent && (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-3">
              <div className="text-4xl">📚</div>
              <p className="text-gray-500 text-sm max-w-xs">
                Chapter loaded! Ask me to generate a lesson plan, suggest activities, or modify timing.
              </p>
              <div className="flex flex-wrap gap-2 justify-center mt-2">
                {[
                  'Generate a lesson plan for this chapter',
                  'Suggest an inquiry-based hook activity',
                  'Create a formative assessment checkpoint',
                ].map((suggestion) => (
                  <button key={suggestion} onClick={() => setInput(suggestion)}
                    className="px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-full text-xs hover:bg-indigo-100 transition">
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((msg, i) => (
            <ChatMessage key={i} role={msg.role} content={msg.content} />
          ))}
          {streamContent && <ChatMessage role="assistant" content={streamContent} />}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="px-6 py-4 border-t border-gray-200 bg-white shrink-0">
          <div className="flex gap-2 items-end">
            {config?.features?.voice_input && (
              <VoiceRecorder onRecorded={handleVoiceRecorded} disabled={streaming || transcribing} />
            )}
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={transcribing ? 'Transcribing...' : 'Ask for a lesson plan... (Shift+Enter for newline)'}
              disabled={transcribing}
              rows={2}
              className="flex-1 px-4 py-3 border border-gray-300 rounded-xl resize-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm disabled:bg-gray-50"
            />
            <button onClick={handleSend} disabled={!input.trim() || streaming}
              className="px-5 py-3 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition disabled:opacity-50 disabled:cursor-not-allowed text-sm">
              {streaming ? '...' : 'Send'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
