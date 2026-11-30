// Glue between the UI, providers and the pure conversation logic.
import type { Interpretation, Lang, Medicine, TimeOfDay } from '../../shared/types'
import { detectEmergency } from '../conversation/emergency'
import { detectLanguage, type TemplateLang } from '../conversation/lang'
import { runPipeline } from '../conversation/pipeline'
import { R, label } from '../conversation/replyBuilder'
import { chooseByTap, type StepResult } from '../conversation/stateMachine'
import type { Effect, Reply } from '../conversation/types'
import { SLOT_TIMES, doseKey, todayDoses } from '../domain/schedule'
import { istIso, istParts } from '../domain/time'
import { getBlob, isUrl } from '../lib/blobs'
import { llm, sendSms, stt, tts } from '../providers'
import { openEmergency, handleEmergencyReply } from './emergency'
import { handleReminderReply } from './scheduler'
import { INITIAL_CONV, addTurn, demoNow, getApp, medicineById, verifiedMedicines } from './store'

export type Via = 'voice' | 'text' | 'tap'

export function sttContext() {
  const meds = verifiedMedicines()
  const lang = getApp().patient.language
  return {
    expectedLanguages: lang === 'en' ? ['en', 'hi'] : [lang, 'en'],
    vocabulary: [...new Set(meds.flatMap((m) => [m.name, ...m.nicknames]))],
  }
}

/** Mic released: transcribe then handle. */
export async function handleAudio(audio: Blob | null): Promise<void> {
  const s = getApp()
  s.set({ busy: true })
  try {
    const r = await stt().transcribe(audio, sttContext())
    await handleTranscript(r.text, 'voice', { sttLanguage: r.language, provider: r.provider })
  } finally {
    getApp().set({ busy: false })
  }
}

interface HandleOpts {
  sttLanguage?: string
  provider?: string
  interpretOverride?: Interpretation
}

export async function handleTranscript(text: string, via: Via, opts: HandleOpts = {}): Promise<void> {
  const s = getApp()
  tts.stop()
  const trimmed = text.trim()
  s.set({ busy: true, lastTranscript: { text: trimmed, via, provider: opts.provider }, explanation: undefined })
  const guess = detectLanguage(trimmed)
  const turnLang: Lang = guess.lang === 'unknown' ? s.patient.language : guess.lang
  if (trimmed) addTurn({ at: demoNow(), speaker: 'patient', text: trimmed, rawTranscript: via === 'voice' ? trimmed : undefined, lang: turnLang, via })

  try {
    // Open overlays take the reply first.
    if (getApp().emergency) {
      await handleEmergencyReply(trimmed)
      return
    }
    if (getApp().reminder && !detectEmergency(trimmed).matched) {
      const handled = await handleReminderReply(trimmed)
      if (handled) return
    }

    // Nothing said: a gentle "try again", not an "I didn't understand" failure.
    if (!trimmed) {
      const st = getApp()
      const lang: TemplateLang = st.conv.lang ?? (st.patient.language === 'en' ? 'en' : 'hi')
      const mockHint = via === 'voice' && opts.provider === 'mock'
      const reply: Reply = { kind: 'info', text: R.nothingHeard(lang, mockHint), lang, medicineIds: [], buttons: [] }
      st.set({ lastReply: reply, busy: false })
      await speakReply(reply)
      return
    }

    const now = demoNow()
    const st = getApp()
    const result = await runPipeline({
      transcript: trimmed,
      sttLanguage: opts.sttLanguage,
      state: st.conv,
      medicines: st.medicines,
      doses: todayDoses(st.medicines, now, st.doseLog),
      profileLang: st.patient.language,
      nowIso: istIso(now),
      interpret: opts.interpretOverride ? async () => opts.interpretOverride! : (i) => llm().interpret(i),
    })
    await applyResult(result, trimmed)
  } finally {
    getApp().set({ busy: false })
  }
}

