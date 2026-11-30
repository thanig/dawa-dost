import { useId, useState } from 'react'
import type { Food, Medicine, ReviewableField, TimeOfDay, VerifierRole } from '../../shared/types'
import { canVerify } from '../domain/chemist'
import { SLOT_TIMES, deriveSchedule } from '../domain/schedule'
import { savePhoto } from '../store/chemist'
import { MedPhoto } from './MedPhoto'
import { VerifiedBadge } from './StatusChip'
import { VoiceNote } from './VoiceNote'

const TIMES: [TimeOfDay, string][] = [
  ['morning', 'सुबह · Morning'],
  ['afternoon', 'दोपहर · Afternoon'],
  ['evening', 'शाम/डिनर · Evening'],
  ['night', 'रात · Night'],
]
const FOODS: [Food, string][] = [
  ['after', 'After food'],
  ['before', 'Before food / empty stomach'],
  ['with', 'With food'],
  ['any', 'Any time'],
]
const ROLES: [VerifierRole, string][] = [
  ['chemist', 'Chemist'],
  ['doctor', 'Doctor'],
  ['caregiver', 'Caregiver'],
]

let lastVerifier: { role: VerifierRole; name: string } = { role: 'chemist', name: '' }

interface Props<T extends Medicine> {
  initial: T
  linked?: boolean
  onChange?: (card: T) => void
  onVerify: (card: T, role: VerifierRole, name: string) => void
  onDiscard?: () => void
  verifyLabel?: string
}

