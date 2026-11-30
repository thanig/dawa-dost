import { Suspense, lazy, useRef } from 'react'
import { LogoMark } from './components/LogoMark'
import { useApp } from './store/store'
import { PatientHome } from './screens/PatientHome'
import { EmergencyPanel } from './screens/EmergencyPanel'
import { ReminderCard } from './screens/ReminderCard'
import { StartGate } from './components/StartGate'
import { SubTabs } from './components/SubTabs'

const DemoControls = lazy(() => import('./screens/DemoControls').then((m) => ({ default: m.DemoControls })))
const Chemist = lazy(() => import('./screens/Chemist').then((m) => ({ default: m.Chemist })))
const History = lazy(() => import('./screens/History').then((m) => ({ default: m.History })))

export function App() {
  const hydrated = useApp((s) => s.hydrated)
  const role = useApp((s) => s.role)
  const demoOpen = useApp((s) => s.demoOpen)
  // Full-screen overlays (emergency, reminder) are modal: the app behind them can't be reached by keyboard or screen reader.
  const overlay = useApp((s) => !!s.emergency || !!s.reminder)
  if (!hydrated) return <div className="p-8 text-center text-ink-2">Loading…</div>
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <Header inert={overlay} />
      <main inert={overlay} className="flex flex-1 flex-col px-4">{role === 'patient' ? (
          <Patient />
        ) : (
          <Suspense fallback={<p className="py-8 text-center text-ink-2">Loading…</p>}>
            <Chemist />
          </Suspense>
        )}</main>
      <ReminderCard />
      <EmergencyPanel />
      <StartGate />
      {demoOpen ? (
        <Suspense fallback={null}>
          <DemoControls />
        </Suspense>
      ) : null}
    </div>
  )
}

function Patient() {
  const tab = useApp((s) => s.patientTab)
  const set = useApp((s) => s.set)
  return (
    <>
      <SubTabs
        value={tab}
        onChange={(v) => set({ patientTab: v })}
        options={[
          ['home', 'होम · Home'],
          ['history', 'दवाइयाँ और इतिहास · List & history'],
        ]}
      />
      {tab === 'home' ? <PatientHome /> : <div className="pb-8"><Suspense fallback={<p className="py-8 text-center text-ink-2">Loading…</p>}><History /></Suspense></div>}
    </>
  )
}

function Header({ inert }: { inert: boolean }) {
  const role = useApp((s) => s.role)
  const offline = useApp((s) => s.offline)
  const set = useApp((s) => s.set)
  const taps = useRef<number[]>([])
  // Tapping the logo/name always goes to the patient's Home screen (from Chemist, History, anywhere).
  // Five quick taps still open the Demo controls.
  const onLogo = () => {
    set({ role: 'patient', patientTab: 'home' })
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    const now = Date.now()
    taps.current = [...taps.current.filter((t) => now - t < 2000), now]
    if (taps.current.length >= 5) {
      taps.current = []
      set({ demoOpen: true })
    }
  }
  return (
    <header inert={inert} className="sticky top-0 z-20 border-b border-line bg-paper/95 px-4 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <button onClick={onLogo} className="flex min-h-14 items-center gap-2 text-left" aria-label="DawaDost — होम · Home">
          <LogoMark />
          <span className="leading-tight">
            <span className="font-display block text-2xl font-extrabold tracking-tight text-accent-2">DawaDost</span>
            <span className="block text-sm text-ink-2">दवादोस्त</span>
          </span>
        </button>
        {offline && <span className="rounded-full bg-saffron-soft px-3 py-1 text-sm font-medium text-ink">Offline mode</span>}
      </div>
      <div role="tablist" aria-label="Role" className="mt-2 grid grid-cols-2 rounded-2xl bg-paper-2 p-1">
        {(['patient', 'chemist'] as const).map((r) => (
          <button
            key={r}
            role="tab"
            aria-selected={role === r}
            onClick={() => set({ role: r })}
            className={`min-h-14 rounded-xl text-lg font-bold transition ${role === r ? 'bg-card text-accent-2 shadow-sm' : 'text-ink-2'}`}
          >
            {r === 'patient' ? 'मरीज़ · Patient' : 'केमिस्ट · Chemist'}
          </button>
        ))}
      </div>
    </header>
  )
}
