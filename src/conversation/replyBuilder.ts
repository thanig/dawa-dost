// Every dose / timing sentence is composed HERE from verified record fields.
// The LLM never writes dose or timing text (spec §7.3).
import type { DoseEvent, Food, Medicine, TimeOfDay, VerifierRole } from '../../shared/types'
import { hhmm } from '../domain/time'
import type { TemplateLang } from './lang'
import { COLORS, PURPOSES, SHAPES, canonicalOf, normalize } from './normalize'

type T = TemplateLang

export const label = (m: Medicine): string => `${m.name} ${m.strength}`.trim()

const join = (items: string[], lang: T): string => {
  if (items.length <= 1) return items.join('')
  const last = items[items.length - 1]
  return `${items.slice(0, -1).join(', ')} ${lang === 'hi' ? 'और' : 'and'} ${last}`
}

// ---------- Times ----------
export function formatTime(time: string, lang: T): string {
  const [h = 0, m = 0] = time.split(':').map(Number)
  const mm = String(m).padStart(2, '0')
  const h12 = h % 12 === 0 ? 12 : h % 12
  if (lang === 'en') return `${h12}:${mm} ${h < 12 ? 'am' : 'pm'}`
  const part = h < 4 ? 'रात' : h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : h < 19 ? 'शाम' : 'रात'
  return `${part} ${h12}:${mm}`
}

export const formatClock = (ms: number, lang: T): string => formatTime(hhmm(ms), lang)

const SLOT: Record<TimeOfDay, Record<T, string>> = {
  morning: { hi: 'सुबह', en: 'morning' },
  afternoon: { hi: 'दोपहर', en: 'afternoon' },
  evening: { hi: 'शाम', en: 'evening' },
  night: { hi: 'रात', en: 'night' },
}

// ---------- Field renderers ----------
const FOOD: Record<Food, Record<T, string>> = {
  before: { hi: 'खाने से पहले', en: 'before food' },
  after: { hi: 'खाने के बाद', en: 'after food' },
  with: { hi: 'खाने के साथ', en: 'with food' },
  any: { hi: '', en: '' },
}

export function doseText(dose: string, lang: T): string {
  if (lang === 'en') return dose
  return dose
    .replace(/\btablets?\b/i, 'गोली')
    .replace(/\bcapsules?\b/i, 'कैप्सूल')
    .replace(/\bhalf\b/i, 'आधी')
}

const PURPOSE_TEXT: Record<string, { hi: string; en: string; hiWali: string; enFor: string }> = {
  sugar: { hi: 'शुगर (डायबिटीज़)', en: 'sugar (diabetes)', hiWali: 'शुगर वाली', enFor: 'for sugar' },
  bp: { hi: 'ब्लड प्रेशर', en: 'blood pressure', hiWali: 'बीपी वाली', enFor: 'for blood pressure' },
  cholesterol: { hi: 'कोलेस्ट्रॉल', en: 'cholesterol', hiWali: 'कोलेस्ट्रॉल वाली', enFor: 'for cholesterol' },
  acidity: { hi: 'एसिडिटी', en: 'acidity', hiWali: 'एसिडिटी वाली', enFor: 'for acidity' },
  thyroid: { hi: 'थायराइड', en: 'thyroid', hiWali: 'थायराइड वाली', enFor: 'for thyroid' },
}

function purposeInfo(m: Medicine) {
  const key = canonicalOf(PURPOSES, m.purpose)[0]
  return key ? PURPOSE_TEXT[key] : undefined
}
export function purposeText(m: Medicine, lang: T): string {
  const p = purposeInfo(m)
  return p ? p[lang] : m.purpose
}
export function purposeShort(m: Medicine, lang: T): string {
  const p = purposeInfo(m)
  if (p) return lang === 'hi' ? p.hiWali : p.enFor
  return lang === 'hi' ? `${m.purpose} वाली` : `for ${m.purpose}`
}

