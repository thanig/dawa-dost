// Mic capture: MediaRecorder (webm/opus on Chrome, mp4/aac on Safari) + AnalyserNode for the waveform.
// In mock STT mode the text comes from the demo picker, so the mic is never opened: nothing to record,
// and a screen recorder (e.g. for a demo video) keeps the microphone. The waveform animates on its own.
import { useRealStt } from '../providers'

let stream: MediaStream | null = null
let ctx: AudioContext | null = null
let analyser: AnalyserNode | null = null
let recorder: MediaRecorder | null = null
let chunks: Blob[] = []

type AC = typeof AudioContext
const AudioCtx = (): AC | undefined =>
  typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext)

export function audioContext(): AudioContext | null {
  if (!ctx) {
    const C = AudioCtx()
    if (C) ctx = new C()
  }
  return ctx
}

/** Call inside a user gesture (Start button). Returns false if the mic is unavailable/denied. */
export async function initAudio(): Promise<boolean> {
  const c = audioContext()
  if (c && c.state === 'suspended') await c.resume().catch(() => undefined)
  if (!useRealStt()) return true
  if (stream && stream.getAudioTracks().some((t) => t.readyState === 'live')) return true
  if (!navigator.mediaDevices?.getUserMedia) return false
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    })
    if (c) {
      analyser = c.createAnalyser()
      analyser.fftSize = 1024
      c.createMediaStreamSource(stream).connect(analyser)
    }
    return true
  } catch (e) {
    console.warn('[DawaDost] mic unavailable', e)
    return false
  }
}

export const hasMic = (): boolean => !!stream && stream.getAudioTracks().some((t) => t.readyState === 'live')
export const getAnalyser = (): AnalyserNode | null => analyser

function pickMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported?.(m)) return m
  }
  return undefined
}

export async function startRecording(): Promise<boolean> {
  if (!useRealStt()) return true // mock STT: pretend to listen, no mic
  if (!hasMic()) {
    const ok = await initAudio()
    if (!ok) return false
  }
  if (ctx?.state === 'suspended') await ctx.resume().catch(() => undefined)
  chunks = []
  const mime = pickMime()
  try {
    recorder = new MediaRecorder(stream!, mime ? { mimeType: mime } : undefined)
  } catch {
    recorder = new MediaRecorder(stream!)
  }
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  recorder.start()
  return true
}

export function isRecording(): boolean {
  return recorder?.state === 'recording'
}

export function stopRecording(): Promise<Blob | null> {
  const r = recorder
  if (!r || r.state === 'inactive') return Promise.resolve(null)
  return new Promise((resolve) => {
    r.onstop = () => {
      const type = r.mimeType || chunks[0]?.type || 'audio/webm'
      resolve(chunks.length ? new Blob(chunks, { type }) : null)
      recorder = null
    }
    r.stop()
  })
}
