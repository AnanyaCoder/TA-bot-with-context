import { useState, useRef } from 'react'

interface VoiceRecorderProps {
  onRecorded: (blob: Blob) => void
  disabled?: boolean
}

function encodeWAV(audioBuffer: AudioBuffer): Blob {
  const numChannels = audioBuffer.numberOfChannels
  const sampleRate = audioBuffer.sampleRate

  // Interleave channels into a single Float32Array
  const length = audioBuffer.length * numChannels
  const interleaved = new Float32Array(length)
  for (let ch = 0; ch < numChannels; ch++) {
    const channel = audioBuffer.getChannelData(ch)
    for (let i = 0; i < audioBuffer.length; i++) {
      interleaved[i * numChannels + ch] = channel[i]
    }
  }

  // Convert float32 PCM to int16
  const pcm = new Int16Array(interleaved.length)
  for (let i = 0; i < interleaved.length; i++) {
    const s = Math.max(-1, Math.min(1, interleaved[i]))
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }

  const dataBytes = pcm.length * 2
  const buffer = new ArrayBuffer(44 + dataBytes)
  const view = new DataView(buffer)

  const write = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
  }

  write(0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  write(8, 'WAVE')
  write(12, 'fmt ')
  view.setUint32(16, 16, true)                          // PCM chunk size
  view.setUint16(20, 1, true)                           // PCM format
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * numChannels * 2, true) // byte rate
  view.setUint16(32, numChannels * 2, true)              // block align
  view.setUint16(34, 16, true)                           // bits per sample
  write(36, 'data')
  view.setUint32(40, dataBytes, true)

  new Int16Array(buffer, 44).set(pcm)

  return new Blob([buffer], { type: 'audio/wav' })
}

export default function VoiceRecorder({ onRecorded, disabled }: VoiceRecorderProps) {
  const [recording, setRecording] = useState(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mediaRecorder = new MediaRecorder(stream)
      mediaRecorderRef.current = mediaRecorder
      chunksRef.current = []

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const rawBlob = new Blob(chunksRef.current, { type: mediaRecorder.mimeType })
        const arrayBuffer = await rawBlob.arrayBuffer()
        const audioCtx = new AudioContext()
        const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer)
        await audioCtx.close()
        const wavBlob = encodeWAV(audioBuffer)
        onRecorded(wavBlob)
      }

      mediaRecorder.start()
      setRecording(true)
    } catch (err) {
      console.error('Failed to start recording:', err)
    }
  }

  const stopRecording = () => {
    mediaRecorderRef.current?.stop()
    setRecording(false)
  }

  return (
    <button
      type="button"
      onClick={recording ? stopRecording : startRecording}
      disabled={disabled}
      className={`p-2 rounded-lg transition text-sm ${
        recording
          ? 'bg-red-100 text-red-600 hover:bg-red-200 animate-pulse'
          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
      } disabled:opacity-50`}
      title={recording ? 'Stop recording' : 'Start recording'}
    >
      {recording ? '⏹' : '🎤'}
    </button>
  )
}