const LOOK_HI: Record<string, string> = {
  red: 'लाल', white: 'सफ़ेद', pink: 'गुलाबी', silver: 'सिल्वर', yellow: 'पीली', blue: 'नीली', green: 'हरी', orange: 'नारंगी',
  brown: 'भूरी', round: 'गोल', oval: 'लंबी', small: 'छोटी', big: 'बड़ी', capsule: 'कैप्सूल',
}
export function tabletLook(m: Medicine, lang: T): string {
  if (lang === 'en') return `${m.appearance.tablet} tablet`
  const t = normalize(m.appearance.tablet)
  const parts = [...canonicalOf(SHAPES, t).filter((s) => s === 'small' || s === 'big'), ...canonicalOf(COLORS, t), ...canonicalOf(SHAPES, t).filter((s) => s !== 'small' && s !== 'big')]
  return parts.length ? `${parts.map((p) => LOOK_HI[p] ?? p).join(' ')} गोली` : m.appearance.tablet
}
function stripLook(strip: string, lang: T): string {
  if (lang === 'en') return strip.replace(/\bstrip\b/i, '').trim() + ' strip'
  const colors = canonicalOf(COLORS, strip)
  return colors.length ? `${colors.map((c) => LOOK_HI[c] ?? c).join(' ')} पत्ते` : strip
}

const ROLE: Record<VerifierRole, Record<T, string>> = {
  chemist: { hi: 'केमिस्ट', en: 'Chemist' },
  doctor: { hi: 'डॉक्टर', en: 'Doctor' },
  caregiver: { hi: '', en: 'Caregiver' },
}
export function verifierText(m: Medicine, lang: T): string {
  if (!m.verifiedBy) return ''
  const r = ROLE[m.verifiedBy.role][lang]
  return r ? `${r} ${m.verifiedBy.name}` : m.verifiedBy.name
}

const ORD: Record<T, string[]> = {
  hi: ['पहली', 'दूसरी', 'तीसरी', 'चौथी', 'पाँचवीं'],
  en: ['First', 'Second', 'Third', 'Fourth', 'Fifth'],
}

