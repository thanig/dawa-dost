import { useEffect, useRef } from 'react'
import { MicButton } from '../components/MicButton'
import { MockPicker } from '../components/MockPicker'
import { DoseList } from '../components/DoseList'
import { HeardLine, ReplyBubble } from '../components/ReplyBubble'
import { TypeBox } from '../components/TypeBox'
import { formatClock } from '../conversation/replyBuilder'
import { useNow } from '../lib/useNow'
import { startWarmup } from '../providers/stt/wispr'
import { useApp } from '../store/store'

export function PatientHome() {
  const name = useApp((s) => s.patient.name)
  const showFallback = useApp((s) => !!s.lastReply?.showFallback)
  const sttProvider = useApp((s) => s.config.stt)
  const mockStt = useApp((s) => s.demo.mockStt)
  const now = useNow(15000)
  const lastReply = useApp((s) => s.lastReply)
  const answerRef = useRef<HTMLDivElement>(null)

  const dockRef = useRef<HTMLDivElement>(null)

  // Fit each new answer between the sticky header and the mic bar. If it is too tall to fit,
  // keep its buttons in view when it asks for a tap (Yes / No, which medicine); otherwise its text.
  useEffect(() => {
    const el = answerRef.current
    if (!lastReply || !el) return
    const t = setTimeout(() => {
      const a = el.getBoundingClientRect()
      const top = (document.querySelector('header')?.getBoundingClientRect().bottom ?? 0) + 8
      const bottom = (dockRef.current?.getBoundingClientRect().top ?? innerHeight) - 8
      const wantsTap = !!lastReply.yesNo || !!lastReply.choices?.length
      let dy = 0
      const taps = el.querySelectorAll('[data-tap]')
      const tapBottom = taps.length ? taps[taps.length - 1]!.getBoundingClientRect().bottom : a.bottom
      if (a.height > bottom - top) dy = wantsTap ? tapBottom - bottom : a.top - top
      else if (a.bottom > bottom) dy = a.bottom - bottom
      else if (a.top < top) dy = a.top - top
      if (dy) scrollBy({ top: dy, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }, 260) // after the answer's 0.25 s rise animation, so it is measured where it lands
    return () => clearTimeout(t)
  }, [lastReply])

  // Warm Wispr while the patient screen is open.
  useEffect(() => {
    if (sttProvider !== 'wispr' || mockStt) return
    return startWarmup()
  }, [sttProvider, mockStt])

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-baseline justify-between pt-4">
        <h1 className="font-display text-3xl font-extrabold">नमस्ते, {name.split(' ')[0]} जी</h1>
        <p className="text-lg font-bold text-ink-2 tabular-nums">{formatClock(now, 'hi')}</p>
      </div>

      <div ref={answerRef} className="mt-3 space-y-3">
        <HeardLine />
        <ReplyBubble />
      </div>

      <h2 className="mt-6 mb-2 text-xl font-extrabold">
        आज की दवाइयाँ <span className="font-medium text-ink-2">· Today's medicines</span>
      </h2>
      <DoseList />

      <p className="mt-6 mb-2 text-center text-base text-ink-2">
        दवादोस्त आपकी वेरिफ़ाइड पर्ची समझाता है। यह आपके डॉक्टर की जगह नहीं लेता।
        <span className="block">DawaDost explains your verified prescription. It does not replace your doctor.</span>
      </p>

      {/* Primary action, docked at the bottom */}
      <div ref={dockRef} className="sticky bottom-0 z-10 -mx-4 mt-2 border-t border-line bg-paper/95 px-5 pt-2 pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur">
        <MicButton />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <TypeBox autoOpen={showFallback} slim />
          <MockPicker slim />
        </div>
      </div>
    </div>
  )
}
