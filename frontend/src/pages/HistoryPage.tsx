import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import ChatMessage from '../components/ChatMessage'

const RUBRIC_DIMS = [
  { id: 'a1_structure', code: 'A1', label: 'Structure' },
  { id: 'b1_curriculum_grounding', code: 'B1', label: 'Curriculum grounding' },
  { id: 'b2_content_accuracy', code: 'B2', label: 'Content accuracy' },
  { id: 'c1_inquiry_active_learning', code: 'C1', label: 'Inquiry & active learning' },
  { id: 'c2_formative_assessment', code: 'C2', label: 'Formative assessment' },
  { id: 'c3_inclusion_differentiation', code: 'C3', label: 'Inclusion & differentiation' },
  { id: 'd1_cultural_contextual', code: 'D1', label: 'Cultural & contextual' },
  { id: 'd2_time_classroom_fit', code: 'D2', label: 'Time & classroom fit' },
  { id: 'e1_clarity_adaptability', code: 'E1', label: 'Clarity & adaptability' },
]

function getBand(score: number) {
  if (score >= 23) return { label: 'Excellent', color: 'bg-green-100 text-green-700 border-green-200' }
  if (score >= 16) return { label: 'Good', color: 'bg-blue-100 text-blue-700 border-blue-200' }
  if (score >= 9)  return { label: 'Acceptable', color: 'bg-yellow-100 text-yellow-700 border-yellow-200' }
  return { label: 'Poor', color: 'bg-red-100 text-red-700 border-red-200' }
}

function fmt(ts: string) {
  return (ts || '').slice(0, 16).replace('T', ' ')
}

