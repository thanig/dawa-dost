import { useState } from 'react'
import { LogoMark } from './LogoMark'
import { initAudio } from '../audio/recorder'
import { R } from '../conversation/replyBuilder'
import { tts } from '../providers'
import { startScheduler } from '../store/scheduler'
import { addTurn, demoNow, getApp, useApp } from '../store/store'

/** iPhone Safari blocks audio until a user gesture: this button unlocks speech + mic. */
export function StartGate() {
  const started = useApp((s) => s.started)
  const name = useApp((s) => s.patient.name)
  const realStt = useApp((s) => s.config.stt === 'wispr' && !s.demo.mockStt)
  const [working, setWorking] = useState(false)
  if (started) return null
  const start = () => {
    setWorking(true)
    tts.unlock() // must run synchronously inside the tap
    // Ask for the mic inside the gesture, but never block on the permission prompt:
    // a user who ignores it must still get in (text input works without a mic).
    void initAudio()
    const s = getApp()
    s.set({ started: true })
    startScheduler()
    if (!s.disclaimerSpoken) {
      const lang = s.patient.language === 'en' ? 'en' : 'hi'
      const text = R.disclaimer(lang)
      s.set({ disclaimerSpoken: true })
      addTurn({ at: demoNow(), speaker: 'dawadost', text, lang })
      void tts.speak(text, lang)
    }
  }
  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-paper">
      <div className="flex w-full max-w-[480px] flex-col justify-between p-6 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
        <div>
          <LogoMark className="h-16 w-16 rounded-2xl" />
          <h1 className="font-display mt-6 text-5xl leading-none font-extrabold text-accent-2">DawaDost</h1>
          <p className="mt-1 text-2xl font-bold">दवादोस्त — आपकी दवाइयों का दोस्त</p>
          <p className="mt-6 text-xl">
            {name} जी, अपनी दवा के बारे में बोलकर पूछिए।
            <span className="block text-ink-2">Ask about your medicines by voice — in Hindi or English.</span>
          </p>
          <div className="ruled mt-6 rounded-2xl border-2 border-line bg-card p-4 text-lg">
            दवादोस्त आपकी वेरिफ़ाइड पर्ची समझाता है। यह आपके डॉक्टर की जगह नहीं लेता।
            <span className="block text-ink-2">DawaDost explains your verified prescription. It does not replace your doctor.</span>
          </div>
        </div>
        <button
          onClick={start}
          disabled={working}
          className="mt-8 min-h-20 w-full rounded-3xl bg-accent text-2xl font-extrabold text-paper shadow-[0_6px_0_0_#0a4635] active:translate-y-1 active:shadow-[0_2px_0_0_#0a4635]"
        >
          शुरू करें · Start DawaDost
          <span className="block text-base font-medium opacity-90">{realStt ? 'turns on sound & microphone' : 'turns on sound'}</span>
        </button>
      </div>
    </div>
  )
}
