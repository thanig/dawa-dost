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

  // Bring each new answer into view (clear of the sticky header and mic dock).
  useEffect(() => {
    if (!lastReply) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    answerRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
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

      <div ref={answerRef} className="mt-3 scroll-mt-44 scroll-mb-72 space-y-3">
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
      <div className="sticky bottom-0 z-10 -mx-4 mt-2 border-t border-line bg-paper/95 px-4 pt-1 pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur">
        <MicButton dock />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <TypeBox autoOpen={showFallback} slim />
          <MockPicker slim />
        </div>
      </div>
    </div>
  )
}