/** Yes / No buttons — skip the LLM. */
export function answerYesNo(yes: boolean): Promise<void> {
  const lang = getApp().conv.lang ?? (getApp().patient.language === 'en' ? 'en' : 'hi')
  const text = yes ? (lang === 'hi' ? 'हाँ' : 'Yes') : lang === 'hi' ? 'नहीं' : 'No'
  return handleTranscript(text, 'tap', {
    interpretOverride: { intent: yes ? 'yes' : 'no', language: lang, languageConfidence: 1, candidateMedicineIds: [], matchedOn: [] },
  })
}

/** Patient tapped a medicine photo. */
export async function tapMedicine(medicineId: string): Promise<void> {
  const st = getApp()
  const m = medicineById(medicineId)
  if (!m || m.status !== 'verified') return
  tts.stop()
  const lang: TemplateLang = st.conv.lang ?? (st.patient.language === 'en' ? 'en' : 'hi')
  addTurn({ at: demoNow(), speaker: 'patient', text: `[${label(m)}]`, lang, via: 'tap' })
  const ctx = { medicines: verifiedMedicines(), doses: todayDoses(st.medicines, demoNow(), st.doseLog), lang }
  st.set({ lastTranscript: { text: label(m), via: 'tap' } })
  await applyResult(chooseByTap(st.conv, medicineId, ctx), '')
}

async function applyResult(result: StepResult & { emergency?: boolean }, transcript: string): Promise<void> {
  const s = getApp()
  // Reply is ready: release `busy` now so the patient can interrupt while it is being spoken.
  s.set({ conv: result.state, lastReply: result.reply, busy: false })
  if (result.effects.some((e) => e.type === 'emergency')) {
    openEmergency(transcript, result.reply.lang)
    return
  }
  addTurn({ at: demoNow(), speaker: 'dawadost', text: result.reply.text, lang: result.reply.lang })
  await speakReply(result.reply)
  for (const e of result.effects) await applyEffect(e, result.reply.lang)
}

export async function speakReply(reply: Reply): Promise<void> {
  await tts.speak(reply.text, reply.lang)
}

export function repeatLast(): void {
  const r = getApp().lastReply
  if (r) void speakReply(r)
}

async function applyEffect(e: Effect, lang: TemplateLang): Promise<void> {
  switch (e.type) {
    case 'mark_taken':
      markTaken(e.medicineIds, e.timeOfDay)
      return
    case 'play_recording':
      await playRecording(e.medicineId)
      return
    case 'simple_explanation':
      await explain(e.medicineId, lang)
      return
    case 'refill':
      await requestRefill(e.medicineId)
      return
    case 'emergency':
      return
  }
}

export function markTaken(medicineIds: string[], timeOfDay?: TimeOfDay): void {
  const s = getApp()
  const now = demoNow()
  const { date } = istParts(now)
  const doses = todayDoses(s.medicines, now, s.doseLog)
  const log = { ...s.doseLog }
  for (const id of medicineIds) {
    let target = timeOfDay ? doses.find((d) => d.medicineId === id && d.time === SLOT_TIMES[timeOfDay]) : undefined
    // otherwise: the earliest open dose that has started, else the next one
    target ??= doses.find((d) => d.medicineId === id && ['due', 'unconfirmed', 'snoozed'].includes(d.status))
    target ??= doses.find((d) => d.medicineId === id && d.status === 'upcoming')
    const key = target?.key ?? doseKey(id, date, medicineById(id)?.schedule[0] ?? '08:30')
    log[key] = { status: 'taken', at: now }
  }
  s.set({ doseLog: log })
}

/** Patient tapped "Taken" on one dose card. */
export function markDoseTaken(doseKey: string, medicineId: string): void {
  const s = getApp()
  const m = medicineById(medicineId)
  if (!m || m.status !== 'verified') return
  tts.stop()
  s.set({ doseLog: { ...s.doseLog, [doseKey]: { status: 'taken', at: demoNow() } } })
  const lang: TemplateLang = s.conv.lang ?? (s.patient.language === 'en' ? 'en' : 'hi')
  const text = R.takenDone([m], lang)
  addTurn({ at: demoNow(), speaker: 'patient', text: `✓ ${label(m)}`, lang, via: 'tap' })
  addTurn({ at: demoNow(), speaker: 'dawadost', text, lang })
  void tts.speak(text, lang)
}