// ---------- Replies ----------
export const R = {
  doseLine(m: Medicine, lang: T): string {
    const times = join(m.schedule.map((t) => formatTime(t, lang)), lang)
    const food = FOOD[m.food][lang]
    if (lang === 'hi') return `${label(m)}: ${doseText(m.dose, 'hi')}, ${times}${food ? `, ${food}` : ''}।`
    return `${label(m)}: ${m.dose} at ${times}${food ? `, ${food}` : ''}.`
  },
  purposeLine(m: Medicine, lang: T): string {
    return lang === 'hi' ? `${label(m)} ${purposeText(m, 'hi')} के लिए है।` : `${label(m)} is for ${purposeText(m, 'en')}.`
  },
  confirm(m: Medicine, lang: T): string {
    return lang === 'hi'
      ? `आपका सवाल ${label(m)} के बारे में है — ${purposeShort(m, 'hi')}, ${tabletLook(m, 'hi')}? हाँ या ना?`
      : `Do you mean ${label(m)} — ${purposeShort(m, 'en')}, ${tabletLook(m, 'en')}? Yes or no?`
  },
  chooseAmong(ms: Medicine[], lang: T): string {
    const strips = new Set(ms.map((m) => normalize(m.appearance.strip)))
    const shared = strips.size === 1 ? ms[0]!.appearance.strip : undefined
    const list = ms.map((m, i) => `${ORD[lang][i] ?? i + 1}: ${label(m)}, ${purposeShort(m, lang)}${lang === 'hi' ? '।' : '.'}`).join(' ')
    if (lang === 'hi') {
      const head = shared ? `आपकी ${ms.length} दवाइयाँ ${stripLook(shared, 'hi')} में हैं।` : `${ms.length} दवाइयाँ मिलती-जुलती हैं।`
      return `${head} ${list} कौन सी?`
    }
    const head = shared ? `You have ${ms.length} medicines in a ${stripLook(shared, 'en')}.` : `${ms.length} medicines match.`
    return `${head} ${list} Which one?`
  },
  chooseSingleByLook(m: Medicine, lang: T): string {
    return lang === 'hi'
      ? `सिर्फ़ रंग से पक्का नहीं कह सकते। क्या यह ${label(m)} है, ${purposeShort(m, 'hi')}? हाँ या ना?`
      : `I can't be sure from colour alone. Is it ${label(m)}, ${purposeShort(m, 'en')}? Yes or no?`
  },
  askWhich(lang: T, forRecording = false): string {
    if (forRecording)
      return lang === 'hi'
        ? 'किस दवा की रिकॉर्डिंग सुनाऊँ? नाम बताइए या फ़ोटो पर टैप कीजिए।'
        : "Which medicine's recording should I play? Say its name or tap its photo."
    return lang === 'hi'
      ? 'कौन सी दवा? नाम या काम बताइए, या फ़ोटो पर टैप कीजिए।'
      : "Which medicine? Say its name or what it's for, or tap its photo."
  },
  replayIntro(m: Medicine, lang: T): string {
    const who = verifierText(m, lang)
    if (lang === 'hi') return `${label(m)} — ${who ? `${who} की` : ''} रिकॉर्डिंग सुनिए।`.replace('—  ', '— ')
    return `${who ? `${who}'s` : 'The'} recording for ${label(m)}.`
  },
  noRecording(m: Medicine, lang: T): string {
    return lang === 'hi' ? `${label(m)} की कोई रिकॉर्डिंग नहीं है।` : `There is no recording for ${label(m)}.`
  },
  explainIntro(lang: T): string {
    return lang === 'hi' ? 'आसान भाषा में:' : 'In simple words:'
  },
  confirmTaken(ms: Medicine[], lang: T, slot?: TimeOfDay): string {
    const names = join(ms.map(label), lang)
    if (lang === 'hi') return `क्या आपने ${slot ? `${SLOT[slot].hi} की ` : ''}${names} ले ली? हाँ या ना?`
    return `Did you take your ${slot ? `${SLOT[slot].en} ` : ''}${names}? Yes or no?`
  },
  takenDone(ms: Medicine[], lang: T): string {
    const names = join(ms.map(label), lang)
    return lang === 'hi' ? `ठीक है, ${names} — ली हुई दर्ज कर ली।` : `Done. Marked ${names} as taken.`
  },
  takenUndone(m: Medicine, lang: T): string {
    return lang === 'hi' ? `ठीक है, ${label(m)} — "ले ली" हटा दिया।` : `Okay, ${label(m)} is no longer marked as taken.`
  },
  confirmFinished(m: Medicine, lang: T): string {
    return lang === 'hi'
      ? `क्या ${label(m)} ख़त्म हो गई? केमिस्ट को रीफ़िल का संदेश भेजूँ? हाँ या ना?`
      : `Has ${label(m)} run out? Shall I send a refill request to your chemist? Yes or no?`
  },
  refillSent(m: Medicine, lang: T): string {
    return lang === 'hi' ? `${label(m)} के लिए केमिस्ट को रीफ़िल का संदेश भेज दिया।` : `Sent a refill request for ${label(m)} to your chemist.`
  },
  unclear(lang: T): string {
    return lang === 'hi' ? 'माफ़ कीजिए, समझ नहीं आया। दोबारा बोलिए।' : "Sorry, I didn't understand. Please say it again."
  },
  /** Empty transcript: not a failure — nothing was said (or mock mic had no phrase chosen). */
  nothingHeard(lang: T, mockHint: boolean): string {
    const base = lang === 'hi' ? 'कुछ सुनाई नहीं दिया। माइक दबाकर फिर से बोलिए।' : "I didn't hear anything. Hold the mic and try again."
    if (!mockHint) return base
    return lang === 'hi' ? `${base} (डेमो: पहले नीचे Mock mic में वाक्य चुनिए।)` : `${base} (Demo: choose a phrase in Mock mic first.)`
  },
  fallback(lang: T): string {
    return lang === 'hi'
      ? 'माफ़ कीजिए। अपनी दवा की फ़ोटो पर टैप कीजिए, या लिखकर पूछिए।'
      : "Sorry. Tap your medicine's photo, or type your question."
  },
  refer(lang: T): string {
    return lang === 'hi' ? 'यह अपने डॉक्टर या केमिस्ट से पूछिए।' : 'Please ask your doctor or chemist about this.'
  },
  unverified(m: Medicine, lang: T): string {
    return lang === 'hi'
      ? `${m.name} अभी वेरिफ़ाई नहीं हुई है। केमिस्ट से पूछिए।`
      : `${m.name} is not verified yet. Please ask your chemist.`
  },
  emergencyQuestion(lang: T): string {
    return lang === 'hi' ? 'क्या आपको इमरजेंसी है? 108 पर कॉल करने के लिए लाल बटन दबाइए।' : 'Is this an emergency? Press the red button to call 108.'
  },
  okay(lang: T): string {
    return lang === 'hi' ? 'ठीक है।' : 'Okay.'
  },
  okayAsk(lang: T): string {
    return lang === 'hi' ? 'ठीक है। क्या पूछना है?' : 'Okay. What would you like to ask?'
  },
  snoozed(lang: T): string {
    return lang === 'hi' ? 'ठीक है, 15 मिनट बाद फिर याद दिलाया जाएगा।' : "Okay, I'll remind you again in 15 minutes."
  },
  reminder(ms: Medicine[], lang: T): string {
    const parts = ms.map((m) => {
      const food = FOOD[m.food][lang]
      return lang === 'hi'
        ? `${label(m)}, ${doseText(m.dose, 'hi')}${food ? `, ${food}` : ''}`
        : `${label(m)}, ${m.dose}${food ? `, ${food}` : ''}`
    })
    return lang === 'hi'
      ? `दवा का समय: ${parts.join('; ')}। ले ली हो तो "ले ली" बोलिए।`
      : `Time for your medicine: ${parts.join('; ')}. Say "taken" when done.`
  },
  disclaimer(lang: T): string {
    return lang === 'hi'
      ? 'दवादोस्त आपकी वेरिफ़ाइड पर्ची समझाता है। यह आपके डॉक्टर की जगह नहीं लेता।'
      : 'DawaDost explains your verified prescription. It does not replace your doctor.'
  },
  whatNow(doses: DoseEvent[], meds: Medicine[], lang: T): string {
    const byId = new Map(meds.map((m) => [m.id, m]))
    const named = (ds: DoseEvent[]) => ds.map((d) => byId.get(d.medicineId)).filter((m): m is Medicine => !!m)
    const due = named(doses.filter((d) => d.status === 'due' || d.status === 'snoozed'))
    const missed = doses.filter((d) => d.status === 'unconfirmed')
    const next = doses.find((d) => d.status === 'upcoming')
    const out: string[] = []
    if (due.length) {
      const items = due.map((m) => `${label(m)}, ${doseText(m.dose, lang)}`)
      const foods = new Set(due.map((m) => m.food))
      const food = foods.size === 1 ? FOOD[due[0]!.food][lang] : ''
      out.push(
        lang === 'hi'
          ? `अभी लेनी है: ${join(items, 'hi')}${food ? `, ${food}` : ''}।`
          : `Take now: ${join(items, 'en')}${food ? `, ${food}` : ''}.`,
      )
    }
    if (missed.length) {
      const items = missed
        .map((d) => {
          const m = byId.get(d.medicineId)
          return m ? `${label(m)} (${formatTime(d.time, lang)})` : ''
        })
        .filter(Boolean)
      out.push(lang === 'hi' ? `अभी तक ली नहीं गई: ${join(items, 'hi')}।` : `Not marked taken yet: ${join(items, 'en')}.`)
    }
    if (next) {
      const m = byId.get(next.medicineId)
      if (m) {
        const sameTime = doses.filter((d) => d.status === 'upcoming' && d.time === next.time).map((d) => byId.get(d.medicineId)).filter((x): x is Medicine => !!x)
        const names = join(sameTime.map(label), lang)
        out.push(lang === 'hi' ? `अगली दवा: ${names}, ${formatTime(next.time, 'hi')}।` : `Next: ${names} at ${formatTime(next.time, 'en')}.`)
      }
    }
    if (!due.length && !out.length) return lang === 'hi' ? 'आज की सारी दवाइयाँ हो गईं।' : "All of today's medicines are done."
    if (!due.length) out.unshift(lang === 'hi' ? 'अभी कोई दवा नहीं।' : 'Nothing due right now.')
    return out.join(' ')
  },
}

/** Mock / fallback simple explanation (purpose from record; no advice). Dose line appended by caller. */
export function mockSimpleExplanation(m: Medicine, lang: T): string {
  return lang === 'hi'
    ? `${m.name} ${purposeText(m, 'hi')} को काबू में रखने में मदद करती है। जैसे केमिस्ट ने बताया, वैसे ही लीजिए।`
    : `${m.name} helps keep your ${purposeText(m, 'en')} under control. Take it exactly as your chemist explained.`
}
