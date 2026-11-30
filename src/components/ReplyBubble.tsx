import { useMemo } from 'react'
import { LogoMark } from './LogoMark'
import type { Medicine } from '../../shared/types'
import { label, purposeShort } from '../conversation/replyBuilder'
import { answerYesNo, explain, playRecording, repeatLast, tapMedicine } from '../store/conversation'
import { useApp } from '../store/store'
import { MedPhoto } from './MedPhoto'

const ORD = ['पहली · 1st', 'दूसरी · 2nd', 'तीसरी · 3rd', 'चौथी · 4th', 'पाँचवीं · 5th']

export function HeardLine() {
  const t = useApp((s) => s.lastTranscript)
  if (!t) return null
  const tag = t.via === 'voice' ? 'सुना गया · Heard' : t.via === 'text' ? 'लिखा गया · Typed' : 'चुना गया · Tapped'
  return (
    <p className="rise rounded-2xl border-2 border-dashed border-line bg-card/60 px-4 py-2 text-lg">
      <span className="block text-base font-bold text-ink-2">
        {tag}
        {t.via === 'voice' && t.provider && <span className="font-normal"> ({t.provider === 'mock' ? 'mock STT' : t.provider}, raw)</span>}
      </span>
      {t.text ? <span>“{t.text}”</span> : <span className="italic text-ink-2">(कुछ सुनाई नहीं दिया · nothing heard)</span>}
    </p>
  )
}

export function ReplyBubble() {
  const reply = useApp((s) => s.lastReply)
  const medicines = useApp((s) => s.medicines)
  const explanation = useApp((s) => s.explanation)
  const busy = useApp((s) => s.busy)
  const chemist = useApp((s) => s.patient.chemist)
  const focusMedicineId = useApp((s) => s.conv.focusMedicineId)
  const index = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines])
  if (!reply || reply.kind === 'emergency') return null
  const byId = (id: string) => index.get(id)
  const photos = reply.medicineIds.map(byId).filter((m): m is Medicine => !!m)
  const focus = focusMedicineId ? byId(focusMedicineId) : photos[0]
  const isChoice = !!reply.choices?.length
  const tone =
    reply.kind === 'refer' || reply.kind === 'unverified'
      ? 'border-saffron bg-saffron-soft'
      : reply.kind === 'unclear'
        ? 'border-line bg-card'
        : 'border-accent bg-card'

  return (
    <section aria-live="polite" className={`rise rounded-3xl border-2 p-4 ${tone}`}>
      <div className="flex items-start gap-3">
        <LogoMark className="mt-1 h-9 w-9 rounded-full" />
        <p className="text-[1.4rem] leading-snug font-bold" lang={reply.lang}>{reply.text}</p>
      </div>

      {isChoice ? (
        <div data-tap className={`mt-3 grid gap-3 ${reply.choices!.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {reply.choices!.map((id, i) => {
            const m = byId(id)
            if (!m) return null
            return (
              <button
                key={id}
                onClick={() => void tapMedicine(id)}
                disabled={busy}
                className="overflow-hidden rounded-2xl border-2 border-line bg-card text-left shadow-sm active:border-accent"
              >
                <MedPhoto med={m} className="aspect-[16/11] w-full" />
                <span className="block p-2 leading-tight">
                  <span className="block text-base font-bold text-ink-2">{ORD[i] ?? i + 1}</span>
                  <span className="block font-bold">{label(m)}</span>
                  <span className="block text-base">{purposeShort(m, reply.lang)}</span>
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        photos.length > 0 && (
          <div className="mt-3 flex gap-3">
            {photos.map((m) => (
              <figure key={m.id} className="w-1/2 overflow-hidden rounded-2xl border border-line bg-card">
                <MedPhoto med={m} className="aspect-[16/11] w-full" />
                <figcaption className="px-2 py-1 text-base font-bold">{label(m)}</figcaption>
              </figure>
            ))}
          </div>
        )
      )}

      {reply.yesNo && (
        <div data-tap className="mt-3 grid grid-cols-2 gap-3">
          <button onClick={() => void answerYesNo(true)} disabled={busy} className="min-h-16 rounded-2xl bg-accent text-xl font-extrabold text-paper">
            हाँ · Yes
          </button>
          <button onClick={() => void answerYesNo(false)} disabled={busy} className="min-h-16 rounded-2xl border-2 border-ink text-xl font-extrabold">
            ना · No
          </button>
        </div>
      )}

      {explanation && (
        <p className="rise mt-3 rounded-2xl bg-accent-soft p-3 text-lg" lang={reply.lang}>
          <span className="block text-base font-bold text-accent-2">आसान भाषा में · In simple words</span>
          {explanation.text}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={repeatLast} className="min-h-14 flex-1 rounded-2xl border-2 border-line bg-card px-3 font-bold">
          <span aria-hidden>↻ </span>दोबारा · Repeat
        </button>
        {reply.buttons.includes('play_recording') && focus && (focus.recording || focus.recordingTranscript) && (
          <button onClick={() => void playRecording(focus.id)} className="min-h-14 flex-1 rounded-2xl border-2 border-accent bg-card px-3 font-bold text-accent-2">
            <span aria-hidden>▶ </span>केमिस्ट की रिकॉर्डिंग · Chemist's recording
            {focus.recordingIsSample && !focus.recording && <span className="block text-sm font-medium opacity-90">sample recording (read aloud)</span>}
          </button>
        )}
        {reply.buttons.includes('simple_explanation') && focus && (
          <button onClick={() => void explain(focus.id, reply.lang)} disabled={busy} className="min-h-14 flex-1 rounded-2xl border-2 border-accent px-3 font-bold text-accent-2">
            <span aria-hidden>💬 </span>आसान भाषा · Simple explanation
          </button>
        )}
        {reply.buttons.includes('call_chemist') && (
          <a href={chemist.phone ? `tel:${chemist.phone}` : undefined} aria-disabled={!chemist.phone} className="grid min-h-14 flex-1 place-items-center rounded-2xl bg-saffron px-3 text-center font-bold text-white">
            <span><span aria-hidden>📞 </span>केमिस्ट को फ़ोन · Call chemist</span>
            {!chemist.phone && <span className="text-sm font-medium">(set DEMO_CHEMIST_PHONE)</span>}
          </a>
        )}
      </div>
    </section>
  )
}