export function MedicineEditor<T extends Medicine>({ initial, linked, onChange, onVerify, onDiscard, verifyLabel = 'Verify' }: Props<T>) {
  const [card, setCard] = useState<T>(initial)
  const [role, setRole] = useState<VerifierRole>(lastVerifier.role)
  const [name, setName] = useState(lastVerifier.name)
  const [tried, setTried] = useState(false)

  const update = (patch: Partial<Medicine>, clears?: ReviewableField) => {
    const next = {
      ...card,
      ...patch,
      needsReview: clears ? (card.needsReview ?? []).filter((f) => f !== clears) : card.needsReview,
    } as T
    setCard(next)
    onChange?.(next)
  }
  const review = (f: ReviewableField) => card.needsReview?.includes(f)
  const fieldCls = (f?: ReviewableField) =>
    `mt-1 min-h-14 w-full rounded-xl border-2 px-3 text-lg ${f && review(f) ? 'border-danger bg-review' : 'border-line bg-card'}`
  const check = canVerify(card, name)
  const hintId = `verify-hint-${useId()}`

  const text = (label: string, key: 'name' | 'strength' | 'dose' | 'purpose', placeholder = '') => (
    <label className="block">
      <span className="text-base font-bold">{label}</span>
      {review(key) && <span className="ml-2 text-base font-bold text-danger-2">⚠ unclear — check</span>}
      <input value={card[key]} placeholder={placeholder} onChange={(e) => update({ [key]: e.target.value }, key)} className={fieldCls(key)} />
    </label>
  )

  return (
    <article className="rounded-3xl border-2 border-line bg-card p-4 shadow-sm">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-2xl font-extrabold">{card.name || 'New medicine'} {card.strength}</h3>
          {linked && <p className="text-base text-ink-2">Updates the existing record on verify</p>}
        </div>
        <VerifiedBadge verified={card.status === 'verified'} />
      </header>

      <div className="mt-3 grid grid-cols-2 gap-3">
        {text('Name', 'name')}
        {text('Strength', 'strength', '500mg')}
        {text('Dose', 'dose', '1 tablet')}
        <label className="block">
          <span className="text-base font-bold">Duration (days)</span>
          <input
            inputMode="numeric"
            value={card.durationDays ?? ''}
            onChange={(e) => update({ durationDays: e.target.value ? Number(e.target.value.replace(/\D/g, '')) || undefined : undefined }, 'durationDays')}
            className={fieldCls('durationDays')}
          />
        </label>
      </div>

      <fieldset className={`mt-3 rounded-xl ${review('times') ? 'border-2 border-danger bg-review p-2' : ''}`}>
        <legend className="text-base font-bold">When {review('times') && <span className="text-danger-2">⚠ unclear — check</span>}</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {TIMES.map(([t, lbl]) => {
            const on = card.times.includes(t)
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const times = on ? card.times.filter((x) => x !== t) : [...card.times, t]
                  update({ times, schedule: deriveSchedule(times) }, 'times')
                }}
                className={`min-h-14 rounded-xl border-2 px-2 text-base font-bold ${on ? 'border-accent bg-accent text-paper' : 'border-line bg-paper'}`}
              >
                {on ? '✓ ' : ''}{lbl} <span className="block text-sm font-medium">{SLOT_TIMES[t]}</span>
              </button>
            )
          })}
        </div>
      </fieldset>

      <label className="mt-3 block">
        <span className="text-base font-bold">Food</span>
        {review('food') && <span className="ml-2 text-base font-bold text-danger-2">⚠ unclear on prescription — confirm</span>}
        <select value={card.food} onChange={(e) => update({ food: e.target.value as Food }, 'food')} className={fieldCls('food')}>
          {FOODS.map(([f, l]) => (
            <option key={f} value={f}>{l}</option>
          ))}
        </select>
      </label>

      <div className="mt-3 grid grid-cols-1 gap-3">
        {text('Purpose (what it is for)', 'purpose', 'sugar, blood pressure…')}
        <label className="block">
          <span className="text-base font-bold">Nicknames the patient uses <span className="font-normal text-ink-2">(comma-separated)</span></span>
          <input
            value={card.nicknames.join(', ')}
            onChange={(e) => update({ nicknames: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })}
            placeholder="sugar wali goli"
            className={fieldCls()}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-base font-bold">Tablet look</span>
            <input value={card.appearance.tablet} onChange={(e) => update({ appearance: { ...card.appearance, tablet: e.target.value } })} placeholder="white round" className={fieldCls()} />
          </label>
          <label className="block">
            <span className="text-base font-bold">Strip look</span>
            <input value={card.appearance.strip} onChange={(e) => update({ appearance: { ...card.appearance, strip: e.target.value } })} placeholder="red strip" className={fieldCls()} />
          </label>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <MedPhoto med={card} className="h-20 w-28 shrink-0 rounded-xl border border-line" />
        <label className="grid min-h-14 flex-1 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-accent px-2 text-center font-bold text-accent-2">
          📷 Photograph the strip
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) update({ photo: await savePhoto(f) })
              e.target.value = ''
            }}
          />
        </label>
      </div>

      <div className="mt-3">
        <VoiceNote card={card} onApply={(next) => { setCard(next as T); onChange?.(next as T) }} />
        {card.recordingTranscript && (
          <p className="mt-2 rounded-xl bg-accent-soft p-2 text-base">
            <span className="font-bold">Saved note{card.recording ? '' : ' (no audio — read aloud as sample)'}:</span> {card.recordingTranscript}
          </p>
        )}
      </div>

      <section className="mt-4 rounded-2xl bg-paper-2 p-3" aria-label="Verification">
        <p className="font-bold">Verify this card <span className="font-normal text-ink-2">· only verified medicines are ever answered</span></p>
        <div className="mt-2 grid grid-cols-[auto_1fr] gap-2">
          <select value={role} onChange={(e) => setRole(e.target.value as VerifierRole)} className="min-h-14 rounded-xl border-2 border-line bg-card px-2 text-lg" aria-label="Verifier role">
            {ROLES.map(([r, l]) => (
              <option key={r} value={r}>{l}</option>
            ))}
          </select>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name, e.g. Ramesh" className="min-h-14 min-w-0 rounded-xl border-2 border-line bg-card px-3 text-lg" aria-label="Verifier name" />
        </div>
        {/* Always say why Verify is unavailable; turns red (and is announced) once they try anyway. */}
        {!check.ok && (
          <div id={hintId} className={`mt-2 text-base ${tried ? 'text-danger-2' : 'text-ink-2'}`} role={tried ? 'alert' : undefined}>
            <p className="font-bold">To verify:</p>
            <ul className="list-disc pl-6">
              {check.problems.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </div>
        )}
        <div className="mt-2 flex gap-2">
          <button
            onClick={() => {
              setTried(true)
              if (!check.ok) return
              lastVerifier = { role, name: name.trim() }
              onVerify(card, role, name)
            }}
            aria-disabled={!check.ok}
            aria-describedby={check.ok ? undefined : hintId}
            className={`min-h-14 flex-1 rounded-xl text-lg font-extrabold ${check.ok ? 'bg-accent text-paper' : 'bg-line text-ink-2'}`}
          >
            ✓ {verifyLabel} as {ROLES.find((r) => r[0] === role)![1]}
          </button>
          {onDiscard && (
            <button onClick={onDiscard} className="min-h-14 rounded-xl border-2 border-line px-4 font-bold">Discard</button>
          )}
        </div>
      </section>
    </article>
  )
}
