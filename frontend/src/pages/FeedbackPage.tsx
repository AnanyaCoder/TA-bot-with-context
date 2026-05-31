import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { api } from '../api/client'

// ── Rubric definition ─────────────────────────────────────────────────────────

const SECTIONS = [
  {
    id: 'A',
    title: 'Structure',
    subtitle: 'Are all required sections present?',
    note: 'Need not judge quality — just presence. Quality is judged in Sections B–E.',
    maxScore: 3,
    dimensions: [
      {
        id: 'a1_structure',
        code: 'A1',
        title: 'Lesson structure & completeness',
        ncf: 'A1, A2 · TW-2',
        levels: [
          { score: 3, label: 'All key sections present and clearly organised: objective, prerequisites, activities, formative check, and learning outcome.' },
          { score: 2, label: 'Most sections present or unclear.' },
          { score: 1, label: 'Several sections missing.' },
          { score: 0, label: 'No clear structure. Missing most or all standard sections.' },
        ],
      },
    ],
  },
  {
    id: 'B',
    title: 'Curriculum & Content',
    subtitle: 'Is the content accurate, textbook-aligned, and example-rich?',
    note: 'Check whether the lesson plan uses the right content — textbook, accurate subject knowledge, and examples students will actually connect with.',
    maxScore: 6,
    dimensions: [
      {
        id: 'b1_curriculum_grounding',
        code: 'B1',
        title: 'Curriculum grounding',
        ncf: 'A1, A3 · TW-1, TW-2',
        levels: [
          { score: 3, label: 'Fully aligned with the prescribed textbook/syllabus; clear curriculum grounding throughout.' },
          { score: 2, label: 'Mostly aligned with minor gaps.' },
          { score: 1, label: 'Some curriculum relevance, but grounding is weak or incomplete.' },
          { score: 0, label: 'Not aligned with the prescribed curriculum; appears generic or internet-sourced.' },
        ],
      },
      {
        id: 'b2_content_accuracy',
        code: 'B2',
        title: 'Content accuracy & example quality',
        ncf: 'A1, A6 · TW-2, TW-4',
        levels: [
          { score: 3, label: 'All content factually accurate, with clear and meaningful examples appropriate for the grade level.' },
          { score: 2, label: 'Content mostly accurate with generally relevant examples.' },
          { score: 1, label: 'Minor factual inaccuracies; examples are generic or weak.' },
          { score: 0, label: 'Significant factual errors or absence of meaningful examples; likely to confuse students.' },
        ],
      },
    ],
  },
  {
    id: 'C',
    title: 'Pedagogy',
    subtitle: 'Would this actually teach or just inform?',
    note: "Check whether the lesson is designed to get students thinking — or just another 'teacher talks, students listen' plan.",
    maxScore: 9,
    dimensions: [
      {
        id: 'c1_inquiry_active_learning',
        code: 'C1',
        title: 'Inquiry & active learning',
        ncf: 'B1, B4, B8 · TW-2, TW-3',
        levels: [
          { score: 3, label: 'Students actively explore, discuss, and discover concepts.' },
          { score: 2, label: 'Some active learning, but mostly teacher-led.' },
          { score: 1, label: 'Mostly lecture-based with limited student participation.' },
          { score: 0, label: 'Fully passive teaching; teacher tells, students copy. No active learning.' },
        ],
      },
      {
        id: 'c2_formative_assessment',
        code: 'C2',
        title: 'Formative assessment',
        ncf: 'J1, J2, J3 · TW-2, TW-4',
        levels: [
          { score: 3, label: 'Understanding checks are integrated throughout the lesson.' },
          { score: 2, label: 'At least one understanding check is included.' },
          { score: 1, label: 'Assessment appears only at the end.' },
          { score: 0, label: 'No mechanism to check whether students understood during the lesson.' },
        ],
      },
      {
        id: 'c3_inclusion_differentiation',
        code: 'C3',
        title: 'Inclusion & differentiation',
        ncf: 'C1, C3, I1 · TW-7',
        levels: [
          { score: 3, label: 'Clear support for different learner needs with specific adaptations.' },
          { score: 2, label: 'Differentiation mentioned but not detailed.' },
          { score: 1, label: 'Mostly one-size-fits-all with minimal inclusion support.' },
          { score: 0, label: 'No consideration for diverse learners.' },
        ],
      },
    ],
  },
  {
    id: 'D',
    title: 'Context & Culture',
    subtitle: 'Does this lesson plan fit your classroom, your students, and your teaching context?',
    note: 'Check whether the plan was written for an Indian classroom — not just translated from somewhere else.',
    maxScore: 6,
    dimensions: [
      {
        id: 'd1_cultural_contextual',
        code: 'D1',
        title: 'Cultural & contextual grounding',
        ncf: 'E2, E3, E4 · TW-2, TW-7',
        levels: [
          { score: 3, label: "Examples feel natural and relatable to students' everyday context." },
          { score: 2, label: 'Some local/contextual examples included.' },
          { score: 1, label: 'Mostly generic examples with limited local relevance.' },
          { score: 0, label: "Culturally alien examples; context feels unfamiliar or disconnected from students' reality." },
        ],
      },
      {
        id: 'd2_time_classroom_fit',
        code: 'D2',
        title: 'Time & classroom fit',
        ncf: 'A6, C1 · TW-2',
        levels: [
          { score: 3, label: 'Realistic and well-suited for the classroom context.' },
          { score: 2, label: 'Mostly suitable with minor practical issues.' },
          { score: 1, label: 'Several classroom constraints ignored.' },
          { score: 0, label: 'Unrealistic for the stated classroom setting.' },
        ],
      },
    ],
  },
  {
    id: 'E',
    title: 'Usability',
    subtitle: 'Can a teacher pick this up and use it?',
    note: 'Check whether the plan is written for a teacher.',
    maxScore: 3,
    dimensions: [
      {
        id: 'e1_clarity_adaptability',
        code: 'E1',
        title: 'Clarity & adaptability',
        ncf: 'D4, D5 · TW-2, TW-8',
        levels: [
          { score: 3, label: 'Clear, practical, and easy to adapt for the classroom.' },
          { score: 2, label: 'Mostly clear and usable with minor edits needed.' },
          { score: 1, label: 'Difficult to follow or too rigid for easy adaptation.' },
          { score: 0, label: 'Confusing, impractical, or ignores teacher judgment.' },
        ],
      },
    ],
  },
]

