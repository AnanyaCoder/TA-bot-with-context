import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { api } from '../api/client'
import ChatMessage from '../components/ChatMessage'

type Tab = 'users' | 'sessions' | 'analytics' | 'export'

const RUBRIC_DIMS = [
  { id: 'a1_structure', code: 'A1', label: 'Structure', max: 3 },
  { id: 'b1_curriculum_grounding', code: 'B1', label: 'Curriculum grounding', max: 3 },
  { id: 'b2_content_accuracy', code: 'B2', label: 'Content accuracy', max: 3 },
  { id: 'c1_inquiry_active_learning', code: 'C1', label: 'Inquiry & active learning', max: 3 },
  { id: 'c2_formative_assessment', code: 'C2', label: 'Formative assessment', max: 3 },
  { id: 'c3_inclusion_differentiation', code: 'C3', label: 'Inclusion & differentiation', max: 3 },
  { id: 'd1_cultural_contextual', code: 'D1', label: 'Cultural & contextual', max: 3 },
  { id: 'd2_time_classroom_fit', code: 'D2', label: 'Time & classroom fit', max: 3 },
  { id: 'e1_clarity_adaptability', code: 'E1', label: 'Clarity & adaptability', max: 3 },
]

function getBand(score: number) {
  if (score >= 23) return { label: 'Excellent', color: 'bg-green-100 text-green-700' }
  if (score >= 16) return { label: 'Good', color: 'bg-blue-100 text-blue-700' }
  if (score >= 9)  return { label: 'Acceptable', color: 'bg-yellow-100 text-yellow-700' }
  return { label: 'Poor', color: 'bg-red-100 text-red-700' }
}

export default function AdminPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>('users')

  if (!user?.is_admin) {
    return <div className="p-8 text-red-600 font-semibold text-center">⛔ Admin access required.</div>
  }

  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: 'users', label: 'Users', icon: '👥' },
    { key: 'sessions', label: 'Sessions & Feedback', icon: '📋' },
    { key: 'analytics', label: 'Analytics', icon: '📊' },
    { key: 'export', label: 'Export', icon: '📤' },
  ]

  return (
    <div className="h-full flex flex-col">
      <div className="px-6 py-4 border-b border-gray-200 bg-white shrink-0">
        <h1 className="text-xl font-bold text-gray-900">⚙️ Admin Panel</h1>
      </div>

      <div className="px-6 bg-white border-b border-gray-200 shrink-0">
        <div className="flex gap-1 -mb-px">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition ${
                tab === t.key ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6">
        {tab === 'users'     && <UsersTab />}
        {tab === 'sessions'  && <SessionsTab />}
        {tab === 'analytics' && <AnalyticsTab />}
        {tab === 'export'    && <ExportTab />}
      </div>
    </div>
  )
}

// ── Users Tab ────────────────────────────────────────────────────────────────

