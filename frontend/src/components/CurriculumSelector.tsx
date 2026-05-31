import { useState, useEffect } from 'react'
import { api, CurriculumSelection } from '../api/client'

interface Props {
  onStart: (selection: CurriculumSelection) => void
  loading?: boolean
}

export default function CurriculumSelector({ onStart, loading }: Props) {
  const [catalog, setCatalog] = useState<any[]>([])
  const [fetching, setFetching] = useState(true)

  const [board, setBoard] = useState('')
  const [grade, setGrade] = useState('')
  const [subject, setSubject] = useState('')
  const [book, setBook] = useState('')
  const [chapter, setChapter] = useState('')
  const [classSize, setClassSize] = useState('')
  const [periodMinutes, setPeriodMinutes] = useState('')
  const [medium, setMedium] = useState('')

  useEffect(() => {
    api.getCurriculumCatalog()
      .then(setCatalog)
      .catch(console.error)
      .finally(() => setFetching(false))
  }, [])

  const boards = [...new Set(catalog.map((c) => c.board))].sort()
  const grades = [...new Set(catalog.filter((c) => c.board === board).map((c) => c.grade))].sort()
  const subjects = [...new Set(catalog.filter((c) => c.board === board && c.grade === grade).map((c) => c.subject))].sort()
  const books = [...new Set(catalog.filter((c) => c.board === board && c.grade === grade && c.subject === subject).map((c) => c.book))].sort()
  const chapters = [...new Set(catalog.filter((c) => c.board === board && c.grade === grade && c.subject === subject && c.book === book).map((c) => c.chapter))].sort()

  const handleBoardChange = (v: string) => { setBoard(v); setGrade(''); setSubject(''); setBook(''); setChapter('') }
  const handleGradeChange = (v: string) => { setGrade(v); setSubject(''); setBook(''); setChapter('') }
  const handleSubjectChange = (v: string) => { setSubject(v); setBook(''); setChapter('') }
  const handleBookChange = (v: string) => { setBook(v); setChapter('') }

  const canStart = board && grade && subject && book && chapter

  const handleStart = () => {
    if (!canStart) return
    onStart({
      board, grade, subject, book, chapter,
      class_size: classSize ? parseInt(classSize) : null,
      period_minutes: periodMinutes ? parseInt(periodMinutes) : null,
      medium_of_instruction: medium || null,
    })
  }

  if (fetching) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
        <span className="ml-3 text-gray-500 text-sm">Loading curriculum...</span>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
        <p className="text-sm text-indigo-800">
          Select the textbook chapter you want to teach. The bot will generate a lesson plan grounded in that specific chapter.
        </p>
      </div>

      {/* Cascading selectors */}
      <div className="grid grid-cols-1 gap-4">
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Board *</label>
          <select value={board} onChange={(e) => handleBoardChange(e.target.value)}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white">
            <option value="">Select board...</option>
            {boards.map((b) => <option key={b} value={b}>{b.replace('_', ' ')}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Grade *</label>
          <select value={grade} onChange={(e) => handleGradeChange(e.target.value)} disabled={!board}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white disabled:bg-gray-50 disabled:text-gray-400">
            <option value="">Select grade...</option>
            {grades.map((g) => <option key={g} value={g}>{g.replace('_', ' ')}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Subject *</label>
          <select value={subject} onChange={(e) => handleSubjectChange(e.target.value)} disabled={!grade}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white disabled:bg-gray-50 disabled:text-gray-400">
            <option value="">Select subject...</option>
            {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Textbook *</label>
          <select value={book} onChange={(e) => handleBookChange(e.target.value)} disabled={!subject}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white disabled:bg-gray-50 disabled:text-gray-400">
            <option value="">Select textbook...</option>
            {books.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Chapter *</label>
          <select value={chapter} onChange={(e) => setChapter(e.target.value)} disabled={!book}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white disabled:bg-gray-50 disabled:text-gray-400">
            <option value="">Select chapter...</option>
            {chapters.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      {/* Classroom context */}
      <div className="border-t pt-4 space-y-3">
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Classroom Context (optional)</h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Class Size</label>
            <input type="number" value={classSize} onChange={(e) => setClassSize(e.target.value)}
              placeholder="e.g. 35" min="1" max="200"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Period Duration (min)</label>
            <input type="number" value={periodMinutes} onChange={(e) => setPeriodMinutes(e.target.value)}
              placeholder="e.g. 45" min="20" max="120"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
          </div>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Medium of Instruction</label>
          <select value={medium} onChange={(e) => setMedium(e.target.value)}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white">
            <option value="">Select medium...</option>
            {['English', 'Hindi', 'Telugu', 'Tamil', 'Kannada', 'Marathi', 'Bengali', 'Gujarati', 'Malayalam', 'Oriya'].map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      </div>

      <button
        onClick={handleStart}
        disabled={!canStart || loading}
        className="w-full py-3 px-6 bg-indigo-600 text-white rounded-xl font-semibold text-sm hover:bg-indigo-700 transition disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {loading ? 'Starting session...' : 'Start Lesson Planning'}
      </button>
    </div>
  )
}
