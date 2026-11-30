import { MedPhoto } from '../components/MedPhoto'
import { MicButton } from '../components/MicButton'
import { formatTime, label } from '../conversation/replyBuilder'
import { todayDoses } from '../domain/schedule'
import { useNow } from '../lib/useNow'
import { reminderFinished, reminderSnooze, reminderTaken } from '../store/scheduler'
import { useApp } from '../store/store'
import { HeardLine } from '../components/ReplyBubble'
import { MockPicker } from '../components/MockPicker'

export function ReminderCard() {
  const reminder = useApp((s) => s.reminder)
  const emergency = useApp((s) => s.emergency)
  const medicines = useApp((s) => s.medicines)
  const log = useApp((s) => s.doseLog)
  const now = useNow(2000)
  if (!reminder || emergency) return null
  const doses = todayDoses(medicines, now, log).filter((d) => reminder.doseKeys.includes(d.key))
  const meds = [...new Set(doses.map((d) => d.medicineId))].map((id) => medicines.find((m) => m.id === id)).filter((m) => m !== undefined)
  if (!meds.length) return null
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="rem-title" className="fixed inset-0 z-40 flex justify-center bg-paper">
      <div className="flex w-full max-w-[480px] flex-col gap-3 overflow-y-auto p-5 [&>*]:shrink-0 pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1rem)]">
        <p className="text-lg font-bold text-saffron">⏰ {formatTime(doses[0]!.time, 'hi')} · {formatTime(doses[0]!.time, 'en')}</p>
        <h1 id="rem-title" className="font-display text-4xl leading-tight font-extrabold">
          दवा का समय
          <span className="block text-2xl font-bold text-ink-2">Time for your medicine</span>
        </h1>
        {meds.map((m) => (
          <div key={m.id} className="overflow-hidden rounded-3xl border-2 border-saffron bg-card">
            <MedPhoto med={m} className="aspect-[16/9] w-full" />
            <div className="p-3">
              <p className="text-2xl font-extrabold">{label(m)}</p>
              <p className="text-lg">{m.dose} · “{m.nicknames[0] ?? m.purpose}”</p>
            </div>
          </div>
        ))}
        <HeardLine />
        <div className="grid grid-cols-1 gap-2">
          <button onClick={reminderTaken} className="min-h-16 rounded-2xl bg-accent text-xl font-extrabold text-paper">✓ ले ली · Taken</button>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={reminderSnooze} className="min-h-16 rounded-2xl border-2 border-ink text-lg font-bold">बाद में · Later (15 min)</button>
            <button onClick={() => void reminderFinished()} className="min-h-16 rounded-2xl border-2 border-ink text-lg font-bold">ख़त्म हो गई · Finished</button>
          </div>
        </div>
        <div className="mt-1 space-y-2">
          <MicButton />
          <p className="text-center text-base text-ink-2">बोलिए: “ले ली”, “बाद में”, “ख़त्म हो गई”</p>
          <MockPicker slim />
        </div>
      </div>
    </div>
  )
}