function UsersTab() {
  const [users, setUsers] = useState<any[]>([])
  useEffect(() => { api.getAdminUsers().then(setUsers).catch(console.error) }, [])

  return (
    <div>
      <h2 className="text-lg font-semibold mb-4">All Users ({users.length})</h2>
      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3 text-left">Email</th>
              <th className="px-4 py-3 text-left">Name</th>
              <th className="px-4 py-3 text-center">Admin</th>
              <th className="px-4 py-3 text-center">Sessions</th>
              <th className="px-4 py-3 text-center">Feedbacks</th>
              <th className="px-4 py-3 text-left">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">{u.display_name}</td>
                <td className="px-4 py-3 text-center">{u.is_admin ? '✅' : ''}</td>
                <td className="px-4 py-3 text-center">{u.session_count}</td>
                <td className="px-4 py-3 text-center">{u.feedback_count}</td>
                <td className="px-4 py-3 text-xs text-gray-400">{(u.created_at || '').slice(0, 10)}</td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400 text-sm">No users yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Sessions + Feedback Tab ───────────────────────────────────────────────────

function SessionsTab() {
  const [users, setUsers] = useState<any[]>([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [detail, setDetail] = useState<any>(null)
  const [selectedSession, setSelectedSession] = useState<any>(null)
  const [messages, setMessages] = useState<any[]>([])

  useEffect(() => { api.getAdminUsers().then(setUsers).catch(console.error) }, [])

  const loadUser = (id: string) => {
    setSelectedUserId(id)
    setDetail(null)
    setSelectedSession(null)
    setMessages([])
    if (id) api.getAdminUserDetail(id).then(setDetail).catch(console.error)
  }

  const loadSession = (session: any) => {
    setSelectedSession(session)
    setMessages([])
    if (session) {
      api.getAdminSessionMessages(selectedUserId, session.id)
        .then(setMessages).catch(console.error)
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Sessions & Feedback</h2>

      <select value={selectedUserId} onChange={(e) => loadUser(e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm w-72">
        <option value="">Select user...</option>
        {users.map((u) => <option key={u.id} value={u.id}>{u.email}</option>)}
      </select>

      {detail && (
        <div className="grid grid-cols-3 gap-4">
          {/* Session list */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Sessions ({detail.sessions.length})
            </p>
            {detail.sessions.length === 0 && <p className="text-sm text-gray-400">None yet.</p>}
            {detail.sessions.map((s: any) => {
              const fb = detail.feedbacks.find((f: any) => f.session_id === s.id)
              return (
                <button key={s.id} onClick={() => loadSession(s)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border text-sm transition ${
                    selectedSession?.id === s.id
                      ? 'border-indigo-500 bg-indigo-50'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}>
                  <p className="font-medium text-gray-800 truncate">{s.chapter || 'Session'}</p>
                  <p className="text-xs text-gray-400">{(s.board || '').replace('_', ' ')} · {(s.grade || '').replace('_', ' ')} · {s.subject}</p>
                  <p className="text-xs text-gray-400">{(s.started_at || '').slice(0, 16).replace('T', ' ')} · {s.message_count || 0} msgs</p>
                  {fb && (
                    <span className={`mt-1 inline-block text-xs px-2 py-0.5 rounded-full font-semibold ${getBand(fb.rubric_total).color}`}>
                      {fb.rubric_total}/27 · {getBand(fb.rubric_total).label}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Conversation */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Conversation</p>
            {!selectedSession && <p className="text-sm text-gray-400">Select a session.</p>}
            {messages.length > 0 && (
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {messages.map((m, i) => <ChatMessage key={i} role={m.role} content={m.content} />)}
              </div>
            )}
          </div>

          {/* Feedback detail */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Feedback</p>
            {(() => {
              if (!selectedSession) return <p className="text-sm text-gray-400">Select a session.</p>
              const fb = detail.feedbacks.find((f: any) => f.session_id === selectedSession.id)
              if (!fb) return <p className="text-sm text-gray-400">No feedback submitted yet.</p>
              const band = getBand(fb.rubric_total)
              return (
                <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
                  <div className={`px-3 py-2 rounded-lg ${band.color} flex justify-between`}>
                    <span className="font-bold">{band.label}</span>
                    <span className="font-bold">{fb.rubric_total}/27</span>
                  </div>
                  <table className="w-full text-xs">
                    <tbody>
                      {RUBRIC_DIMS.map((d) => (
                        <tr key={d.id} className="border-b border-gray-50">
                          <td className="py-1 font-bold text-gray-400 w-8">{d.code}</td>
                          <td className="py-1 text-gray-600">{d.label}</td>
                          <td className="py-1 text-right font-semibold">{fb[d.id]}/3</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="pt-2 font-bold text-purple-500">H1</td>
                        <td className="pt-2 text-gray-600">Overall impression</td>
                        <td className="pt-2 text-right font-semibold text-purple-700">{fb.h1_overall_impression}/5</td>
                      </tr>
                    </tbody>
                  </table>
                  {fb.biggest_problem && (
                    <div><p className="text-xs font-semibold text-red-600">Biggest problem</p><p className="text-xs text-gray-600 mt-0.5">{fb.biggest_problem}</p></div>
                  )}
                  {fb.what_worked_best && (
                    <div><p className="text-xs font-semibold text-green-600">What worked best</p><p className="text-xs text-gray-600 mt-0.5">{fb.what_worked_best}</p></div>
                  )}
                </div>
              )
            })()}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Analytics Tab ─────────────────────────────────────────────────────────────

function AnalyticsTab() {
  const [data, setData] = useState<any>(null)
  useEffect(() => { api.getAnalytics().then(setData).catch(console.error) }, [])

  if (!data) return <p className="text-gray-400 text-sm">Loading...</p>
  if (data.total_feedback === 0) return <p className="text-gray-400 text-sm">No feedback submitted yet.</p>

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total feedback', value: data.total_feedback },
          { label: 'Avg rubric total', value: `${data.avg_rubric_total}/27` },
          { label: 'Avg holistic (H1)', value: `${data.avg_holistic}/5` },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl border border-gray-200 p-4 text-center">
            <p className="text-2xl font-bold text-gray-900">{s.value}</p>
            <p className="text-xs text-gray-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Band distribution */}
      <div>
        <h3 className="font-semibold text-gray-900 mb-3">Performance Band Distribution</h3>
        <div className="grid grid-cols-4 gap-3">
          {Object.entries(data.band_distribution).map(([band, count]) => {
            const colors: Record<string, string> = {
              'Excellent (23-27)': 'bg-green-50 border-green-200 text-green-700',
              'Good (16-22)': 'bg-blue-50 border-blue-200 text-blue-700',
              'Acceptable (9-15)': 'bg-yellow-50 border-yellow-200 text-yellow-700',
              'Poor (0-8)': 'bg-red-50 border-red-200 text-red-700',
            }
            return (
              <div key={band} className={`rounded-xl border p-4 text-center ${colors[band] || 'bg-gray-50 border-gray-200 text-gray-700'}`}>
                <p className="text-2xl font-bold">{count as number}</p>
                <p className="text-xs mt-1">{band}</p>
              </div>
            )
          })}
        </div>
      </div>

      {/* Average by dimension */}
      <div>
        <h3 className="font-semibold text-gray-900 mb-3">Average Score by Dimension (out of 3)</h3>
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3 text-left">Code</th>
                <th className="px-4 py-3 text-left">Dimension</th>
                <th className="px-4 py-3 text-center">Avg</th>
                <th className="px-4 py-3 text-left w-40">Bar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {RUBRIC_DIMS.map((d) => {
                const avg = data.avg_by_dimension[d.id] ?? 0
                const pct = (avg / 3) * 100
                return (
                  <tr key={d.id}>
                    <td className="px-4 py-2.5 text-xs font-bold text-gray-400">{d.code}</td>
                    <td className="px-4 py-2.5 text-gray-700">{d.label}</td>
                    <td className="px-4 py-2.5 text-center font-semibold">{avg}</td>
                    <td className="px-4 py-2.5">
                      <div className="bg-gray-100 rounded-full h-2 w-full">
                        <div className="bg-indigo-500 h-2 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// ── Export Tab ────────────────────────────────────────────────────────────────

function ExportTab() {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Data Export</h2>
      <p className="text-sm text-gray-500">Downloads as JSON.</p>
      <div className="flex gap-4 flex-wrap">
        {[
          { type: 'sessions', label: 'Sessions' },
          { type: 'feedback', label: 'Feedback' },
          { type: 'users', label: 'Users' },
        ].map((item) => (
          <button key={item.type} onClick={() => api.exportData(item.type)}
            className="px-6 py-4 bg-white border border-gray-200 rounded-xl text-sm font-medium hover:bg-gray-50 transition">
            📥 {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}