const HOLISTIC_LEVELS = [
  { score: 5, label: 'Yes, with little or no changes. Genuinely good work.' },
  { score: 4, label: 'Yes, with minor edits.' },
  { score: 3, label: 'Maybe, needs significant rework.' },
  { score: 2, label: 'Unlikely, too many problems.' },
  { score: 1, label: 'No, would not use or recommend.' },
]

const RUBRIC_DIMS = SECTIONS.flatMap((s) => s.dimensions)

function getBand(score: number) {
  if (score >= 23) return { label: 'Excellent', color: 'text-green-700 bg-green-50 border-green-200', desc: 'High-quality NCF-aligned output. Use with minor edits.' }
  if (score >= 16) return { label: 'Good', color: 'text-blue-700 bg-blue-50 border-blue-200', desc: 'Solid plan with some gaps. Usable with moderate rework.' }
  if (score >= 9)  return { label: 'Acceptable', color: 'text-yellow-700 bg-yellow-50 border-yellow-200', desc: 'Partially aligned. Significant rework needed.' }
  return { label: 'Poor', color: 'text-red-700 bg-red-50 border-red-200', desc: 'Fundamentally misaligned. Generic or transmission-model output.' }
}

// ── Sub-components ────────────────────────────────────────────────────────────

function ScoreSelector({ value, onChange, levels, isHolistic = false }: {
  value: number
  onChange: (v: number) => void
  levels: { score: number; label: string }[]
  isHolistic?: boolean
}) {
  const cols = isHolistic ? 'grid-cols-5' : 'grid-cols-4'
  return (
    <div className={`grid ${cols} gap-2 mt-2`}>
      {levels.map(({ score, label }) => {
        const selected = value === score
        const colors = isHolistic
          ? selected ? 'border-purple-500 bg-purple-50' : 'border-gray-200 bg-white hover:border-purple-300'
          : selected ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 bg-white hover:border-indigo-300'
        const textColor = isHolistic
          ? selected ? 'text-purple-700' : 'text-gray-400'
          : selected ? 'text-indigo-700' : 'text-gray-400'
        return (
          <button key={score} type="button" onClick={() => onChange(score)}
            className={`p-3 rounded-xl border-2 text-left transition ${colors}`}>
            <div className={`text-xl font-bold mb-1 ${textColor}`}>{score}</div>
            <div className={`text-xs leading-tight ${selected ? (isHolistic ? 'text-purple-700' : 'text-indigo-700') : 'text-gray-500'}`}>
              {label}
            </div>
          </button>
        )
      })}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function FeedbackPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { sessionId, selection } = (location.state || {}) as { sessionId?: string; selection?: any }

  const [scores, setScores] = useState<Record<string, number>>(() =>
    Object.fromEntries(RUBRIC_DIMS.map((d) => [d.id, -1]))
  )
  const [holistic, setHolistic] = useState(-1)
  const [biggestProblem, setBiggestProblem] = useState('')
  const [whatWorkedBest, setWhatWorkedBest] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitResult, setSubmitResult] = useState<any>(null)

  const allRubricScored = RUBRIC_DIMS.every((d) => scores[d.id] >= 0)
  const allScored = allRubricScored && holistic >= 1

  const rubricTotal = allRubricScored
    ? RUBRIC_DIMS.reduce((s, d) => s + scores[d.id], 0)
    : null

  const setScore = (id: string, v: number) =>
    setScores((prev) => ({ ...prev, [id]: v }))

  const handleSubmit = async () => {
    if (!sessionId) { alert('No active session to rate.'); return }
    if (!allScored) { alert('Please score all dimensions and the overall impression.'); return }
    setSubmitting(true)
    try {
      const res = await api.submitFeedback({
        session_id: sessionId,
        ...scores,
        h1_overall_impression: holistic,
        biggest_problem: biggestProblem || null,
        what_worked_best: whatWorkedBest || null,
      })
      setSubmitResult(res.feedback)
      setSubmitted(true)
    } catch (e: any) {
      alert('Error submitting: ' + e.message)
    } finally {
      setSubmitting(false)
    }
  }

  // ── No session guard ───────────────────────────────────────────────────────
  if (!sessionId) {
    return (
      <div className="max-w-xl mx-auto p-6">
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6 text-center space-y-3">
          <p className="text-yellow-800 font-semibold">No active session found.</p>
          <p className="text-yellow-700 text-sm">Go back to chat and generate a lesson plan first.</p>
          <button onClick={() => navigate('/')}
            className="px-6 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700">
            Back to Chat
          </button>
        </div>
      </div>
    )
  }

  // ── Success screen ─────────────────────────────────────────────────────────
  if (submitted && submitResult) {
    const band = getBand(submitResult.rubric_total)
    return (
      <div className="max-w-2xl mx-auto p-6 space-y-6">
        <div className="bg-green-50 border border-green-200 rounded-xl p-8 text-center space-y-2">
          <div className="text-5xl">✅</div>
          <h2 className="text-xl font-bold text-green-800">Feedback Submitted!</h2>
        </div>

        {/* Score sheet */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <h3 className="font-semibold text-gray-900">Score Sheet</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 uppercase border-b">
                <th className="text-left pb-2">ID</th>
                <th className="text-left pb-2">Dimension</th>
                <th className="text-right pb-2">Max</th>
                <th className="text-right pb-2">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {RUBRIC_DIMS.map((d) => (
                <tr key={d.id}>
                  <td className="py-1.5 text-xs font-bold text-gray-400">{d.code}</td>
                  <td className="py-1.5 text-gray-700">{d.title}</td>
                  <td className="py-1.5 text-right text-gray-400">3</td>
                  <td className="py-1.5 text-right font-semibold">{submitResult[d.id]}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-gray-200 font-bold">
                <td colSpan={2} className="pt-2">Rubric Total</td>
                <td className="pt-2 text-right text-gray-500">27</td>
                <td className="pt-2 text-right text-indigo-700">{submitResult.rubric_total}</td>
              </tr>
              <tr className="text-gray-500">
                <td className="py-1.5 text-xs font-bold">H1</td>
                <td className="py-1.5 italic">Overall impression (separate)</td>
                <td className="py-1.5 text-right">5</td>
                <td className="py-1.5 text-right font-semibold">{submitResult.h1_overall_impression}</td>
              </tr>
            </tbody>
          </table>

          <div className={`mt-4 p-4 rounded-xl border ${band.color} flex items-center gap-3`}>
            <div>
              <p className="font-bold">{band.label}</p>
              <p className="text-xs">{band.desc}</p>
            </div>
            <div className="ml-auto text-2xl font-black">{submitResult.rubric_total}/27</div>
          </div>
        </div>

        <button onClick={() => navigate('/')}
          className="w-full py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700">
          Start Another Session
        </button>
      </div>
    )
  }

  // ── Form ───────────────────────────────────────────────────────────────────
  const rated = RUBRIC_DIMS.filter((d) => scores[d.id] >= 0).length
  const progress = Math.round(((rated + (holistic >= 1 ? 1 : 0)) / (RUBRIC_DIMS.length + 1)) * 100)

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6 pb-32">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Rate the Lesson Plan</h1>
        {selection && (
          <p className="text-sm text-gray-500 mt-1">
            {selection.board?.replace('_', ' ')} · {selection.grade?.replace('_', ' ')} · {selection.subject} · {selection.chapter}
          </p>
        )}
      </div>

      {/* Progress */}
      <div className="space-y-1">
        <div className="bg-gray-100 rounded-full h-2">
          <div className="bg-indigo-500 h-2 rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }} />
        </div>
        <p className="text-xs text-gray-400">{rated}/{RUBRIC_DIMS.length} rubric dimensions rated{holistic >= 1 ? ' · overall impression done' : ''}</p>
      </div>

      {/* Sections A–E */}
      {SECTIONS.map((section) => (
        <div key={section.id} className="space-y-3">
          {/* Section header */}
          <div className="flex items-baseline gap-3">
            <span className="text-xs font-bold bg-indigo-600 text-white px-2.5 py-1 rounded-full">
              {section.id}
            </span>
            <div>
              <span className="font-bold text-gray-900">{section.title}</span>
              <span className="text-gray-400 text-sm ml-2">max {section.maxScore}</span>
            </div>
          </div>
          <p className="text-xs text-gray-500 italic ml-1">{section.note}</p>
          <p className="text-sm text-gray-600 ml-1 font-medium">{section.subtitle}</p>

          {/* Dimensions */}
          {section.dimensions.map((dim) => (
            <div key={dim.id} className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">{dim.code}</span>
                    <span className="text-xs text-gray-400">{dim.ncf}</span>
                  </div>
                  <h4 className="font-semibold text-gray-900 mt-1">{dim.title}</h4>
                </div>
                {scores[dim.id] >= 0 && (
                  <span className={`shrink-0 font-bold text-base px-3 py-1 rounded-xl ${
                    scores[dim.id] === 3 ? 'bg-green-100 text-green-700' :
                    scores[dim.id] === 2 ? 'bg-blue-100 text-blue-700' :
                    scores[dim.id] === 1 ? 'bg-yellow-100 text-yellow-700' :
                    'bg-red-100 text-red-700'
                  }`}>{scores[dim.id]}/3</span>
                )}
              </div>
              <ScoreSelector
                value={scores[dim.id]}
                onChange={(v) => setScore(dim.id, v)}
                levels={dim.levels}
              />
            </div>
          ))}
        </div>
      ))}

      {/* Holistic impression */}
      <div className="space-y-3">
        <div className="flex items-baseline gap-3">
          <span className="text-xs font-bold bg-purple-600 text-white px-2.5 py-1 rounded-full">H</span>
          <div>
            <span className="font-bold text-gray-900">Holistic Impression</span>
            <span className="text-gray-400 text-sm ml-2">reported separately · max 5</span>
          </div>
        </div>
        <p className="text-xs text-gray-500 italic ml-1">
          Your overall impression may differ from your section scores: both are valid. We want your honest judgment as a practising teacher.
        </p>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded">H1</span>
              </div>
              <h4 className="font-semibold text-gray-900 mt-1">Could you use this lesson plan in your classroom next week?</h4>
            </div>
            {holistic >= 1 && (
              <span className="shrink-0 font-bold text-base px-3 py-1 rounded-xl bg-purple-100 text-purple-700">
                {holistic}/5
              </span>
            )}
          </div>
          <ScoreSelector
            value={holistic}
            onChange={setHolistic}
            levels={HOLISTIC_LEVELS}
            isHolistic
          />
        </div>
      </div>

      {/* Open text */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        <h3 className="font-semibold text-gray-900">Open Feedback</h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Biggest problem
              <span className="text-xs text-gray-400 font-normal ml-1">(e.g. pacing, wrong examples, missing sections, too generic)</span>
            </label>
            <textarea value={biggestProblem} onChange={(e) => setBiggestProblem(e.target.value)}
              rows={4} placeholder="What was the main issue with this lesson plan?"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              What worked best
              <span className="text-xs text-gray-400 font-normal ml-1">(e.g. good hook, strong examples, right level)</span>
            </label>
            <textarea value={whatWorkedBest} onChange={(e) => setWhatWorkedBest(e.target.value)}
              rows={4} placeholder="What did the lesson plan do well?"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none" />
          </div>
        </div>
      </div>

      {/* Sticky score sheet + submit */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-lg px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center gap-6">
          {/* Running totals */}
          <div className="flex gap-4 text-sm">
            {SECTIONS.map((s) => {
              const sectionScore = s.dimensions.reduce((sum, d) => sum + (scores[d.id] >= 0 ? scores[d.id] : 0), 0)
              const allSectionDone = s.dimensions.every((d) => scores[d.id] >= 0)
              return (
                <div key={s.id} className="text-center">
                  <div className={`font-bold text-base ${allSectionDone ? 'text-gray-900' : 'text-gray-300'}`}>
                    {allSectionDone ? sectionScore : '--'}
                  </div>
                  <div className="text-xs text-gray-400">{s.id} /{s.maxScore}</div>
                </div>
              )
            })}
            <div className="text-center border-l pl-4">
              <div className={`font-bold text-base ${allRubricScored ? 'text-indigo-700' : 'text-gray-300'}`}>
                {allRubricScored ? rubricTotal : '--'}
              </div>
              <div className="text-xs text-gray-400">Total /27</div>
            </div>
          </div>

          {/* Band preview */}
          {allRubricScored && rubricTotal !== null && (
            <div className={`px-3 py-1 rounded-lg border text-xs font-semibold ${getBand(rubricTotal).color}`}>
              {getBand(rubricTotal).label}
            </div>
          )}

          <div className="ml-auto">
            <button onClick={handleSubmit} disabled={!allScored || submitting}
              className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 transition disabled:opacity-40 disabled:cursor-not-allowed">
              {submitting ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
