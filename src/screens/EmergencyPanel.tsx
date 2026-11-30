import { useEffect, useRef, useState } from 'react'
import { MicButton } from '../components/MicButton'
import { EMERGENCY_TIMEOUT_MS, alertCaregiver, closeEmergency } from '../store/emergency'
import { useApp } from '../store/store'

export function EmergencyPanel() {
  const e = useApp((s) => s.emergency)
  const caregiver = useApp((s) => s.patient.caregiver)
  const [left, setLeft] = useState(10)
  const callRef = useRef<HTMLAnchorElement>(null)
  const open = !!e
  // Move focus into the panel when it opens (the app behind it is made inert in App.tsx).
  useEffect(() => {
    if (open) callRef.current?.focus()
  }, [open])
  useEffect(() => {
    if (!e?.askedAt || e.answer) return
    const tick = () => setLeft(Math.max(0, Math.ceil((e.askedAt! + EMERGENCY_TIMEOUT_MS - Date.now()) / 1000)))
    tick()
    const t = setInterval(tick, 250)
    return () => clearInterval(t)
  }, [e?.askedAt, e?.answer])
  if (!e) return null
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="em-title" className="fixed inset-0 z-50 flex justify-center bg-danger text-white">
      <div className="flex w-full max-w-[480px] flex-col gap-4 overflow-y-auto p-5 pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)]">
        <h1 id="em-title" className="font-display text-4xl leading-tight font-extrabold">
          क्या आपको इमरजेंसी है?
          <span className="block text-2xl font-bold opacity-95">Is this an emergency?</span>
        </h1>
        {e.transcript && <p className="text-lg opacity-90">आपने कहा · You said: “{e.transcript}”</p>}

        <a ref={callRef} href="tel:108" className="grid min-h-28 place-items-center rounded-3xl bg-white text-center text-danger-2 shadow-[0_6px_0_0_#5c120e] active:translate-y-1">
          <span className="font-display text-5xl font-extrabold">📞 108</span>
          <span className="text-xl font-bold">एम्बुलेंस को कॉल करें · Call ambulance</span>
        </a>
        {caregiver.phone && (
          <a href={`tel:${caregiver.phone}`} className="grid min-h-16 place-items-center rounded-2xl border-2 border-white text-xl font-bold">
            📞 {caregiver.name} को कॉल करें · Call {caregiver.name}
          </a>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => void alertCaregiver('yes')} className="min-h-16 rounded-2xl bg-white text-xl font-extrabold text-danger-2">
            हाँ · Yes
          </button>
          <button onClick={closeEmergency} className="min-h-16 rounded-2xl border-2 border-white text-xl font-extrabold">
            नहीं, ठीक हूँ · No, I'm OK
          </button>
        </div>
        {/* Below the Yes/No buttons, with a fixed min height, so its changing text never moves them. */}
        <div className="min-h-[7.5rem] rounded-2xl bg-danger-2/60 p-4 text-lg" aria-live="assertive">
          {e.alerted ? (
            <p className="font-bold">✓ {caregiver.name} को संदेश भेजा गया · SMS sent to {caregiver.name} ({caregiver.relation})</p>
          ) : e.askedAt ? (
            <p>
              जवाब नहीं मिला तो {left} सेकंड में {caregiver.name} को संदेश जाएगा।
              <span className="block opacity-90">No answer in {left}s → {caregiver.name} gets an SMS.</span>
            </p>
          ) : (
            <p>पूछ रहे हैं… · Asking…</p>
          )}
        </div>

        <div className="rounded-3xl bg-paper p-3 text-ink">
          <MicButton compact />
        </div>
      </div>
    </div>
  )
}