export default function HistoryPage() {
  const navigate = useNavigate()
  const [sessions, setSessions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<any>(null)
  const [messages, setMessages] = useState<any[]>([])
  const [feedback, setFeedback] = useState<any>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  useEffect(() => {
    api.listSessions()
      .then(setSessions)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const openSession = async (session: any) => {
    if (selected?.id === session.id) {
      setSelected(null)
      return
    }
    setSelected(session)
    setMessages([])
    setFeedback(null)
    setLoadingDetail(true)
    try {
      const [msgs, fbs] = await Promise.all([
        api.getSessionMessages(session.id),
        api.getSessionFeedback(session.id),
      ])
      setMessages(msgs)
      setFeedback(fbs[0] || null)
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingDetail(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">My Sessions</h1>
        <p className="text-sm text-gray-500 mt-1">
          {sessions.length} session{sessions.length !== 1 ? 's' : ''} · click any row to view conversation and feedback
        </p>
      </div>

      {sessions.length === 0 && (
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-10 text-center text-gray-400">
          No sessions yet. Start by selecting a chapter on the Lesson Planner page.
        </div>
      )}

      <div className="space-y-3">
        {sessions.map((session) => {
          const isOpen = selected?.id === session.id
          return (
            <div key={session.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              {/* Session row */}
              <button
                onClick={() => openSession(session)}
                className="w-full text-left px-5 py-4 flex items-center gap-4 hover:bg-gray-50 transition"
              >
                {/* Chapter info */}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 truncate">{session.chapter || 'Untitled session'}</p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <span className="text-xs text-gray-500">
                      {(session.board || '').replace('_', ' ')} · {(session.grade || '').replace('_', ' ')} · {session.subject}
                    </span>
                    {session.period_minutes && (
                      <span className="text-xs text-gray-400">{session.period_minutes} min</span>
                    )}
                    {session.medium_of_instruction && (
                      <span className="text-xs text-gray-400">{session.medium_of_instruction}</span>
                    )}
                  </div>
                </div>

                {/* Meta */}
                <div className="shrink-0 text-right space-y-0.5">
                  <p className="text-xs text-gray-400">{fmt(session.started_at)}</p>
                  <p className="text-xs text-gray-400">{session.message_count || 0} messages</p>
                </div>

                {/* Feedback badge (if rated) */}
                <FeedbackBadge sessionId={session.id} />

                {/* Chevron */}
                <svg className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {/* Expanded detail */}
              {isOpen && (
                <div className="border-t border-gray-200">
                  {loadingDetail ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600" />
                    </div>
                  ) : (
                    <div className="grid grid-cols-5 divide-x divide-gray-100">
                      {/* Conversation — 3 cols */}
                      <div className="col-span-3 p-4 space-y-3 max-h-[480px] overflow-y-auto">
                        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Conversation</p>
                        {messages.length === 0
                          ? <p className="text-sm text-gray-400">No messages recorded.</p>
                          : messages.map((m, i) => <ChatMessage key={i} role={m.role} content={m.content} />)
                        }
                      </div>

                      {/* Feedback — 2 cols */}
                      <div className="col-span-2 p-4 space-y-3">
                        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Your Feedback</p>
                        {!feedback ? (
                          <div className="space-y-3">
                            <p className="text-sm text-gray-400">You haven't rated this session yet.</p>
                            <button
                              onClick={() => navigate('/feedback', {
                                state: {
                                  sessionId: selected.id,
                                  selection: {
                                    board: selected.board,
                                    grade: selected.grade,
                                    subject: selected.subject,
                                    book: selected.book,
                                    chapter: selected.chapter,
                                  },
                                },
                              })}
                              className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                            >
                              Rate this session
                            </button>
                          </div>
                        ) : (
                          <FeedbackDetail feedback={feedback} />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Feedback badge — fetched per session ──────────────────────────────────────

function FeedbackBadge({ sessionId }: { sessionId: string }) {
  const [fb, setFb] = useState<any>(null)

  useEffect(() => {
    api.getSessionFeedback(sessionId)
      .then((fbs) => setFb(fbs[0] || null))
      .catch(() => {})
  }, [sessionId])

  if (!fb) return <div className="w-20 shrink-0" />
  const band = getBand(fb.rubric_total)
  return (
    <div className={`shrink-0 px-3 py-1 rounded-full border text-xs font-semibold ${band.color}`}>
      {fb.rubric_total}/27 · {band.label}
    </div>
  )
}

// ── Feedback detail panel ─────────────────────────────────────────────────────

function FeedbackDetail({ feedback: fb }: { feedback: any }) {
  const band = getBand(fb.rubric_total)
  return (
    <div className="space-y-3">
      {/* Band */}
      <div className={`px-3 py-2 rounded-lg border flex justify-between items-center ${band.color}`}>
        <span className="font-bold">{band.label}</span>
        <span className="font-black text-lg">{fb.rubric_total}/27</span>
      </div>

      {/* Scores */}
      <table className="w-full text-xs">
        <tbody>
          {RUBRIC_DIMS.map((d) => {
            const score = fb[d.id] ?? '—'
            const bar = typeof score === 'number' ? (score / 3) * 100 : 0
            return (
              <tr key={d.id} className="border-b border-gray-50">
                <td className="py-1.5 font-bold text-gray-400 w-7">{d.code}</td>
                <td className="py-1.5 text-gray-600 pr-2">{d.label}</td>
                <td className="py-1.5 font-semibold text-gray-800 w-8 text-right">{score}/3</td>
                <td className="py-1.5 pl-2 w-16">
                  <div className="bg-gray-100 rounded-full h-1.5">
                    <div className="bg-indigo-400 h-1.5 rounded-full" style={{ width: `${bar}%` }} />
                  </div>
                </td>
              </tr>
            )
          })}
          <tr>
            <td className="pt-2 font-bold text-purple-500">H1</td>
            <td className="pt-2 text-gray-600">Overall impression</td>
            <td className="pt-2 font-semibold text-purple-700 text-right">{fb.h1_overall_impression}/5</td>
            <td />
          </tr>
        </tbody>
      </table>

      {/* Open text */}
      {fb.biggest_problem && (
        <div className="bg-red-50 rounded-lg p-2.5">
          <p className="text-xs font-semibold text-red-600 mb-0.5">Biggest problem</p>
          <p className="text-xs text-gray-700">{fb.biggest_problem}</p>
        </div>
      )}
      {fb.what_worked_best && (
        <div className="bg-green-50 rounded-lg p-2.5">
          <p className="text-xs font-semibold text-green-600 mb-0.5">What worked best</p>
          <p className="text-xs text-gray-700">{fb.what_worked_best}</p>
        </div>
      )}

      <p className="text-xs text-gray-400">Submitted {fmt(fb.submitted_at)}</p>
    </div>
  )
}