/** Undo an accidental "Taken" (from a tap, voice or the reminder): the dose goes back to due / unconfirmed. */
export function undoDoseTaken(doseKey: string, medicineId: string): void {
  const s = getApp()
  const m = medicineById(medicineId)
  if (!m || s.doseLog[doseKey]?.status !== 'taken') return
  tts.stop()
  const { [doseKey]: _removed, ...log } = s.doseLog
  void _removed
  s.set({ doseLog: log })
  const lang: TemplateLang = s.conv.lang ?? (s.patient.language === 'en' ? 'en' : 'hi')
  const text = R.takenUndone(m, lang)
  addTurn({ at: demoNow(), speaker: 'patient', text: `↺ ${label(m)}`, lang, via: 'tap' })
  addTurn({ at: demoNow(), speaker: 'dawadost', text, lang })
  void tts.speak(text, lang)
}

let playing: HTMLAudioElement | null = null
export async function playRecording(medicineId: string): Promise<void> {
  const m = medicineById(medicineId)
  if (!m) return
  tts.stop()
  playing?.pause()
  if (m.recording && !isUrl(m.recording)) {
    const blob = await getBlob(m.recording)
    if (blob) {
      const url = URL.createObjectURL(blob)
      playing = new Audio(url)
      await new Promise<void>((resolve) => {
        playing!.onended = () => resolve()
        playing!.onerror = () => resolve()
        playing!.play().catch(() => resolve())
      })
      URL.revokeObjectURL(url)
      return
    }
  }
  if (m.recordingTranscript) {
    const g = detectLanguage(m.recordingTranscript)
    await tts.speak(m.recordingTranscript, g.lang === 'unknown' ? 'hi' : g.lang)
  }
}

const explanationCache = new Map<string, string>()
export async function explain(medicineId: string, lang: TemplateLang): Promise<void> {
  const m = medicineById(medicineId)
  if (!m || m.status !== 'verified') return
  const key = `${m.id}:${lang}:${m.verifiedBy?.at ?? ''}:${m.dose}:${m.purpose}`
  let text = explanationCache.get(key)
  if (!text) {
    getApp().set({ busy: true })
    try {
      text = await llm().simpleExplanation(m, lang)
      explanationCache.set(key, text)
    } finally {
      getApp().set({ busy: false })
    }
  }
  const full = `${text} ${R.doseLine(m, lang)}` // dose line ALWAYS from the template
  getApp().set({ explanation: { medicineId: m.id, text: full } })
  addTurn({ at: demoNow(), speaker: 'dawadost', text: full, lang })
  await tts.speak(full, lang)
}

export async function requestRefill(medicineId: string): Promise<void> {
  const s = getApp()
  const m = medicineById(medicineId)
  if (!m) return
  const { date } = istParts(demoNow())
  const log = { ...s.doseLog }
  const open = todayDoses(s.medicines, demoNow(), s.doseLog).find(
    (d) => d.medicineId === m.id && ['due', 'unconfirmed', 'snoozed'].includes(d.status),
  )
  if (open) log[open.key] = { status: 'finished', at: demoNow() }
  else log[doseKey(m.id, date, m.schedule[0] ?? '08:30')] ??= { status: 'finished', at: demoNow() }
  s.set({ doseLog: log })
  await sendSms(s.patient.chemist.phone, `DawaDost: ${s.patient.name} needs a refill of ${m.name} ${m.strength}.`, `Chemist (${s.patient.chemist.name})`)
}

export function resetConversation(): void {
  tts.stop()
  getApp().set({ conv: INITIAL_CONV, lastReply: undefined, lastTranscript: undefined, explanation: undefined })
}

export const medName = (m: Medicine) => label(m)
