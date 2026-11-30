// Reminder scheduler driven by the demo clock (spec §9).
import { hasAny, normalize } from '../conversation/normalize'
import { R } from '../conversation/replyBuilder'
import type { TemplateLang } from '../conversation/lang'
import { matchMedicines } from '../conversation/mockInterpret'
import { SNOOZE_MS, todayDoses } from '../domain/schedule'
import { istAt, istParts } from '../domain/time'
import { tts } from '../providers'
import { requestRefill } from './conversation'
import { addTurn, demoNow, getApp, medicineById, setDemo } from './store'

const TAKEN = ['le li', 'le liya', 'kha li', 'kha liya', 'ले ली', 'ले लिया', 'खा ली', 'खा लिया', 'taken', 'took', 'took it', 'done', 'haan', 'han', 'हाँ', 'हां', 'yes', 'ho gaya', 'ho gayi', 'ji']
const LATER = ['baad mein', 'baad me', 'बाद में', 'thodi der', 'थोड़ी देर', 'later', 'snooze', 'abhi nahi', 'अभी नहीं', 'not now', 'nahi', 'नहीं', 'no']
const FINISHED = ['khatam', 'khtam', 'खत्म', 'finished', 'ran out', 'run out', 'nahi bachi', 'नहीं बची', 'refill']

const profileLang = (): TemplateLang => (getApp().patient.language === 'en' ? 'en' : 'hi')
const remindKey = (key: string, snoozedUntil?: number) => (snoozedUntil ? `${key}#${snoozedUntil}` : key)

export function checkReminders(): void {
  const s = getApp()
  if (!s.started || s.emergency) return
  const now = demoNow()
  const doses = todayDoses(s.medicines, now, s.doseLog)

  // Close an open reminder once its doses are no longer due (taken elsewhere, or 30 min → unconfirmed).
  if (s.reminder) {
    const open = doses.filter((d) => s.reminder!.doseKeys.includes(d.key) && d.status === 'due')
    if (open.length === 0) s.set({ reminder: undefined })
    return
  }
  const due = doses.filter((d) => d.status === 'due' && !s.remindedKeys.includes(remindKey(d.key, d.snoozedUntil)))
  if (!due.length) return
  const keys = due.map((d) => d.key)
  s.set({
    reminder: { doseKeys: keys, shownAt: Date.now() },
    lastTranscript: undefined, // the reminder shows only what is said after it opens
    remindedKeys: [...s.remindedKeys, ...due.map((d) => remindKey(d.key, d.snoozedUntil))].slice(-200),
  })
  const meds = [...new Set(due.map((d) => d.medicineId))].map((id) => medicineById(id)!).filter(Boolean)
  const L = profileLang() // reminders always in the profile language
  const text = R.reminder(meds, L)
  addTurn({ at: now, speaker: 'dawadost', text, lang: L })
  void tts.speak(text, L)
}

let interval: ReturnType<typeof setInterval> | undefined
export function startScheduler(): void {
  clearInterval(interval)
  interval = setInterval(checkReminders, 1500)
  checkReminders()
}

export function triggerNextReminder(): void {
  const s = getApp()
  const now = demoNow()
  const doses = todayDoses(s.medicines, now, s.doseLog)
  const pending = doses.find((d) => d.status === 'due' && !s.remindedKeys.includes(remindKey(d.key, d.snoozedUntil)))
  if (pending) return checkReminders()
  const next = doses.find((d) => d.status === 'upcoming')
  if (next) {
    setDemo({ offsetMs: next.scheduledAt - Date.now() })
  } else {
    const tomorrow = new Date(Date.parse(`${istParts(now).date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
    const first = s.medicines.filter((m) => m.status === 'verified').flatMap((m) => m.schedule).sort()[0] ?? '08:30'
    setDemo({ offsetMs: istAt(tomorrow, first) - Date.now() })
  }
  setTimeout(checkReminders, 50)
}

function reminderDoses() {
  const s = getApp()
  if (!s.reminder) return []
  return todayDoses(s.medicines, demoNow(), s.doseLog).filter((d) => s.reminder!.doseKeys.includes(d.key))
}

export function reminderTaken(): void {
  const s = getApp()
  const log = { ...s.doseLog }
  const ds = reminderDoses()
  ds.forEach((d) => (log[d.key] = { status: 'taken', at: demoNow() }))
  s.set({ doseLog: log, reminder: undefined })
  const meds = ds.map((d) => medicineById(d.medicineId)!).filter(Boolean)
  const L = profileLang()
  const text = R.takenDone(meds, L)
  addTurn({ at: demoNow(), speaker: 'dawadost', text, lang: L })
  void tts.speak(text, L)
}

export function reminderSnooze(): void {
  const s = getApp()
  const log = { ...s.doseLog }
  const until = demoNow() + SNOOZE_MS
  reminderDoses().forEach((d) => (log[d.key] = { status: 'snoozed', at: demoNow(), snoozedUntil: until }))
  s.set({ doseLog: log, reminder: undefined })
  const L = profileLang()
  const text = R.snoozed(L)
  addTurn({ at: demoNow(), speaker: 'dawadost', text, lang: L })
  void tts.speak(text, L)
}

export async function reminderFinished(medicineId?: string): Promise<void> {
  const ds = reminderDoses()
  const id = medicineId ?? ds[0]?.medicineId
  const m = id ? medicineById(id) : undefined
  if (!m) return
  getApp().set({ reminder: undefined })
  await requestRefill(m.id)
  const L = profileLang()
  const text = R.refillSent(m, L)
  addTurn({ at: demoNow(), speaker: 'dawadost', text, lang: L })
  await tts.speak(text, L)
}

/** Voice reply while a reminder card is open. Returns false to let the normal pipeline handle it. */
export async function handleReminderReply(text: string): Promise<boolean> {
  const t = normalize(text)
  if (!t) return false
  if (hasAny(t, FINISHED)) {
    const ds = reminderDoses()
    const meds = ds.map((d) => medicineById(d.medicineId)!).filter(Boolean)
    const hit = matchMedicines(t, meds).ids
    if (meds.length === 1 || hit.length === 1) {
      await reminderFinished(hit[0] ?? meds[0]!.id)
      return true
    }
    return false
  }
  if (hasAny(t, TAKEN)) {
    reminderTaken()
    return true
  }
  if (hasAny(t, LATER)) {
    reminderSnooze()
    return true
  }
  return false
}
